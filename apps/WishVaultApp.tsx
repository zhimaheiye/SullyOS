import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowsClockwise, CalendarDots, Dresser, ChatCircle, DiceFive, GearSix, LockSimple, Plus, Sparkle, UserCircle, UserFocus } from '@phosphor-icons/react';
import { AppID } from '../types';
import { useOS } from '../context/OSContext';
import { useConfirmDialog } from '../hooks/useConfirmDialog';
import { useLocalBackHandler } from '../hooks/useLocalBackHandler';
import { generateWishOrnament, synthesizeWishLine, wishVoiceAvailable } from '../utils/wishVaultGeneration';
import { addWishLogNote, categoriesOf, createWishGoal, readWishMedia, readWishVault, redeemWish, saveWish, saveWishLine, saveWishRecords } from '../utils/wishVaultStore';
import { countOutcomes, dayNumber, devices, durations, goalEnded, localWishZone, materials, outcomes, scenes, shiftWishDate, wishDate, wishLocked,
  type CabinetStyle, type CharWish, type Goal, type LapseLesson, type Log, type SavedLine, type Turn, type Wish, type WishDetails, type WishVaultRecord } from '../utils/wishVaultTypes';
import { playVoiceAudio, primeVoiceAudio, stopVoiceAudio, voicePlaybackErrorMessage } from '../utils/voicePlayback';
import { CategoryEditor, GoalEditor, MemoryEditor, OutcomeEditor, WishEditor } from './wishVault/Editors';
import { CharacterWishes } from './wishVault/CharacterWishes';
import { categoryOptions, emptyWish, VaultDialog, VaultFeedback, VaultSelect } from './wishVault/Fields';
import { Footprints } from './wishVault/Footprints';
import { Negotiation } from './wishVault/Negotiation';
import { FireflyJar, WishArt } from './wishVault/Visuals';
import './wishVault/wishVault.css';

type Panel = { kind: 'negotiation'; log: Log } | { kind: 'wish'; wish: Wish } | { kind: 'draw'; wish: Wish }
  | { kind: 'note'; log: Log } | { kind: 'memory'; item: SavedLine | LapseLesson } | { kind: 'goal' } | { kind: 'categories' };
const tabs = {
  today: { title: '今天', icon: Sparkle }, cabinet: { title: '柜子', icon: Dresser },
  characterWishes: { title: '角色愿望', icon: UserFocus }, footprints: { title: '足迹', icon: CalendarDots },
};
type Tab = keyof typeof tabs;
const pick = <T,>(items: T[]): T | undefined => items[Math.floor(Math.random() * items.length)];
const newest = <T extends { createdAt: number },>(a: T, b: T) => b.createdAt - a.createdAt;

export default function WishVaultApp() {
  const { characters, userProfile, apiConfig, closeApp, openApp, addToast } = useOS();
  const [charId, setCharId] = useState(() => pick(characters)?.id);
  const character = characters.find(item => item.id === charId);
  useEffect(() => {
    if (!character && characters.length) setCharId(pick(characters)?.id);
  }, [characters, character]);
  const [tab, setTab] = useState<Tab>('today');
  const [wishCharId, setWishCharId] = useState('');
  const [panel, setPanel] = useState<Panel>();
  const [records, setRecords] = useState<WishVaultRecord[]>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ message: '', error: false });
  const [now, setNow] = useState(Date.now);
  const [filter, setFilter] = useState<Partial<WishDetails>>({});
  const [playing, setPlaying] = useState(false);
  const operation = useRef<AbortController>();
  const audio = useRef<HTMLAudioElement>(null);
  const audioUrl = useRef<string>();
  const clip = useRef<{ id: string; blob: Blob }>();
  const main = useRef<HTMLElement>(null);
  const refreshId = useRef(0);
  const mounted = useRef(false);
  const { requestConfirm, confirmDialog } = useConfirmDialog({ portal: true, zIndex: 10000 });

  const refresh = async () => {
    const id = ++refreshId.current;
    const data = await readWishVault();
    if (mounted.current && id === refreshId.current) { setRecords(data); setLoadFailed(false); }
  };
  const reload = () => { void refresh().catch(() => { if (mounted.current) setLoadFailed(true); }); };
  const stop = () => {
    const player = audio.current;
    if (player) { stopVoiceAudio(player); player.removeAttribute('src'); player.load(); }
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = undefined;
    setPlaying(false);
  };
  useEffect(() => {
    mounted.current = true;
    reload();
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      mounted.current = false;
      operation.current?.abort();
      if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  useEffect(() => { main.current?.scrollTo({ top: 0 }); }, [tab]);
  useLocalBackHandler(() => { setTab('today'); return true; }, 30, tab !== 'today');

  const run = async <T,>(task: (signal: AbortSignal) => Promise<T>, inDialog = !!panel) => {
    if (operation.current) return undefined;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setFeedback({ message: '', error: false });
    try { return await task(controller.signal); }
    catch (error) {
      if (!controller.signal.aborted && mounted.current) {
        const message = error instanceof Error ? error.message : '操作暂时未完成';
        if (inDialog) setFeedback({ message, error: true });
        else addToast(message, 'error');

      }
      return undefined;
    } finally {
      if (mounted.current) await refresh().catch(() => { if (mounted.current) addToast('暂时读不到最新记录，请重新打开', 'error'); });
      operation.current = undefined;
      if (mounted.current) setBusy(false);
    }
  };
  const dismiss = () => { operation.current?.abort(); stop(); setFeedback({ message: '', error: false }); setPanel(undefined); };
  const rows = records || [];
  const goals = rows.filter((row): row is Goal => row.kind === 'goal').sort(newest);
  const current = goals.find(item => !goalEnded(item, now));
  const latest = current || goals[0];
  const goalDate = current && wishDate(now, current.timeZone);
  const sprinting = !!(current && goalDate && goalDate >= current.start);
  const localToday = wishDate(now, localWishZone());
  const displayDay = sprinting && goalDate ? goalDate : localToday;
  const wishes = rows.filter((row): row is Wish => row.kind === 'wish').sort(newest);
  const charWishes = rows.filter((row): row is CharWish => row.kind === 'char_wish').sort(newest);
  const categories = categoriesOf(rows);
  const style = rows.find((row): row is CabinetStyle => row.kind === 'style' && row.id === 'cabinet');
  const logs = rows.filter((row): row is Log => row.kind === 'log').sort(newest);
  const lessons = rows.filter((row): row is LapseLesson => row.kind === 'lesson').sort(newest);
  const lines = rows.filter((row): row is SavedLine => row.kind === 'saved_line').sort(newest);
  const todayCounts = countOutcomes(logs.filter(log => log.date === displayDay));
  const drafts = logs.filter(log => !log.outcome);
  const eligible = (wish: Wish, availableGoals: Goal[], at: number) => wish.status === 'vaulted' && !wishLocked(wish, availableGoals, at) &&
    (!filter.scene || wish.scene === filter.scene || wish.scene === 'anywhere') && (!filter.device || wish.device === filter.device) &&
    (!filter.duration || wish.duration === filter.duration) && (!filter.categoryId || wish.categoryId === filter.categoryId);
  const matches = wishes.filter(wish => eligible(wish, goals, now));

  const newLog = () => setPanel({ kind: 'negotiation', log: { id: crypto.randomUUID(), version: 0, kind: 'log', createdAt: now,
    timeZone: localWishZone(), date: displayDay, thought: '', goalId: sprinting ? current?.id : undefined,
    charId: character?.id, charName: character?.name, turns: [] } });
  const newWish = (categoryId: string) => setPanel({ kind: 'wish', wish: { ...emptyWish(categoryId), kind: 'wish', id: crypto.randomUUID(), version: 0, status: 'vaulted', createdAt: Date.now() } });
  const openWish = (wish: Wish) => setPanel({ kind: 'wish', wish });
  const play = async (blob: Blob) => {
    if (!audio.current || !mounted.current) return;
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    const url = URL.createObjectURL(blob);
    audioUrl.current = url;
    await playVoiceAudio(audio.current, url, { onPlaying: () => setPlaying(true), onStopped: () => setPlaying(false),
      onError: error => {
        const message = voicePlaybackErrorMessage(error, '朗读／重播原声');
        if (panel) setFeedback({ message, error: true });
        else addToast(message, 'error');
      } });
  };
  const playLine = (line: SavedLine) => {
    if (!audio.current || operation.current || !line.enabled) return;
    stop();
    primeVoiceAudio(audio.current);
    void run(async signal => {
      const blob = await readWishMedia(line);
      signal.throwIfAborted();
      if (!blob) throw new Error('声音原件缺失，可以用对应的媒体备份补回');
      await play(blob);
    });
  };
  const speak = (log: Log, turn: Turn, save: boolean) => {
    if (!audio.current || operation.current) return;
    if (!save) { stop(); primeVoiceAudio(audio.current); }
    void run(async signal => {
      const line = lines.find(item => item.turnId === turn.id);
      const char = characters.find(item => item.id === log.charId);
      let blob = line ? await readWishMedia(line) : undefined;
      if (blob && save) { setFeedback({ message: '原声已经收藏', error: false }); return; }
      blob ||= clip.current?.id === turn.id ? clip.current.blob : undefined;
      if (!blob) {
        if (!char || !wishVoiceAvailable(char, apiConfig)) throw new Error('请先为这位角色配置语音，或用媒体包补回原声');
        blob = await synthesizeWishLine(turn.text, char, apiConfig, signal);
      }
      signal.throwIfAborted();
      clip.current = { id: turn.id, blob };
      if (save) { await saveWishLine(log, turn, blob); setFeedback({ message: '已收藏原声', error: false }); }
      else await play(blob);
    });
  };
  const draw = () => void run(async () => {
    const currentRows = await readWishVault();
    const currentGoals = currentRows.filter((row): row is Goal => row.kind === 'goal');
    const at = Date.now();
    const wish = pick(currentRows.filter((row): row is Wish => row.kind === 'wish' && eligible(row, currentGoals, at)));
    if (!wish) throw new Error('当前没有可抽的愿望，柜子已刷新');
    setPanel({ kind: 'draw', wish });

  });
  const finishGoal = async (goal: Goal) => {
    if (!await requestConfirm({ title: '结束这段冲刺？', message: '已寄存的对应愿望会解锁，冲刺日历与足迹会继续保留。', confirmText: '结束冲刺', variant: 'info' })) return;
    await run(async () => { await saveWishRecords([{ ...goal, endedAt: Date.now() }]); });
  };
  const renderToday = () => <>
    <section className="wv-hero">
      <div className="wv-speaker">
        {character ? <>
          {character.avatar ? <img src={character.avatar} alt=""/> : <UserCircle size={52} weight="duotone"/>}
          <strong>{character.name}</strong>
          {characters.length > 1 && <button className="wv-link" onClick={() => setCharId(pick(characters.filter(item => item.id !== charId))?.id)}><ArrowsClockwise/>换一位</button>}
        </> : <><UserCircle size={44} weight="duotone"/><button className="wv-link" onClick={() => openApp(AppID.Character)}>去神经链接添加角色</button></>}
      </div>
      <div className="wv-jar-stage"><FireflyJar counts={todayCounts}/></div>
      <div className="wv-sprint">
        {latest ? <><h2>{goalEnded(latest, now) ? '这段冲刺已结束' : goalDate === latest.end ? '今天到期' : `距离 ${latest.title} 还有 ${dayNumber(latest.end) - dayNumber(goalDate!)} 天`}</h2>
          {current && !sprinting && <p>{current.start} 开始</p>}
          {latest.encouragement && <p>{latest.encouragement}</p>}
          {current ? <button className="wv-link" disabled={busy} onClick={() => void finishGoal(current)}>提前结束冲刺</button>
            : <button className="wv-link" onClick={() => setPanel({ kind: 'goal' })}>开启一段冲刺</button>}</>
          : <button className="wv-link" onClick={() => setPanel({ kind: 'goal' })}><Plus/>开启一段冲刺</button>}
      </div>
    </section>
    <div className="wv-actions wv-hero-actions">
      <button className="wv-primary" disabled={busy} onClick={newLog}><ChatCircle weight="duotone"/>{sprinting ? '我现在想玩手机 / 协商一下' : '协商一下'}</button>
      <button className="wv-button" onClick={() => setTab('cabinet')}><DiceFive weight="duotone"/>抽一个愿望奖励</button>
    </div>
    <section className="wv-card wv-week">
      <div className="wv-row"><h2>{todayCounts.resisted ? `今天守住了 ${todayCounts.resisted} 次` : '今天的萤火'}</h2>
        <button className="wv-link" onClick={() => setTab('footprints')}>看足迹</button></div>
      <p className="wv-muted">放空 {todayCounts.rested} 次 · 去玩了 {todayCounts.lapsed} 次</p>
      <div className="wv-week-grid">{Array.from({ length: 7 }, (_, index) => {
        const date = shiftWishDate(displayDay, index - 6);
        return <div className={date === displayDay ? 'wv-week-today' : ''} key={date}><FireflyJar size="sm" counts={countOutcomes(logs.filter(log => log.date === date))}/><small>{date === displayDay ? '今天' : date.slice(5).replace('-', '/')}</small></div>;
      })}</div>
    </section>
    {!!drafts.length && <section className="wv-section"><h2>待决定</h2>{drafts.map(log => <button key={log.id} className="wv-card wv-draft" onClick={() => setPanel({ kind: 'negotiation', log })}>
      <span>{log.thought}</span><small>继续协商</small></button>)}</section>}
    <section className="wv-section"><h2>最近入柜</h2>
      {wishes.length ? <div className="wv-recent">{wishes.slice(0, 3).map(wish => <button key={wish.id} className="wv-card wv-object" onClick={() => openWish(wish)}>
        <WishArt wish={wish} ornament={categories.find(item => item.id === wish.categoryId)?.ornament || 'other'}/><span>{wish.title}</span></button>)}</div>
        : <button className="wv-link" onClick={() => newWish('other')}><Plus/>放进第一件愿望</button>}
    </section>
  </>;
  const renderCabinet = () => <>
    <section className="wv-card wv-form wv-draw">
      <div className="wv-row"><h2>抽一个愿望</h2><span className="wv-count" aria-live="polite">有 {matches.length} 件可抽</span></div>
      <div className="wv-fields-grid">
        <VaultSelect label="场景" value={filter.scene || ''} any="不限" options={scenes} change={scene => setFilter({ ...filter, scene })}/>
        <VaultSelect label="设备" value={filter.device || ''} any="不限" options={devices} change={device => setFilter({ ...filter, device })}/>
        <VaultSelect label="可用时长" value={filter.duration || ''} any="不限" options={durations} change={duration => setFilter({ ...filter, duration })}/>
        <VaultSelect label="分类" value={filter.categoryId || ''} any="不限" options={categoryOptions(categories)} change={categoryId => setFilter({ ...filter, categoryId })}/>
      </div>
      <button className="wv-primary" disabled={!matches.length || busy} onClick={draw}><DiceFive size={21} weight="duotone"/>抽一件</button>
      {!matches.length && <p className="wv-muted">当前条件下没有可抽的愿望。可以改筛选，或往柜里添一件。</p>}
    </section>
    <section className="wv-section" aria-label="愿望陈列柜">
      <div className="wv-row wv-cabinet-header"><h2>愿望陈列柜</h2><div className="wv-actions">
        <select aria-label="柜体材质" value={style?.material || 'wood'} disabled={busy} onChange={event => {
          const material = event.target.value as CabinetStyle['material'];
          void run(async () => { await saveWishRecords([{ id: 'cabinet', kind: 'style', version: style?.version || 0, material }]); });
        }}>{Object.entries(materials).map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select>
        <button className="wv-icon" aria-label="编辑层板" onClick={() => setPanel({ kind: 'categories' })}><GearSix size={21}/></button>
      </div></div>
      <div className={`wv-cabinet wv-cabinet-${style?.material || 'wood'}`}>
        {categories.map(category => <section className="wv-shelf" key={category.id}>
          <h3>{category.name}</h3>
          <div className="wv-shelf-objects">
            {wishes.filter(wish => wish.categoryId === category.id && wish.status === 'vaulted').map(wish => <button type="button" className="wv-object" key={wish.id} onClick={() => openWish(wish)}>
              <WishArt wish={wish} ornament={category.ornament}/><span>{wish.title}</span>{wishLocked(wish, goals, now) && <small><LockSimple/>冲刺锁定</small>}
            </button>)}
            <button type="button" className="wv-object wv-shelf-add" onClick={() => newWish(category.id)}><WishArt ornament={category.ornament}/><span><Plus/>放进一件愿望</span></button>
          </div>
        </section>)}
      </div>
    </section>
    {wishes.some(wish => wish.status === 'redeemed') && <section className="wv-section"><h2>已兑现</h2>
      <div className="wv-recent">{wishes.filter(wish => wish.status === 'redeemed').map(wish => <button key={wish.id} className="wv-card wv-object" onClick={() => openWish(wish)}>
        <WishArt wish={wish} ornament={categories.find(item => item.id === wish.categoryId)?.ornament || 'other'}/><span>{wish.title}</span></button>)}</div>
    </section>}
  </>;

  return <VaultFeedback.Provider value={{ ...feedback, busy, stop: playing ? stop : undefined }}><div className="wish-vault" data-statusbar-tone="light">
    <header className="wv-header"><button className="wv-icon" aria-label="返回桌面" onClick={closeApp}><ArrowLeft size={22}/></button>
      <h1>愿望寄存处</h1>{playing ? <button className="wv-link" onClick={stop}>停止</button> : <span/>}</header>
    <main className="wv-scroll" ref={main}>
      <div className="wv-content">
        {!records ? <section className="wv-card" role="status">{loadFailed ? <><p>暂时读不到愿望寄存处。</p><button className="wv-link" onClick={reload}>重试</button></> : '正在打开柜子…'}</section>
          : tab === 'today' ? renderToday() : tab === 'cabinet' ? renderCabinet() : tab === 'characterWishes' ?
            <CharacterWishes wishes={charWishes} characters={characters} selectedId={wishCharId} select={setWishCharId}
              api={apiConfig} user={userProfile} busy={busy} run={run} cancel={dismiss} requestConfirm={requestConfirm}/>
            : <Footprints logs={logs} goals={goals} current={current} wishes={wishes}
            lessons={lessons} lines={lines} now={now} today={localToday} resume={log => setPanel({ kind: 'negotiation', log })}
            note={log => setPanel({ kind: 'note', log })} editLesson={item => setPanel({ kind: 'memory', item })}
            editLine={item => setPanel({ kind: 'memory', item })} play={playLine} busy={busy}/>}
      </div>
    </main>
    <nav className="wv-nav" aria-label="愿望寄存处页面">
      {(Object.keys(tabs) as Tab[]).map(key => { const { title, icon: Icon } = tabs[key]; return <button key={key} aria-current={key === tab ? 'page' : undefined}
        onClick={() => setTab(key)}><Icon size={22} weight={key === tab ? 'fill' : 'regular'}/>{title}</button>; })}
    </nav>
    <audio ref={audio} preload="none"/>
    {panel?.kind === 'negotiation' && <Negotiation key={panel.log.id} initial={panel.log} char={characters.find(item => item.id === panel.log.charId)}
      user={userProfile} api={apiConfig} goals={goals} categories={categories} lessons={lessons} lines={lines} busy={busy} run={run} close={dismiss}
      onSettled={dismiss} onVoice={speak}/>}
    {panel?.kind === 'goal' && <VaultDialog title="开启一段冲刺" close={dismiss}><GoalEditor busy={busy} save={goal => void run(async () => {
      await createWishGoal(goal); dismiss();
    })}/></VaultDialog>}
    {panel?.kind === 'categories' && <VaultDialog title="整理层板" close={dismiss}><CategoryEditor categories={categories} busy={busy}
      save={items => void run(async () => { await saveWishRecords(items); dismiss(); })}/></VaultDialog>}
    {panel?.kind === 'wish' && <VaultDialog title={panel.wish.version ? '愿望摆件' : '放进一件愿望'} close={dismiss}>
      <WishEditor key={panel.wish.id} initial={panel.wish} categories={categories} locked={wishLocked(panel.wish, goals, now)} busy={busy}
        generate={(wish, category) => run(async signal => { const svg = await generateWishOrnament(apiConfig, signal, wish, category); return svg; })}
        save={(wish, art) => void run(async () => { await saveWish(wish, art); dismiss(); })}/>
    </VaultDialog>}
    {panel?.kind === 'draw' && <VaultDialog title="抽中的愿望" close={dismiss}><div className="wv-form wv-drawn">
      <WishArt wish={panel.wish} ornament={categories.find(category => category.id === panel.wish.categoryId)?.ornament || 'other'}/>
      <h3>{panel.wish.title}</h3><p className="wv-muted">{scenes[panel.wish.scene]} · {devices[panel.wish.device]} · {durations[panel.wish.duration]}</p>
      <button className="wv-primary" disabled={busy} onClick={() => void run(async () => { await redeemWish(panel.wish.id); dismiss(); })}>今天就兑现</button>
      <button className="wv-button" disabled={busy} onClick={dismiss}>放回柜子</button>
    </div></VaultDialog>}
    {panel?.kind === 'note' && panel.log.outcome && <VaultDialog title={`补记 · ${outcomes[panel.log.outcome]}`} close={dismiss}>
      <OutcomeEditor log={panel.log} outcome={panel.log.outcome} categories={categories} busy={busy} save={details => void run(async () => { await addWishLogNote(panel.log, details); dismiss(); })}/>
    </VaultDialog>}
    {panel?.kind === 'memory' && <VaultDialog title={panel.item.kind === 'lesson' ? '编辑经验' : '编辑珍藏语音句'} close={dismiss}>
      <MemoryEditor item={panel.item} busy={busy} save={item => void run(async () => { await saveWishRecords([item]); dismiss(); })}/>
    </VaultDialog>}
    {confirmDialog}
  </div></VaultFeedback.Provider>;
}
