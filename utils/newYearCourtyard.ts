import { openDB } from './db';
import type { EveChoices, EvePhase, EveStory } from './newYearEveStory';

export const COURTYARD_STORE = 'new_year_courtyard';
export const AREAS = ['门口', '厨房', '堂屋', '院子'] as const;
export type Area = typeof AREAS[number];
export const STAGES = ['来人了', '一起忙活', '开饭了', '饭后守岁', '新年到了'] as const;
export type DumplingShape = '规整' | '歪歪扭扭' | '肚子鼓' | '边没捏好';
export type Point = [number, number];
export type SparkShape = 'heart' | 'star' | 'flower' | 'circle' | 'smile' | 'wave' | 'custom';
export interface Spark { shape: SparkShape; points?: Point[]; author: string; style?: 'careful' | 'shaky' | 'quick' | 'messy' }
export interface CourtyardEvent { area: Area; text: string; privateTo?: string; id?: string; actorId?: string; witnesses?: string[] }
export function visibleCourtyardEvents(events: CourtyardEvent[], area: Area, privateTo: string, actorId?: string): CourtyardEvent[] {
  return events.filter(event => event.area === area && (!event.privateTo || event.privateTo === privateTo)
    && (!actorId || !event.witnesses || event.witnesses.includes(actorId))).slice(-15);
}
export type Filling = '少量' | '正常' | '过多';
export interface Couplet { upper: string; lower: string; heading: string }
export const PRESET_COUPLET: Couplet = { upper: '春回大地千家暖', lower: '福到人间万户欢', heading: '喜迎新春' };
export interface CourtyardDumpling { id: string; authorId?: string; shape: DumplingShape; filling: Filling; served: boolean }
export interface PersonState { area: Area; activity: string }
type PersonField = keyof PersonState;
export interface PersonChange { charId: string; field: PersonField; before: string; after: string; revision: number }
export type CourtyardActionKind = 'talk' | 'invite' | 'dumpling' | 'couplet' | 'spark' | 'tv';
export interface CourtyardAction {
  id: string; kind: CourtyardActionKind; actorId: string; area: Area; text: string; privateTo?: string;
  status: 'pending' | 'failed' | 'done';
  group?: boolean;
}
export interface CourtyardSession {
  id: string; createdAt: number; updatedAt: number; participants: string[]; area: Area; stage: number;
  people: Record<string, PersonState>;
  dumplings: DumplingShape[]; dumplingFillings?: Filling[]; lantern: boolean; couplet: string; food: string[];
  sparks: Spark[]; events: CourtyardEvent[];
  revision?: number; sceneDescription?: string; blessing?: boolean; coupletPair?: Couplet;
  draftCouplet?: { pair: Couplet; authorId: string; actionId: string };
  dumplingRecords?: CourtyardDumpling[]; actions?: CourtyardAction[];
  peopleRevisions?: Record<string, Partial<Record<PersonField, number>>>;
  peopleUndo?: { actionId: string; changes: PersonChange[] };
  /** Present only on the new, two-person story. Older courtyard sessions remain readable. */
  eve?: EveProgress;
}

export interface EveProgress {
  version: 1;
  guestName: string;
  step: number;
  choices: EveChoices;
  story: EveStory;
  writeToken: string;
  pending?: EvePhase;
}
export type EveSession = CourtyardSession & { eve: EveProgress };
export const isEveSession = (session: CourtyardSession): session is EveSession => session.eve?.version === 1;

export function newEveSession(id: string, guestId: string, guestName: string): EveSession {
  return {
    ...newCourtyardSession([guestId]), id, revision: 0,
    eve: { version: 1, guestName, step: 0, choices: {}, story: { scopeKey: 'normal' }, writeToken: crypto.randomUUID() },
  };
}

export async function readCourtyardSession(id: string): Promise<CourtyardSession | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(COURTYARD_STORE, 'readonly').objectStore(COURTYARD_STORE).get(id);
    req.onsuccess = () => resolve(req.result as CourtyardSession | undefined);
    req.onerror = () => reject(req.error);
  });
}

export class EveSessionConflict extends Error {
  constructor() { super('这场除夕的存档已在别处改变，请重新打开最新记录。'); }
}

/** Compare-and-save against the actual same-space row. A deleted guest cannot receive a new scene. */
export async function saveEveSession(next: EveSession, expected: EveSession | undefined, signal?: AbortSignal): Promise<EveSession> {
  if (next.eve.story.scopeKey !== 'normal' || (expected && next.eve.story.scopeKey !== expected.eve.story.scopeKey))
    throw new Error('这场记录仅可重温。');
  const db = await openDB();
  if (signal?.aborted) throw new DOMException('已停止', 'AbortError');
  const saved: EveSession = { ...next, revision: expected ? (expected.revision ?? 0) + 1 : 0, updatedAt: Date.now(),
    eve: { ...next.eve, writeToken: crypto.randomUUID() } };
  return new Promise((resolve, reject) => {
    const tx = db.transaction([COURTYARD_STORE, 'characters'], 'readwrite');
    const store = tx.objectStore(COURTYARD_STORE);
    let failure: unknown;
    const abort = (error: unknown) => {
      failure = error;
      try { tx.abort(); } catch { /* The transaction may have already settled. */ }
    };
    const cancel = () => abort(new DOMException('已停止', 'AbortError'));
    signal?.addEventListener('abort', cancel, { once: true });
    tx.oncomplete = () => { signal?.removeEventListener('abort', cancel); resolve(saved); };
    tx.onabort = () => { signal?.removeEventListener('abort', cancel); reject(failure || tx.error || new Error('活动存档失败')); };
    tx.onerror = () => { failure ||= tx.error; };
    if (signal?.aborted) { cancel(); return; }
    const read = store.get(saved.id);
    read.onsuccess = () => {
      const actual = read.result as CourtyardSession | undefined;
      if (expected ? !actual || !isEveSession(actual) || actual.eve.writeToken !== expected.eve.writeToken
        || actual.revision !== expected.revision || actual.participants[0] !== expected.participants[0] : !!actual) {
        abort(new EveSessionConflict()); return;
      }
      if (saved.participants.length !== 1 || (expected && saved.participants[0] !== expected.participants[0])) {
        abort(new Error('本场参加者已经改变')); return;
      }
      const guest = tx.objectStore('characters').get(saved.participants[0]);
      guest.onsuccess = () => {
        if (!guest.result) { abort(new Error('原来的来宾已不可用，已保存的场景仍可重温。')); return; }
if (signal?.aborted) { cancel(); return; }
const request = store.put(saved);
request.onerror = () => { failure = request.error; };
      };
      guest.onerror = () => { failure = guest.error; };
    };
    read.onerror = () => { failure = read.error; };
  });
}

/** Deleting from the lobby also confirms that the displayed record has not changed in another window. */
export async function deleteDisplayedCourtyardSession(expected: CourtyardSession): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(COURTYARD_STORE, 'readwrite'), store = tx.objectStore(COURTYARD_STORE);
    let failure: unknown;
    const req = store.get(expected.id);
    req.onsuccess = () => {
      const actual = req.result as CourtyardSession | undefined;
      if (!actual) return;
      if (actual.revision !== expected.revision || actual.updatedAt !== expected.updatedAt
        || actual.eve?.writeToken !== expected.eve?.writeToken) {
        failure = new EveSessionConflict(); tx.abort(); return;
      }
      const remove = store.delete(expected.id);
      remove.onerror = () => { failure = remove.error; };
    };
    req.onerror = () => { failure = req.error; };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failure || tx.error || new Error('活动记录删除失败'));
    tx.onerror = () => { failure ||= tx.error; };
  });
}

export function personRevision(session: CourtyardSession, id: string, field: PersonField): number {
  return session.peopleRevisions?.[id]?.[field] || 0;
}
export function editCourtyardPerson(session: CourtyardSession, id: string, patch: Partial<PersonState>): CourtyardSession {
  if (!session.participants.includes(id)) throw new Error('不能修改本场以外的角色');
  if (patch.area !== undefined && !AREAS.includes(patch.area)) throw new Error('位置无效');
  if (patch.activity !== undefined && (!patch.activity.trim() || patch.activity.length > 80)) throw new Error('活动请填写 1–80 字');
  const previous = session.people[id] || { area: '门口' as Area, activity: '刚到大院' };
  const revisions = { ...session.peopleRevisions?.[id] };
  for (const field of Object.keys(patch) as PersonField[]) revisions[field] = personRevision(session, id, field) + 1;
  return { ...session, people: { ...session.people, [id]: { ...previous, ...patch } },
    peopleRevisions: { ...session.peopleRevisions, [id]: revisions } };
}
function jsonObject(raw: unknown): Record<string, any> {
  if (typeof raw !== 'string' || raw.length > 30000) throw new Error('模型返回格式不完整，请重试');
  let data: any;
  try { data = JSON.parse(raw.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')); }
  catch { throw new Error('模型没有返回完整 JSON，原状态已保留'); }
  if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error('模型返回格式不完整');
  return data;
}
export function parsePeoplePlan(raw: unknown, ids: string[]): { charId: string; area: Area; activity: string }[] {
  const data = jsonObject(raw), seen = new Set<string>();
  if (!Array.isArray(data.people) || data.people.length !== ids.length) throw new Error('安排结果缺少参加者，原安排已保留');
  const result = data.people.map((p: any) => {
    if (!ids.includes(p?.charId) || seen.has(p.charId) || !AREAS.includes(p.area) || typeof p.activity !== 'string' || !p.activity.trim() || p.activity.length > 80)
      throw new Error('安排结果有重复人物、无效位置或活动，原安排已保留');
    seen.add(p.charId); return { charId: p.charId, area: p.area, activity: p.activity.trim() };
  });
  if (ids.length > 1 && new Set(result.map((p: { activity: string }) => p.activity)).size === 1) throw new Error('安排把大家写成了同一件事，原安排已保留');
  return result;
}
export function applyPeoplePlan(session: CourtyardSession, baseline: CourtyardSession, plan: ReturnType<typeof parsePeoplePlan>,
  actionId: string, editing: ReadonlySet<string> = new Set()): CourtyardSession {
  let next = session; const changes: PersonChange[] = [];
  for (const p of plan) for (const field of ['area', 'activity'] as const) {
    if (editing.has(`${p.charId}:${field}`) || personRevision(session, p.charId, field) !== personRevision(baseline, p.charId, field)
      || session.people[p.charId]?.[field] !== baseline.people[p.charId]?.[field]) continue;
    const before = next.people[p.charId]?.[field] || (field === 'area' ? '门口' : '刚到大院');
    if (before === p[field]) continue;
    next = editCourtyardPerson(next, p.charId, { [field]: p[field] });
    changes.push({ charId: p.charId, field, before, after: p[field], revision: personRevision(next, p.charId, field) });
  }
  return { ...next, peopleUndo: { actionId, changes } };
}
export function undoPeoplePlan(session: CourtyardSession): CourtyardSession {
  let next = session;
  for (const change of session.peopleUndo?.changes || []) if (personRevision(next, change.charId, change.field) === change.revision
    && next.people[change.charId]?.[change.field] === change.after)
    next = editCourtyardPerson(next, change.charId, { [change.field]: change.before });
  return { ...next, peopleUndo: undefined };
}
export function courtyardDumplings(session: CourtyardSession): CourtyardDumpling[] {
  return session.dumplingRecords || session.dumplings.map((shape, i) => ({ id: `${session.id}:legacy:${i}`, shape,
    filling: session.dumplingFillings?.[i] || '正常', served: false }));
}
export function addCourtyardDumpling(session: CourtyardSession, dumpling: CourtyardDumpling): CourtyardSession {
  const records = courtyardDumplings(session);
  if (records.some(record => record.id === dumpling.id)) return session;
  const next = [...records, dumpling];
  return { ...session, dumplingRecords: next, dumplings: next.map(record => record.shape), dumplingFillings: next.map(record => record.filling) };
}
export function serveCourtyardDumplings(session: CourtyardSession): CourtyardSession {
  const records = courtyardDumplings(session);
  if (!records.some(record => !record.served)) return session;
  return appendCourtyardEvent({ ...session, dumplingRecords: records.map(record => ({ ...record, served: true })),
    food: [...new Set([...session.food, '饺子'])] }, { area: '堂屋', text: `端上 ${records.filter(r => !r.served).length} 个饺子，盘里的模样和作者都留着。` });
}
export function appendCourtyardEvent(session: CourtyardSession, event: CourtyardEvent): CourtyardSession {
  if (event.id && session.events.some(previous => previous.id === event.id)) return session;
  const witnesses = event.privateTo ? [event.privateTo] : session.participants.filter(id => session.people[id]?.area === event.area);
  return { ...session, events: [...session.events, { ...event, witnesses: event.witnesses || witnesses }] };
}
export function startCourtyardAction(session: CourtyardSession, action: CourtyardAction): CourtyardSession {
  const old = session.actions?.find(item => item.id === action.id);
  if (old?.status === 'done') return session;
  const next = { ...session, actions: [...(session.actions || []).filter(item => item.id !== action.id), { ...action, status: 'pending' as const }] };
  return appendCourtyardEvent(next, { id: action.id, area: action.area, text: `你：${action.text}`, privateTo: action.privateTo,
    witnesses: action.kind === 'invite' ? [action.actorId] : undefined });
}

export function newCourtyardSession(ids: string[]): CourtyardSession {
  if (!ids.length || ids.length > 6 || new Set(ids).size !== ids.length) throw new Error('请选择 1 至 6 位角色');
  const now = Date.now();
  return { id: crypto.randomUUID(), createdAt: now, updatedAt: now, participants: ids, area: '门口', stage: 0,
    people: Object.fromEntries(ids.map(id => [id, { area: '门口', activity: '刚到大院' }])),
    dumplings: [], lantern: false, couplet: '', food: [], sparks: [], events: [] };
}

/** Only bounded numerical coordinates may reach the SVG renderer. */
export function cleanPoints(value: unknown): Point[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 200).filter((p): p is Point => Array.isArray(p) && p.length === 2 && p.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1));
}

export interface CourtyardReply {
  lines: { charId: string; text: string }[]; shape: SparkShape; style: NonNullable<Spark['style']>;
  selfAction?: { charId: string; area?: Area; activity?: string; movement?: 'arrived' | 'later' | 'staying' };
  accepted?: boolean; dumpling?: { shape: DumplingShape; filling: Filling }; couplet?: Couplet;
}
export function parseCourtyardReply(raw: unknown, allowed: string[]): CourtyardReply {
  const data = jsonObject(raw);
  if (!Array.isArray(data.lines) || !data.lines.length || data.lines.length > 3 || data.lines.some((v: any) =>
    !allowed.includes(v?.charId) || typeof v.text !== 'string' || !v.text.trim())) throw new Error('角色回复格式不完整或包含不在场角色，请重试');
  const shapes: SparkShape[] = ['heart', 'star', 'flower', 'circle', 'smile', 'wave'];
  const styles: NonNullable<Spark['style']>[] = ['careful', 'shaky', 'quick', 'messy'];
  const reply: CourtyardReply = { lines: data.lines.map((v: any) => ({ charId: v.charId, text: v.text.slice(0, 1000) })),
    shape: shapes.includes(data.shapeId) ? data.shapeId : 'star', style: styles.includes(data.style) ? data.style : 'careful' };
  if (data.selfAction !== undefined) {
    const p = data.selfAction;
    if (!p || !allowed.includes(p.charId) || (p.area !== undefined && !AREAS.includes(p.area))
      || (p.activity !== undefined && (typeof p.activity !== 'string' || !p.activity.trim() || p.activity.length > 80))
      || (p.movement !== undefined && !['arrived', 'later', 'staying'].includes(p.movement))) throw new Error('角色行动包含无效人物、位置或活动');
    reply.selfAction = { charId: p.charId, ...(p.activity ? { activity: p.activity.trim() } : {}),
      ...(p.movement === 'arrived' && p.area ? { area: p.area } : {}), movement: p.movement };
  }
  if (typeof data.accepted === 'boolean') reply.accepted = data.accepted;
  if (data.dumpling !== undefined) {
    if (!['规整', '歪歪扭扭', '肚子鼓', '边没捏好'].includes(data.dumpling?.shape)
      || !['少量', '正常', '过多'].includes(data.dumpling?.filling)) throw new Error('饺子形态或馅量无效，未入盘');
    reply.dumpling = { shape: data.dumpling.shape, filling: data.dumpling.filling };
  }
  if (data.couplet !== undefined) {
    const pair = data.couplet;
    if (!pair || ['upper', 'lower', 'heading'].some(key => typeof pair[key] !== 'string' || !pair[key].trim() || pair[key].length > 24)
      || pair.upper.trim().length !== pair.lower.trim().length) throw new Error('春联需要完整且等长的上下联与横批，旧春联已保留');
    reply.couplet = { upper: pair.upper.trim(), lower: pair.lower.trim(), heading: pair.heading.trim() };
  }
  return reply;
}

export function applyCourtyardReply(session: CourtyardSession, action: CourtyardAction, reply: CourtyardReply): CourtyardSession {
  if (session.actions?.some(item => item.id === action.id && item.status === 'done')) return session;
  if (!session.participants.includes(action.actorId) || reply.lines.some(line => line.charId !== action.actorId)
    || (reply.selfAction && reply.selfAction.charId !== action.actorId)) throw new Error('角色行动越权，原状态已保留');
  if (action.kind === 'invite' && (reply.accepted === undefined || (reply.accepted && reply.selfAction?.area !== '厨房')))
    throw new Error('邀请结果没有明确到达厨房，原位置已保留');
  if (action.kind === 'invite' && !reply.accepted && reply.selfAction?.area) throw new Error('尚未接受邀请，不能移动角色');
  if (action.kind === 'dumpling' && (!reply.dumpling || session.people[action.actorId]?.area !== '厨房')) throw new Error('共同包制尚未完成，未添加饺子');
  if (action.kind === 'couplet' && !reply.couplet) throw new Error('角色没有写出完整春联，原春联已保留');
  let next = session;
  if (reply.selfAction) {
    const { area, activity } = reply.selfAction;
    if (area || activity) next = editCourtyardPerson(next, action.actorId, { ...(area ? { area } : {}), ...(activity ? { activity } : {}) });
  }
  if (reply.dumpling && action.kind === 'dumpling') next = addCourtyardDumpling(next, {
    ...reply.dumpling, id: `${action.id}:dumpling`, authorId: action.actorId, served: false });
  if (reply.couplet && action.kind === 'couplet') next = { ...next, draftCouplet: { pair: reply.couplet, authorId: action.actorId, actionId: action.id } };
  if (action.kind === 'spark') next = { ...next, sparks: [...next.sparks, { shape: reply.shape, style: reply.style, author: action.actorId }] };
  for (const [index, line] of reply.lines.entries()) next = appendCourtyardEvent(next, {
    id: `${action.id}:reply:${index}`, area: action.area, actorId: action.actorId, text: line.text, privateTo: action.privateTo,
    witnesses: action.kind === 'invite' ? [action.actorId, ...session.participants.filter(id => session.people[id]?.area === action.area)] : undefined,
  });
  return { ...next, actions: (next.actions || []).map(item => item.id === action.id ? { ...item, status: 'done' } : item) };
}

export async function listCourtyardSessions(): Promise<CourtyardSession[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(COURTYARD_STORE, 'readonly'), req = tx.objectStore(COURTYARD_STORE).getAll();
    req.onsuccess = () => resolve((req.result as CourtyardSession[]).sort ( (a, b) => b.updatedAt - a.updatedAt));
    req.onerror = () => reject(req.error);
  });
}
export async function writeCourtyardSession(session: CourtyardSession): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(COURTYARD_STORE, 'readwrite');
    tx.objectStore(COURTYARD_STORE).put(session);
    tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error || new Error('活动存档失败'));
  });
}
export async function deleteCourtyardSession(id: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(COURTYARD_STORE, 'readwrite'); tx.objectStore(COURTYARD_STORE).delete(id);
    tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error || new Error('删除失败'));
  });
}
