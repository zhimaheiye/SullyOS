import React, { useEffect, useRef, useState } from 'react';
import { useOS } from '../../../context/OSContext';
import TokenImg from '../../os/TokenImg';
import { isImageValue } from '../../../utils/blobRef';
import { AREAS, PRESET_COUPLET, STAGES, addCourtyardDumpling, appendCourtyardEvent, applyCourtyardReply, applyPeoplePlan,
  courtyardDumplings, deleteCourtyardSession, editCourtyardPerson, newCourtyardSession, serveCourtyardDumplings,
  startCourtyardAction, undoPeoplePlan, visibleCourtyardEvents, writeCourtyardSession,
  type Area, type Couplet, type CourtyardAction, type CourtyardSession, type SparkShape, type Point } from '../../../utils/newYearCourtyard';
import { planCourtyardPeople, requestCourtyardAction, requestCourtyardInvitations } from '../../../utils/newYearCourtyardService';
import { CourtyardScene } from './CourtyardScene';
import { DumplingFigure, DumplingPlayback, DumplingWorkbench, SparkCanvas, SparkView } from './CourtyardPlay';
import { InlineArea, InlineEdit } from './InlineEdit';
import { useCourtyardSession } from './useCourtyardSession';
import './courtyard.css';

type RequestTicket = { id: string; controller: AbortController; label: string; kind: 'plan' | 'action' };
const stageActions = ['开始忙活', '招呼大家开饭', '饭后看看晚会', '一起迎接新年', '再待一会儿'];

export function NewYearCourtyard({ onClose }: { onClose: () => void }) {
  const { characters, apiConfig, userProfile } = useOS();
  const store = useCourtyardSession();
  const { session, sessions, readOnly, current, commit, setError } = store;
  const [selection, setSelection] = useState<string[]>([]), [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(''), [privateTo, setPrivateTo] = useState(''), [speaker, setSpeaker] = useState('');
  const [description, setDescription] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState<RequestTicket | null>(null);
  const [deleteId, setDeleteId] = useState(''), [playbackId, setPlaybackId] = useState(''), [sparkIndex, setSparkIndex] = useState(-1), [sparkRun, setSparkRun] = useState(0);
  const [effect, setEffect] = useState<{ id: number; kind: 'fireworks' | 'crackers' }>();
  const request = useRef<RequestTicket | null>(null), editingFields = useRef(new Set<string>()), main = useRef<HTMLElement>(null), createLock = useRef(false);
  const mounted = useRef(true);
  const editingCounts = useRef(new Map<string, number>());
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.controller.abort(); request.current = null; }; }, []);
  const name = (id?: string) => id === 'user' ? '你' : id ? characters.find(c => c.id === id)?.name || '已移除角色' : '作者未知';
  const names = Object.fromEntries(characters.map(c => [c.id, c.name]));
  const present = session?.participants.filter(id => session.people[id]?.area === session.area && characters.some(c => c.id === id)) || [];
  useEffect(() => {
    if (!session) return;
    if (privateTo && !present.includes(privateTo)) { setPrivateTo(''); request.current?.controller.abort(); request.current = null; setBusy(null); }
    if (speaker && !present.includes(speaker)) setSpeaker('');
  }, [session?.id, session?.area, session?.people, privateTo, speaker]);
  const begin = (label: string, kind: RequestTicket['kind']) => {
    if (request.current) return null;
    const ticket = { id: crypto.randomUUID(), controller: new AbortController(), label, kind };
    request.current = ticket; setBusy(ticket); setError(''); setNotice(''); return ticket;
  };
  const active = (ticket: RequestTicket, snapshot: CourtyardSession, checkRevision = false) =>
    mounted.current && request.current === ticket && !ticket.controller.signal.aborted && current.current?.id === snapshot.id
    && current.current.area === snapshot.area && (!checkRevision || (current.current.revision || 0) === (snapshot.revision || 0));
  const finish = (ticket: RequestTicket) => { if (request.current === ticket) { request.current = null; setBusy(null); } };
  const stop = (message = '已停止；已经保存的操作仍在。') => {
    request.current?.controller.abort(); request.current = null; setBusy(null); setNotice(message);
  };
  const local = async (change: (old: CourtyardSession) => CourtyardSession, message?: string) => {
    try { const result = await commit(change); if (message && mounted.current) setNotice(message); return result; }
    catch (e) { setError(e instanceof Error ? e.message : '没有保存成功，请重试'); return undefined; }
  };
  const editFlag = (id: string, field: string, enabled: boolean) => {
    const key = `${id}:${field}`, count = Math.max(0, (editingCounts.current.get(key) || 0) + (enabled ? 1 : -1));
    editingCounts.current.set(key, count); if (count) editingFields.current.add(key); else editingFields.current.delete(key);
  };
  const enter = (value: CourtyardSession, replay = false) => {
    stop(''); store.open(value, replay); setPrivateTo(''); setSpeaker(''); setDraft(''); setDescription(value.sceneDescription || '');
    setPlaybackId(''); setSparkIndex(-1); setEffect(undefined); editingFields.current.clear(); editingCounts.current.clear();
    requestAnimationFrame(() => { main.current?.scrollTo?.({ top: 0 }); document.getElementById('courtyard-area-title')?.focus({ preventScroll: true }); });
  };
  const leave = () => { stop(''); store.leave(); setDraft(''); setPrivateTo(''); setSpeaker(''); editingFields.current.clear(); editingCounts.current.clear(); };
  const create = async () => {
    if (createLock.current) return; createLock.current = true; setCreating(true); setError('');
    try { const next = newCourtyardSession(selection); await writeCourtyardSession(next); enter(next); }
    catch (e) { setError(e instanceof Error ? e.message : '活动未创建，请重试'); }
    finally { createLock.current = false; setCreating(false); }
  };
  const go = async (area: Area) => {
    stop(''); setPrivateTo(''); setSpeaker(''); setPlaybackId(''); setEffect(undefined); editingFields.current.clear(); editingCounts.current.clear();
    if (readOnly) store.viewArea(area);
    else if (!await local(s => ({ ...s, area }))) return;
    main.current?.scrollTo?.({ top: 0 });
    requestAnimationFrame(() => document.getElementById('courtyard-area-title')?.focus({ preventScroll: true }));
  };
  const plan = async () => {
    if (!session || readOnly) return;
    const ticket = begin('让大家忙起来…', 'plan'); if (!ticket) return;
    try {
      const snapshot = await commit(s => ({ ...s, sceneDescription: description.trim().slice(0, 800) }));
      if (!active(ticket, snapshot)) return;
      const result = await planCourtyardPeople(snapshot, characters, apiConfig, ticket.controller.signal);
      if (!active(ticket, snapshot)) return;
      const applied = await commit(s => applyPeoplePlan(s, snapshot, result, ticket.id, editingFields.current), () => active(ticket, snapshot));
      const changed = applied.peopleUndo?.changes.length || 0;
      setNotice(changed ? '大家的位置和活动已填入；生成期间的手动修改已保留。' : '没有覆盖你的新修改；当前安排已保留。');
    } catch (e) { if (!ticket.controller.signal.aborted && request.current === ticket) setError(e instanceof Error ? e.message : '安排失败，原状态已保留'); }
    finally { finish(ticket); }
  };
  const act = async (kind: CourtyardAction['kind'], text: string, actorId?: string, retry?: CourtyardAction) => {
    const old = current.current;
    if (!old || readOnly || !text.trim()) return;
    const inRoom = old.participants.filter(id => old.people[id]?.area === old.area && characters.some(c => c.id === id));
    const target = retry?.actorId || actorId || (inRoom.includes(privateTo) ? privateTo : inRoom.includes(speaker) ? speaker : inRoom[0]);
    if (!target || !old.participants.includes(target) || (kind !== 'invite' && !inRoom.includes(target))) { setError('这里暂时没有这位角色，可以先邀请他过来或换个地方。'); return; }
    const actor = characters.find(c => c.id === target); if (!actor) { setError('这位角色已移除'); return; }
    const ticket = begin('等角色回应…', 'action'); if (!ticket) return;
    const action: CourtyardAction = retry ? { ...retry, status: 'pending' } : { id: ticket.id, kind, actorId: target, area: old.area, text: text.trim().slice(0, 2000),
      ...(kind !== 'invite' && privateTo === target && inRoom.includes(privateTo) ? { privateTo } : {}), status: 'pending' };
    try {
      const snapshot = await commit(s => startCourtyardAction(s, action));
      if (snapshot.actions?.find(a => a.id === action.id)?.status === 'done') return;
      if (!active(ticket, snapshot)) return;
      const reply = await requestCourtyardAction(snapshot, action, actor, userProfile, apiConfig, ticket.controller.signal, names);
      if (!active(ticket, snapshot, true)) { if (request.current === ticket) setNotice('现场已有新修改，旧回复未应用；可重新邀请。'); return; }
      const next = await commit(s => applyCourtyardReply(s, action, reply), () => active(ticket, snapshot, true));
      if (kind === 'dumpling') setPlaybackId(`${action.id}:dumpling`);
      if (kind === 'spark') { setSparkIndex(-1); setSparkRun(v => v + 1); }
      if (kind === 'invite') setNotice(reply.accepted ? `${name(target)}已经到厨房了。` : `${name(target)}这会儿还没过来，位置已保留。`);
      if (kind === 'couplet' && next.draftCouplet) setNotice('春联已写好，看看再贴。');
      if (kind === 'talk' && !retry) setDraft('');
    } catch (e) {
      if (!ticket.controller.signal.aborted && request.current === ticket) {
        setError(e instanceof Error ? e.message : '角色回应未完成，原操作已保留');
        if (current.current?.id === old.id && current.current.area === old.area) {
          try { await commit(s => ({ ...s, actions: (s.actions || []).map(a => a.id === action.id && a.status !== 'done' ? { ...a, status: 'failed' } : a) })); } catch { /* The original pending action is already durable. */ }
        }
      }
    } finally { finish(ticket); }
  };
  const inviteAll = async (retry?: CourtyardAction) => {
    const old = current.current; if (!old || readOnly) return;
    const guests = old.participants.filter(id => old.people[id]?.area !== '厨房');
    if (!guests.length) { setNotice('大家已经在厨房了。'); return; }
    const ticket = begin('招呼大家来包…', 'action'); if (!ticket) return;
    const action: CourtyardAction = retry ? { ...retry, status: 'pending' } : { id: ticket.id, kind: 'invite', group: true, actorId: guests[0], area: old.area, text: '招呼大家到厨房一起包饺子', status: 'pending' };
    try {
      const snapshot = await commit(s => startCourtyardAction(s, action));
      if (snapshot.actions?.find(a => a.id === action.id)?.status === 'done') return;
      if (!active(ticket, snapshot)) return;
      const replies = await requestCourtyardInvitations(snapshot, characters, apiConfig, ticket.controller.signal);
      if (!active(ticket, snapshot, true)) { setNotice('现场已改变，本次邀请结果未应用。'); return; }
      await commit(s => {
        let next = s;
        for (const reply of replies) {
          if (reply.accepted) next = editCourtyardPerson(next, reply.charId, { area: '厨房', activity: reply.activity });
          next = appendCourtyardEvent(next, { id: `${action.id}:${reply.charId}`, area: s.area, actorId: reply.charId, text: reply.reply,
            witnesses: s.participants.filter(id => s.people[id]?.area === s.area || id === reply.charId) });
        }
        return { ...next, actions: next.actions?.map(a => a.id === action.id ? { ...a, status: 'done' } : a) };
      }, () => active(ticket, snapshot, true));
      setNotice('接受邀请的人已经到厨房，其他人保留原来的位置。');
    } catch (e) { if (!ticket.controller.signal.aborted && request.current === ticket) setError(e instanceof Error ? e.message : '邀请未完成，大家的位置已保留'); }
    finally { finish(ticket); }
  };
  const pasteCouplet = (pair: Couplet) => local(s => {
    if (s.coupletPair && JSON.stringify(s.coupletPair) === JSON.stringify(pair)) return s;
    return appendCourtyardEvent({ ...s, coupletPair: pair, couplet: `${pair.upper}；${pair.lower}；${pair.heading}`, draftCouplet: undefined },
      { area: '门口', text: `贴上春联：${pair.upper} / ${pair.lower}，横批「${pair.heading}」。` });
  }, '春联贴好了。');
  const addSpark = async (shape: SparkShape, points?: Point[], id: string = crypto.randomUUID()) => {
    await commit(s => s.events.some(e => e.id === id) ? s : appendCourtyardEvent({ ...s, sparks: [...s.sparks, { shape, points, author: 'user' }] },
      { id, area: '院子', text: '你用呲花留下了一道光迹。' }));
    setSparkIndex(-1); setSparkRun(v => v + 1);
  };
  const yardEffect = async (kind: 'fireworks' | 'crackers') => {
    if (await local(s => appendCourtyardEvent(s, { area: '院子', text: kind === 'fireworks' ? '一起抬头看了一阵屏幕礼花。' : '院子里闪起一串屏幕鞭炮的红光。' }))) {
      setEffect({ id: Date.now(), kind }); main.current?.scrollTo?.({ top: 0 });
    }
  };
  const avatar = (id: string) => { const c = characters.find(char => char.id === id); return isImageValue(c?.avatar) ?
    <TokenImg value={c!.avatar} alt="" className="cy-avatar w-9 h-9 object-cover shrink-0" style={{ width: 36, height: 36, flexShrink: 0, objectFit: 'cover' }}/> : <span className="cy-avatar" aria-hidden="true">{c?.avatar || name(id).slice(0, 1)}</span>; };
  const pairEditor = (pair: Couplet, preview = false) => <div className="cy-couplet-reading">{(['upper', 'lower', 'heading'] as const).map((field, i) => <div key={field}><small>{['上联', '下联', '横批'][i]}</small><InlineEdit label={`${preview ? '待贴' : '门上'}${['上联', '下联', '横批'][i]}`} value={pair[field]} maxLength={24} readOnly={readOnly}
    onSave={text => commit(s => preview && s.draftCouplet ? { ...s, draftCouplet: { ...s.draftCouplet, pair: { ...s.draftCouplet.pair, [field]: text } } } :
      { ...s, coupletPair: { ...(s.coupletPair || pair), [field]: text }, couplet: Object.values({ ...(s.coupletPair || pair), [field]: text }).join('；') })}/></div>)}</div>;
  const records = session ? courtyardDumplings(session) : [];
  const visibleRecords = records.filter(record => session?.area === '堂屋' ? record.served : !record.served);
  const playback = records.find(record => record.id === playbackId);
  const recent = session ? visibleCourtyardEvents(session.events, session.area, privateTo).slice(-3) : [];
  const lastTalk = session?.actions?.filter(a => a.status === 'done' && a.kind === 'talk' && a.area === session.area && !a.privateTo).at(-1);
  const retryAction = session?.actions?.filter(a => a.status !== 'done' && a.area === session.area).at(-1);

  return <div className="courtyard-root h-full min-h-0 flex flex-col overflow-hidden">
    <header className="cy-header"><button onClick={() => session ? leave() : onClose()} aria-label={session ? '回到活动记录' : '返回特别时光'}>‹</button><strong>大家一起包饺砸</strong>{readOnly && <span>重温</span>}</header>
    {store.error && <div className="cy-feedback cy-error" role="alert">{store.error}<button aria-label="关闭错误提示" onClick={() => setError('')}>×</button></div>}
    {notice && <div className="cy-feedback" role="status">{notice}</div>}
    {busy && <div className="cy-feedback cy-loading" role="status">{busy.label}<button onClick={() => stop()}>停止</button></div>}
    {!session ? <main className="cy-lobby flex-1 min-h-0 overflow-y-auto">
      <section className="cy-welcome"><span aria-hidden="true">🥟</span><h2>人齐了，就开过年。</h2><p>邀请 1–6 位角色，到你家的大院过一个除夕。</p>
        <div className="cy-guests grid grid-cols-3 gap-2">{characters.map(c => <button key={c.id} aria-label={c.name} aria-pressed={selection.includes(c.id)} disabled={creating || (!selection.includes(c.id) && selection.length === 6)}
          onClick={() => setSelection(ids => ids.includes(c.id) ? ids.filter(id => id !== c.id) : ids.length < 6 ? [...ids, c.id] : ids)}>{avatar(c.id)}<span>{c.name}</span></button>)}</div>
        <button className="cy-primary" disabled={!selection.length || creating} onClick={() => void create()}>{creating ? '开门迎客…' : '开一场'}</button>
      </section>
      {sessions.map(s => <section key={s.id} className="cy-saved"><strong>{s.participants.map(name).join('、')}</strong><p>{STAGES[s.stage]} · {new Date(s.updatedAt).toLocaleString()}</p><div className="cy-actions"><button onClick={() => enter(s)}>继续</button><button onClick={() => enter(s, true)}>重温</button><button onClick={() => { setSelection(s.participants.filter(id => characters.some(c => c.id === id))); setNotice('已选上次的来宾，点「开一场」另起一场。'); }}>再开一场</button><button onClick={() => setDeleteId(s.id)}>删除</button></div>
        {deleteId === s.id && <div className="cy-confirm">删除这场独立活动记录？<button onClick={() => setDeleteId('')}>保留</button><button onClick={async () => { try { await deleteCourtyardSession(s.id); setDeleteId(''); await store.refresh(); } catch { setError('活动没有删除成功'); } }}>确认删除</button></div>}
      </section>)}
    </main> : <main ref={main} className="cy-main flex-1 min-h-0 overflow-y-auto">
      <CourtyardScene session={session} onGo={area => void go(area)} effect={effect}/>
      <section className="cy-present" aria-label="当前在场的人">
        {present.length ? present.map(id => <div key={id} className="cy-present-person">{avatar(id)}<div><strong>{name(id)}</strong><InlineEdit label={`编辑${name(id)}的活动`} value={session.people[id]?.activity || '刚到大院'} readOnly={readOnly}
          onEditingChange={enabled => editFlag(id, 'activity', enabled)} onSave={activity => commit(s => editCourtyardPerson(s, id, { activity }))}/></div></div>) : <p>这里暂时安静，大家在别处忙着。</p>}
      </section>
      <section className="cy-recent" aria-label="眼前的互动" aria-live="polite">{recent.map((event, i) => <div key={event.id || i} className={event.actorId ? 'cy-line cy-role-line' : 'cy-line'}>
        {event.actorId && <strong>{name(event.actorId)}</strong>}<p>{event.text}</p>{event.privateTo && <small>与你私聊</small>}</div>)}</section>
      <div className="cy-stage"><span>{STAGES[session.stage]}</span>{!readOnly && session.stage < STAGES.length - 1 && <button onClick={() => void local(s => ({ ...s, stage: Math.min(4, s.stage + 1) }), '氛围跟着你往前走，仍可以随时串门。')}>{stageActions[session.stage]} →</button>}
        <details><summary>调整时段</summary><div className="cy-actions">{STAGES.map((stage, i) => <button key={stage} disabled={readOnly} aria-pressed={session.stage === i} onClick={() => void local(s => ({ ...s, stage: i }))}>{stage}</button>)}</div></details>
      </div>
      {session.area === '门口' && <section className="cy-place-actions" aria-label="门口的事">
        <div className="cy-actions">{!readOnly && <><button onClick={() => void local(s => s.lantern ? s : appendCourtyardEvent({ ...s, lantern: true }, { area: '门口', text: '挂好了红灯笼。' }), '灯笼已经挂好了。')}>{session.lantern ? '灯笼已挂好' : '挂红灯笼'}</button>
          <button onClick={() => void pasteCouplet(PRESET_COUPLET)}>{session.couplet || session.coupletPair ? '换一副预设春联' : '贴春联'}</button>
          <button onClick={() => void local(s => s.blessing ? s : appendCourtyardEvent({ ...s, blessing: true }, { area: '门口', text: '门上贴好了福字。' }), '福字贴好了。')}>{session.blessing ? '福字已贴好' : '贴福字'}</button>
          <button disabled={!!busy || !present.length} data-manual-relay-action="generate" onClick={() => void act('couplet', '请你写一副春联，也说说想写什么。')}>请角色写一副</button></>}</div>
        {session.coupletPair ? <details><summary>读读门上的春联</summary>{pairEditor(session.coupletPair)}</details> : session.couplet && <div className="cy-legacy-couplet"><small>旧存档的春联</small><InlineEdit label="编辑旧春联" value={session.couplet} maxLength={200} readOnly={readOnly} onSave={couplet => commit(s => ({ ...s, couplet }))}/></div>}
        {session.draftCouplet && <section className="cy-couplet-preview"><h3>{name(session.draftCouplet.authorId)}写好了</h3>{pairEditor(session.draftCouplet.pair, true)}{!readOnly && <button className="cy-primary" onClick={() => void pasteCouplet(session.draftCouplet!.pair)}>就贴这副</button>}</section>}
      </section>}
      {session.area === '厨房' && <section className="cy-place-actions" aria-label="厨房的事">
        {!readOnly && <><section className="cy-invitation"><h3>{present.length ? '在案板边搭把手' : '喊个人来帮忙'}</h3><div className="cy-actions">{(present.length ? present : session.participants).map(id => <button key={id} disabled={!!busy} data-manual-relay-action="generate"
          onClick={() => void act(present.includes(id) ? 'dumpling' : 'invite', present.includes(id) ? `和${name(id)}一起包一个饺子，请示范给我看。` : `喊${name(id)}来厨房帮忙包饺子。`, id)}>{present.includes(id) ? `和${name(id)}一起包` : `喊${name(id)}来帮忙`}</button>)}
          {session.participants.some(id => session.people[id]?.area !== '厨房') && <button disabled={!!busy} data-manual-relay-action="generate" onClick={() => void inviteAll()}>招呼大家来包</button>}</div>
          {present.length > 0 && <div className="cy-actions">{present.map(id => <button key={id} disabled={!!busy} data-manual-relay-action="generate" onClick={() => void act('dumpling', `请${name(id)}示范包一个饺子，并说说这一步。`, id)}>请{name(id)}示范</button>)}</div>}
        </section><DumplingWorkbench onFinish={(shape, filling, id) => commit(s => {
          const next = addCourtyardDumpling(s, { id, authorId: 'user', shape, filling, served: false });
          return next === s ? s : appendCourtyardEvent(next, { id: `${id}:made`, area: '厨房', text: `你包了一个${shape}、${filling}馅的饺子。` });
        })}/></>}
        <div className="cy-actions">{!readOnly && <><button disabled={!records.some(record => !record.served)} onClick={() => void local(serveCourtyardDumplings, '新包好的饺子已端到堂屋。')}>把这盘端到堂屋</button>
          <button onClick={() => void local(s => s.food.includes('炖菜') ? s : appendCourtyardEvent({ ...s, food: [...s.food, '炖菜'] }, { area: '厨房', text: '备好了一锅热炖菜。' }), '炖菜已经备好。')}>备一道炖菜</button></>}</div>
      </section>}
      {playback && (session.area === '厨房' || session.area === '堂屋') && <DumplingPlayback record={playback} name={name(playback.authorId)}/>}
      {(session.area === '厨房' || session.area === '堂屋') && visibleRecords.length > 0 && <section className="cy-tray" aria-label="本场的饺子"><h3>{session.area === '堂屋' ? '这盘端上了桌' : '案板旁的盘子'} · {visibleRecords.length} 个</h3>
        <div className="cy-dumpling-list">{visibleRecords.map(record => <div key={record.id} className="cy-dumpling-item"><svg viewBox="0 0 300 160" aria-hidden="true"><DumplingFigure shape={record.shape} filling={record.filling}/></svg><strong>{name(record.authorId)}</strong><small>{record.shape} · {record.filling}馅{record.served ? ' · 已上桌' : ''}</small>{record.authorId && record.authorId !== 'user' && <button onClick={() => setPlaybackId(record.id)}>重看包法</button>}</div>)}</div>
      </section>}
      {session.area === '堂屋' && <section className="cy-place-actions" aria-label="堂屋的事"><p>桌上有{session.food.join('、') || '瓜子和橘子'}。</p>{!readOnly && <div className="cy-actions"><button onClick={() => void local(s => appendCourtyardEvent({ ...s, stage: 2 }, { area: '堂屋', text: '你招呼大家开饭了。' }))}>招呼开饭</button>
        <button onClick={() => void local(s => s.food.includes('零食') ? s : appendCourtyardEvent({ ...s, food: [...s.food, '零食'] }, { area: '堂屋', text: '桌上摆好了瓜子和橘子。' }))}>摆点零食</button>
        <button disabled={!!busy || !present.length} data-manual-relay-action="generate" onClick={() => void act('tv', '电视里正在演一个虚构的晚会小品，你觉得好看吗？')}>听听大家怎么评晚会</button></div>}</section>}
      {session.area === '院子' && <section className="cy-place-actions" aria-label="院子里的事">{!readOnly && <div className="cy-actions"><button onClick={() => void yardEffect('fireworks')}>看一阵礼花</button><button onClick={() => void yardEffect('crackers')}>放一串屏幕鞭炮</button></div>}
        <p className="cy-quiet">屏幕烟花 · 静音</p>{!readOnly && <SparkCanvas onSave={addSpark}/>}
        {session.sparks.length > 0 && <section className="cy-spark-gallery"><div key={`${sparkRun}:${sparkIndex}:${session.sparks.length}`}><SparkView spark={session.sparks[sparkIndex >= 0 && sparkIndex < session.sparks.length ? sparkIndex : session.sparks.length - 1]}/></div>
          <div className="cy-actions"><button onClick={() => setSparkRun(v => v + 1)}>重播光迹</button><select aria-label="选择已画的呲花" value={sparkIndex < 0 ? session.sparks.length - 1 : sparkIndex} onChange={e => setSparkIndex(Number(e.target.value))}>{session.sparks.map((spark, i) => <option key={i} value={i}>{spark.author === '你' ? '你' : name(spark.author)} · 第 {i + 1} 笔</option>)}</select></div></section>}
        {!readOnly && <div className="cy-actions">{present.map(id => <button key={id} disabled={!!busy} data-manual-relay-action="generate" onClick={() => void act('spark', `请${name(id)}拿呲花画个图案。`, id)}>请{name(id)}画</button>)}</div>}
      </section>}
      {!readOnly && <section className="cy-conversation" aria-label="说句话或做点什么"><div className="cy-conversation-target"><select aria-label="选择公开或私聊" value={privateTo} disabled={!!busy} onChange={e => { stop(''); setPrivateTo(e.target.value); }}><option value="">在场一起聊</option>{present.map(id => <option key={id} value={id}>与{name(id)}私聊</option>)}</select>
        {!privateTo && <select aria-label="选择回应的角色" value={speaker} disabled={!!busy} onChange={e => setSpeaker(e.target.value)}><option value="">谁来接一句</option>{present.map(id => <option key={id} value={id}>{name(id)}</option>)}</select>}</div>
        <textarea aria-label="自己说或自己做" value={draft} maxLength={2000} onChange={e => setDraft(e.target.value)} placeholder={present.length ? '想说的话，或想做的事…' : '这里暂时没人，可以先去找大家。'}/>
        <button className="cy-primary" disabled={!!busy || !draft.trim() || !present.length} data-manual-relay-action="generate" onClick={() => void act('talk', draft)}>{busy ? '回应中…' : privateTo ? '轻声说' : '说给大家听'}</button>
        {!privateTo && lastTalk && <div className="cy-actions">{present.filter(id => id !== lastTalk.actorId && session.events.some(event => event.id?.startsWith(`${lastTalk.id}:reply:`) && (!event.witnesses || event.witnesses.includes(id)))).slice(0, 1).map(id => <button key={id} disabled={!!busy} data-manual-relay-action="generate" onClick={() => void act('talk', `接着${name(lastTalk.actorId)}刚才在这里公开说的话，回应一句。`, id)}>请{name(id)}接一句</button>)}</div>}
        {!busy && retryAction && <div className="cy-pending"><span>上次互动尚未完成，已保留你的操作。</span><button data-manual-relay-action="generate" onClick={() => void (retryAction.group ? inviteAll(retryAction) : act(retryAction.kind, retryAction.text, retryAction.actorId, retryAction))}>重试这次互动</button></div>}
      </section>}
      <details className="cy-crew"><summary>大家在做什么 · {session.participants.length} 人</summary>
        <div className="cy-crew-content">{session.participants.map(id => <div className="cy-person" key={id}>{avatar(id)}<div className="cy-person-content"><strong>{name(id)}</strong><InlineEdit label={`总览中编辑${name(id)}的活动`} value={session.people[id]?.activity || '刚到大院'} readOnly={readOnly}
          onEditingChange={enabled => editFlag(id, 'activity', enabled)} onSave={activity => commit(s => editCourtyardPerson(s, id, { activity }))}/></div>
          <InlineArea name={name(id)} value={session.people[id]?.area || '门口'} readOnly={readOnly} onEditingChange={enabled => editFlag(id, 'area', enabled)} onSave={area => commit(s => editCourtyardPerson(s, id, { area }))}/></div>)}
          {!readOnly && <section className="cy-planner"><label htmlFor="courtyard-description">这一幕怎么过</label><textarea id="courtyard-description" value={description} maxLength={800} onChange={e => { setDescription(e.target.value); if (request.current?.kind === 'plan') stop('场景描述已修改，旧安排不会应用，请重新填入。'); }} placeholder="例如：两人在厨房，其他人在堂屋聊天。也可以留空。"/>
            <div className="cy-actions"><button className="cy-primary" disabled={!!busy} data-manual-relay-action="generate" onClick={() => void plan()}>AI 一键填入</button>{session.peopleUndo?.changes.length ? <button onClick={() => void local(undoPeoplePlan, '本次填入已撤销，之后的手动修改仍保留。')}>撤销本次填入</button> : null}</div></section>}
        </div>
      </details>
      <details className="cy-all-events"><summary>回看这场除夕 · {session.events.length} 条</summary>{session.events.map((event, i) => <div key={event.id || i} className="cy-log-line"><small>{event.area}{event.privateTo ? ` · 与${name(event.privateTo)}私聊` : ''}</small><p>{event.actorId && `${name(event.actorId)}：`}{event.text}</p></div>)}</details>
    </main>}
  </div>;
}
