import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOS } from '../../../context/OSContext';
import { useConfirmDialog } from '../../../hooks/useConfirmDialog';
import { useLocalBackHandler } from '../../../hooks/useLocalBackHandler';
import { isImageValue } from '../../../utils/blobRef';
import { isManualRelayEnabled, subscribeManualRelay } from '../../../utils/manualModelRelay';
import { canRunTextTask } from '../../../utils/textTaskRoutes';
import { SESSION_SPACE_ID } from '../../../utils/userSpaces';
import {
  STAGES, deleteDisplayedCourtyardSession, isEveSession, listCourtyardSessions,
  newEveSession, readCourtyardSession, saveEveSession,
  type CourtyardSession, type EveProgress, type EveSession,
} from '../../../utils/newYearCourtyard';
import { generateEvePhase, type EveChoices, type EvePhase, type EveStory } from '../../../utils/newYearEveStory';
import TokenImg from '../../os/TokenImg';
import { EveArt } from './EveArt';
import { EveLegacyReplay } from './EveLegacyReplay';
import './eveSession.css';

const HEADINGS = ['来我家过年', '你写上联', '贴得正好', '案板边', '合上这一褶', '一对儿', '年夜饭', '头一口', '咱家的春晚', '咱家的春晚', '咱家的春晚', '手里的星星', '添上一笔', '等零点', '新年快乐', '难忘今宵'];
const TIMES = ['除 夕', '16:35', '16:42', '17:10', '17:12', '17:15', '18:36', '18:37', '20:00', '20:01', '20:03', '23:47', '23:49', '23:59', '00:00', '00:08'];
const PHASE_FOR_STEP: Partial<Record<number, EvePhase>> = { 1: 'home', 5: 'feast', 8: 'show', 12: 'night' };
const WAITING: Record<EvePhase, string> = { home: '等门外的脚步声', feast: '等案板边的回应', show: '等电视里的特别节目', night: '等最后一幕的回音' };
const chapter = (step: number) => step < 3 ? 0 : step < 6 ? 1 : step < 8 ? 2 : step < 11 ? 3 : step < 13 ? 4 : step < 15 ? 5 : 6;
const stepOf = (value: EveSession) => Math.min(15, Math.max(0, Math.trunc(value.eve.step) || 0));
const phaseReady = (story: EveStory, phase?: EvePhase) => !phase || !!story[phase];
const selectedVerse = (progress: EveProgress) => progress.choices.verse === undefined ? undefined : progress.story.home?.verses[progress.choices.verse];

function evolve(session: EveSession, eve: EveProgress): EveSession {
  const step = eve.step;
  return { ...session, eve, stage: step < 3 ? 0 : step < 6 ? 1 : step < 8 ? 2 : step < 14 ? 3 : 4,
    area: step < 3 ? '门口' : step < 6 ? '厨房' : step < 11 || step === 15 ? '堂屋' : '院子' };
}

type Ticket = { controller: AbortController; label: string; kind: 'save' | 'generate' | 'open'; started: number };
type Unsaved = { expected?: EveSession; next: EveSession };
type Feedback = { message: string; kind: 'error' | 'notice' };
type SceneOption = { label: string; target?: number; patch?: Partial<EveChoices>; secondary?: boolean; action?: 'count' | 'again' | 'home' | 'erase' };
type SceneCue = { speaker?: string; lines: string[]; options: SceneOption[] };

function sceneCue(session: EveSession, view: number, digit: number, historical: boolean): SceneCue {
  const { story, choices, guestName: guest } = session.eve;
  const { home, feast, show, night } = story;
  const verse = selectedVerse(session.eve);
  const next = (label: string): SceneOption => ({ label, target: view + 1 });
  const options = (...items: SceneOption[]) => items;
  switch (view) {
    case 0: return { lines: ['今年除夕，门外有人来赴约。'], options: options(next(`给${guest}开门`)) };
    case 1: return { speaker: guest, lines: [home?.arrival || ''], options: (home?.verses || []).map((pair, index) => ({ label: pair.upper, target: 2, patch: { verse: index } })) };
    case 2: return { speaker: verse?.heading ? `横批 · ${verse.heading}` : guest, lines: [verse?.reply || ''], options: options(next('进屋包饺子')) };
    case 3: return { speaker: guest, lines: [home?.kitchen || ''], options: options({ label: '就放一勺', target: 4, patch: { extra: false } }, { label: '再添一勺', target: 4, patch: { extra: true } }) };
    case 4: return { lines: [choices.extra ? '又添了一勺馅。面皮的两侧得多拢一点。' : '馅放在皮的中央，周围还留着一圈白边。'], options: options(next('捏紧两边')) };
    case 5: return { speaker: guest, lines: [feast?.knead || ''], options: options(next('端上年夜饭')) };
    case 6: return { speaker: guest, lines: [feast?.table || ''], options: options({ label: `夹给${guest}`, target: 7, patch: { give: true } }, { label: '自己尝一口', target: 7, patch: { give: false } }) };
    case 7: return { speaker: guest, lines: [choices.give ? feast?.giveReply || '' : feast?.keepReply || ''], options: options(next('去看春晚')) };
    case 8: return { lines: [show?.intro || ''], options: options(next('拧一下旋钮')) };
    case 9: return { speaker: show?.title && `${show.cast === 'birds' ? '剪纸戏' : '剪纸小品'} · ${show.title}`, lines: show?.lines || [], options: (show?.options || []).map((choice, index) => ({ label: choice.label, target: 10, patch: { watch: index } })) };
    case 10: return { speaker: guest, lines: [show?.options[choices.watch ?? 0]?.reply || ''], options: options(next('去院里透透气')) };
    case 11: {
      const presets: SceneOption[] = [{ label: '画一弯月亮', target: 12, patch: { drawing: 'moon', ink: [] } }, { label: '画一只饺子', target: 12, patch: { drawing: 'dumpling', ink: [] } }];
      const hasPreset = choices.drawing === 'moon' || choices.drawing === 'dumpling';
      return { speaker: guest, lines: [show?.yard || ''], options: historical && hasPreset ? presets : choices.drawing || choices.ink?.length
        ? options({ label: '重新画', action: 'erase', secondary: true }, next(`递给${guest}`)) : presets };
    }
    case 12: return { speaker: guest, lines: [night?.spark || ''], options: options(next('听见屋里报时了')) };
    case 13: return { speaker: digit ? undefined : guest, lines: [digit ? '屋里屋外，钟声将近。' : night?.before || ''], options: digit ? [] : options({ label: '一起倒数', action: 'count' }) };
    case 14: return { speaker: guest, lines: [night?.fireworks || ''], options: options(next('刚才说了什么？')) };
    default: return { speaker: guest, lines: [night?.last || '', night?.credits || ''], options: options({ label: '再听一次倒数', action: 'again', secondary: true }, { label: '换个人过年', action: 'home' }) };
  }
}

function frozenOptions(cue: SceneCue, choices: EveChoices): SceneOption[] {
  return cue.options.filter(option => option.action !== 'erase' && (!option.patch || Object.entries(option.patch).every(([key, value]) => {
    if (key === 'ink') return true;
    return choices[key as keyof EveChoices] === value;
  })));
}

export function EveSessionApp({ onClose }: { onClose: () => void }) {
  const { characters, apiConfig, userProfile } = useOS();
  const { requestConfirm, confirmDialog } = useConfirmDialog({ portal: true, zIndex: 10010 });
  const [sessions, setSessions] = useState<CourtyardSession[]>([]);
  const [session, setSession] = useState<EveSession>();
  const [legacy, setLegacy] = useState<CourtyardSession>();
  const [replay, setReplay] = useState(false);
  const [view, setView] = useState(0);
  const [selection, setSelection] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<Ticket>();
  const [unsaved, setUnsaved] = useState<Unsaved>();
  const [feedback, setFeedback] = useState<Feedback>();
  const [loaded, setLoaded] = useState(false);
  const [digit, setDigit] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [, updateSource] = useState(0);
  const current = useRef<EveSession | undefined>(undefined);
  const operation = useRef<Ticket | undefined>(undefined);
  const waitingSave = useRef<Unsaved | undefined>(undefined);
  const writingDraft = useRef<Unsaved | undefined>(undefined);
  const mounted = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const refreshVersion = useRef(0);
  const coverId = useRef(crypto.randomUUID());
  const scroll = useRef<HTMLDivElement>(null);
  const characterRef = useRef(characters);
  characterRef.current = characters;

  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    try {
      const rows = await listCourtyardSessions();
      if (mounted.current && refreshVersion.current === version) { setSessions(rows); setLoaded(true); }
    } catch (error) {
      console.error('读取除夕活动记录失败', error);
      if (mounted.current && refreshVersion.current === version) setFeedback({ message: '活动记录读取失败，请重试。', kind: 'error' });
    }
  }, []);

  useEffect(() => {
    mounted.current = true; void refresh();
    const change = () => updateSource(n => n + 1);
    const unsubscribe = subscribeManualRelay(change);
    window.addEventListener('sully-feature-api-changed', change);
    const pauseCountdown = () => {
      clearTimeout(timer.current); timer.current = undefined; setDigit(0);
    };
    const visibilityChanged = () => { if (document.hidden && timer.current !== undefined) pauseCountdown(); };
    const pageHidden = () => {
      pauseCountdown();
      if (operation.current && operation.current.kind !== 'save') {
        operation.current.controller.abort(); operation.current = undefined; setBusy(undefined);
        setFeedback({ message: '已暂停。可以从保存的场景继续。', kind: 'notice' });
      }
    };
    const protect = (event: BeforeUnloadEvent) => {
      if (!waitingSave.current && !writingDraft.current) return;
      event.preventDefault(); event.returnValue = '';
    };
    document.addEventListener('visibilitychange', visibilityChanged);
    window.addEventListener('pagehide', pageHidden);
    window.addEventListener('beforeunload', protect);
    return () => {
      mounted.current = false;
      operation.current?.controller.abort(); operation.current = undefined;
      clearTimeout(timer.current); timer.current = undefined;
      refreshVersion.current++;
      unsubscribe(); window.removeEventListener('sully-feature-api-changed', change);
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('pagehide', pageHidden);
      window.removeEventListener('beforeunload', protect);
    };
  }, [refresh]);
  useEffect(() => {
    if (!busy) { setElapsed(0); return; }
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - busy.started) / 1000)));
    tick(); const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [busy?.started]);
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [session?.id, view, legacy?.id]);

  const name = (id?: string) => id === 'user' ? '你' : id ? characters.find(char => char.id === id)?.name || '已移除角色' : '作者未知';
  const selectable = characters;
  const visibleGuests = selectable.filter(char => selectable.length <= 6 || !query.trim() || char.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const selected = selectable.find(char => char.id === selection);
  const guest = session?.eve.guestName || selected?.name || '';
  const missingGuest = !!session && !characters.some(char => char.id === session.participants[0]);
  const wrongScope = !!session && session.eve.story.scopeKey !== 'normal';
  const readOnly = replay || missingGuest || wrongScope;
  const sourceLabel = isManualRelayEnabled() ? '外部模型接力' : canRunTextTask('specialMoments', apiConfig) ? `当前主 API · ${apiConfig.model}` : '当前主 API（暂不可用）';

  const active = (ticket: Ticket) => mounted.current && operation.current?.controller === ticket.controller && !ticket.controller.signal.aborted;
  const begin = (label: string, kind: Ticket['kind']) => {
    if (operation.current) return;
    const ticket = { controller: new AbortController(), label, kind, started: Date.now() };
    operation.current = ticket; setBusy(ticket); setElapsed(0); setFeedback(undefined);
    return ticket;
  };
  const markBusy = (ticket: Ticket, label: string, kind: Ticket['kind']) => {
    if (!active(ticket)) return;
    const next = { ...ticket, label, kind };
    operation.current = next; setBusy(next);
  };
  const finish = (ticket: Ticket) => {
    if (operation.current?.controller === ticket.controller) { operation.current = undefined; if (mounted.current) setBusy(undefined); }
  };
  const stop = () => {
    const activeTicket = operation.current;
    if (activeTicket?.kind === 'save') return;
    activeTicket?.controller.abort(); operation.current = undefined; setBusy(undefined);
    setFeedback({ message: '已停止。之前保存的场景和选择仍在。', kind: 'notice' });
  };
  const clearCountdown = () => { clearTimeout(timer.current); timer.current = undefined; setDigit(0); };
  const report = (error: unknown, ticket: Ticket) => {
    if (!active(ticket)) return;
    console.error('除夕活动操作失败', error);
    setFeedback({ message: error instanceof Error ? error.message : '本次未完成，请稍后重试。', kind: 'error' });
  };
  const preserve = (value?: Unsaved) => { waitingSave.current = value; setUnsaved(value); };
  const publish = (next: EveSession, at: number = next.eve.step) => {
    current.current = next; setSession(next); setView(at);
    // A pending older lobby read must not replace the list entry just committed.
    refreshVersion.current++;
    setSessions(rows => [next, ...rows.filter(row => row.id !== next.id)]);
  };

  async function save(next: EveSession, expected: EveSession | undefined, ticket: Ticket): Promise<EveSession> {
    const draft = { expected, next };
    writingDraft.current = draft;
    markBusy(ticket, '正在保存这一幕', 'save');
    try {
      const stored = await saveEveSession(next, expected, ticket.controller.signal);
      if (active(ticket)) { preserve(undefined); publish(stored); }
      return stored;
    } catch (error) {
      if (active(ticket)) preserve(draft);
      throw error;
    } finally { if (writingDraft.current === draft) writingDraft.current = undefined; }
  }

  async function generate(expected: EveSession, phase: EvePhase, target: number, patch: Partial<EveChoices>, ticket: Ticket) {
    const work = async () => {
      if (!active(ticket)) return;
      const char = characterRef.current.find(value => value.id === expected.participants[0]);
      if (!char) throw new Error('原来的来宾已不可用。此前保存的场景还可以重温。');
      const choices = { ...expected.eve.choices, ...patch };
      const checkpoint = await save(evolve(expected, { ...expected.eve, choices, pending: phase }), expected, ticket);
      if (!active(ticket)) return;
      markBusy(ticket, WAITING[phase], 'generate');
      const story = await generateEvePhase(phase, checkpoint.eve.story, choices, char, userProfile, apiConfig, ticket.controller.signal);
      if (!active(ticket)) return;
      if (!story[phase]) throw new Error('这一幕还没有完整的内容，请重试。');
      await save(evolve(checkpoint, { ...checkpoint.eve, story, step: target, pending: undefined }), checkpoint, ticket);
    };
    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      await navigator.locks.request(`sully-eve-session:${SESSION_SPACE_ID}:${expected.id}`, { ifAvailable: true }, async lock => {
        if (!lock) throw new Error('另一页正在生成这场除夕，请稍后重新打开记录。');
        await work();
      });
    } else await work();
  }

  const retrySave = async () => {
    const item = waitingSave.current;
    if (!item) return;
    const ticket = begin('正在重新保存', 'save'); if (!ticket) return;
    try { await save(item.next, item.expected, ticket); if (active(ticket)) setFeedback({ message: '已保存。', kind: 'notice' }); }
    catch (error) { report(error, ticket); }
    finally { finish(ticket); }
  };

  const start = async () => {
    if (!selected || waitingSave.current) return;
    const ticket = begin('正在开门', 'save'); if (!ticket) return;
    try {
      const value = await save(newEveSession(coverId.current, selected.id, selected.name), undefined, ticket);
      if (!active(ticket)) return;
      setReplay(false);
      await generate(value, 'home', 1, {}, ticket);
    } catch (error) { report(error, ticket); }
    finally { finish(ticket); }
  };

  const advance = async (target: number, patch: Partial<EveChoices> = {}) => {
    const old = current.current;
    if (!old || target < 0 || target > 15 || operation.current || waitingSave.current || timer.current !== undefined) return;
    if (target <= stepOf(old)) { clearCountdown(); setView(target); return; }
    if (readOnly || target !== stepOf(old) + 1) return;
    const phase = PHASE_FOR_STEP[target];
    const ticket = begin(phase && !phaseReady(old.eve.story, phase) ? WAITING[phase] : '正在保存这一幕', 'save');
    if (!ticket) return;
    // The third count and the fireworks share one visual transition even if the checkpoint writes slowly.
    // The save ticket blocks later actions. On failure the same scene stays visible with its recoverable draft.
    if (target === 14) setView(14);
    try {
      if (phase && !phaseReady(old.eve.story, phase)) await generate(old, phase, target, patch, ticket);
      else await save(evolve(old, { ...old.eve, choices: { ...old.eve.choices, ...patch }, step: target, pending: undefined }), old, ticket);
    } catch (error) { report(error, ticket); }
    finally { finish(ticket); }
  };

  const saveDrawing = async (ink: [number, number][]) => {
    const old = current.current;
    if (!old || readOnly || view !== 11 || stepOf(old) !== 11 || operation.current || waitingSave.current) return;
    const clean = ink.slice(0, 140).filter(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)
      && point[0] >= 6 && point[0] <= 394 && point[1] >= 118 && point[1] <= 350);
    if (clean.length === 1) return;
    const ticket = begin('正在留下这一笔', 'save'); if (!ticket) return;
    try { await save(evolve(old, { ...old.eve, choices: { ...old.eve.choices, ink: clean, drawing: clean.length > 1 ? 'custom' : undefined }, pending: undefined }), old, ticket); }
    catch (error) { report(error, ticket); }
    finally { finish(ticket); }
  };

  const open = async (row: CourtyardSession, asReplay: boolean) => {
    const ticket = begin('正在打开活动记录', 'open'); if (!ticket) return;
    try {
      const latest = await readCourtyardSession(row.id);
      if (!active(ticket)) return;
      if (!latest) throw new Error('这场记录已删除，请刷新列表。');
      clearCountdown(); preserve(undefined);
      if (isEveSession(latest)) {
        const canResume = latest.eve.story.scopeKey === 'normal' && characterRef.current.some(char => char.id === latest.participants[0]);
        setReplay(asReplay || !canResume);
        publish(latest, asReplay || !canResume ? 0 : stepOf(latest));
      } else setLegacy(latest);
      scroll.current?.scrollTo({ top: 0 });
    } catch (error) { report(error, ticket); void refresh(); }
    finally { finish(ticket); }
  };

  const remove = async (row: CourtyardSession) => {
    if (operation.current || waitingSave.current) return;
    if (!await requestConfirm({ title: '删除这场除夕？', message: '这场记录中的对白、春联、饺子和呲花作品都会一并删除。', confirmText: '确认删除', variant: 'danger' })) return;
    const ticket = begin('正在删除记录', 'save'); if (!ticket) return;
    try { await deleteDisplayedCourtyardSession(row); await refresh(); }
    catch (error) { report(error, ticket); await refresh(); }
    finally { finish(ticket); }
  };

  const leave = async () => {
    if (operation.current?.kind === 'save') { setFeedback({ message: '正在保存这一幕，请稍候。', kind: 'notice' }); return; }
    if (waitingSave.current && !await requestConfirm({ title: '这一幕还未保存', message: '可以先重试保存，离开后本次未写入的内容将无法恢复。', confirmText: '放弃本次未保存内容', cancelText: '继续保存', variant: 'warning' })) return;
    if (!mounted.current) return;
    operation.current?.controller.abort(); operation.current = undefined; setBusy(undefined); clearCountdown(); preserve(undefined);
    const wasInside = !!current.current || !!legacy;
    current.current = undefined; setSession(undefined); setLegacy(undefined); setReplay(false); setView(0); setFeedback(undefined);
    coverId.current = crypto.randomUUID();
    if (wasInside) { void refresh(); scroll.current?.scrollTo({ top: 0 }); } else onClose();
  };
  useLocalBackHandler(() => { void leave(); return true; }, 80);

  useEffect(() => {
    if (!missingGuest && !wrongScope) return;
    const live = current.current;
    const blockedCountdown = timer.current !== undefined && live && stepOf(live) < 14;
    if (blockedCountdown) clearCountdown();
    const activeRequest = operation.current && operation.current.kind !== 'save';
    if (activeRequest) { operation.current?.controller.abort(); operation.current = undefined; setBusy(undefined); }
    if (activeRequest || blockedCountdown) setFeedback({ message: missingGuest ? '原来的来宾已移除，已保存的场景可以继续重温。' : '玩法已切换，已保存的场景仍可重温。', kind: 'notice' });
  }, [missingGuest, wrongScope]);

  const back = () => {
    if (operation.current?.kind === 'save') return;
    if (operation.current) stop();
    if (!session || view === 0) { void leave(); return; }
    if (waitingSave.current) { setFeedback({ message: '这一幕尚未保存，请先重试保存或暂停。', kind: 'notice' }); return; }
    if (digit) { clearCountdown(); if (scroll.current) scroll.current.scrollTop = 0; return; }
    setView(view - 1); setFeedback(undefined);
  };

  const countdown = (again = false) => {
    if (operation.current || waitingSave.current || timer.current !== undefined || (view !== 13 && !again)) return;
    if (!current.current || stepOf(current.current) < 13 || (readOnly && stepOf(current.current) < 14)) return;
    const id = current.current.id;
    if (again) setView(13);
    if (scroll.current) scroll.current.scrollTop = 0;
    setDigit(3);
    let n = 3;
    const tick = () => {
      if (!mounted.current || current.current?.id !== id) { timer.current = undefined; return; }
      n -= 1; setDigit(n);
      if (n === 0) { timer.current = undefined; void advance(14); }
      else timer.current = setTimeout(tick, 1000);
    };
    timer.current = setTimeout(tick, 1000);
  };

  const choose = (option: SceneOption) => {
    if (operation.current || waitingSave.current || timer.current !== undefined) return;
    if (option.action === 'home') { void leave(); return; }
    if (option.action === 'count' || option.action === 'again') { countdown(option.action === 'again'); return; }
    if (option.action === 'erase') { void saveDrawing([]); return; }
    if (option.target !== undefined) void advance(option.target, option.patch);
  };

  const step = session ? view : 0;
  const progress = session?.eve;
  const historical = !!session && (readOnly || step < stepOf(session));
  const cue = session ? sceneCue(session, step, digit, historical) : undefined;
  const lastSavedView = !!session && readOnly && step === stepOf(session) && step < 15;
  const visibleOptions: SceneOption[] = cue ? lastSavedView ? [{ label: '回到活动记录', action: 'home' }]
    : historical ? frozenOptions(cue, progress!.choices) : cue.options : [];
  const generationPhase = session && !readOnly && step === stepOf(session) && PHASE_FOR_STEP[step + 1];
  const generates = (option: SceneOption) => !!session && !readOnly && option.target !== undefined && option.target > stepOf(session)
    && !phaseReady(session.eve.story, PHASE_FOR_STEP[option.target]);
  const canAct = !busy && !unsaved && !digit;
  const showBusy = !!busy && (busy.kind === 'generate' || elapsed >= 1);
  const useHotspot = !historical && canAct && visibleOptions.length === 1 && visibleOptions[0].target !== undefined;
  const subtitle = step === 0 ? '特别时光' : step === 1 ? `留给${guest}对下联` : step === 2 ? progress && selectedVerse(progress)?.lower : step === 11 && !progress?.choices.drawing ? '在夜空划一笔' : '';
  const spokenLines = cue?.lines.filter(Boolean) || [];
  // The old court remains a read-only viewer with its original scene art and records.
  if (legacy) return <div className="eve-legacy-frame">{confirmDialog}<EveLegacyReplay session={legacy} name={name} onClose={() => void leave()}/></div>;

  return <div className="eve-session-root" ref={scroll}>
    {confirmDialog}
    {(showBusy || feedback || unsaved) && <aside key="alerts" className="eve-alerts" aria-label="当前活动状态">
      {showBusy && busy && <div role="status" className="eve-status"><span className="eve-spinning" aria-hidden="true"/><span>{busy.label} · {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</span>{busy.kind === 'generate' && <button className="eve-text-button" type="button" onClick={stop}>停止生成</button>}</div>}
      {feedback && <div className={feedback.kind === 'error' ? 'eve-error' : 'eve-message'} role={feedback.kind === 'error' ? 'alert' : 'status'}><span>{feedback.message}</span><button type="button" aria-label="关闭这条提示" onClick={() => setFeedback(undefined)}>×</button></div>}
      {unsaved && <section className="eve-unsaved"><p>这一幕的内容仍在当前页面，等待保存。</p><div className="eve-recovery-actions"><button className="eve-outline" disabled={!!busy} type="button" onClick={() => void retrySave()}>重试保存</button><button className="eve-text-button" disabled={!!busy} type="button" onClick={() => void leave()}>暂停并返回</button></div><details><summary>查看未保存内容</summary><textarea readOnly aria-label="可复制的未保存内容" value={JSON.stringify({ choices: unsaved.next.eve.choices, story: unsaved.next.eve.story }, null, 2)}/></details></section>}
    </aside>}
    <section key="film" className={`eve-film${step === 0 ? ' eve-title' : ''}`} aria-label="来我家过年">
      <div className="eve-stage">
        <EveArt step={step} digit={digit} guest={guest} verse={progress && selectedVerse(progress)} extra={!!progress?.choices.extra} give={progress?.choices.give}
          actorShape={progress?.story.feast?.actorShape} show={progress?.story.show} ink={unsaved && unsaved.next.id === session?.id && step === 11 ? unsaved.next.eve.choices.ink || [] : progress?.choices.ink || []}
          drawing={progress?.choices.drawing === 'custom' ? undefined : progress?.choices.drawing} replyDrawing={progress?.story.night?.replyDrawing}
          onInk={step === 11 && !historical && canAct ? points => void saveDrawing(points) : undefined}
          onAdvance={useHotspot ? () => choose(visibleOptions[0]) : undefined}/>
        <header className="eve-head">
          <button type="button" className="eve-back" onClick={back} aria-label={session && step > 0 ? '回到上一幕' : '返回'} disabled={busy?.kind === 'save'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5-7 7 7 7M7 12h13"/></svg></button>
          <span className="eve-clock">{digit ? `23:59:${60 - digit}` : step === 0 ? TIMES[0] : `${step >= 14 ? '初一' : '除夕'} · ${TIMES[step]}`}</span>
          <span aria-hidden="true" />
        </header>
        <div className="eve-titles">
          <div className="eve-track" aria-hidden="true">{step === 0 ? '✦' : Array.from({ length: 7 }, (_, i) => <i key={i} className={i < chapter(step) ? 'past' : i === chapter(step) ? 'now' : ''}/>)}</div>
          <h2>{digit ? '' : HEADINGS[step]}</h2>
          <div className="eve-sub" title={subtitle || undefined}>{subtitle}</div>
        </div>
      </div>
      <div className="eve-foot">
        {!session ? <>
          <div className="eve-cue">今年除夕，你想给谁开门？</div>
          <div className="eve-picker">
            {selectable.length > 6 && <input id="eve-find-guest" aria-label="搜索来宾" placeholder="搜索角色" value={query} onChange={event => setQuery(event.target.value)}/>}
            <div className="eve-guest-grid" role="group" aria-label="来宾">{visibleGuests.map(char => <button key={char.id} type="button" aria-pressed={selection === char.id} onClick={() => setSelection(char.id)} disabled={!canAct}>
              <span className="eve-avatar">{isImageValue(char.avatar) ? <TokenImg value={char.avatar} alt="" style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }}/> : char.avatar || char.name.slice(0, 1)}</span><span>{char.name}</span>
            </button>)}</div>
            {!selectable.length && <p className="eve-note">当前没有可邀请的来宾。</p>}
            {!!selectable.length && !visibleGuests.length && <p className="eve-note" role="status">没有找到符合名称的角色。</p>}
          </div>
          <div className="eve-options"><button type="button" disabled={!selected || !canAct} data-manual-relay-action="generate" onClick={() => void start()}>{selected ? `给${selected.name}开门` : '开门'}</button></div>
          <p className="eve-source">正常四批文字生成 · {sourceLabel}<br/>每批由你点按触发，按所选来源消耗额度，请求失败时可能按设置重试。</p>
        </> : <>
          <div className="eve-cue" aria-live="polite" aria-atomic="true" key={`${session.id}:${step}:${digit ? 'count' : ''}`}>
            {cue?.speaker && <b>{cue.speaker}</b>}
            {step === 9 && spokenLines.length ? <div className="eve-show-lines">{spokenLines.map((line, i) => <p key={i} style={{ animationDelay: `${i * .58}s` }}>{line}</p>)}</div>
              : <p>{spokenLines.join('\n') || '这一幕还没有可重温的正文。'}</p>}
          </div>
          <div className="eve-options">{visibleOptions.map((option, index) => <button key={`${step}:${index}`} type="button" className={option.secondary ? 'eve-pale' : ''} disabled={!canAct} data-manual-relay-action={generates(option) ? 'generate' : undefined} onClick={() => choose(option)}>{option.label}</button>)}</div>
          {generationPhase && <p className="eve-source">下一幕 · 一批文字生成 · {sourceLabel}{!busy && !unsaved && progress?.pending === generationPhase && <><br/>上次生成还未完成，点按即可继续。</>}</p>}
          {missingGuest && <p className="eve-note">原来的来宾已不可用，已保存的场景可以重温。</p>}
          {wrongScope && !missingGuest && <p className="eve-note">本场属于其他玩法，已保存的场景可以重温。</p>}
          <div className="eve-session-nav"><span>{readOnly ? '重温已保存的除夕' : `已保存 · ${HEADINGS[stepOf(session)]}`}</span><button type="button" className="eve-text-button" onClick={() => void leave()} disabled={busy?.kind === 'save'}>{readOnly || stepOf(session) === 15 ? '回到活动记录' : '暂停并返回'}</button></div>
        </>}
      </div>
    </section>
    {!session && <section className="eve-history"><div className="eve-history-head"><h2>以往的除夕</h2>{!loaded && <button type="button" onClick={() => void refresh()} className="eve-text-button">重新读取</button>}</div>
      {loaded && !sessions.length && <p className="eve-history-empty">今年的故事，还等着你开门。</p>}
      {sessions.map(row => {
        const modern = isEveSession(row);
        const guestAvailable = modern && characters.some(char => char.id === row.participants[0]);
        const available = guestAvailable && modern && row.eve.story.scopeKey === 'normal';
        const completed = modern && stepOf(row) === 15;
        const rowName = modern ? row.eve.guestName : row.participants.map(name).join('、');
        return <article className="eve-history-card" key={row.id}>
          <div className="eve-history-info"><span aria-hidden="true" className="eve-history-seal">{modern ? '年' : '昔'}</span><div><strong>{rowName}</strong><p>{modern ? HEADINGS[stepOf(row)] : `旧版包饺子 · ${STAGES[row.stage]}`} · {new Date(row.updatedAt).toLocaleDateString()}</p></div></div>
          {!guestAvailable && modern && <p className="eve-note">原来的来宾已不可用</p>}
          {guestAvailable && !available && <p className="eve-note">这场记录仅可重温</p>}
          <div className="eve-history-actions">
            {available && !completed && <button type="button" disabled={!canAct} onClick={() => void open(row, false)}>继续</button>}
            <button type="button" disabled={!canAct} onClick={() => void open(row, true)}>重温</button>
            {available && <button type="button" disabled={!canAct} onClick={() => { setSelection(row.participants[0]); setQuery(''); scroll.current?.scrollTo({ top: 0, behavior: 'smooth' }); }}>再开一场</button>}
            <button type="button" className="eve-delete" disabled={!canAct} onClick={() => void remove(row)}>删除</button>
          </div>
        </article>;
      })}
    </section>}
  </div>;
}
