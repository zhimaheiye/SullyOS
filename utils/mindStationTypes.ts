export const MIND_STATION_STORE = 'mind_station_records';
export const MIND_STATION_AUDIO_PREFIX = 'mindstation_audio_';
export const MIND_STATION_PART_PREFIX = 'mindstation_part_';
export const STATION_UNCATEGORIZED = 'uncategorized';

export interface MeditationCategory {
  kind: 'category';
  id: string;
  name: string;
}

export interface StationSourceLine {
  id: string;
  number?: string;
  startMs: number;
  endMs?: number;
  text: string;
}

interface MeditationSource {
  categoryId?: string;
  sourceUrl?: string;
  rawSubtitles?: string;
  sourceLines?: StationSourceLine[];
}

export interface RecipeSegment {
  role: string;
  label: string;
  guideInstruction: string;
  targetChars: number;
  defaultToneCue: string;
  defaultSpeed: number;
  defaultGapMs: number;
}

export interface MeditationRecipe {
  kind: 'recipe';
  id: string;
  version: number;
  name: string;
  directionHint: string;
  targetDurationMs: number;
  segments: RecipeSegment[];
}

export interface MeditationSegment {
  id: string;
  role: string;
  label: string;
  text: string;
  toneCue: string;
  speed: number;
  gapMs: number;
  manualGap?: boolean;
  sourceLineIds?: string[];
  targetStartMs?: number;
  partAssetId?: string;
  partSize?: number;
  partDurationMs?: number;
  voiceSnapshot?: StationVoiceSnapshot;
}

export interface MeditationScript extends MeditationSource {
  kind: 'script';
  id: string;
  sourceScriptId?: string;
  recipeId: string;
  recipeVersion: number;
  recipeSnapshot?: MeditationRecipe;
  charId: string;
  direction: string;
  title: string;
  segments: MeditationSegment[];
}

export interface RecordedSegment extends MeditationSegment {
  startMs: number;
  speechEndMs: number;
  endMs: number;
}

export interface StationVoiceSnapshot {
  provider: string;
  model: string;
  voice: string;
  speed: number;
  contentKey?: string;
}

export interface MeditationRecording extends MeditationSource {
  kind: 'recording';
  id: string;
  scriptId?: string;
  charId: string;
  charName: string;
  title: string;
  text?: string;
  voice: StationVoiceSnapshot;
  segments: RecordedSegment[];
  assetId: string;
  size: number;
  totalDurationMs: number;
  createdAt: number;
  isComplete: boolean;
  pinned: boolean;
}

export interface DecisionOption {
  title: string;
  nextTenMinScene: string;
  gain: string;
  cost: string;
}

export interface DecisionDraft {
  options: DecisionOption[];
  comment: string;
}

export interface Playbook {
  kind: 'playbook';
  id: string;
  title: string;
  keywords: string[];
  condition: string;
  defaultAction: string;
  firstStep: string;
  exception: string;
  pinned: boolean;
  charId?: string;
  sourceSessionId?: string;
  version: number;
  reuseCount: number;
  lastUsedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export type StationFeedback = '松了点' | '差不多' | '还想再待会儿' | '这次管用';

export interface StationSession {
  kind: 'voice_line' | 'meditation' | 'decision_sim' | 'playbook_reuse';
  id: string;
  charId?: string;
  charName?: string;
  directionOrPrompt: string;
  outputSummary: string;
  decision?: DecisionDraft;
  scriptId?: string;
  recordingId?: string;
  playbookId?: string;
  feedback?: StationFeedback;
  syncedToChatAt?: number;
  createdAt: number;
}

export type MindStationRecord = MeditationCategory | MeditationRecipe | MeditationScript | MeditationRecording | Playbook | StationSession;

export const isStationAudioId = (id: unknown): boolean =>
  typeof id === 'string' && id.startsWith(MIND_STATION_AUDIO_PREFIX);

export const isStationPartId = (id: unknown): boolean =>
  typeof id === 'string' && id.startsWith(MIND_STATION_PART_PREFIX);

export const stationPartId = (scriptId: string, partId: string) => MIND_STATION_PART_PREFIX + scriptId + '_' + partId;
export const stationPartRange = (scriptId?: string) => {
  const prefix = scriptId ? stationPartId(scriptId, '') : MIND_STATION_PART_PREFIX;
  return IDBKeyRange.bound(prefix, prefix + '￿');
};

export function withoutStationPart<T extends MeditationSegment>(part: T): T {
  const { partAssetId, partDurationMs, partSize, voiceSnapshot, ...rest } = part;
  return rest as T;
}

export function portableStationRecord(row: MindStationRecord): MindStationRecord {
  if (row?.kind === 'script' && Array.isArray(row.segments)) return { ...row, segments: row.segments.map(withoutStationPart) };
  if (row?.kind === 'recording' && Array.isArray(row.segments)) return { ...row, segments: row.segments.map(withoutStationPart) };
  return row;
}

export const isStationSession = (row: MindStationRecord): row is StationSession =>
  row.kind === 'voice_line' || row.kind === 'meditation' || row.kind === 'decision_sim' || row.kind === 'playbook_reuse';

export const stationAudioRange = () => IDBKeyRange.bound(MIND_STATION_AUDIO_PREFIX, MIND_STATION_AUDIO_PREFIX + '￿');

export function stationAudioKeys(db: IDBDatabase, parts = false): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const range = parts ? stationPartRange() : stationAudioRange();
    const request = db.transaction('assets').objectStore('assets').getAllKeys(range);
    request.onsuccess = () => resolve(request.result.filter((key): key is string => typeof key === 'string'));
    request.onerror = () => reject(request.error);
  });
}

export function patchStationAudio(assets: IDBObjectStore, row: { id: string; data?: unknown }) {
  if (!isStationAudioId(row.id)) return;
  const blob = typeof row.data === 'object' && row.data && 'blob' in row.data ? row.data.blob : undefined;
  if (!(blob instanceof Blob) || !blob.size || !blob.type.startsWith('audio/')) return;
  const recording = assets.transaction.objectStore(MIND_STATION_STORE).get(row.id.slice(MIND_STATION_AUDIO_PREFIX.length));
  recording.onsuccess = () => {
    const current = recording.result as MeditationRecording | undefined;
    if (current?.kind !== 'recording' || current.assetId !== row.id || !current.isComplete || current.size !== blob.size) return;
    const read = assets.get(row.id);
    read.onsuccess = () => {
      const saved = read.result?.data?.blob;
      if (!(saved instanceof Blob) || saved.size !== current.size || !saved.type.startsWith('audio/')) {
        assets.put({ id: row.id, data: { blob } });
      }
    };
  };
}

export function readStationLocalDrafts(db: IDBDatabase): Promise<Map<string, MeditationScript>> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(MIND_STATION_STORE).objectStore(MIND_STATION_STORE).getAll();
    request.onsuccess = () => resolve(new Map((request.result as MindStationRecord[]).flatMap(row =>
      row.kind === 'script' && row.segments.some(part => part.partAssetId) ? [[row.id, row] as const] : [])));
    request.onerror = () => reject(request.error);
  });
}

export function restoreStationLocalParts(row: MindStationRecord, local?: Map<string, MeditationScript>): MindStationRecord {
  const portable = portableStationRecord(row);
  if (portable.kind !== 'script' || !Array.isArray(portable.segments)) return portable;
  const previous = local?.get(portable.id);
  if (!previous || previous.charId !== portable.charId) return portable;
  const segments = portable.segments.map(part => {
    const old = previous.segments.find(item => item.id === part.id);
    if (!old || old.partAssetId !== stationPartId(portable.id, part.id)) return part;
    return { ...part, partAssetId: old.partAssetId, partSize: old.partSize, partDurationMs: old.partDurationMs, voiceSnapshot: old.voiceSnapshot };
  });
  return { ...portable, segments };
}

export function normalizeStationExternalUrl(raw: string) {
  try {
    const text = raw.trim();
    if (!/^https?:\/\//i.test(text)) return undefined;
    const url = new URL(text);
    if ((url.protocol === 'http:' || url.protocol === 'https:') && url.hostname && !url.username && !url.password) return url.href;
  } catch { /* Invalid absolute URL. */ }
  return undefined;
}
