/** Local rules own every item, reward and unlock. AI only supplies dialogue. */
export type Family = 'tea' | 'cake' | 'craft' | 'pot' | 'oven' | 'basket' | 'coin' | 'gem' | 'energy';
export type Piece = { family: Family; level: number; lock: 'open' | 'sealed' | 'web' };
export type Guest = { id: string; name: string };
export type Order = { id: number; guest: Guest; needs: Array<{ family: Family; level: number }>; coins: number; gems: number; line?: string };
export type TeaEntry = { id: string; kind: 'delivery' | 'day' | 'ad' | 'chat' | 'order'; charId: string; name: string; at: number; prompt: string; text?: string; claimed?: boolean; day: string; reward?: number; user?: string; versions?: string[] };
export type TeaGame = { version: 1; board: Array<Piece | null>; storage: Piece[]; queue: Piece[]; energy: number; energyAt: number; coins: number; gems: number; seed: number; serial: number; served: number; merges: number; decor: number; guests: Guest[]; orders: Order[]; entries: TeaEntry[]; notice: string; dailyGift: string; adsDay: string; adsClaimed: number };
export const COLS = 7, ROWS = 9, ENERGY_CAP = 100, ENERGY_MS = 60_000, STORAGE_CAP = 8;
export const BOARD_FULL_MESSAGE = '棋盘满了，先合成或把物品收进仓库。';
export const LINES: Record<Family, { label: string; names: string[]; color: string; product?: Family }> = {
  tea: { label: '茗茶', names: ['新采茶芽', '一撮青茗', '清露茶', '兰香盏', '听雨碧螺', '春山茶席', '花朝茶席', '云雾雅席', '御品茗席', '听雨百茗宴'], color: '#548776' },
  cake: { label: '茶点', names: ['糯米团', '桂花小饼', '莲蓉酥', '桃花糕', '玉兔点心', '四时点心匣', '花朝甜点匣', '流芳糕点匣', '御品百味匣', '四季团圆宴'], color: '#ce8190' },
  craft: { label: '竹编', names: ['细竹条', '竹编垫', '小提篮', '团扇', '玲珑灯', '竹影屏风', '雕花竹屏', '流云竹屏', '金丝山水屏', '听雨百景屏'], color: '#b68b48' },
  pot: { label: '茶炉', names: ['陶片', '小陶坯', '素陶茶炉', '青瓷茶炉', '雨纹茶炉', '琉璃茶炉', '云纹茶炉', '鎏金茶炉', '九霄茶炉', '万象茶炉'], color: '#67929d', product: 'tea' },
  oven: { label: '蒸笼', names: ['木圈', '笼屉', '小蒸笼', '双层蒸笼', '花纹蒸笼', '雕花蒸笼', '云纹蒸笼', '金边蒸笼', '御膳蒸笼', '百味蒸笼'], color: '#bc7c56', product: 'cake' },
  basket: { label: '竹篓', names: ['竹节', '竹框', '小竹篓', '青竹篓', '百宝竹篓', '锦绣竹篓', '流云竹篓', '金丝竹篓', '玲珑宝篓', '万象百宝篓'], color: '#8c9958', product: 'craft' },
  coin: { label: '铜钱', names: ['一枚铜钱', '小叠铜钱', '一摞铜钱', '一堆铜钱', '满盘铜钱', '丰盈钱盘', '聚财钱盘', '金玉钱盘', '富贵钱盘', '满盈聚宝盘'], color: '#d5a341' },
  gem: { label: '宝石', names: ['宝石碎晶', '小块宝石', '璀璨宝石', '宝石晶簇', '星辉晶簇', '月华晶簇', '流光晶簇', '虹彩晶簇', '天穹晶簇', '万华宝晶'], color: '#8d79d7' },
  energy: { label: '体力', names: ['一口茶露', '清露小瓶', '回甘茶露', '凝香茶露', '满盈茶露', '花朝茶露', '云雾茶露', '玉髓茶露', '长春茶露', '万象凝露'], color: '#4ba48c' },
};
export const RESOURCES: Partial<Record<Family, { balance: 'coins' | 'gems' | 'energy'; label: string; values: number[] }>> = {
  coin: { balance: 'coins', label: '铜钱', values: [1, 3, 8, 20, 50, 120, 280, 640, 1440, 3200] },
  gem: { balance: 'gems', label: '宝石', values: [1, 3, 7, 16, 36, 80, 176, 384, 832, 1792] },
  energy: { balance: 'energy', label: '体力', values: [2, 6, 16, 40, 100, 240, 560, 1280, 2880, 6400] },
};
export const resourceValue = (p: Pick<Piece, 'family' | 'level'>) => RESOURCES[p.family]?.values[p.level - 1] ?? 0;
export function productionDrops(p: Pick<Piece, 'family' | 'level'>) {
  if (!LINES[p.family].product || p.level < 3) return [];
  const weights = [
    [.84, .13, .025, .005], [.75, .19, .05, .01], [.65, .24, .09, .02],
    [.61, .26, .105, .025], [.57, .28, .12, .03], [.54, .29, .13, .04],
    [.51, .29, .15, .05], [.48, .29, .16, .07],
  ][Math.min(p.level, 10) - 3];
  return weights.map((chance, i) => ({ level: i + 1, chance }));
}
export const CHAPTERS = [
  { title: '一盏初逢', story: '巷尾的旧茶舍重新开门。先煮一壶清茶，把门前空着的桌子留给熟人。', furnishing: '挂起听雨招牌', cost: 60 },
  { title: '檐下听雨', story: '一场虚构的春雨把客人留在檐下。茶香与新点心，让等待也成了一件好事。', furnishing: '添置临窗茶桌', cost: 120 },
  { title: '灯火有约', story: '街坊在筹备小小灯会。茶舍准备茶点和竹灯，邀请熟客谈谈各自想留下的愿望。', furnishing: '点亮竹影灯笼', cost: 180 },
  { title: '四时长伴', story: '茶舍渐渐有了熟悉的脚步声。每一次来访都可以生出一段新的小故事。', furnishing: '布置四时小庭', cost: 240 },
];
export const AD_TOPICS = ['永远不会烫嘴的想象茶杯', '能把拖延揉成糯米团的虚构蒸笼', '只替猫遮雨的迷你油纸伞', '听完烦恼就开花的盆栽', '为打盹的人报平安的竹铃', '一摇就有下班心情的团扇', '会认真夸奖洗碗人的围裙', '专治没话找话的茶馆空座'];
export const dayKey = (at = Date.now()) => { const d = new Date(at); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export const chapter = (g: TeaGame) => Math.min(CHAPTERS.length - 1, Math.floor(g.served / 5));
export const pieceName = (p: Pick<Piece, 'family' | 'level'>) => LINES[p.family].names[p.level - 1];
export const isGenerator = (p: Piece) => !!LINES[p.family].product && p.level >= 3;
export const samePiece = (a: Pick<Piece, 'family' | 'level'>, b: Pick<Piece, 'family' | 'level'>) => a.family === b.family && a.level === b.level;
// Prefer a nearby space so a new item stays visually connected to its source.
export function productionTarget(board: TeaGame['board'], source: number) {
  let target = -1, distance = Infinity;
  board.forEach((p, index) => {
    if (p) return;
    const next = (index % COLS - source % COLS) ** 2 + (Math.floor(index / COLS) - Math.floor(source / COLS)) ** 2;
    if (next < distance) { target = index; distance = next; }
  });
  return target;
}
export function batchProductionTargets(g: TeaGame, source: number) {
  const distance = (i: number) => (i % COLS - source % COLS) ** 2 + (Math.floor(i / COLS) - Math.floor(source / COLS)) ** 2;
  return g.board.map((p, i) => p ? -1 : i).filter(i => i >= 0).sort((a, b) => distance(a) - distance(b) || a - b).slice(0, g.energy);
}
const piece = (family: Family, level = 1, lock: Piece['lock'] = 'open'): Piece => ({ family, level, lock });
function random(g: TeaGame) { g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0; return g.seed / 4294967296; }
function choose<T>(g: TeaGame, values: T[]): T { return values[Math.floor(random(g) * values.length)]; }
export function recoverEnergy(g: TeaGame, now: number) {
  // Never move the anchor backwards on a clock correction; no background timer needed.
  if (now < g.energyAt) return;
  if (g.energy >= ENERGY_CAP) { g.energyAt = now; return; }
  const count = Math.floor((now - g.energyAt) / ENERGY_MS);
  g.energy = Math.min(ENERGY_CAP, g.energy + count);
  g.energyAt = g.energy === ENERGY_CAP ? now : g.energyAt + count * ENERGY_MS;
}
function nextOrder(g: TeaGame): Order {
  const id = ++g.serial, max = Math.min(10, 2 + Math.floor(g.served / 5));
  const family = (['tea', 'cake', 'craft'] as Family[])[(id - 1) % 3];
  const needs = [{ family, level: Math.min(max, 2 + Math.floor(random(g) * max)) }];
  if (g.served >= 3 && id % 2 === 0) needs.push({ family: choose(g, ['tea', 'cake', 'craft'] as Family[]), level: 2 });
  const value = needs.reduce((n, p) => n + 2 ** (p.level - 1), 0);
  return { id, guest: { ...g.guests[(id - 1) % g.guests.length] }, needs, coins: value * 7 + 8, gems: id % 3 === 0 ? 2 : 0 };
}
export function newGame(guests: Guest[], now: number, seed: number): TeaGame {
  if (!guests.length || new Set(guests.map(g => g.id)).size !== guests.length) throw new Error('请至少选择一位熟客，不能重复选择。');
  const g: TeaGame = { version: 1, board: Array(COLS * ROWS).fill(null), storage: [], queue: [], energy: 100, energyAt: now, coins: 30, gems: 10, seed, serial: 0, served: 0, merges: 0, decor: 0, guests, orders: [], entries: [], notice: '拖动两个相同物品合成；点选茶炉后，再点一次即可出茶。', dailyGift: '', adsDay: '', adsClaimed: 0 };
  g.board[0] = piece('pot', 3); g.board[3] = piece('oven', 3); g.board[6] = piece('basket', 3);
  [14, 15, 28, 29].forEach(i => { g.board[i] = piece('tea'); });
  [17, 18].forEach(i => { g.board[i] = piece('cake'); });
  [20, 27].forEach(i => { g.board[i] = piece('craft'); });
  for (let i = 35; i < g.board.length; i++) g.board[i] = piece(choose(g, ['tea', 'cake', 'craft', 'pot', 'oven', 'basket'] as Family[]), choose(g, [1, 1, 2]), i < 42 && i % 2 === 0 ? 'web' : 'sealed');
  g.orders = [nextOrder(g), nextOrder(g), nextOrder(g)]; return g;
}
export function demandIndices(g: TeaGame, order: Order): number[] {
  const used: number[] = [];
  for (const need of order.needs) {
    const i = g.board.findIndex((p, i) => p?.lock === 'open' && samePiece(p, need) && !used.includes(i));
    used.push(i);
  }
  return used;
}
export function canMerge(a: Piece | null, b: Piece | null) { return !!a && !!b && a.lock === 'open' && b.lock !== 'sealed' && samePiece(a, b) && a.level < LINES[a.family].names.length; }
export function planMergeRound(board: TeaGame['board']) {
  const used = new Set<number>(), pairs: Array<{ from: number; to: number }> = [];
  board.forEach((p, from) => {
    if (!p || p.lock !== 'open' || used.has(from)) return;
    const eligible = (target: Piece | null, to: number) => to !== from && !used.has(to) && canMerge(p, target);
    // Pair an open piece with a web first, preserving other open pieces for pairs.
    let to = board.findIndex((target, i) => target?.lock === 'web' && eligible(target, i));
    if (to < 0) to = board.findIndex(eligible);
    if (to >= 0) { pairs.push({ from, to }); used.add(from); used.add(to); }
  });
  return pairs;
}
function bonus(g: TeaGame, source: number) {
  const roll = random(g);
  if (roll < .18 && g.queue.length < 100) { const p = piece(choose(g, ['pot', 'oven', 'basket'] as Family[])); g.queue.push(p); g.notice += ` 捡到${pieceName(p)}，已放在待领取处。`; }
  else if (roll < .50) {
    const p = piece(roll < .24 ? 'gem' : roll < .40 ? 'coin' : 'energy');
    const target = productionTarget(g.board, source);
    // A successful merge frees at least its source square.
    if (target >= 0) { g.board[target] = p; g.notice += ` 掉落${pieceName(p)}，可继续合成或提取。`; }
  }
}
function mergeAt(g: TeaGame, from: number, to: number) {
  const a = g.board[from]!, b = g.board[to]!;
  const merged = piece(a.family, a.level + 1); g.board[from] = null; g.board[to] = merged; g.merges++;
  let revealed = 0;
  g.board.forEach((p, i) => { if (p?.lock === 'sealed' && Math.abs(i % COLS - to % COLS) <= 1 && Math.abs(Math.floor(i / COLS) - Math.floor(to / COLS)) <= 1) { p.lock = 'web'; revealed++; } });
  g.notice = `合成${pieceName(merged)}${b.lock === 'web' ? '，这格已解锁' : ''}${revealed ? `，揭开附近 ${revealed} 块封板` : ''}。`; bonus(g, to);
}
function produceAt(g: TeaGame, source: Piece, target: number) {
  const roll = random(g), drops = productionDrops(source);
  let sum = 0, level = 1;
  for (const drop of drops) { sum += drop.chance; level = drop.level; if (roll < sum) break; }
  g.energy--; g.board[target] = piece(LINES[source.family].product!, level);
}
export type TeaAction =
  | { type: 'move'; from: number; to: number }
  | { type: 'produce' | 'produceBatch' | 'store' | 'sell' | 'collect'; index: number }
  | { type: 'retrieve'; index: number }
  | { type: 'claimQueue' | 'dailyGift' | 'energy' | 'decorate' | 'mergeRound' }
  | { type: 'deliver'; id: number; now: number }
  | { type: 'claimAd'; id: string };
export function act(g: TeaGame, action: TeaAction, now = Date.now()): TeaGame {
  recoverEnergy(g, now);
  const empty = () => { const i = g.board.indexOf(null); if (i < 0) throw new Error(BOARD_FULL_MESSAGE); return i; };
  const open = (i: number) => { const p = g.board[i]; if (!p || p.lock !== 'open') throw new Error('请选择已经解锁的物品。'); return p; };
  if (action.type === 'move') {
    if (!Number.isInteger(action.to) || action.to < 0 || action.to >= g.board.length || action.from === action.to) throw new Error('请放到另一个棋盘格。');
    const a = open(action.from), b = g.board[action.to];
    if (!b) { g.board[action.to] = a; g.board[action.from] = null; g.notice = `已移动${pieceName(a)}。`; }
    else if (canMerge(a, b)) {
      mergeAt(g, action.from, action.to);
    } else if (b.lock === 'open' && !samePiece(a, b)) { g.board[action.to] = a; g.board[action.from] = b; g.notice = '已交换两件物品的位置。'; }
    else throw new Error(b.lock === 'sealed' ? '先在封板周围八格合成一次。' : samePiece(a, b) ? '这件物品已是最高等级。' : '露出的物品需要同种、同等级物品配对解锁。');
  } else if (action.type === 'mergeRound') {
    const pairs = planMergeRound(g.board);
    if (!pairs.length) throw new Error('当前没有可配对的同种同级物品。');
    for (const pair of pairs) mergeAt(g, pair.from, pair.to);
    g.notice = `完成一轮合成 · ${pairs.length} 组，新产物留到下一轮`;
  } else if (action.type === 'produce' || action.type === 'produceBatch') {
    const p = open(action.index); if (!isGenerator(p)) throw new Error('这件物品还不能生产。');
    const target = productionTarget(g.board, action.index);
    if (target < 0) throw new Error(BOARD_FULL_MESSAGE);
    if (g.energy < 1) throw new Error('体力不足。可等自然恢复、领取每日茶歇，或去听一段角色广告。');
    if (action.type === 'produceBatch') {
      const targets = batchProductionTargets(g, action.index);
      targets.forEach(i => produceAt(g, p, i));
      g.notice = `制作 ${targets.length} 件 · 体力 −${targets.length}${g.board.includes(null) ? ' · 体力不足，已停止' : ' · 棋盘已满'}`;
    } else { produceAt(g, p, target); g.notice = `产出${pieceName(g.board[target]!)} · 体力 −1`; }
  } else if (action.type === 'store') {
    const p = open(action.index); if (g.storage.length >= STORAGE_CAP) throw new Error('仓库已满，请先取出一件。');
    g.storage.push(p); g.board[action.index] = null; g.notice = `已收好${pieceName(p)}。`;
  } else if (action.type === 'retrieve') {
    const p = g.storage[action.index]; if (!p) throw new Error('物品已取出。');
    g.board[empty()] = p; g.storage.splice(action.index, 1); g.notice = `取出${pieceName(p)}。`;
  } else if (action.type === 'sell') {
    const p = open(action.index); if (LINES[p.family].product) throw new Error('生成器和零件不能售卖，以免失去产物来源。');
    if (RESOURCES[p.family]) throw new Error('资源物品请使用提取，或继续合成。');
    const price = 2 ** (p.level - 1); g.coins += price; g.board[action.index] = null; g.notice = `售出${pieceName(p)} · 铜钱 +${price}`;
  } else if (action.type === 'collect') {
    const p = open(action.index), resource = RESOURCES[p.family], value = resourceValue(p);
    if (!resource || !value) throw new Error('这件物品不能提取资源。');
    if (!Number.isSafeInteger(g[resource.balance] + value)) throw new Error('资源已达到可保存的上限。');
    g[resource.balance] += value; g.board[action.index] = null;
    g.notice = `已提取${pieceName(p)} · ${resource.label} +${value}`;
  } else if (action.type === 'claimQueue') {
    if (!g.queue.length) throw new Error('没有待领取物品。');
    empty();
    const targets = g.board.map((p, i) => p ? -1 : i).filter(i => i >= 0).slice(0, g.queue.length);
    const items = g.queue.splice(0, targets.length);
    targets.forEach((to, i) => { g.board[to] = items[i]; });
    g.notice = `已放入 ${items.length} 件${g.queue.length ? ` · 待领取还剩 ${g.queue.length} 件` : ' · 全部领完'}`;
  } else if (action.type === 'deliver') {
    const order = g.orders.find(o => o.id === action.id); if (!order) throw new Error('订单已经交付。');
    const indices = demandIndices(g, order); if (indices.some(i => i < 0)) throw new Error('请先凑齐订单。仓库和锁定物品需要取出、解锁后才能交付。');
    indices.forEach(i => { g.board[i] = null; }); g.coins += order.coins; g.gems += order.gems; g.served++;
    g.entries.push({ id: `delivery:${order.id}`, kind: 'delivery', charId: order.guest.id, name: order.guest.name, at: now, day: dayKey(now), prompt: `用户已经给你端上${order.needs.map(pieceName).join('、')}。请用自己的口吻回应这次收下物品的情境，并留下一个可以自然接话的小话头。${order.line ? `你点单时说过：${order.line}` : ''}` });
    g.orders = g.orders.map(o => o.id === order.id ? nextOrder(g) : o); g.notice = `已交付 · 铜钱 +${order.coins}${order.gems ? ` · 宝石 +${order.gems}` : ''}，收下物品后的故事已记入茶话。`;
  } else if (action.type === 'dailyGift') {
    const day = dayKey(now); if (g.dailyGift === day) throw new Error('今天的茶歇已经领过。'); g.dailyGift = day; g.energy += 60; g.notice = '今日茶歇 · 体力 +60。';
  } else if (action.type === 'energy') {
    if (g.gems < 5) throw new Error('需要五枚宝石。'); g.gems -= 5; g.energy += 50; g.notice = '宝石 −5 · 体力 +50。';
  } else if (action.type === 'decorate') {
    const target = CHAPTERS[g.decor]; if (!target) throw new Error('茶舍已完成本版全部修缮。');
    if (g.coins < target.cost) throw new Error(`还需要 ${target.cost - g.coins} 枚铜钱。`);
    g.coins -= target.cost; g.decor++; g.notice = `已${target.furnishing}。`;
  } else if (action.type === 'claimAd') {
    const ad = g.entries.find(e => e.id === action.id && e.kind === 'ad');
    if (!ad?.text || ad.claimed) throw new Error('这段广告还未生成，或谢礼已经领取。');
    const day = dayKey(now); if (g.adsDay !== day) { g.adsDay = day; g.adsClaimed = 0; }
    if (g.adsClaimed >= 3) throw new Error('今天的三份广告谢礼已领完，仍可阅读旧广告。');
    ad.claimed = true; g.adsClaimed++; g.energy += ad.reward ?? 30; g.notice = '谢幕！收到体力 +30，广告已收入茶话。';
  }
  return g;
}
