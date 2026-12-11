import type { Message } from '../types';
import { idbRequest, idbTransaction, openDB } from './db';
import { MIND_STATION_STORE, isStationSession, stationAudioRange, stationPartRange, stationPartId, STATION_UNCATEGORIZED, normalizeStationExternalUrl, withoutStationPart, type MeditationCategory, type MeditationScript, type MeditationSegment, type StationVoiceSnapshot, type DecisionDraft, type MeditationRecipe, type MeditationRecording, type MindStationRecord, type Playbook, type StationFeedback, type StationSession } from './mindStationTypes';

async function stationWrite<T>(stores: string[], write: (rows: IDBObjectStore, tx: IDBTransaction) => Promise<T>, signal?: AbortSignal) {
  const db = await openDB();
  signal?.throwIfAborted();
  const tx = db.transaction([MIND_STATION_STORE, ...stores], 'readwrite');
  const done = idbTransaction(tx);
  const abort = () => { try { tx.abort(); } catch { /* Already settled. */ } };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const [result] = await Promise.all([write(tx.objectStore(MIND_STATION_STORE), tx), done]);
    return result;
  } catch (error) {
    abort();
    await done.catch(() => {});
    throw error;
  } finally {
    signal?.removeEventListener('abort', abort);
  }
}

export async function readStationLibrary() {
  await seedStationCategories();
  const db = await openDB();
  const tx = db.transaction([MIND_STATION_STORE, 'assets']);
  const [records, keys] = await Promise.all([
    idbRequest<MindStationRecord[]>(tx.objectStore(MIND_STATION_STORE).getAll()),
    idbRequest(tx.objectStore('assets').getAllKeys(stationAudioRange())),
  ]);
  return { records, audioIds: new Set(keys) };
}

export function saveStationRecords(records: MindStationRecord[], signal?: AbortSignal) {
  return stationWrite([], async rows => { for (const record of records) rows.put(record); }, signal);
}

// Each narrator owns a script ID, so draft audio, cleanup and shelf recordings stay independent.
export function openStationNarration(scriptId: string, narrator: { id: string; name: string }, signal?: AbortSignal) {
  return stationWrite([], async rows => {
    const records = await idbRequest<MindStationRecord[]>(rows.getAll());
    const scripts = records.filter((row): row is MeditationScript => row.kind === 'script');
    const source = scripts.find(row => row.id === scriptId);
    if (!source) throw new Error('找不到这份静坐词');
    const sourceScriptId = source.sourceScriptId ?? source.id;
    const existing = scripts.find(row => (row.sourceScriptId ?? row.id) === sourceScriptId && row.charId === narrator.id);
    if (existing) {
      const session = records.filter(isStationSession).filter(row => row.kind === 'meditation' && row.scriptId === existing.id)
        .sort((a, b) => a.createdAt - b.createdAt)[0];
      return { script: existing, session };
    }
    const script: MeditationScript = { ...source, id: crypto.randomUUID(), sourceScriptId, charId: narrator.id,
      segments: source.segments.map(withoutStationPart) };
    const session: StationSession = { kind: 'meditation', id: crypto.randomUUID(), scriptId: script.id,
      charId: narrator.id, charName: narrator.name, directionOrPrompt: script.direction, outputSummary: script.title, createdAt: Date.now() };
    rows.add(script);
    rows.add(session);
    return { script, session };
  }, signal);
}

export async function readStationAudio(recording: MeditationRecording): Promise<Blob | null> {
  const db = await openDB();
  const asset = await idbRequest(db.transaction('assets').objectStore('assets').get(recording.assetId));
  const blob = asset?.data?.blob;
  return recording.isComplete && blob instanceof Blob && blob.type.startsWith('audio/') && blob.size > 0 && blob.size === recording.size ? blob : null;
}

export async function saveStationAudio(recording: MeditationRecording, blob: Blob, sessionId?: string, signal?: AbortSignal) {
  if (!blob.size || blob.size !== recording.size) throw new Error('没有可保存的音频');
  await stationWrite(['assets'], async (rows, tx) => {
    const [previous, session, category] = await Promise.all([
      idbRequest(rows.get(recording.id)), sessionId ? idbRequest(rows.get(sessionId)) : undefined,
      recording.categoryId ? idbRequest(rows.get(recording.categoryId)) : undefined,
    ]);
    const assets = tx.objectStore('assets');
    assets.put({ id: recording.assetId, data: { blob } });
    rows.put({ ...recording, sourceUrl: safeStationSourceUrl(recording.sourceUrl), categoryId: category?.kind === 'category' ? category.id : recording.categoryId && STATION_UNCATEGORIZED, pinned: previous?.pinned ?? recording.pinned });
    if (session && isStationSession(session)) rows.put({ ...session, recordingId: recording.id });
    const [manifest, asset] = await Promise.all([idbRequest(rows.get(recording.id)), idbRequest(assets.get(recording.assetId))]);
    if (!manifest?.isComplete || asset?.data?.blob?.size !== recording.size) throw new Error('声音架读回失败');
  }, signal);
}

export function setStationPinned(id: string) {
  return stationWrite([], async rows => {
    const row = await idbRequest(rows.get(id)) as MindStationRecord | undefined;
    if (row?.kind === 'recording' || row?.kind === 'playbook') rows.put({ ...row, pinned: !row.pinned });
  });
}

export function deleteStationItem(item: Playbook | MeditationRecording) {
  return stationWrite(item.kind === 'recording' ? ['assets'] : [], async (rows, tx) => {
    rows.delete(item.id);
    if (item.kind === 'recording') tx.objectStore('assets').delete(item.assetId);
  });
}

export function saveStationRecipe(recipe: MeditationRecipe, replace: boolean) {
  return stationWrite([], async rows => {
    if (replace) {
      const previous = await idbRequest(rows.get(recipe.id)) as MeditationRecipe | undefined;
      if (previous?.kind !== 'recipe' || previous.version !== recipe.version) throw new Error('配方已在别处更新，请重新打开');
    }
    const next = { ...recipe, version: replace ? recipe.version + 1 : 1 };
    rows.put(next);
    return next;
  });
}

export function savePlaybook(draft: Playbook, replace: boolean, decision?: { id: string; draft: DecisionDraft }) {
  return stationWrite([], async rows => {
    const existing = await idbRequest(rows.get(draft.id)) as Playbook | undefined;
    if (replace && (!existing || existing.version !== draft.version)) throw new Error('办法已在别处修改，请重新打开');
    const time = Date.now();
    rows.put({ ...draft, version: replace ? draft.version + 1 : 1, updatedAt: time,
      reuseCount: existing?.reuseCount ?? 0, lastUsedAt: existing?.lastUsedAt,
      pinned: existing?.pinned ?? draft.pinned, createdAt: existing?.createdAt ?? time });
    if (decision) await updateDecisionRecord(rows, decision.id, decision.draft, draft.id);
  });
}

async function updateDecisionRecord(rows: IDBObjectStore, id: string, decision: DecisionDraft, playbookId?: string) {
  const session = await idbRequest(rows.get(id)) as StationSession | undefined;
  if (session?.kind !== 'decision_sim') throw new Error('推演已在别处变更，请重新打开');
  rows.put({ ...session, decision, playbookId: playbookId || session.playbookId });
}

export function saveStationDecision(id: string, decision: DecisionDraft) {
  return stationWrite([], rows => updateDecisionRecord(rows, id, decision));
}

export function reusePlaybook(id: string, session: StationSession) {
  return stationWrite([], async rows => {
    const [existing, playbook] = await Promise.all([idbRequest(rows.get(session.id)), idbRequest(rows.get(id))]);
    if (existing) return false;
    if (playbook?.kind !== 'playbook') throw new Error('这条办法已删除');
    rows.add({ ...session, directionOrPrompt: playbook.condition, outputSummary: [playbook.title, playbook.defaultAction, playbook.firstStep].join('\n') });
    rows.put({ ...playbook, reuseCount: playbook.reuseCount + 1, lastUsedAt: session.createdAt });
    return true;
  });
}

export function setStationFeedback(id: string, feedback: StationFeedback) {
  return stationWrite([], async rows => {
    const row = await idbRequest(rows.get(id));
    if (!row || !isStationSession(row) || row.feedback === feedback) return false;
    rows.put({ ...row, feedback });
    return true;
  });
}

export const stationSessionLabel: Record<StationSession['kind'], string> = {
  voice_line: '听一句话', meditation: '静坐', decision_sim: '抉择推演', playbook_reuse: '照用办法',
};

export function stationShareText(session: StationSession): string {
  const time = new Date(session.createdAt).toLocaleString('zh-CN');
  const notes: Record<StationSession['kind'], string> = {
    voice_line: '在回神小站请你说了一句话。',
    meditation: '在回神小站准备了一份静坐引导。',
    decision_sim: '在回神小站想了想接下来可以怎么做。推演里的情景是设想。',
    playbook_reuse: '在回神小站选用了之前存下的一条办法。',
  };
  return time + '，' + notes[session.kind] + (session.feedback ? '\n我当时的反馈是「' + session.feedback + '」。' : '');
}

export function shareStationSession(session: StationSession, text: string) {
  return stationWrite(['characters', 'messages'], async (rows, tx) => {
    const current = await idbRequest(rows.get(session.id)) as StationSession | undefined;
    if (!current || !isStationSession(current) || !current.charId || current.charId !== session.charId) throw new Error('这条留痕已变更');
    if (current.syncedToChatAt) return false;
    const target = await idbRequest(tx.objectStore('characters').get(current.charId));
    if (!target) throw new Error('这位角色已不在当前用户空间');
    const messages = tx.objectStore('messages');
    const deliveryId = 'mind-station:' + current.id;
    const shared = await idbRequest(messages.index('charId_deliveryId').get([current.charId, deliveryId])) as Message | undefined;
    const time = shared?.timestamp ?? Date.now();
    if (!shared) {
      const payload: Omit<Message, 'id'> = {
        charId: current.charId, role: 'user', type: 'text', timestamp: time,
        content: '【来自回神小站】\n' + text.trim(), metadata: { source: 'mind_station', deliveryId },
      };
      messages.add(payload);
    }
    rows.put({ ...current, syncedToChatAt: time });
    return !shared;
  });
}
export function deleteStationSession(id: string) {
  return stationWrite([], async rows => {
    const row = await idbRequest(rows.get(id));
    if (row && isStationSession(row)) rows.delete(id);
  });
}

function safeStationSourceUrl(raw?: string) {
  const url = normalizeStationExternalUrl(raw ?? '');
  if (raw?.trim() && !url) throw new Error('请填写无账号密码的 HTTP 或 HTTPS 绝对链接');
  return url;
}

function seedStationCategories() {
  return stationWrite([], async rows => {
    if (await idbRequest(rows.get(STATION_UNCATEGORIZED))) return;
    const defaults = [
      [STATION_UNCATEGORIZED, '未分类'], ['station-rest', '休息冥想'],
      ['station-night', '睡前放空'], ['station-breath', '正念呼吸'],
    ];
    for (const [id, name] of defaults) {
      if (!await idbRequest(rows.get(id))) rows.put({ kind: 'category', id, name });
    }
  });
}

export function saveStationCategory(category: MeditationCategory) {
  return stationWrite([], async rows => {
    if (category.id === STATION_UNCATEGORIZED || !category.name.trim()) throw new Error('请填写分类名');
    rows.put({ ...category, name: category.name.trim() });
  });
}

export function deleteStationCategory(id: string) {
  return stationWrite([], async rows => {
    if (id === STATION_UNCATEGORIZED) return;
    const entries = await idbRequest<MindStationRecord[]>(rows.getAll());
    if (!entries.some(row => row.id === id && row.kind === 'category')) return;
    for (const row of entries) {
      if ((row.kind === 'script' || row.kind === 'recording') && row.categoryId === id) {
        rows.put({ ...row, categoryId: STATION_UNCATEGORIZED });
      }
    }
    rows.delete(id);
  });
}

export function saveLongStationScript(script: MeditationScript, previous?: MeditationScript, session?: StationSession, signal?: AbortSignal) {
  return stationWrite(['assets'], async (rows, tx) => {
    const [stored, category] = await Promise.all([
      idbRequest(rows.get(script.id)), script.categoryId ? idbRequest(rows.get(script.categoryId)) : undefined,
    ]);
    if (previous && (stored?.kind !== 'script' || JSON.stringify(stored.segments) !== JSON.stringify(previous.segments))) {
      throw new Error('稿件已在别处更新，请重新打开');
    }
    const assets = tx.objectStore('assets');
    for (const part of previous?.segments ?? []) {
      if (!script.segments.some(next => next.id === part.id)) assets.delete(stationPartId(script.id, part.id));
    }
    const next = { ...script, sourceUrl: safeStationSourceUrl(script.sourceUrl), categoryId: category?.kind === 'category' ? category.id : STATION_UNCATEGORIZED };
    rows.put(next);
    if (session) rows.add(session);
    return next;
  }, signal);
}

export function readStationDraftAudio(scriptId: string) {
  return openDB().then(async db => {
    const assets = await idbRequest<{ id: string; data?: { blob?: Blob } }[]>(
      db.transaction('assets').objectStore('assets').getAll(stationPartRange(scriptId)),
    );
    return new Map(assets.flatMap(({ id, data }) => data?.blob instanceof Blob && data.blob.type.startsWith('audio/') && data.blob.size
      ? [[id, data.blob.size] as const] : []));
  });
}

export async function readStationPart(scriptId: string, part: MeditationSegment) {
  const id = stationPartId(scriptId, part.id);
  if (id !== part.partAssetId) return undefined;
  const db = await openDB();
  const asset = await idbRequest(db.transaction('assets').objectStore('assets').get(id));
  const blob = asset?.data?.blob;
  return blob instanceof Blob && blob.type.startsWith('audio/') && blob.size && blob.size === part.partSize ? blob : undefined;
}

export function saveStationPart(script: MeditationScript, part: MeditationSegment, blob: Blob, durationMs: number, voiceSnapshot: StationVoiceSnapshot) {
  return stationWrite(['assets'], async (rows, tx) => {
    const stored = await idbRequest(rows.get(script.id)) as MeditationScript | undefined;
    if (stored?.kind !== 'script') throw new Error('找不到这份稿件');
    const index = stored.segments.findIndex(row => row.id === part.id);
    const current = stored.segments[index];
    if (!current || stored.charId !== script.charId || current.text !== part.text || current.toneCue !== part.toneCue || current.speed !== part.speed) {
      throw new Error('这一段已修改，请重新打开后再录');
    }
    const partAssetId = stationPartId(script.id, part.id);
    const nextStart = stored.segments[index + 1]?.targetStartMs;
    const gapMs = !current.manualGap && current.targetStartMs !== undefined && nextStart !== undefined
      ? Math.round(Math.max(0, Math.min(60000, nextStart - current.targetStartMs - durationMs))) : current.gapMs;
    const segments = stored.segments.slice();
    segments[index] = { ...current, partAssetId, partSize: blob.size, partDurationMs: durationMs, voiceSnapshot, gapMs };
    const next = { ...stored, segments };
    const assets = tx.objectStore('assets');
    assets.put({ id: partAssetId, data: { blob } });
    rows.put(next);
    const written = await idbRequest(assets.get(partAssetId));
    if (written?.data?.blob?.size !== blob.size) throw new Error('制作分段读回失败');
    return next;
  });
}

export function clearStationDraftAudio(scriptId: string) {
  return stationWrite(['assets'], async (rows, tx) => {
    const stored = await idbRequest(rows.get(scriptId)) as MeditationScript | undefined;
    if (stored?.kind !== 'script') throw new Error('找不到这份稿件');
    const next = { ...stored, segments: stored.segments.map(withoutStationPart) };
    tx.objectStore('assets').delete(stationPartRange(scriptId));
    rows.put(next);
    return next;
  });
}

export function setStationRecordingCategory(id: string, categoryId: string) {
  return stationWrite([], async rows => {
    const [recording, category] = await Promise.all([idbRequest(rows.get(id)), idbRequest(rows.get(categoryId))]);
    if (recording?.kind === 'recording') rows.put({ ...recording, categoryId: category?.kind === 'category' ? category.id : STATION_UNCATEGORIZED });
  });
}
