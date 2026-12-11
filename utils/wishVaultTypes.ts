export const WISH_VAULT_STORE = 'wish_vault_records';
export const WISH_IMAGE_PREFIX = 'wishvault_image_';
export const WISH_AUDIO_PREFIX = 'wishvault_audio_';
export const isWishMediaId = (id: unknown): id is string => typeof id === 'string' &&
  (id.startsWith(WISH_IMAGE_PREFIX) || id.startsWith(WISH_AUDIO_PREFIX));

export const outcomes = { resisted: '继续去学习', rested: '先去放空休息', lapsed: '还是去玩了' } as const;
export type Outcome = keyof typeof outcomes;
export const scenes = { home: '在家', outside: '出门', anywhere: '随处' } as const;
export const devices = { phone: '手机', computer: '电脑大屏', none: '无需设备' } as const;
export const durations = { short: '≤10 分钟', medium: '11–30 分钟', long: '31–59 分钟', extended: '≥60 分钟' } as const;
export const materials = { wood: '原木', glass: '透亮玻璃', paper: '暖卡纸' } as const;
export type Ornament = 'film' | 'game' | 'food' | 'outdoor' | 'other';

type Row = { id: string; version: number };
export type Goal = Row & { kind: 'goal'; title: string; start: string; end: string; timeZone: string; encouragement: string; createdAt: number; endedAt?: number };
export type Category = Row & { kind: 'category'; name: string; order: number; ornament: Ornament };
export type CabinetStyle = Row & { kind: 'style'; material: keyof typeof materials };
export type WishDetails = { title: string; categoryId: string; scene: keyof typeof scenes; device: keyof typeof devices; duration: keyof typeof durations };
export type WishMedia = { assetId: string; type: string; size: number };
export type Wish = Row & WishDetails & {
  kind: 'wish'; status: 'vaulted' | 'redeemed'; createdAt: number; redeemedAt?: number;
  lockGoalId?: string; logId?: string; svg?: string; media?: WishMedia;
};
export const charWishLimits = { title: 100, details: 500, memory: 500 } as const;
export type CharWishText = { title: string; details: string };
export type CharWish = Row & CharWishText & {
  kind: 'char_wish'; charId: string; charName: string; createdAt: number; completedAt?: number; memory?: string;
};

export function cleanCharWishText(title: unknown, details: unknown): CharWishText {
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanDetails = typeof details === 'string' ? details.trim() : '';
  if (!cleanTitle || !cleanDetails) throw new Error('请填写愿望标题和说明');
  if (cleanTitle.length > charWishLimits.title || cleanDetails.length > charWishLimits.details) {
    throw new Error(`标题最多 ${charWishLimits.title} 字，说明最多 ${charWishLimits.details} 字`);
  }
  return { title: cleanTitle, details: cleanDetails };
}
export type Turn = { id: string; role: 'user' | 'assistant'; text: string };
export type Log = Row & {
  kind: 'log'; createdAt: number; date: string; timeZone: string; thought: string;
  goalId?: string; charId?: string; charName?: string; turns: Turn[]; pendingReply?: boolean;
  suggestion?: Partial<WishDetails>; outcome?: Outcome; decidedAt?: number; wishId?: string;
  rest?: string; activity?: string; minutes?: number; reflection?: string; notedAt?: number;
};
export type LapseLesson = Row & { kind: 'lesson'; logId: string; charId?: string; trigger: string; text: string; enabled: boolean; createdAt: number };
export type SavedLine = Row & { kind: 'saved_line'; logId: string; turnId: string; charId?: string; charName?: string; text: string; title: string; enabled: boolean; createdAt: number; media: WishMedia };
export type WishVaultRecord = Goal | Category | CabinetStyle | Wish | CharWish | Log | LapseLesson | SavedLine;
export type WishMediaAsset = { id: string; data: { recordId: string; blob: Blob } };

export const defaultCategories: Category[] = [
  { id: 'film', name: '影视剧', ornament: 'film' }, { id: 'game', name: '游戏', ornament: 'game' },
  { id: 'food', name: '美食', ornament: 'food' }, { id: 'outdoor', name: '放松外出', ornament: 'outdoor' },
  { id: 'other', name: '其它', ornament: 'other' },
].map((item, order) => ({ ...item, ornament: item.ornament as Ornament, kind: 'category', order, version: 0 }));

export const localWishZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export function wishDate(time: number, zone: string) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(time);
  const part = (type: string) => parts.find(item => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86400000;
export const shiftWishDate = (date: string, days: number) => new Date((dayNumber(date) + days) * 86400000).toISOString().slice(0, 10);
export const goalEnded = (goal: Goal, now: number) => goal.endedAt !== undefined || wishDate(now, goal.timeZone) > goal.end;
export const wishLocked = (wish: Wish, goals: Goal[], now: number) => {
  if (!wish.lockGoalId) return false;
  const goal = goals.find(item => item.id === wish.lockGoalId);
  return !goal || !goalEnded(goal, now);
};
export const countOutcomes = (logs: Log[]) => logs.reduce((count, log) => {
  if (log.outcome) count[log.outcome]++;
  return count;
}, { resisted: 0, rested: 0, lapsed: 0 });

export function matchesWishMedia(manifest: WishMedia | undefined, id: string, blob: unknown): blob is Blob {
  if (!manifest || manifest.assetId !== id || !(blob instanceof Blob) || !blob.size || blob.size !== manifest.size || blob.type !== manifest.type) return false;
  return id.startsWith(WISH_IMAGE_PREFIX) ? /^image\/(?:webp|png|jpeg)$/.test(blob.type)
    : id.startsWith(WISH_AUDIO_PREFIX) && /^audio\/[\w.+-]+$/.test(blob.type);
}

const patchedWishAssets = new WeakMap<IDBTransaction, Set<string>>();

/** Media packages supplement bytes for the same record and manifest within the restore transaction. */
export function patchWishMedia(table: IDBObjectStore, incoming: { id: string; data: unknown }) {
  const { id } = incoming;
  const data = incoming.data as WishMediaAsset['data'] | undefined;
  if (!isWishMediaId(id) || typeof data?.recordId !== 'string' || !data.recordId || !(data.blob instanceof Blob)) return;
  const owner = table.transaction.objectStore(WISH_VAULT_STORE).get(data.recordId);
  owner.onsuccess = () => {
    const row: WishVaultRecord | undefined = owner.result;
    const expectedKind = id.startsWith(WISH_IMAGE_PREFIX) ? 'wish' : 'saved_line';
    if (!row || row.kind !== expectedKind || !matchesWishMedia(row.media, id, data.blob)) return;
    const existing = table.get(id);
    existing.onsuccess = () => {
      const blob = existing.result?.data?.blob;
      if (blob instanceof Blob && blob.size) return;
      const patched = patchedWishAssets.get(table.transaction) ?? new Set<string>();
      if (patched.has(id)) return;
      patched.add(id);
      patchedWishAssets.set(table.transaction, patched);
      table.put(incoming);
    };
  };
}

export async function wishMediaKeys(db: IDBDatabase) {
  const keys = db.transaction('assets').objectStore('assets').getAllKeys(IDBKeyRange.bound('wishvault_', 'wishvault_\uffff'));
  return new Promise<string[]>((resolve, reject) => {
    keys.onsuccess = () => resolve(keys.result.filter(isWishMediaId));
    keys.onerror = () => reject(keys.error);
  });
}
