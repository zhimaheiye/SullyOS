import { DB, openDB } from '../db';
import { act, newGame, dayKey, AD_TOPICS, COLS, ROWS, LINES, type Guest, type TeaGame, type TeaAction, type TeaEntry } from './core';

const key = 'teahouse_game_v1';
export const TEA_CHANGED_EVENT = 'sully-teahouse-changed';
export interface TeaSnapshot { sessionId?: string; revision?: string; game?: TeaGame }

function decode(data?: string): TeaSnapshot {
  if (!data) return {};
  const row = JSON.parse(data) as TeaSnapshot;
  const g = row.game;
  if (!row.sessionId || !row.revision) throw new Error('茶舍存档格式暂不兼容，原存档已保留。');
    if (!g || g.version !== 1 || !Array.isArray(g.board) || g.board.length !== COLS * ROWS || !Array.isArray(g.entries)
      || !Array.isArray(g.orders) || !Array.isArray(g.storage) || !Array.isArray(g.queue) || !Array.isArray(g.guests) || !g.guests.length
      || [g.energy, g.coins, g.gems, g.seed, g.energyAt, g.served, g.decor, g.serial].some(n => !Number.isSafeInteger(n) || n < 0)
      || [...g.board, ...g.storage, ...g.queue].some(p => p && (!LINES[p.family] || !Number.isInteger(p.level) || p.level < 1 || p.level > LINES[p.family].names.length || !['open', 'web', 'sealed'].includes(p.lock)))) {
      throw new Error('茶舍存档格式暂不兼容，原存档已保留。');
    }
  return row;
}

export async function readTea() {
  return decode(await DB.getAsset(key) || undefined);
}

async function writeTea(change: (current: TeaSnapshot, character?: unknown) => TeaSnapshot, charId?: string) {
  const db = await openDB();
  const game = await new Promise<TeaGame>((resolve, reject) => {
    const tx = db.transaction(charId ? ['assets', 'characters'] : ['assets'], 'readwrite');
    const store = tx.objectStore('assets');
    const read = store.get(key);
    const character = charId ? tx.objectStore('characters').get(charId) : undefined;
    let failure: unknown;
    let next: TeaSnapshot;
    const apply = () => {
      try {
        next = change(decode(read.result?.data), character?.result);
        store.put({ id: key, data: JSON.stringify({ ...next, revision: crypto.randomUUID() }) });
      } catch (error) { failure = error; tx.abort(); }
    };
    if (character) character.onsuccess = apply;
    else read.onsuccess = apply;
    tx.oncomplete = () => resolve(next.game!);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('茶舍存档未能写入。'));
  });
  window.dispatchEvent(new Event(TEA_CHANGED_EVENT));
  return game;
}

export async function createTea(guests: Guest[], snapshot: TeaSnapshot) {
  const valid = await Promise.all(guests.map(guest => validGuest(guest.id)));
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return writeTea(current => {
    if (current.game || current.revision !== snapshot.revision) throw new Error('茶舍已经开张，请重新载入。');
    return { sessionId: crypto.randomUUID(), game: newGame(valid, Date.now(), seed) };
  });
}

function changeTea(snapshot: TeaSnapshot, change: (game: TeaGame) => void) {
  return writeTea(current => {
    if (!current.game || current.sessionId !== snapshot.sessionId || current.revision !== snapshot.revision) throw new Error('茶舍存档已变化，请重试。');
    change(current.game);
    return current;
  });
}

export const playTea = (snapshot: TeaSnapshot, action: TeaAction) => changeTea(snapshot, game => { act(game, action); });

async function validGuest(id: string): Promise<Guest> {
  const char = await DB.getCharacter(id);
  if (!char) throw new Error('请选择一个有效的角色。');
  return { id: char.id, name: char.name };
}

function rememberGuest(game: TeaGame, guest: Guest) {
  const old = game.guests.find(g => g.id === guest.id);
  if (old) old.name = guest.name; else game.guests.push(guest);
}
export async function changeOrderGuest(snapshot: TeaSnapshot, orderId: number, charId: string) {
  const guest = await validGuest(charId);
  return changeTea(snapshot, game => {
    const order = game.orders.find(o => o.id === orderId);
    if (!order) throw new Error('订单已经变化，请重新选择。');
    if (order.guest.id === guest.id) return;
    rememberGuest(game, guest);
    // New identity prevents a late old guest reply from becoming this guest's line.
    order.id = ++game.serial; order.guest = guest; delete order.line;
  });
}
export function makeEntry(game: TeaGame, kind: TeaEntry['kind'], guest: Guest, user = '', orderId?: number): TeaEntry {
  const day = dayKey();
  if (kind === 'day') {
    const existing = game.entries.find(e => e.kind === 'day' && e.day === day && e.charId === guest.id);
    if (existing) return existing;
  }
  if (kind === 'ad') {
    const pending = game.entries.find(e => e.kind === 'ad' && !e.claimed && e.charId === guest.id);
    if (pending) return pending;
    if (game.adsDay === day && game.adsClaimed >= 3) throw new Error('今天已领完三份广告谢礼，可在茶话里重看。');
  }
  const order = kind === 'order' ? game.orders.find(o => o.id === orderId) : undefined;
  if (kind === 'order' && !order) throw new Error('订单已交付。');
  const id = kind === 'order' ? `order:${orderId}` : crypto.randomUUID();
  const existing = game.entries.find(e => e.id === id); if (existing) return existing;
  const prompt = kind === 'day' ? '请结合你与用户的实际相处背景，以及本茶舍里已经发生的互动，写今天在茶馆遇到的一件有惊喜的小事。给当前待做茶点或手作一个自然的缘由，留一个可继续的线索。只演绎你本人，不替其他熟客或用户说话。不宣称尚未完成的订单、装修或奖励已经完成。'
    : kind === 'ad' ? `即兴演一段虚构广告，商品是「${AD_TOPICS[game.entries.filter(e => e.kind === 'ad').length % AD_TOPICS.length]}」。用你的真实性格来演，可以犹豫、吐槽、认真过头或玩梗，表现要有变化。120—250字，只是茶舍里的小节目，无真实商品、品牌、购买链接或现实功效承诺。不要索要真实支付，不编造已经到账的游戏奖励。`
    : kind === 'order' ? `用你自己的口吻点这份已经确定的订单：${order!.needs.map(p => LINES[p.family].names[p.level - 1]).join('、')}。写一两句自然的需求缘由，可以和今天茶舍的故事呼应。不能改物品、等级、数量与奖励。`
    : '回应用户在茶舍里说的话，顺着已发生的交付、今日故事或广告小节目自然聊下去，不替用户说话。';
  return { id, kind, charId: guest.id, name: guest.name, at: Date.now(), day, prompt, ...(user ? { user } : {}), ...(kind === 'ad' ? { reward: 30 } : {}) };
}
export async function addEntry(snapshot: TeaSnapshot, entry: TeaEntry) {
  const guest = await validGuest(entry.charId);
  return changeTea(snapshot, game => {
    if (entry.kind === 'order' && !game.orders.some(o => `order:${o.id}` === entry.id && o.guest.id === guest.id)) throw new Error('订单客人已经变化，请重新点单。');
    rememberGuest(game, guest);
    if (!game.entries.some(e => e.id === entry.id)) game.entries.push(entry);
  });
}
export function saveTeaText(input: { sessionId?: string; entry: TeaEntry; text: string; character: { id: string; fingerprint: string } }, signal?: AbortSignal) {
  signal?.throwIfAborted();
  return writeTea((current, character) => {
    signal?.throwIfAborted();
    if (!current.game || current.sessionId !== input.sessionId || JSON.stringify(character) !== input.character.fingerprint) throw new Error('茶舍存档或角色已变化。');
    const target = current.game.entries.find(entry => entry.id === input.entry.id);
    if (!target || JSON.stringify(target) !== JSON.stringify(input.entry)) throw new Error('这段茶话已在别处更新。');
    if (target.text) target.versions = [...(target.versions || []), target.text];
    target.text = input.text;
    if (target.kind === 'order') {
      const order = current.game.orders.find(item => `order:${item.id}` === target.id);
      if (order) order.line = input.text;
    }
    return current;
  }, input.character.id);
}
