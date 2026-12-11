import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowSquareOut, BookOpen, CaretDown, CaretRight, Check, Headphones, Leaf, ListBullets, Path, PencilSimple, Plant, Play, Plus, PushPin, Shuffle, SpeakerHigh, Trash, Waveform } from '@phosphor-icons/react';
import { useOS } from '../context/OSContext';
import { useConfirmDialog } from '../hooks/useConfirmDialog';
import { useLocalBackHandler } from '../hooks/useLocalBackHandler';
import type { CharacterProfile } from '../types';
import { trackEvent } from '../utils/analytics';
import { stripFishCuesForDisplay } from '../utils/fishAudioTts';
import { resolveTtsProvider } from '../utils/ttsProvider';
import { canSpeakInStation, checkMeditationSegment, checkRecipe, generateStationDecision, generateStationLine, generateStationScript,
  matchStationPlaybooks, newStationId, renderStationMeditation, rewriteStationSegment, stationRecipes, stationSegmentKey, stationVoiceSnapshot, synthesizeStationVoice } from '../utils/mindStationGeneration';
import { deleteStationItem, deleteStationSession, readStationLibrary, readStationAudio, reusePlaybook, savePlaybook, saveStationAudio, saveStationDecision, saveStationRecipe, saveStationRecords,
  openStationNarration, setStationFeedback, setStationPinned, setStationRecordingCategory, shareStationSession, stationSessionLabel, stationShareText } from '../utils/mindStationStore';
import { isStationSession, MIND_STATION_AUDIO_PREFIX, STATION_UNCATEGORIZED, type MeditationCategory, type DecisionDraft, type DecisionOption, type MeditationRecipe, type MeditationRecording,
  type MeditationScript, type MeditationSegment, type MindStationRecord, type Playbook, type StationFeedback, type StationSession } from '../utils/mindStationTypes';
import { DecisionCard, formatStationTime, PlaybookFields, RecipeFields, SegmentFields, StationAvatar, StationDrawer, StationField, StationNarratorSelect, StationPlayer, StationSectionTitle } from './mindStation/StationParts';
import { LongMeditationWorkbench, StationCategorySelect, StationSourceLink } from './mindStation/LongMeditationWorkbench';
import { useStationPlayer, type StationTrack } from './mindStation/useStationPlayer';
import './mindStation/station.css';
import StationAnswerBook from './mindStation/StationAnswerBook';

const tabs = [
  { id: 'home', label: '小站', icon: Leaf }, { id: 'meditation', label: '静坐', icon: Waveform },
  { id: 'decision', label: '抉择', icon: Path }, { id: 'history', label: '留痕', icon: ListBullets },
] as const;
type Tab = typeof tabs[number]['id'];
type Clip = { text: string; session: StationSession; track?: StationTrack; audioFailed?: boolean };
type DecisionState = { draft: DecisionDraft; clip: Clip };
type PlaybookEditor = { draft: Playbook; previous?: Playbook; newFromDecision?: boolean };
const inspirations = ['刚停下刷屏', '脑子停不下来', '睡前放空'];
const emptyOption: DecisionOption = { title: '', nextTenMinScene: '', gain: '', cost: '' };
const sessionIcons = { voice_line: Headphones, meditation: Waveform, decision_sim: Path, playbook_reuse: BookOpen };

const randomCharacter = (list: CharacterProfile[]) => list[Math.floor(Math.random() * list.length)]?.id;
const newSession = (kind: StationSession['kind'], char: CharacterProfile | undefined, directionOrPrompt: string, outputSummary: string): StationSession => ({
  id: newStationId(), kind, charId: char?.id, charName: char?.name, directionOrPrompt, outputSummary, createdAt: Date.now(),
});
const feedbackLabel = (error: unknown) => error instanceof Error ? error.message : '请稍后重试';

export default function MindStationApp() {
  const { characters, apiConfig, userProfile, closeApp, addToast } = useOS();
  const [charId, setCharId] = useState(() => randomCharacter(characters));
  const didPickInitialRef = useRef(Boolean(charId));
  useEffect(() => {
    if (didPickInitialRef.current || charId || characters.length === 0) return;
    didPickInitialRef.current = true;
    setCharId(randomCharacter(characters));
  }, [charId, characters]);
  const char = characters.find(item => item.id === charId);
  const voiced = !!char && canSpeakInStation(char, apiConfig);
  const [tab, setTab] = useState<Tab>('home');
  const [workbench, setWorkbench] = useState<{ scriptId?: string }>();
  const [shelfCategory, setShelfCategory] = useState('');
  const [selecting, setSelecting] = useState(false);
  const [records, setRecords] = useState<MindStationRecord[]>([]);
  const [audioIds, setAudioIds] = useState<Set<IDBValidKey>>(new Set());
  const [recordsReady, setRecordsReady] = useState(false);
  const [lineBackground, setLineBackground] = useState('');
  const [line, setLine] = useState<Clip>();
  const [direction, setDirection] = useState('');
  const [slow, setSlow] = useState(true);
  const [recipe, setRecipe] = useState(stationRecipes[0]);
  const [tuning, setTuning] = useState(false);
  const [script, setScript] = useState<MeditationScript>();
  const narrator = characters.find(item => item.id === script?.charId);
  const canNarrate = !!narrator && canSpeakInStation(narrator, apiConfig);
  const [scriptSession, setScriptSession] = useState<StationSession>();
  const [scriptDirty, setScriptDirty] = useState(false);
  const [question, setQuestion] = useState('');
  const [decisionMode, setDecisionMode] = useState<'simulation' | 'book'>('simulation');
  const [decision, setDecision] = useState<DecisionState>();
  const [adjusting, setAdjusting] = useState<Playbook>();
  const [suggesting, setSuggesting] = useState(false);
  const [reused, setReused] = useState<{ id: string; sessionId: string }>();
  const [editor, setEditor] = useState<PlaybookEditor>();
  const [share, setShare] = useState<{ session: StationSession; text: string }>();
  const [activity, setActivity] = useState('');
  const [storing, setStoring] = useState(false);
  const [historyView, setHistoryView] = useState<'timeline' | 'shelf'>('timeline');
  const operation = useRef<AbortController>();
  const localAction = useRef(false);
  const cache = useRef(new Map<string, Blob>());
  const reusedIds = useRef(new Map<string, string>());
  const alive = useRef(false);
  const refreshId = useRef(0);
  const main = useRef<HTMLElement>(null);
  const player = useStationPlayer();
  const { requestConfirm, confirmDialog } = useConfirmDialog({ portal: true });

  const refresh = async () => {
    const id = ++refreshId.current;
    const next = await readStationLibrary();
    if (alive.current && id === refreshId.current) {
      setRecords(next.records);
      setAudioIds(next.audioIds);
      setRecordsReady(true);
    }
  };
  useLayoutEffect(() => {
    alive.current = true;
    void refresh().catch(() => { if (alive.current) addToast('留痕暂时读不到', 'error'); });
    return () => { alive.current = false; operation.current?.abort(); };
  }, []);

  useEffect(() => { main.current?.scrollTo({ top: 0 }); }, [tab, historyView, workbench]);
  useLocalBackHandler(() => { setTab('home'); return true; }, 30, tab !== 'home');

  const recordings = records.filter((row): row is MeditationRecording => row.kind === 'recording').sort((a, b) => b.createdAt - a.createdAt);
  const categories = records.filter((row): row is MeditationCategory => row.kind === 'category');
  const longScripts = records.filter((row): row is MeditationScript => row.kind === 'script' && row.recipeId === 'station-imported');
  const draftsInProgress = longScripts.filter(script => !recordings.some(row => row.scriptId === script.id && audioIds.has(row.assetId) &&
    row.segments.length === script.segments.length && row.segments.every((part, index) => {
      const current = script.segments[index];
      return part.id === current.id && part.text === current.text && part.speed === current.speed && part.toneCue === current.toneCue && part.gapMs === current.gapMs;
    }))).length;
  const shelfRecordings = recordings.filter(row => !shelfCategory || (row.categoryId ?? STATION_UNCATEGORIZED) === shelfCategory);
  const playbooks = records.filter((row): row is Playbook => row.kind === 'playbook')
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.lastUsedAt ?? b.updatedAt) - (a.lastUsedAt ?? a.updatedAt));
  const sessions = records.filter(isStationSession).sort((a, b) => b.createdAt - a.createdAt);
  const presets = [...stationRecipes, ...records.filter((row): row is MeditationRecipe => row.kind === 'recipe')];
  const suggestions = matchStationPlaybooks(question, playbooks);
  const busy = !!activity || storing;

  const run = (label: string, task: (signal: AbortSignal) => Promise<void>, audio = false, failure = '这次没完成，请再试一次') => {
    if (operation.current || localAction.current) return;
    if (audio) player.prime();
    const controller = new AbortController();
    operation.current = controller;
    setActivity(label);
    void task(controller.signal).catch(() => {
      if (!controller.signal.aborted && alive.current) {
        trackEvent('回神小站操作失败');
        addToast(failure, 'error');
      }
    }).finally(() => {
      if (operation.current === controller) { operation.current = undefined; if (alive.current) setActivity(''); }
    });
  };

  const writeLocal = (write: () => Promise<void>) => {
    if (localAction.current) return;
    localAction.current = true;
    setStoring(true);
    void write().catch(error => { if (alive.current) addToast(feedbackLabel(error), 'error'); }).finally(() => {
      localAction.current = false;
      if (alive.current) setStoring(false);
    });
  };

  const chooseCharacter = (id: string) => {
    setSelecting(false);
    if (id === charId) return;
    operation.current?.abort();
    operation.current = undefined;
    player.clear();
    cache.current = new Map();
    setActivity('');
    setCharId(id);
    setLine(undefined);
    setScript(undefined);
    setScriptSession(undefined);
    setScriptDirty(false);
    setDecision(undefined);
    setTuning(false);
  };
  const pickAnotherCharacter = () => {
    const next = randomCharacter(characters.filter(item => item.id !== charId));
    if (next) chooseCharacter(next);
  };

  const speakClip = async (clip: Clip, speaker: CharacterProfile, signal: AbortSignal, update: (clip: Clip) => void) => {
    setActivity('正在准备声音');
    try {
      const blob = await synthesizeStationVoice(clip.text, speaker, apiConfig, signal);
      signal.throwIfAborted();
      const id = newStationId();
      const recording: MeditationRecording = {
        kind: 'recording', id, charId: speaker.id, charName: speaker.name, title: clip.session.kind === 'decision_sim' ? '抉择短评' : '小站原声', text: clip.text,
        voice: stationVoiceSnapshot(speaker, apiConfig), segments: [], assetId: MIND_STATION_AUDIO_PREFIX + id, size: blob.size,
        totalDurationMs: 0, createdAt: Date.now(), isComplete: true, pinned: false,
      };
      const track = { recording, blob, sessionId: clip.session.id };
      update({ ...clip, track, audioFailed: false });
      player.start(track);
    } catch {
      if (signal.aborted) return;
      update({ ...clip, audioFailed: true });
      trackEvent('回神小站声音失败');
    }
  };

  const askLine = () => {
    if (!char) return;
    run('正在想一句话', async signal => {
      const text = await generateStationLine({ char, user: userProfile, api: apiConfig, signal }, lineBackground.trim());
      const session = newSession('voice_line', char, lineBackground.trim(), stripFishCuesForDisplay(text));
      const clip = { text, session };
      setLine(clip);
      await saveStationRecords([session], signal);
      trackEvent('回神小站说一句');
      await refresh();
      if (voiced) await speakClip(clip, char, signal, setLine);
    }, voiced, '暂时没收到这句话，可以再试一次');
  };

  const generateMeditation = async () => {
    if (!char || busy) return;
    if (script && !await requestConfirm({ title: '换一份静坐词？', message: '成功后会在这里打开新稿，原稿仍可在留痕里找到。', confirmText: '生成新稿' })) return;
    run('正在写静坐词', async signal => {
      const next = await generateStationScript({ char, user: userProfile, api: apiConfig, signal }, recipe, direction.trim(), slow);
      const session = { ...newSession('meditation', char, next.direction, next.title), scriptId: next.id };
      await saveStationRecords([next, session], signal);
      cache.current = new Map();
      setScript(next);
      setScriptSession(session);
      setScriptDirty(false);
      trackEvent('回神小站生成静坐词');
      await refresh();
    }, false, '这次静坐词没写完，可以再试一次');
  };

  const editSegment = (part: MeditationSegment) => {
    setScript(old => old && { ...old, segments: old.segments.map(row => row.id === part.id ? part : row) });
    setScriptDirty(true);
  };

  const saveScript = async (draft: MeditationScript, signal?: AbortSignal) => {
    draft.segments.forEach(part => checkMeditationSegment(part));
    await saveStationRecords([draft], signal);
    setScriptDirty(false);
  };

  const changeSegment = async (part: MeditationSegment, rerecord: boolean) => {
    if (!script || !narrator || busy) return;
    if (!await requestConfirm({ title: rerecord ? '重录这一段？' : '换掉这段正文？',
      message: rerecord ? '只重新合成这一段。已经收藏的整轨会保留。' : '只改这一段，收到新正文后才替换。', confirmText: rerecord ? '重录' : '改写' })) return;
    run(rerecord ? '正在重录一段' : '正在改写一段', async signal => {
      const current = cache.current;
      if (rerecord) {
        checkMeditationSegment(part);
        const voice = stationVoiceSnapshot(narrator, apiConfig);
        const blob = await synthesizeStationVoice(part.text, narrator, apiConfig, signal, part);
        current.set(stationSegmentKey(part, voice), blob);
        addToast('这一段已重录，下次拼接会使用它', 'success');
      } else {
        const preset = script.recipeSnapshot ?? presets.find(item => item.id === script.recipeId && item.version === script.recipeVersion);
        const next = await rewriteStationSegment({ char: narrator, user: userProfile, api: apiConfig, signal }, script, part, preset?.segments.find(row => row.role === part.role));
        const updated = { ...script, segments: script.segments.map(row => row.id === part.id ? next : row) };
        await saveStationRecords([updated], signal);
        setScript(updated);
        setScriptDirty(false);
        await refresh();
      }
    }, false, rerecord ? '这段声音没有做好，可以单独重录' : '这段文字还没改好，原稿已保留');
  };

  const makeMeditation = (listen: boolean) => {
    if (!script || !narrator || !canNarrate) return;
    run('正在准备声音 · 0/' + script.segments.length, async signal => {
      await saveScript(script, signal);
      const workingCache = cache.current;
      const voice = stationVoiceSnapshot(narrator, apiConfig);
      const keys = new Set(script.segments.map(part => stationSegmentKey(part, voice)));
      for (const key of workingCache.keys()) if (!keys.has(key)) workingCache.delete(key);
      const { blob, timings, totalDurationMs, voice: snapshot } = await renderStationMeditation(script, narrator, apiConfig, workingCache, signal,
        count => { if (!signal.aborted) setActivity('正在准备声音 · ' + count + '/' + script.segments.length); });
      signal.throwIfAborted();
      const id = newStationId();
      const recording: MeditationRecording = { kind: 'recording', id, scriptId: script.id, charId: narrator.id, charName: narrator.name, title: script.title,
        voice: snapshot, segments: timings, assetId: MIND_STATION_AUDIO_PREFIX + id, size: blob.size, totalDurationMs, createdAt: Date.now(), isComplete: true, pinned: false };
      if (listen) player.start({ recording, blob, sessionId: scriptSession?.id });
      else {
        await saveStationAudio(recording, blob, scriptSession?.id, signal);
        await refresh();
        addToast('已经收进声音架，离线也能听', 'success');
      }
      trackEvent(listen ? '回神小站做好即听' : '回神小站提前做好');
    }, listen, '这次声音没准备好，已完成的分段可以复用');
  };

  const playSaved = (recording: MeditationRecording, sessionId?: string) => {
    run('正在读原声', async signal => {
      const blob = await readStationAudio(recording);
      signal.throwIfAborted();
      if (!blob) { addToast('本机缺少音频，可以从媒体备份补回', 'error'); return; }
      const linkedId = sessionId ?? sessions.filter(row => row.recordingId === recording.id).at(-1)?.id;
      player.start({ blob, recording, sessionId: linkedId }, () => trackEvent('回神小站播放收藏'));
    }, true);
  };

  const keepTrack = (track: StationTrack) => writeLocal(async () => {
    const time = player.track?.recording.id === track.recording.id ? player.duration * 1000 : 0;
    const recording = { ...track.recording, totalDurationMs: track.recording.totalDurationMs || time };
    await saveStationAudio(recording, track.blob, track.sessionId);
    trackEvent('回神小站收藏原声');
    await refresh();
    addToast('已收进声音架', 'success');
  });

  const setFeedback = (id: string, value: StationFeedback) => writeLocal(async () => {
    if (await setStationFeedback(id, value)) trackEvent('回神小站留下反馈');
    await refresh();
  });

  const usePlaybook = (book: Playbook) => writeLocal(async () => {
    const speaker = characters.find(item => item.id === book.charId) ?? char;
    const session = { ...newSession('playbook_reuse', speaker, book.condition, ''), id: reusedIds.current.get(book.id) || newStationId(), playbookId: book.id };
    reusedIds.current.set(book.id, session.id);
    const saved = await reusePlaybook(book.id, session);
    setReused({ id: book.id, sessionId: session.id });
    setSuggesting(false);
    setDecisionMode('simulation');
    setTab('decision');
    await refresh();
    if (saved) { trackEvent('回神小站照用办法'); addToast('这次照用已留痕', 'success'); }
  });

  const adjustPlaybook = (book: Playbook) => {
    setAdjusting(book);
    setQuestion(book.condition);
    setDecision(undefined);
    setSuggesting(false);
    setDecisionMode('simulation');
    setTab('decision');
    main.current?.scrollTo({ top: 0 });
  };

  const askDecision = async () => {
    if (!char || !question.trim() || busy) return;
    if (decision && !await requestConfirm({ title: '再想一遍？', message: '新推演成功后会打开新结果。原推演仍保存在留痕中。', confirmText: '重新推演' })) return;
    run('正在想两种走法', async signal => {
      setSuggesting(false);
      const draft = await generateStationDecision({ char, user: userProfile, api: apiConfig, signal }, question.trim(), adjusting);
      const session = { ...newSession('decision_sim', char, question.trim(), stripFishCuesForDisplay(draft.comment)), decision: draft };
      const clip = { session, text: draft.comment };
      setDecision({ draft, clip });
      await saveStationRecords([session], signal);
      trackEvent('回神小站完成推演');
      await refresh();
      if (voiced) await speakClip(clip, char, signal, next => setDecision(current => current && { ...current, clip: next }));
    }, voiced, '这次没有收到完整的两种走法，可以再试一次');
  };

  const updateDecision = (draft: DecisionDraft) => {
    if (!decision) return;
    setDecision({ ...decision, draft });
  };

  const openPlaybook = (option?: DecisionOption, previous?: Playbook) => {
    const suggestion = option?.title.trim() || '';
    const fallback: Playbook = { kind: 'playbook', id: newStationId(), title: '', keywords: [], condition: '', defaultAction: '', firstStep: '', exception: '',
      pinned: false, charId: char?.id, version: 1, reuseCount: 0, createdAt: Date.now(), updatedAt: Date.now() };
    const draft = { ...(previous || fallback) };
    if (option) {
      const keys = [...suggestion.split(/[\s，。！？、,.!?]+/), ...question.split(/[\s，。！？、,.!?]+/)]
        .map(word => word.trim()).filter(word => word.length >= 2 && word.length <= 16).slice(0, 4);
      Object.assign(draft, { title: suggestion, keywords: keys, condition: question.trim(), defaultAction: suggestion,
        firstStep: option.nextTenMinScene, sourceSessionId: decision?.clip.session.id });
    }
    setEditor({ draft, previous, newFromDecision: !!option });
  };

  const storePlaybook = (asNew: boolean) => {
    if (!editor) return;
    const draft = editor.draft;
    const replace = !!editor.previous && !asNew;
    const save = () => writeLocal(async () => {
      const title = draft.title.trim(), condition = draft.condition.trim(), defaultAction = draft.defaultAction.trim();
      if (!title || !condition || !defaultAction) { addToast('请填写标题、使用条件和做法', 'error'); return; }
      const id = asNew && editor.previous ? newStationId() : draft.id;
      await savePlaybook({ ...draft, id, title, condition, defaultAction,
        keywords: [...new Set(draft.keywords.map(word => word.trim()).filter(Boolean))].slice(0, 14),
      }, replace, decision && editor.newFromDecision ? { id: decision.clip.session.id, draft: decision.draft } : undefined);
      setEditor(undefined);
      await refresh();
      trackEvent('回神小站保存办法');
      addToast('办法已保存', 'success');
    });
    if (replace && editor.newFromDecision) {
      void requestConfirm({ title: '更新原办法？', message: '会保存这次修改，原来的使用次数会保留。', confirmText: '更新办法' }).then(ok => { if (ok) save(); });
    } else save();
  };

  const pin = (id: string) => writeLocal(async () => { await setStationPinned(id); await refresh(); });
  const remove = async (item: Playbook | MeditationRecording) => {
    if (!await requestConfirm({ title: item.kind === 'recording' ? '从声音架移除？' : '删除这个办法？',
      message: '已留下的历史会保留。', confirmText: '删除', variant: 'danger' })) return;
    writeLocal(async () => {
      await deleteStationItem(item);
      await refresh();
      addToast('已删除', 'success');
    });
  };

  const removeSession = async (session: StationSession) => {
    const keepsAudio = recordings.some(row => row.id === session.recordingId || (session.scriptId && row.scriptId === session.scriptId));
    if (!await requestConfirm({ title: '删除留痕？',
      message: keepsAudio ? '声音架里的原声会保留。已带回聊天的消息也会保留。' : '只删除这条时间线记录。稿件、办法和已带回聊天的消息会保留。',
      confirmText: '删除留痕', variant: 'danger' })) return;
    writeLocal(async () => {
      await deleteStationSession(session.id);
      setLine(current => current?.session.id === session.id ? undefined : current);
      setDecision(current => current?.clip.session.id === session.id ? undefined : current);
      setReused(current => current?.sessionId === session.id ? undefined : current);
      setScriptSession(current => current?.id === session.id ? undefined : current);
      setShare(current => current?.session.id === session.id ? undefined : current);
      if (session.playbookId && reusedIds.current.get(session.playbookId) === session.id) reusedIds.current.delete(session.playbookId);
      if (player.track?.sessionId === session.id) player.clear();
      await refresh();
      addToast('留痕已删除', 'success');
    });
  };

  const confirmShare = () => {
    if (!share || !share.text.trim()) return;
    writeLocal(async () => {
      const added = await shareStationSession(share.session, share.text);
      setShare(undefined);
      await refresh();
      if (added) trackEvent('回神小站带回聊天');
      addToast(added ? '已带回聊天' : '这条留痕已经带回聊天', 'success');
    });
  };

  const chooseDuration = (minutes: number) => {
    if (Math.round(recipe.targetDurationMs / 60000) !== minutes) setRecipe(stationRecipes.find(item => item.targetDurationMs === minutes * 60000) ?? stationRecipes[0]);
  };

  const saveRecipe = (replace: boolean) => writeLocal(async () => {
    checkRecipe(recipe);
    const next = await saveStationRecipe({ ...recipe, id: replace ? recipe.id : newStationId() }, replace);
    setRecipe(next);
    await refresh();
    addToast('配方已保存', 'success');
  });

  const openScript = async (session: StationSession, selected: MeditationScript) => {
    if (selected.recipeId === 'station-imported') {
      setWorkbench({ scriptId: selected.id });
      setTab('meditation');
      return;
    }
    setWorkbench(undefined);
    const target = characters.find(item => item.id === selected.charId);
    if (scriptDirty && !await requestConfirm({ title: '打开另一份静坐词？', message: '当前稿件还有未保存的微调。', confirmText: '打开选中的稿件' })) return;
    if (target) chooseCharacter(target.id);
    setScript(selected);
    setScriptSession(session);
    setScriptDirty(false);
    setDirection(selected.direction);
    cache.current = new Map();
    const preset = presets.find(item => item.id === selected.recipeId && item.version === selected.recipeVersion);
    if (preset) setRecipe(preset);
    setTab('meditation');
  };

  const plain = (text: string) => stripFishCuesForDisplay(text);
  const replayClip = (clip: Clip) => {
    if (!clip.track) return;
    player.prime();
    player.start(clip.track);
  };
  const clipActions = (clip: Clip, update: (clip: Clip) => void) => <div className="station-actions">
    {clip.audioFailed && voiced && char && <button disabled={busy} onClick={() => run('正在重试声音', signal => speakClip(clip, char, signal, update), true)}><SpeakerHigh size={16} />重试声音</button>}
    {clip.track && player.track?.recording.id !== clip.track.recording.id && <button disabled={busy} onClick={() => replayClip(clip)}><Play size={16} />播放这段原声</button>}
  </div>;

  const pinnedAudio = recordings.filter(item => audioIds.has(item.assetId)).sort((a, b) => Number(b.pinned) - Number(a.pinned)).slice(0, 2);
  const quickPlaybooks = playbooks.slice(0, 2);
  const reuseCard = playbooks.find(book => book.id === reused?.id);
  const shownRecording = player.track?.recording;
  const playerSaved = !!shownRecording && audioIds.has(shownRecording.assetId);
  const voiceStatus = !voiced ? '仅文字 · 未配音色' : resolveTtsProvider(apiConfig) === 'fishaudio' ? '鱼声就绪' : '语音就绪';

  return <div className="mind-station" data-statusbar-tone="dark">
    <audio ref={player.audioRef} {...player.audioEvents} preload="metadata" aria-hidden="true" />
    <header className="station-header">
      <div className="station-header-inner">
        <button className="station-icon station-back" aria-label="返回桌面" onClick={closeApp}><ArrowLeft size={21} /></button>
        <h1>回神小站</h1>
      </div>
    </header>

    <main ref={main} className="station-scroll">
      <div className="station-content">
        {tab === 'home' && <>
          <section className="station-hero">
            <div className="station-hero-mark">
              <span className="station-spark" aria-hidden="true">✧</span>
              <span className="station-seal"><Plant size={31} weight="duotone" /></span>
              <span className="station-spark" aria-hidden="true">✦</span>
            </div>
            <h2>暂别喧嚣，回到此刻</h2>
            <p>把滑屏停在指尖，听见熟悉的声音</p>
          </section>
          <section className="station-card station-invitation" aria-label="此刻开口">
            <div className="station-portrait">
              <StationAvatar char={char} />
              <div className="station-portrait-name"><strong>{char?.name || '等待选角'}</strong>
                <button className="station-text-button" onClick={() => setSelecting(true)} aria-haspopup="dialog">{char ? '换一位' : '选择角色'}<CaretDown size={14} /></button>
              </div>
              {char && <span className={voiced ? 'station-badge' : 'station-badge station-badge-neutral'}>{voiceStatus}</span>}
            </div>
            {!char && <p className="station-muted">可到神经链接添加角色，也可以先用已存的办法和原声。</p>}
            <details className="station-scene">
              <summary>留一句现在怎么了（可不填）</summary>
              <textarea rows={3} aria-label="留一句现在怎么了（可不填）" value={lineBackground} maxLength={500} onChange={event => setLineBackground(event.target.value)} />
            </details>
            {line && <div className="station-response">
              <blockquote className="station-quote" aria-live="polite">{plain(line.text)}</blockquote>
              {clipActions(line, setLine)}
            </div>}
            <button className="station-primary station-hero-action" disabled={!char || busy} onClick={askLine} data-manual-relay-action>
              {voiced ? <Headphones size={19} /> : <Leaf size={19} />}{line ? '换一句' : voiced ? '听 TA 说一句' : '让 TA 说一句'}
            </button>
          </section>
          <section className="station-shelf">
            <StationSectionTitle>或者换一种方式缓一缓</StationSectionTitle>
            <div className="station-list">
              <button className="station-record-link station-channel" onClick={() => { if (draftsInProgress) setWorkbench(current => current ?? {}); setTab('meditation'); }}>
                <span className="station-record-icon"><Waveform size={23} weight="duotone" /></span>
                <span className="station-record-copy"><strong>静坐片刻</strong><small>给一个方向，听 TA 用真实留白陪你坐一会儿</small></span>
                <span className="station-badge">{draftsInProgress ? `制作中 ${draftsInProgress} 份` : '2–4 分钟'}</span><CaretRight size={15} aria-hidden="true" />
              </button>
              <button className="station-record-link station-channel" onClick={() => setTab('decision')}>
                <span className="station-record-icon terra"><Path size={23} weight="duotone" /></span>
                <span className="station-record-copy"><strong>抉择路口</strong><small>卡住时摊开两条路，或直接照用存好的办法</small></span>
                <span className="station-badge terra">{playbooks.length} 条办法</span><CaretRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>
          {!!pinnedAudio.length && <section className="station-shelf">
            <StationSectionTitle>常备原声</StationSectionTitle>
            <div className="station-list">
              {pinnedAudio.map(item => <button className="station-record-link" key={item.id} disabled={busy} onClick={() => playSaved(item)}>
                <span className="station-record-icon"><Play size={19} weight="duotone" /></span>
                <span className="station-record-copy"><strong>{item.text ? plain(item.text) : item.title}</strong><small>{item.charName}</small></span>
                {item.pinned && <PushPin size={15} weight="fill" aria-label="已置顶" />}<CaretRight size={15} aria-hidden="true" />
              </button>)}
            </div>
          </section>}
          {!!quickPlaybooks.length && <section className="station-shelf">
            <StationSectionTitle>常用办法</StationSectionTitle>
            <div className="station-list">
              {quickPlaybooks.map(book => <button key={book.id} className="station-record-link" disabled={busy} onClick={() => usePlaybook(book)}>
                <span className="station-record-icon terra"><BookOpen size={20} weight="duotone" /></span>
                <span className="station-record-copy"><strong>{book.title}</strong><small>{book.firstStep || book.defaultAction}</small></span>
                <span className="station-badge terra">照用</span><CaretRight size={15} aria-hidden="true" />
              </button>)}
            </div>
          </section>}
        </>}

        {workbench && <div className="station-workbench-view" hidden={tab !== 'meditation'}><LongMeditationWorkbench key={workbench.scriptId ?? 'library'} visible={tab === 'meditation'}
          scripts={longScripts} categories={categories} sessions={sessions} initialId={workbench.scriptId} charId={charId}
          player={player} refresh={refresh} onClose={() => setWorkbench(undefined)} /></div>}
        {tab === 'meditation' && !workbench && <>
          <button className="station-record-link station-channel" disabled={busy} onClick={() => setWorkbench({})}>
            <span className="station-record-icon"><Waveform size={22} weight="duotone" /></span>
            <span className="station-record-copy"><strong>长篇冥想工作台</strong><small>导入字幕，分段录制，做成离线音轨</small></span>
            {!!draftsInProgress && <span className="station-badge">制作中 {draftsInProgress} 份</span>}<CaretRight size={15} aria-hidden="true" />
          </button>
          <section className="station-card station-invitation">
            <div className="station-stage-head">
              <span className="station-seal"><Waveform size={24} weight="duotone" /></span>
              <div className="station-stage-title"><h2>静坐引导</h2>{char && !voiced && <span className="station-quiet">仅文字 · 未配音色</span>}</div>
              <button className="station-text-button" onClick={() => setTuning(true)}>配方与微调</button>
            </div>
            <StationField label="想往哪个方向静一会儿" value={direction} onChange={setDirection} maxLength={140} />
            <div className="station-actions station-inspirations">{inspirations.map(label => <button key={label} aria-pressed={direction === label} onClick={() => setDirection(label)}>{label}</button>)}</div>
            <div className="station-settings">
              <fieldset><legend>时长</legend><div className="station-actions">{[2, 4].map(minutes => <button key={minutes} aria-pressed={recipe.targetDurationMs === minutes * 60000} onClick={() => chooseDuration(minutes)}>约 {minutes} 分钟</button>)}</div></fieldset>
              <fieldset><legend>节奏</legend><div className="station-actions"><button aria-pressed={slow} onClick={() => setSlow(true)}>舒缓慢语</button><button aria-pressed={!slow} onClick={() => setSlow(false)}>自然口吻</button></div></fieldset>
            </div>
            <button className="station-primary station-hero-action" disabled={!char || busy} onClick={() => void generateMeditation()} data-manual-relay-action><Waveform size={18} />生成冥想词</button>
          </section>
          {script ? <section className="station-shelf">
            <StationSectionTitle detail={scriptDirty && <span className="station-badge terra">有未保存的微调</span>}>{script.title}</StationSectionTitle>
            <StationNarratorSelect characters={characters} value={script.charId} disabled={busy || scriptDirty}
              onChange={nextNarrator => run('正在打开角色稿件', async signal => {
                const next = await openStationNarration(script.id, nextNarrator, signal);
                signal.throwIfAborted();
                cache.current = new Map();
                setScript(next.script);
                setScriptSession(next.session);
                await refresh();
              })} />
            <ol className="station-rhythm">
              {script.segments.map((part, index) => <li className="station-script-part" key={part.id}>
                <span className="station-step" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <div className="station-record-copy">
                  <div className="station-row station-wrap">
                    <h3>{part.label}</h3>
                    <div className="station-badges">
                      {Number.isFinite(part.gapMs) && <span className="station-badge station-badge-neutral">停顿 {part.gapMs / 1000} 秒</span>}
                      {Number.isFinite(part.speed) && <span className="station-badge">{part.speed < .95 ? '慢语' : `${part.speed}×`}</span>}
                    </div>
                  </div>
                  <p>{plain(part.text)}</p>
                </div>
              </li>)}
            </ol>
            {!canNarrate && <p className="station-muted">当前朗读角色未配置可用语音。</p>}
            {canNarrate && <div className="station-actions station-rhythm-actions">
              <button className="station-primary" disabled={busy} onClick={() => makeMeditation(true)}><Play size={18} />现在听</button>
              <button disabled={busy} onClick={() => makeMeditation(false)}><Headphones size={17} />提前做好存声音架</button>
            </div>}
          </section> : <div className="station-blank-stage">
            <span className="station-seal"><Waveform size={25} weight="duotone" /></span>
            <p>写下此刻想朝哪个方向静一会儿，<br />TA 会把整段词拆成呼吸与留白</p>
          </div>}
        </>}

        {tab === 'decision' && <div className="station-history-tabs" role="group" aria-label="抉择方式">
          <button aria-pressed={decisionMode === 'simulation'} onClick={() => setDecisionMode('simulation')}><Path size={17} />两路推演</button>
          <button aria-pressed={decisionMode === 'book'} onClick={() => setDecisionMode('book')}><BookOpen size={17} />答案之书</button>
        </div>}
        <StationAnswerBook visible={tab === 'decision' && decisionMode === 'book'} />
        {tab === 'decision' && decisionMode === 'simulation' && <>
          <section className="station-card station-invitation">
            <div className="station-stage-head">
              <span className="station-seal terra"><Path size={24} weight="duotone" /></span>
              <div className="station-stage-title"><h2>停在分岔口</h2></div>
            </div>
            {adjusting && <div className="station-context"><p><strong>{adjusting.title}</strong><br />{adjusting.defaultAction}</p>
              <button className="station-icon" aria-label="取消带入旧办法" onClick={() => setAdjusting(undefined)}>清除</button></div>}
            <div className="station-suggestion-anchor" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSuggesting(false); }}>
              <label className="station-field"><span>现在卡在哪里</span><textarea rows={4} value={question} maxLength={1500}
                onFocus={() => setSuggesting(true)} onChange={event => { setQuestion(event.target.value); setSuggesting(true); }}
                onKeyDown={event => { if (event.key === 'Escape' && suggesting) { event.stopPropagation(); setSuggesting(false); } }} /></label>
              {suggesting && !!suggestions.length && <div className="station-suggestions" aria-label="匹配的常用办法"
                onMouseDown={event => event.preventDefault()}
                onPointerDown={event => {
                  if (event.target instanceof Element && event.target.closest('button')) event.preventDefault();
                }}>
                {suggestions.map(({ playbook, match }) => <div key={playbook.id}>
                  <div className="station-row station-wrap"><strong>{playbook.title}</strong><span className="station-match">{match}</span></div>
                  <p>{playbook.condition} · {playbook.defaultAction}</p>
                  <div className="station-actions"><button className="station-primary" disabled={busy} onClick={() => usePlaybook(playbook)}>这次照用</button>
                    <button disabled={busy} onClick={() => adjustPlaybook(playbook)}>带入微调</button></div>
                </div>)}
              </div>}
              <button className="station-primary station-hero-action" disabled={busy || !char || !question.trim()}
                onMouseDown={event => { if (suggesting && suggestions.length) event.preventDefault(); }}
                onPointerDown={event => { if (suggesting && suggestions.length) event.preventDefault(); }}
                onClick={() => void askDecision()} data-manual-relay-action><Path size={18} />让 TA 摊开两条路看看</button>
            </div>
          </section>
          {reused && reuseCard && <section className="station-card station-adopted">
            <h2><Check size={18} />{reuseCard.title}</h2><p>{reuseCard.defaultAction}</p>
            {reuseCard.firstStep && <p>{reuseCard.firstStep}</p>}
            {reuseCard.exception && <p className="station-muted">{reuseCard.exception}</p>}
            <div className="station-actions">
              <button aria-pressed={sessions.find(item => item.id === reused.sessionId)?.feedback === '这次管用'} disabled={storing} onClick={() => setFeedback(reused.sessionId, '这次管用')}>这次管用</button>
              <button disabled={busy} onClick={() => adjustPlaybook(reuseCard)}>今天情况不同</button>
            </div>
          </section>}
          {decision && <section className="station-shelf">
            <StationSectionTitle>接下来可以怎么做</StationSectionTitle>
            <div className="station-decision-grid">
              {decision.draft.options.map((option, index) => <DecisionCard key={index} option={option} label={['路径一', '路径二', '折中'][index]} tone={index === 0 ? 'sage' : index === 1 ? 'terra' : 'neutral'}
                onChange={value => updateDecision({ ...decision.draft, options: decision.draft.options.map((row, i) => i === index ? value : row) })}
                onSave={() => openPlaybook(option, adjusting)} />)}
            </div>
            <div className="station-response">
              <blockquote className="station-quote">{plain(decision.draft.comment)}</blockquote>
              {clipActions(decision.clip, next => setDecision(current => current && { ...current, clip: next }))}
            </div>
            <div className="station-actions">
              {decision.draft.options.length < 3 && <button className="station-text-button" onClick={() => updateDecision({ ...decision.draft, options: [...decision.draft.options, emptyOption] })}><Plus size={16} />补一个折中做法</button>}
              <button className="station-text-button" disabled={busy} onClick={() => writeLocal(async () => {
                await saveStationDecision(decision.clip.session.id, decision.draft);
                await refresh();
                addToast('推演已保存', 'success');
              })}>保存推演修改</button>
            </div>
          </section>}
          <section className="station-shelf">
            <StationSectionTitle detail={<button onClick={() => openPlaybook()}><Plus size={16} />新建</button>}>
              常用办法 <span className="station-badge terra">{playbooks.length} 条</span>
            </StationSectionTitle>
            {!playbooks.length && <div className="station-empty">{recordsReady ? <>又在犹豫要不要休息、先睡还是再看一会儿……<br />存下管用过一次的办法，下次输入关键字就能直接照用。</> : '正在读取…'}</div>}
            <div className="station-list">
              {playbooks.map(book => <article className="station-record" key={book.id}>
                <div className="station-record-head">
                  <span className="station-record-icon terra"><BookOpen size={21} weight="duotone" /></span>
                  <div className="station-record-copy"><h3>{book.title}</h3><span className="station-badge station-badge-neutral">已用 {book.reuseCount} 次</span></div>
                  <button className="station-pin" aria-pressed={book.pinned} aria-label={book.pinned ? '取消置顶' : '置顶到小站'} onClick={() => pin(book.id)}><PushPin size={18} weight={book.pinned ? 'fill' : 'regular'} /></button>
                </div>
                <div className="station-badges">{book.keywords.filter(Boolean).map((keyword, index) => <span key={index} className="station-badge terra">{keyword}</span>)}</div>
                <p className="station-muted">{book.condition}</p><p>{book.defaultAction}</p>
                <div className="station-actions"><button className="station-primary" disabled={busy} onClick={() => usePlaybook(book)}>这次照用</button>
                  <button disabled={busy} onClick={() => adjustPlaybook(book)}>今天情况不同</button>
                  <button className="station-icon" aria-label="编辑办法" onClick={() => openPlaybook(undefined, book)}><PencilSimple size={17} /></button>
                  <button className="station-icon" aria-label="删除办法" onClick={() => void remove(book)}><Trash size={17} /></button></div>
              </article>)}
            </div>
          </section>
        </>}

        {tab === 'history' && <>
          <div className="station-history-tabs" role="group" aria-label="留痕分类">
            <button aria-pressed={historyView === 'timeline'} onClick={() => setHistoryView('timeline')}><ListBullets size={17} />时间线</button>
            <button aria-pressed={historyView === 'shelf'} onClick={() => setHistoryView('shelf')}><Headphones size={17} />声音架</button>
          </div>
          {historyView === 'timeline' && <section className="station-shelf" aria-label="时间线">
            <StationSectionTitle detail={<span className="station-badge station-badge-neutral">{sessions.length} 条</span>}>时间线</StationSectionTitle>
            {!sessions.length && <div className="station-empty">{recordsReady ? '说过的话、坐过的片刻，会留在这里。' : '正在读取…'}</div>}
            <div className="station-list">
              {sessions.map(item => {
                const savedScript = records.find((row): row is MeditationScript => row.kind === 'script' && row.id === item.scriptId);
                const savedAudio = recordings.find(row => row.id === item.recordingId);
                const present = characters.some(row => row.id === item.charId);
                const Icon = sessionIcons[item.kind];
                return <article className="station-record" key={item.id}>
                  <div className="station-record-head">
                    <span className={'station-record-icon' + (item.kind === 'decision_sim' || item.kind === 'playbook_reuse' ? ' terra' : '')}><Icon size={21} weight="duotone" /></span>
                    <div className="station-record-copy">
                      <h3>{stationSessionLabel[item.kind]}</h3>
                      <div className="station-record-meta">{item.charName && <span>{item.charName}</span>}
                        <time dateTime={new Date(item.createdAt).toISOString()}>{new Date(item.createdAt).toLocaleString('zh-CN')}</time>
                      </div>
                    </div>
                  </div>
                  {item.directionOrPrompt && <p className="station-muted">{item.directionOrPrompt}</p>}
                  <p className="station-history-text">{item.outputSummary}</p>
                  {item.decision && <details className="station-details"><summary>查看推演 <CaretDown size={15} /></summary>
                    {item.decision.options.map((option, index) => <div className="station-inset" key={index}>
                      <h3>{option.title}</h3><p>{option.nextTenMinScene}</p><p>{option.gain}</p><p>{option.cost}</p>
                    </div>)}
                  </details>}
                  <div className="station-badges">
                    {item.feedback && <span className="station-badge terra">{item.feedback}</span>}
                    {item.syncedToChatAt && <span className="station-badge"><Check size={13} />已带回聊天</span>}
                  </div>
                  <div className="station-actions">
                    {savedScript && <button disabled={busy} onClick={() => void openScript(item, savedScript)}>打开静坐词</button>}
                    {savedAudio && <button disabled={busy || !audioIds.has(savedAudio.assetId)} onClick={() => playSaved(savedAudio, item.id)}><Play size={16} />播放收藏</button>}
                    {!item.syncedToChatAt && present && <button disabled={storing} onClick={() => setShare({ session: item, text: stationShareText(item) })}><ArrowSquareOut size={17} />把这次带回聊天</button>}
                    <button disabled={busy} onClick={() => void removeSession(item)}><Trash size={16} />删除留痕</button>
                  </div>
                </article>;
              })}
            </div>
          </section>}
          {historyView === 'shelf' && <section className="station-shelf" aria-label="声音架">
            <StationSectionTitle detail={<span className="station-badge station-badge-neutral">{shelfRecordings.length} 段</span>}>声音架</StationSectionTitle>
            {!!recordings.some(row => row.categoryId) && <label className="station-field"><span>筛选声音分类</span><select value={shelfCategory} onChange={e => setShelfCategory(e.target.value)}>
              <option value="">全部分类</option><option value={STATION_UNCATEGORIZED}>未分类</option>
              {categories.filter(row => row.id !== STATION_UNCATEGORIZED).map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select></label>}
            {!shelfRecordings.length && <div className="station-empty">{recordsReady ? '把想再听的原声收进来，下次可以直接听。' : '正在读取…'}</div>}
            <div className="station-list">
              {shelfRecordings.map(recording => <article className="station-record" key={recording.id}>
                <div className="station-record-head">
                  <span className="station-record-icon"><Headphones size={21} weight="duotone" /></span>
                  <div className="station-record-copy">
                    <h3>{recording.title}</h3>
                    <div className="station-record-meta"><span>{recording.charName}</span>
                      {recording.totalDurationMs > 0 && <span>{formatStationTime(recording.totalDurationMs / 1000)}</span>}
                      <span className={audioIds.has(recording.assetId) ? 'station-badge' : 'station-badge station-badge-neutral'}>{audioIds.has(recording.assetId) ? '离线可听' : '待补音频'}</span>
                    </div>
                  </div>
                  <button className="station-pin" aria-pressed={recording.pinned} aria-label={recording.pinned ? '取消置顶' : '置顶原声'} onClick={() => pin(recording.id)}><PushPin size={18} weight={recording.pinned ? 'fill' : 'regular'} /></button>
                </div>
                {recording.text && <p>{plain(recording.text)}</p>}
                <StationSourceLink url={recording.sourceUrl} />
                {recording.categoryId && <StationCategorySelect label="声音分类" categories={categories} value={recording.categoryId} onChange={id => writeLocal(async () => {
                  await setStationRecordingCategory(recording.id, id);
                  await refresh();
                })} />}
                <div className="station-actions"><button className="station-primary" disabled={busy || !audioIds.has(recording.assetId)} onClick={() => playSaved(recording)}><Play size={17} />播放收藏</button>
                  <button className="station-icon" aria-label="删除原声" onClick={() => void remove(recording)}><Trash size={17} /></button></div>
              </article>)}
            </div>
          </section>}
        </>}
      </div>
    </main>

    <footer className="station-footer">
      {activity && <div className="station-working" role="status"><span />{activity}</div>}
      <StationPlayer player={player} char={characters.find(item => item.id === shownRecording?.charId)} saved={playerSaved} saving={storing}
        onSave={() => { if (player.track) keepTrack(player.track); }} onFeedback={value => { if (player.track?.sessionId) setFeedback(player.track.sessionId, value); }}
        feedback={sessions.find(item => item.id === player.track?.sessionId)?.feedback} />
      <nav className="station-nav" aria-label="回神小站">
        {tabs.map(({ id, label, icon: Icon }) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
          <Icon size={20} weight={tab === id ? 'fill' : 'regular'} />{label}
        </button>)}
      </nav>
    </footer>

    {selecting && <StationDrawer title="这次和谁一起" onClose={() => setSelecting(false)}>
      <button disabled={characters.length < 2} onClick={pickAnotherCharacter}><Shuffle size={18} />再抽一位</button>
      {!characters.length && <p className="station-muted">当前用户空间还没有角色。</p>}
      <div className="station-list">
        {characters.map(item => <button className="station-list-row" aria-pressed={item.id === charId} key={item.id} onClick={() => chooseCharacter(item.id)}>
          <StationAvatar char={item} /><span className="station-grow">{item.name}</span>{item.id === charId && <Check size={18} />}
        </button>)}
      </div>
    </StationDrawer>}

    {tuning && <StationDrawer title="配方与微调" onClose={() => setTuning(false)}>
      <label className="station-field"><span>当前配方</span><select value={recipe.id} disabled={busy} onChange={event => {
        const next = presets.find(item => item.id === event.target.value);
        if (next) setRecipe(next);
      }}>{presets.map(item => <option key={item.id} value={item.id}>约 {item.targetDurationMs / 60000} 分钟 · {item.name}</option>)}</select></label>
      {recipe.directionHint && <p className="station-muted">{recipe.directionHint}</p>}
      <RecipeFields recipe={recipe} onChange={setRecipe} onSave={() => saveRecipe(false)} />
      {presets.some(item => item.id === recipe.id && !stationRecipes.some(base => base.id === item.id)) && <button disabled={busy} onClick={() => {
        void requestConfirm({ title: '更新此配方？', message: '之后生成静坐词会使用新版本，保存过的稿件和声音仍保留。', confirmText: '更新配方' }).then(ok => { if (ok) saveRecipe(true); });
      }}>更新此配方</button>}
      {script && <>
        <h3>{script.title}</h3>
        {!!activity && <p className="station-muted" role="status">{activity}</p>}
        <fieldset disabled={busy} className="station-edit-segments">
          {script.segments.map(part => <SegmentFields key={part.id} part={part} onChange={editSegment}>
            <button disabled={!narrator} onClick={() => void changeSegment(part, false)} data-manual-relay-action>改写这一段</button>
            {canNarrate && <button onClick={() => void changeSegment(part, true)}>重录这一段</button>}
          </SegmentFields>)}
          <button className="station-primary" disabled={!scriptDirty} onClick={() => writeLocal(async () => {
            await saveScript(script); await refresh(); addToast('微调已保存', 'success');
          })}>保存微调</button>
        </fieldset>
      </>}
    </StationDrawer>}

    {editor && <StationDrawer title={editor.previous && !editor.newFromDecision ? '编辑办法' : '存为常用办法'} onClose={() => setEditor(undefined)}>
      <PlaybookFields value={editor.draft} onChange={draft => setEditor(current => current && { ...current, draft })} />
      <div className="station-actions">
        <button className="station-primary" disabled={busy} onClick={() => storePlaybook(!editor.previous)}>{editor.newFromDecision && editor.previous ? '更新原办法' : '保存办法'}</button>
        {editor.newFromDecision && editor.previous && <button disabled={busy} onClick={() => storePlaybook(true)}>另存新办法</button>}
      </div>
    </StationDrawer>}

    {share && <StationDrawer title="把这次带回聊天" onClose={() => setShare(undefined)}>
      <p className="station-muted">确认后，这段会发到与{share.session.charName || '该角色'}的主聊天，附上「来自回神小站」来源。</p>
      <StationField label="将写入聊天的内容" multiline value={share.text} maxLength={800} onChange={text => setShare({ ...share, text })} />
      <button className="station-primary" disabled={storing || !share.text.trim()} onClick={confirmShare}>确认带回</button>
    </StationDrawer>}
    {confirmDialog}
  </div>;
}
