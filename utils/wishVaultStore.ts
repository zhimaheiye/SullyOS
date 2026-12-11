import { idbRequest, idbTransaction, openDB } from './db';
import { sanitizeWishVaultSvg } from './wishVaultSvg';
import {
  WISH_AUDIO_PREFIX, WISH_IMAGE_PREFIX, WISH_VAULT_STORE, charWishLimits, cleanCharWishText, defaultCategories, goalEnded, matchesWishMedia, wishLocked,
  type Category, type CharWish, type CharWishText, type Goal, type LapseLesson, type Log, type Outcome, type SavedLine, type Turn, type Wish,
  type WishDetails, type WishMedia, type WishMediaAsset, type WishVaultRecord,
} from './wishVaultTypes';

async function write<T>(change: (rows: IDBObjectStore, assets: IDBObjectStore) => Promise<T>) {
  const db = await openDB();
  const tx = db.transaction([WISH_VAULT_STORE, 'assets'], 'readwrite');
  const done = idbTransaction(tx);
  try {
    const [result] = await Promise.all([change(tx.objectStore(WISH_VAULT_STORE), tx.objectStore('assets')), done]);
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* Transaction already settled. */ }
    await done.catch(() => {});
    throw error;
  }
}

export async function readWishVault() {
  const db = await openDB();
  const rows = await idbRequest<WishVaultRecord[]>(db.transaction(WISH_VAULT_STORE).objectStore(WISH_VAULT_STORE).getAll());
  return rows;
}
export const categoriesOf = (rows: WishVaultRecord[]) => {
  const stored = rows.filter((row): row is Category => row.kind === 'category');
  return [...defaultCategories.filter(item => !stored.some(row => row.id === item.id)), ...stored].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
};

async function unchanged(rows: IDBObjectStore, record: WishVaultRecord) {
  const previous = await idbRequest<WishVaultRecord | undefined>(rows.get(record.id));
  if ((previous?.version ?? 0) !== record.version || previous && previous.kind !== record.kind) {
    throw new Error('这条记录已在别处更新，请重新打开后再试');
  }
  return previous;
}
const save = <T extends WishVaultRecord>(rows: IDBObjectStore, row: T): T => {
  const next = { ...row, version: row.version + 1 };
  rows.put(next);
  return next;
};

export function saveWishRecords(records: WishVaultRecord[]) {
  return write(async rows => {
    await Promise.all(records.map(record => unchanged(rows, record)));
    return records.map(record => save(rows, record));
  });
}

export function createCharWish(author: Pick<CharWish, 'charId' | 'charName'>, draft: CharWishText, signal: AbortSignal) {
  return write(async rows => {
    const text = cleanCharWishText(draft.title, draft.details);
    signal.throwIfAborted();
    return save<CharWish>(rows, { ...author, ...text, id: crypto.randomUUID(), kind: 'char_wish', version: 0, createdAt: Date.now() });
  });
}

async function currentCharWish(rows: IDBObjectStore, wish: CharWish) {
  const current = await unchanged(rows, wish);
  if (current?.kind !== 'char_wish') throw new Error('这条角色愿望已不存在');
  return current;
}

export function editCharWish(wish: CharWish, draft: CharWishText, signal: AbortSignal) {
  return write(async rows => {
    const current = await currentCharWish(rows, wish);
    const text = cleanCharWishText(draft.title, draft.details);
    signal.throwIfAborted();
    return save(rows, { ...current, ...text });
  });
}

export function completeCharWish(wish: CharWish, memory: string, signal: AbortSignal) {
  return write(async rows => {
    const current = await currentCharWish(rows, wish);
    if (current.completedAt !== undefined) throw new Error('这条愿望已经完成');
    const note = memory.trim();
    if (note.length > charWishLimits.memory) throw new Error(`回忆最多 ${charWishLimits.memory} 字`);
    signal.throwIfAborted();
    return save(rows, { ...current, completedAt: Date.now(), memory: note || undefined });
  });
}

export function reopenCharWish(wish: CharWish, signal: AbortSignal) {
  return write(async rows => {
    const current = await currentCharWish(rows, wish);
    if (current.completedAt === undefined) throw new Error('这条愿望已经重新打开');
    signal.throwIfAborted();
    return save(rows, { ...current, completedAt: undefined });
  });
}

export function deleteCharWish(wish: CharWish, signal: AbortSignal) {
  return write(async rows => {
    const current = await currentCharWish(rows, wish);
    signal.throwIfAborted();
    rows.delete(current.id);
  });
}

export function createWishGoal(goal: Goal) {
  return write(async rows => {
    const existing = await idbRequest<WishVaultRecord[]>(rows.getAll());
    if (existing.some(row => row.kind === 'goal' && !goalEnded(row, Date.now()))) throw new Error('先结束当前冲刺，再开启新的一段');
    return save(rows, goal);
  });
}

async function detach(assets: IDBObjectStore, recordId: string, prefix: string, media?: WishMedia) {
  if (!media?.assetId.startsWith(prefix)) return;
  const asset = await idbRequest<WishMediaAsset | undefined>(assets.get(media.assetId));
  if (asset?.data?.recordId === recordId) assets.delete(media.assetId);
}

function attach(assets: IDBObjectStore, recordId: string, prefix: string, blob: Blob): WishMedia {
  const media = { assetId: prefix + crypto.randomUUID(), type: blob.type, size: blob.size };
  if (!matchesWishMedia(media, media.assetId, blob)) throw new Error('媒体文件格式无效');
  assets.add({ id: media.assetId, data: { recordId, blob } } satisfies WishMediaAsset);
  return media;
}

export function saveWish(wish: Wish, artwork?: { blob: Blob } | { svg: string } | { reset: true }) {
  const svg = artwork && 'svg' in artwork ? sanitizeWishVaultSvg(artwork.svg) : undefined;
  return write(async (rows, assets) => {
    await unchanged(rows, wish);
    const next = { ...wish, title: wish.title.trim() };
    if (!next.title) throw new Error('请填写愿望名称');
    if (artwork) {
      await detach(assets, wish.id, WISH_IMAGE_PREFIX, wish.media);
      next.media = 'blob' in artwork ? attach(assets, wish.id, WISH_IMAGE_PREFIX, artwork.blob) : undefined;
      next.svg = svg;
    }
    return save(rows, next);
  });
}

export type OutcomeDetails = { wish?: WishDetails; lock?: boolean; rest?: string; activity?: string; minutes?: number; reflection?: string; lesson?: string };
export function decideWishLog(log: Log, outcome: Outcome, details: OutcomeDetails) {
  return write(async rows => {
    await unchanged(rows, log);
    if (log.outcome) throw new Error('这次协商已有结局');
    const time = Date.now();
    const next: Log = { ...log, outcome, decidedAt: time, pendingReply: false };
    if (outcome === 'resisted') {
      if (!details.wish?.title.trim()) throw new Error('请填写愿望名称');
      const wishId = crypto.randomUUID();
      const wish: Wish = { ...details.wish, title: details.wish.title.trim(), id: wishId, version: 0, kind: 'wish', status: 'vaulted', createdAt: time, logId: log.id };
      if (details.lock && log.goalId) wish.lockGoalId = log.goalId;
      save(rows, wish);
      next.wishId = wishId;
    } else if (outcome === 'rested') {
      next.rest = details.rest;
    } else {
      if (!details.activity?.trim()) throw new Error('请记下实际去做的事');
      next.activity = details.activity.trim();
      next.minutes = details.minutes;
      next.reflection = details.reflection;
      if (details.lesson?.trim()) save(rows, lessonFrom(next, details.lesson, time));
    }
    return save(rows, next);
  });
}

const lessonFrom = (log: Log, text: string, time: number): LapseLesson => ({
  id: `lesson:${log.id}`, kind: 'lesson', version: 0, logId: log.id, charId: log.charId,
  trigger: log.thought, text: text.trim(), enabled: true, createdAt: time,
});

export function addWishLogNote(log: Log, details: OutcomeDetails) {
  return write(async rows => {
    await unchanged(rows, log);
    if (!log.outcome || log.outcome === 'resisted') throw new Error('这条足迹没有可补记的结局');
    const now = Date.now();
    const next = log.outcome === 'rested' ? { ...log, rest: details.rest } : {
      ...log, activity: details.activity, minutes: details.minutes, reflection: details.reflection,
    };
    if (log.outcome === 'lapsed' && details.lesson?.trim()) {
      const lesson = lessonFrom(log, details.lesson, now);
      const existing = await idbRequest<LapseLesson | undefined>(rows.get(lesson.id));
      save(rows, existing ? { ...existing, text: lesson.text } : lesson);
    }
    return save(rows, { ...next, notedAt: now });
  });
}

export function redeemWish(id: string) {
  return write(async rows => {
    const wish = await idbRequest<Wish | undefined>(rows.get(id));
    if (wish?.kind !== 'wish' || wish.status !== 'vaulted') throw new Error('这件愿望已经离开待兑现柜');
    const goal = wish.lockGoalId ? await idbRequest<Goal | undefined>(rows.get(wish.lockGoalId)) : undefined;
    const now = Date.now();
    if (wishLocked(wish, goal?.kind === 'goal' ? [goal] : [], now)) throw new Error('冲刺结束后，这件愿望才可兑现');
    return save(rows, { ...wish, status: 'redeemed', redeemedAt: now });
  });
}

export async function readWishMedia(record: Wish | SavedLine) {
  if (!record.media) return undefined;
  const db = await openDB();
  const asset = await idbRequest<WishMediaAsset | undefined>(db.transaction('assets').objectStore('assets').get(record.media.assetId));
  return asset?.data?.recordId === record.id && matchesWishMedia(record.media, asset.id, asset.data.blob) ? asset.data.blob : undefined;
}

export function saveWishLine(log: Log, turn: Turn, blob: Blob) {
  return write(async (rows, assets) => {
    const source = await idbRequest<Log | undefined>(rows.get(log.id));
    if (source?.kind !== 'log' || !source.turns.some(item => item.id === turn.id && item.role === 'assistant' && item.text === turn.text)) {
      throw new Error('找不到这句协商原文');
    }
    const id = `line:${turn.id}`;
    const previous = await idbRequest<SavedLine | undefined>(rows.get(id));
    if (previous) {
      const existing = await idbRequest<WishMediaAsset | undefined>(assets.get(previous.media.assetId));
      if (existing?.data?.recordId === id && matchesWishMedia(previous.media, existing.id, existing.data.blob)) return previous;
      await detach(assets, id, WISH_AUDIO_PREFIX, previous.media);
    }
    const media = attach(assets, id, WISH_AUDIO_PREFIX, blob);
    return save(rows, previous ? { ...previous, media } : { kind: 'saved_line', id, version: 0, logId: source.id, turnId: turn.id,
      charId: source.charId, charName: source.charName, text: turn.text, title: '', enabled: true, createdAt: Date.now(), media });
  });
}
