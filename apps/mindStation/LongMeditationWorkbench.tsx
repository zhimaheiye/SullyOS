import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Folder, Play, Plus, Waveform } from '@phosphor-icons/react';
import { useOS } from '../../context/OSContext';
import { useConfirmDialog } from '../../hooks/useConfirmDialog';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import { assembleStationMeditation, canSpeakInStation, checkMeditationSegment, estimatedStationSpeechMs, newStationId,
  normalizeStationExternalUrl, organizeImportedMeditation, parseStationSubtitles, stationGap, stationPartDuration,
  stationSegmentKey, stationVoiceSnapshot, synthesizeStationVoice } from '../../utils/mindStationGeneration';
import { clearStationDraftAudio, deleteStationCategory, openStationNarration, readStationDraftAudio, readStationPart, saveLongStationScript,
  saveStationAudio, saveStationCategory, saveStationPart } from '../../utils/mindStationStore';
import { MIND_STATION_AUDIO_PREFIX, STATION_UNCATEGORIZED, stationPartId, withoutStationPart,
  type MeditationCategory, type MeditationRecording, type MeditationScript, type MeditationSegment, type StationSession } from '../../utils/mindStationTypes';
import { formatBytes } from '../../utils/storageStats';
import { SegmentFields, StationDrawer, StationField, StationNarratorSelect, StationSectionTitle } from './StationParts';
import type { useStationPlayer } from './useStationPlayer';

const subtitleTime = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  const pad = (value: number) => String(value).padStart(2, '0');
  const clock = pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
  return (seconds >= 3600 ? pad(Math.floor(seconds / 3600)) + ':' : '') + clock + (ms % 1000 ? '.' + String(ms % 1000).padStart(3, '0') : '');
};

export function StationSourceLink({ url }: { url?: string }) {
  const { addToast } = useOS();
  const href = normalizeStationExternalUrl(url ?? '');
  if (!href) return null;
  return <div className="station-actions station-source-link">
    <a href={href} target="_blank" rel="noopener noreferrer">打开原视频</a>
    <button onClick={() => void Promise.resolve().then(() => navigator.clipboard.writeText(href)).then(
      () => addToast('链接已复制', 'success'), () => addToast('链接未能复制', 'error'),
    )}>复制链接</button>
  </div>;
}

export function StationCategorySelect({ label, categories, value, onChange }: {
  label: string; categories: MeditationCategory[]; value?: string; onChange: (id: string) => void;
}) {
  return <label className="station-field"><span>{label}</span>
    <select value={categories.some(row => row.id === value) ? value : STATION_UNCATEGORIZED} onChange={event => onChange(event.target.value)}>
      <option value={STATION_UNCATEGORIZED}>未分类</option>
      {categories.filter(row => row.id !== STATION_UNCATEGORIZED).map(row => <option value={row.id} key={row.id}>{row.name}</option>)}
    </select>
  </label>;
}

export function LongMeditationWorkbench({ scripts, categories, sessions, initialId, charId, player, refresh, onClose, visible }: {
  scripts: MeditationScript[]; categories: MeditationCategory[]; sessions: StationSession[]; initialId?: string;
  visible: boolean; charId?: string; player: ReturnType<typeof useStationPlayer>; refresh: () => Promise<void>; onClose: () => void;
}) {
  const { characters, apiConfig, userProfile, addToast } = useOS();
  const { requestConfirm, confirmDialog } = useConfirmDialog({ portal: true });
  const initial = scripts.find(row => row.id === initialId);
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [assets, setAssets] = useState<Map<string, number>>(new Map());
  const [title, setTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [raw, setRaw] = useState('');
  const [categoryId, setCategoryId] = useState(STATION_UNCATEGORIZED);
  const [filter, setFilter] = useState('');
  const [categoryEdit, setCategoryEdit] = useState<MeditationCategory>();
  const [activity, setActivity] = useState('');
  const [batching, setBatching] = useState(false);
  const [pauseRequested, setPauseRequested] = useState(false);
  const [range, setRange] = useState({ first: 0, last: 0 });
  const job = useRef<{ controller: AbortController; pause: boolean; batch: boolean }>();
  const mounted = useRef(false);
  const parsed = useMemo(() => parseStationSubtitles(raw), [raw]);
  const speaker = characters.find(row => row.id === (draft?.charId ?? charId));
  const voice = speaker && stationVoiceSnapshot(speaker, apiConfig);
  const voiced = !!speaker && canSpeakInStation(speaker, apiConfig);
  const dirty = draft !== saved;
  const ready = (script: MeditationScript, part: MeditationSegment) => {
    const id = stationPartId(script.id, part.id);
    return !!part.partSize && part.partAssetId === id && assets.get(id) === part.partSize &&
      !!part.voiceSnapshot && part.voiceSnapshot.contentKey === stationSegmentKey(part, voice ?? {
        provider: part.voiceSnapshot.provider, model: part.voiceSnapshot.model, voice: part.voiceSnapshot.voice, speed: part.voiceSnapshot.speed,
      });
  };
  const allParts = draft?.segments ?? [];
  const readyCount = draft ? allParts.filter(part => ready(draft, part)).length : 0;
  const selected = allParts.slice(range.first, range.last || allParts.length);
  const selectedReady = !!draft && selected.length > 0 && selected.every(part => ready(draft, part));
  const totalBytes = [...assets.values()].reduce((sum, size) => sum + size, 0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (job.current?.batch) job.current.pause = true;
      else job.current?.controller.abort();
    };
  }, []);
  useEffect(() => {
    setRange({ first: 0, last: 0 });
    setAssets(new Map());
    if (!saved) return;
    let active = true;
    void readStationDraftAudio(saved.id).then(next => { if (active) setAssets(next); }, () => {
      if (active) addToast('暂时读不到制作分段', 'error');
    });
    return () => { active = false; };
  }, [saved?.id]);

  const leave = async () => {
    if (job.current) return;
    if (dirty && !await requestConfirm({ title: '离开长稿？', message: '还有未保存的编辑。已完成的录音分段会保留。', confirmText: '离开' })) return;
    onClose();
  };
  useLocalBackHandler(() => { void leave(); return true; }, 45, visible);

  const run = (label: string, task: (current: NonNullable<typeof job.current>) => Promise<void>, batch = false) => {
    if (job.current) return;
    const current = { controller: new AbortController(), pause: false, batch };
    job.current = current;
    setActivity(label);
    setBatching(batch);
    setPauseRequested(false);
    void task(current).catch(error => {
      if (mounted.current && !current.controller.signal.aborted) addToast(error instanceof Error ? error.message : '这次没有完成', 'error');
    }).finally(() => {
      job.current = undefined;
      if (mounted.current) { setActivity(''); setBatching(false); setPauseRequested(false); }
    });
  };

  const open = async (script?: MeditationScript) => {
    if (job.current) return;
    if (dirty && !await requestConfirm({ title: '切换长稿？', message: '当前编辑还有修改未保存。', confirmText: '切换' })) return;
    setDraft(script); setSaved(script);
  };

  const update = (next: MeditationScript) => { if (!job.current) setDraft(next); };
  const persist = async (next: MeditationScript) => {
    setDraft(next); setSaved(next);
    setAssets(await readStationDraftAudio(next.id));
    await refresh();
  };

  const importSubtitles = () => {
    if (!speaker || !title.trim() || !parsed.lines.length) return;
    const url = normalizeStationExternalUrl(sourceUrl);
    if (sourceUrl.trim() && !url) { addToast('请填写无账号密码的 HTTP 或 HTTPS 绝对链接', 'error'); return; }
    run('正在整理字幕', async ({ controller }) => {
      const { signal } = controller;
      const next = await organizeImportedMeditation({ char: speaker, user: userProfile, api: apiConfig, signal }, {
        title: title.trim(), categoryId, sourceUrl: url, rawSubtitles: raw, sourceLines: parsed.lines,
      }, (done, total) => setActivity(`整理字幕 · ${done}/${total} 批`));
      const session: StationSession = { id: newStationId(), kind: 'meditation', scriptId: next.id, charId: speaker.id,
        charName: speaker.name, directionOrPrompt: '', outputSummary: next.title, createdAt: Date.now() };
      await persist(await saveLongStationScript(next, undefined, session, signal));
      setTitle(''); setRaw(''); setSourceUrl('');
    });
  };

  const saveEdits = () => {
    if (!draft || !saved) return;
    run('正在保存稿件', async () => {
      if (!draft.title.trim()) throw new Error('请填写长稿标题');
      const url = normalizeStationExternalUrl(draft.sourceUrl ?? '');
      if (draft.sourceUrl?.trim() && !url) throw new Error('请填写无账号密码的 HTTP 或 HTTPS 绝对链接');
      draft.segments.forEach(part => checkMeditationSegment(part, 60000));
      await persist(await saveLongStationScript({ ...draft, title: draft.title.trim(), sourceUrl: url }, saved));
      addToast('长稿已保存', 'success');
    });
  };

  const record = (scope: 5 | 120000 | 'all' | MeditationSegment) => {
    if (!saved || dirty || !speaker || !voice || !voiced) return;
    const script = saved;
    run('正在核对制作分段', async current => {
      const { signal } = current.controller;
      let next = script;
      const pending: MeditationSegment[] = [];
      let duration = 0;
      if (typeof scope === 'object') pending.push(scope);
      else {
        for (const part of script.segments) {
          if (ready(script, part) && await readStationPart(script.id, part)) {
            if (pending.length) duration += (part.partDurationMs ?? 0) + part.gapMs;
          } else {
            pending.push(part);
            duration += estimatedStationSpeechMs(part.text, part.speed) + part.gapMs;
          }
          if ((scope === 5 && pending.length === 5) || (scope === 120000 && duration >= scope)) break;
          if (current.pause) return;
        }
      }
      for (const [index, part] of pending.entries()) {
        if (current.pause) break;
        setActivity(`正在录制 · ${index + 1}/${pending.length} 段`);
        checkMeditationSegment(part, 60000);
        const blob = await synthesizeStationVoice(part.text, speaker, apiConfig, signal, part);
        const durationMs = await stationPartDuration(blob);
        next = await saveStationPart(next, part, blob, durationMs, { ...voice, contentKey: stationSegmentKey(part, voice) });
        if (mounted.current) {
          setSaved(next); setDraft(next);
          setAssets(previous => new Map(previous).set(stationPartId(script.id, part.id), blob.size));
        }
      }
      await refresh();
      if (mounted.current && current.pause) addToast('已暂停，录好的分段已保存', 'success');
    }, true);
  };

  const makeRecording = (script: MeditationScript, id: string, blob: Blob, totalDurationMs: number): MeditationRecording => ({
    kind: 'recording', id, scriptId: script.id, charId: script.charId, charName: speaker?.name ?? '原角色', title: script.title,
    categoryId: script.categoryId, sourceUrl: script.sourceUrl, rawSubtitles: script.rawSubtitles, sourceLines: script.sourceLines,
    voice: voice ?? { provider: '', model: '', voice: '', speed: 1 }, segments: [], assetId: MIND_STATION_AUDIO_PREFIX + id,
    size: blob.size, totalDurationMs, createdAt: Date.now(), isComplete: true, pinned: false,
  });

  const listen = (part: MeditationSegment) => {
    if (!saved || job.current) return;
    player.prime();
    run('正在读取分段', async ({ controller }) => {
      const blob = await readStationPart(saved.id, part);
      controller.signal.throwIfAborted();
      if (!blob) throw new Error('本地录音缺失，请重录这一段');
      const recording = makeRecording(saved, newStationId(), blob, part.partDurationMs ?? 0);
      player.start({ blob, recording: { ...recording, title: '分段试听', text: part.text }, preview: true });
    });
  };

  const finish = (play: boolean) => {
    if (!saved || !selectedReady || dirty || job.current) return;
    if (play) player.prime();
    const script = saved;
    run('正在拼接完整音轨', async ({ controller }) => {
      const { signal } = controller;
      const { blob, timings, totalDurationMs } = await assembleStationMeditation(selected, part => readStationPart(script.id, part), signal, 16000);
      const partial = selected.length !== script.segments.length;
      const recording = { ...makeRecording(script, newStationId(), blob, totalDurationMs), segments: timings.map(withoutStationPart),
        title: partial ? `${script.title} · 第 ${range.first + 1}–${range.first + selected.length} 段` : script.title };
      const sessionId = sessions.filter(row => row.kind === 'meditation' && row.scriptId === script.id).at(-1)?.id;
      await saveStationAudio(recording, blob, sessionId, signal);
      if (play && mounted.current) player.start({ blob, recording, sessionId });
      await refresh();
      if (mounted.current) addToast('音轨已收进声音架', 'success');
    });
  };

  const clear = async () => {
    if (!saved || dirty || job.current) return;
    if (!await requestConfirm({ title: '清理制作分段？', message: '这份长稿的录音分段将被删除。静坐词和声音架里的成品会保留。', confirmText: '清理分段', variant: 'danger' })) return;
    run('正在清理制作分段', async () => { await persist(await clearStationDraftAudio(saved.id)); });
  };

  const restructure = (index: number, split: boolean, cursor?: number) => {
    if (!draft || job.current) return;
    const part = draft.segments[index];
    const next = draft.segments[index + 1];
    const parts = draft.segments.slice();
    if (split) {
      const cut = cursor && cursor < part.text.length ? cursor : Math.floor(part.text.length / 2);
      const left = part.text.slice(0, cut).trim(), right = part.text.slice(cut).trim();
      if (!left || !right) { addToast('请在两句之间放置光标再拆分', 'error'); return; }
      const ids = part.sourceLineIds ?? [];
      const boundary = Math.max(1, Math.round(ids.length * cut / part.text.length));
      const secondStart = draft.sourceLines?.find(line => line.id === ids[boundary])?.startMs ??
        (part.targetStartMs === undefined ? undefined : Math.min(next?.targetStartMs ?? Infinity, part.targetStartMs + estimatedStationSpeechMs(left, part.speed)));
      parts.splice(index, 1, { ...part, text: left, sourceLineIds: ids.slice(0, boundary), gapMs: 0, manualGap: false },
        { ...withoutStationPart(part), id: newStationId(), text: right, sourceLineIds: ids.slice(boundary), targetStartMs: secondStart });
    } else if (next) {
      if (part.text.length + next.text.length + 1 > 700) { addToast('合并后每段正文最多 700 字', 'error'); return; }
      parts.splice(index, 2, { ...part, text: `${part.text}\n${next.text}`, gapMs: stationGap(next.gapMs), manualGap: next.manualGap,
        sourceLineIds: [...(part.sourceLineIds ?? []), ...(next.sourceLineIds ?? [])] });
    }
    setRange({ first: 0, last: 0 });
    update({ ...draft, segments: parts });
  };

  return <>
    <section className="station-card station-invitation station-workbench">
      <div className="station-stage-head"><span className="station-seal"><Waveform size={24} weight="duotone" /></span>
        <div className="station-stage-title"><h2>长篇冥想工作台</h2></div>
        <button className="station-text-button" disabled={!!activity} onClick={() => void leave()}><ArrowLeft size={16} />返回静坐</button>
      </div>
      <div className="station-actions"><button disabled={!!activity || !draft} onClick={() => void open()}><Plus size={16} />导入新稿</button>
        <button disabled={!!activity} onClick={() => setCategoryEdit({ kind: 'category', id: newStationId(), name: '' })}><Folder size={16} />管理分类</button></div>
      {!!scripts.length && <div className="station-long-select">
        <label className="station-field"><span>筛选分类</span><select value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">全部分类</option><option value={STATION_UNCATEGORIZED}>未分类</option>
          {categories.filter(row => row.id !== STATION_UNCATEGORIZED).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
        <label className="station-field"><span>已存长稿</span><select value={draft?.id ?? ''} disabled={!!activity} onChange={e => void open(scripts.find(row => row.id === e.target.value))}>
          <option value="">导入新稿</option>
          {scripts.filter(row => row.id === draft?.id || !filter || (row.categoryId || STATION_UNCATEGORIZED) === filter).map(row => <option key={row.id} value={row.id}>{row.title} · {characters.find(character => character.id === row.charId)?.name ?? '原角色已移除'}</option>)}
        </select></label>
      </div>}
      {activity && <p className="station-working" role="status"><span />{pauseRequested ? '正在保存当前段，随后暂停' : activity}</p>}
      {batching && <div className="station-actions"><button disabled={pauseRequested} onClick={() => { if (job.current) job.current.pause = true; setPauseRequested(true); }}>暂停</button></div>}
    </section>
    {!draft && <section className="station-card station-invitation">
      <h2>导入字幕</h2>
      <fieldset className="station-long-controls" disabled={!!activity}>
        <StationField label="长稿标题" value={title} maxLength={100} onChange={setTitle} />
        <StationCategorySelect label="归入分类" categories={categories} value={categoryId} onChange={setCategoryId} />
        <StationField label="自存原视频链接（可选）" value={sourceUrl} maxLength={2000} onChange={setSourceUrl} />
        <StationSourceLink url={sourceUrl} />
        <label className="station-field"><span>粘贴带时间的字幕</span><textarea rows={6} value={raw} maxLength={100000} onChange={e => setRaw(e.target.value)}
          placeholder="支持 分:秒、时:分:秒、方括号时间及 SRT" /></label>
        {!!raw.trim() && <details className="station-details" open={!!parsed.issues.length}><summary>字幕预览 · {parsed.lines.length} 条可用 · {parsed.issues.length} 条待检查</summary>
          <div className="station-subtitle-preview">
            {parsed.issues.map(issue => <p key={issue.line} className="station-subtitle-error">第 {issue.line} 行 · {issue.reason} · {issue.text}</p>)}
            {parsed.lines.map(line => <p key={line.id}><strong>{line.number} · {subtitleTime(line.startMs)}{line.endMs !== undefined && `–${subtitleTime(line.endMs)}`}</strong> {line.text}</p>)}
          </div>
        </details>}
        <p className="station-muted">{speaker ? `使用 ${speaker.name} 的口吻。整理时会将字幕交给当前文本模型。` : '先在小站选一位角色。'}</p>
        <button className="station-primary" disabled={!speaker || !title.trim() || !parsed.lines.length} onClick={importSubtitles} data-manual-relay-action>按字幕整理句群</button>
      </fieldset>
    </section>}
    {draft && <section className="station-shelf">
      <StationSectionTitle detail={<span className="station-badge">录好 {readyCount}/{allParts.length} 段</span>}>{draft.title}</StationSectionTitle>
      <section className="station-card station-long-controls">
        <StationNarratorSelect characters={characters} value={draft.charId} disabled={!!activity || dirty}
          onChange={narrator => run('正在打开角色稿件', async ({ controller }) => {
            const next = await openStationNarration(draft.id, narrator, controller.signal);
            controller.signal.throwIfAborted();
            await persist(next.script);
          })} />
        <p className="station-muted">制作分段占用 {formatBytes(totalBytes)}</p>
        <fieldset className="station-long-controls" disabled={!!activity}>
          <details className="station-details"><summary>稿件资料</summary>
            <StationField label="长稿标题" value={draft.title} maxLength={100} onChange={value => update({ ...draft, title: value })} />
            <StationCategorySelect label="归入分类" categories={categories} value={draft.categoryId} onChange={id => update({ ...draft, categoryId: id })} />
            <StationField label="自存原视频链接（可选）" value={draft.sourceUrl ?? ''} maxLength={2000} onChange={value => update({ ...draft, sourceUrl: value })} />
            <StationSourceLink url={draft.sourceUrl} />
            {draft.rawSubtitles && <details className="station-details"><summary>导入时的原文</summary><pre className="station-subtitle-preview">{draft.rawSubtitles}</pre></details>}
          </details>
          {dirty && <div className="station-actions"><button className="station-primary" onClick={saveEdits}>保存稿件修改</button><button onClick={() => setDraft(saved)}>放弃修改</button></div>}
          {!voiced && <p className="station-muted">仅文字 · 未配音色。已录分段可试听。</p>}
          <div className="station-actions">
            <button disabled={!voiced || dirty || readyCount === allParts.length} onClick={() => record(120000)}>生成接下来约 2 分钟</button>
            <button disabled={!voiced || dirty || readyCount === allParts.length} onClick={() => record(5)}>生成下 5 段</button>
            <button disabled={!voiced || dirty || readyCount === allParts.length} onClick={() => record('all')}>生成全部剩余</button>
          </div>
          <div className="station-long-select">
            <label className="station-field"><span>从第几段</span><select value={range.first} onChange={e => setRange({ first: Number(e.target.value), last: 0 })}>{allParts.map((part, i) => <option key={part.id} value={i}>{i + 1}</option>)}</select></label>
            <label className="station-field"><span>到第几段</span><select value={range.last || allParts.length} onChange={e => setRange({ ...range, last: Number(e.target.value) })}>{allParts.map((part, i) => i >= range.first && <option key={part.id} value={i + 1}>{i + 1}</option>)}</select></label>
          </div>
          <div className="station-actions">
            <button className="station-primary" disabled={dirty || !selectedReady} onClick={() => finish(false)}>合成为完整音轨</button>
            <button disabled={dirty || !selectedReady} onClick={() => finish(true)}><Play size={16} />做好即听</button>
            <button disabled={dirty || !totalBytes} onClick={() => void clear()}>清理制作分段</button>
          </div>
        </fieldset>
      </section>
      <fieldset className="station-long-controls" disabled={!!activity}>
        {allParts.map((part, index) => {
          const recorded = part.partAssetId && assets.has(part.partAssetId);
          return <details className="station-record station-details" key={part.id}>
            <summary className="station-long-line"><span className="station-step" aria-hidden="true">{index + 1}</span>
              <span className="station-segment-text">{part.text}</span><span className="station-badge">{ready(draft, part) ? '已录' : recorded ? '待更新' : '待录'}</span></summary>
            {part.targetStartMs !== undefined && <p className="station-muted">原时间 {subtitleTime(part.targetStartMs)}</p>}
            <SegmentFields part={part} maxGapSeconds={60} onChange={next => update({ ...draft, segments: allParts.map(row => row.id === part.id ? next : row) })}>
              <button disabled={!recorded || dirty} onClick={() => listen(part)}><Play size={16} />试听这一段</button>
              <button disabled={!voiced || dirty} onClick={() => record(part)}>{recorded ? '重录这一段' : '录制这一段'}</button>
              <button disabled={part.text.trim().length < 2} onClick={event => {
                const input = event.currentTarget.closest('fieldset')?.querySelector('textarea');
                restructure(index, true, input?.selectionStart);
              }}>在光标处拆分</button>
              <button disabled={index === allParts.length - 1} onClick={() => restructure(index, false)}>与下一段合并</button>
            </SegmentFields>
          </details>;
        })}
      </fieldset>
    </section>}
    {categoryEdit && <StationDrawer title="管理冥想分类" onClose={() => setCategoryEdit(undefined)}>
      <div className="station-actions">{categories.filter(item => item.id !== STATION_UNCATEGORIZED).map(item => <button key={item.id} aria-pressed={item.id === categoryEdit.id} onClick={() => setCategoryEdit(item)}>{item.name}</button>)}</div>
      <StationField label="分类名称" value={categoryEdit.name} maxLength={40} onChange={name => setCategoryEdit({ ...categoryEdit, name })} />
      <div className="station-actions">
        <button className="station-primary" disabled={!!activity || !categoryEdit.name.trim()} onClick={() => run('正在保存分类', async () => {
          await saveStationCategory(categoryEdit); await refresh(); setCategoryEdit(undefined);
        })}>{categories.some(row => row.id === categoryEdit.id) ? '保存名称' : '新建分类'}</button>
        {categories.some(row => row.id === categoryEdit.id) && <>
          <button onClick={() => setCategoryEdit({ kind: 'category', id: newStationId(), name: '' })}>新建另一分类</button>
          <button disabled={!!activity} onClick={() => void requestConfirm({ title: '删除这个分类？', message: '关联的稿件和声音架原声将归入「未分类」。', confirmText: '删除分类', variant: 'danger' }).then(ok => {
            if (ok) run('正在删除分类', async () => {
              await deleteStationCategory(categoryEdit.id);
              if (saved?.categoryId === categoryEdit.id || draft?.categoryId === categoryEdit.id) {
                const nextSaved = saved && { ...saved, categoryId: STATION_UNCATEGORIZED };
                setSaved(nextSaved);
                setDraft(dirty && draft ? { ...draft, categoryId: STATION_UNCATEGORIZED } : nextSaved);
              }
              if (filter === categoryEdit.id) setFilter('');
              if (categoryId === categoryEdit.id) setCategoryId(STATION_UNCATEGORIZED);
              await refresh(); setCategoryEdit(undefined);
            });
          })}>删除分类</button>
        </>}
      </div>
    </StationDrawer>}
    {confirmDialog}
  </>;
}
