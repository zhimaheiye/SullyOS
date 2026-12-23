import { ITEM_KINDS, SELF, type ItemKind, type SpaceDesign, type SpaceItem, type SpaceRoom } from './model';
import { MAX_SPACE_PACKAGE_BYTES, readSpaceImageUrl, spaceMediaUrl, validateSpaceTemplate } from './designMedia';
import { getSpaceItemVariant, type SpaceItemVariant } from './itemVariants';
import { isSpaceMediaId } from './media';
import { sceneItemFits } from '../../apps/personalSpace/sceneLayout';

export const SPACE_FORMAT = 'sullyos-personal-space';
export const SPACE_VERSION = 1;
export const SPACE_THEMES = { home: '窗边书房', office: '共享工作室', ancient: '古代书案', fantasy: '夜色水晶间' } as const;
export const SPACE_ITEM_LABELS: Record<ItemKind, string> = {
    desk: '书桌', chair: '椅子', sofa: '扶手椅', shelf: '书架', book: '书', scroll: '卷轴', lamp: '灯', cup: '杯子',
    plant: '盆栽', bed: '床', table: '小桌', laptop: '笔记本电脑', monitor: '屏幕', phone: '手机', mirror: '镜面',
    board: '留言板', picture: '画框', window: '窗户', rug: '地毯', stove: '灶台', fridge: '冰箱', cabinet: '柜子', custom: '摆件',
};

const THEMES = ['home', 'office', 'ancient', 'fantasy'] as const;
const DOORS = ['wood', 'glass', 'paper'] as const;
const LIGHTS = ['day', 'sunset', 'night'] as const;
const APPS = ['none', 'box', 'feed', 'both'] as const;
const ACCESS = ['resident', 'visit', 'invite', 'deny'] as const;
const colorPattern = /^#[a-f\d]{6}$/i;
const idPattern = /^(?!door$|room$|__proto__$|constructor$|prototype$)[A-Za-z0-9_-]{1,80}$/;
const key = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

export function newSpaceItem(kind: ItemKind, x: number, z: number): SpaceItem {
    return { id: key('item'), name: SPACE_ITEM_LABELS[kind], kind, x, y: 0, z, rotation: 0, scale: 1 };
}

export function newSpaceRoom(): SpaceRoom {
    return { id: key('room'), name: '新房间', width: 6, depth: 6.5, light: 'day', items: [] };
}

function place(id: string, kind: ItemKind, name: string, x: number, z: number, options: Partial<SpaceItem> = {}): SpaceItem {
    return { id, kind, name, x, z, y: 0, rotation: 0, scale: 1, ...options };
}

const windowAt = (id: string, z: number, x = 0.55) => place(id, 'window', '采光窗', x, z, { y: 1.13 });

export function sampleDesign(theme: SpaceDesign['theme'], ownerId: string): SpaceDesign {
    const access: SpaceDesign['access'] = ownerId === SELF ? {} : { [SELF]: 'visit' };
    const base: SpaceDesign = { name: SPACE_THEMES[theme], ownerId, shared: theme === 'office', theme, door: 'wood', access, rooms: [] };
    if (theme === 'office') return { ...base, door: 'glass', description: '黄昏的光落在两张工作桌上，门外是公用茶水间。', rooms: [
        { id: 'studio', name: '工作室', width: 7.5, depth: 6.6, wall: '#dad5c0', floor: '#765d49', light: 'sunset', items: [
            windowAt('studio-window', -3.24, 0.6),
            place('studio-desk', 'desk', '窗边工位', 1.25, -1.7, { color: '#a07152', camera: { height: 1.17, distance: 0.71, angle: 0 } }),
            place('studio-laptop', 'laptop', '工作电脑', 1.14, -1.75, { y: 0.79, parentId: 'studio-desk', app: 'feed', html: '<main><header><h1>工作室手记</h1></header><p>留一行今天的进展。</p></main>' }),
            place('studio-monitor', 'monitor', '侧屏', 1.88, -1.82, { y: 0.79, parentId: 'studio-desk', rotation: -18, app: 'feed' }),
            place('studio-chair', 'chair', '窗边椅', 1.25, -0.77, { color: '#65764e' }),
            place('studio-desk-two', 'desk', '靠墙工位', -2, -1.77, { color: '#b1845e' }),
            place('studio-lamp', 'lamp', '工位台灯', -2.62, -1.96, { y: 0.79, parentId: 'studio-desk-two', color: '#7c704b' }),
            place('studio-chair-two', 'chair', '靠墙椅', -2, -0.84, { color: '#a97759' }),
            place('studio-board', 'board', '共用留言板', -3.49, 0.35, { y: 1.02, rotation: 90, pages: ['本周工作室开放。'] }),
            place('studio-rug', 'rug', '过道织毯', 0, 1, { color: '#a38c6e' }),
            place('studio-plant', 'plant', '门边龟背竹', 3.12, 1.49),
        ] },
        { id: 'pantry', name: '茶水间', width: 4.9, depth: 5, wall: '#e2d8bd', floor: '#8e795e', light: 'sunset', items: [
            windowAt('pantry-window', -2.44, -0.45),
            place('pantry-cabinet', 'cabinet', '茶具柜', -1.25, -1.67, { color: '#655e49' }),
            place('pantry-fridge', 'fridge', '奶油色冰箱', 1.57, -1.72, { color: '#d4c9ad' }),
            place('pantry-table', 'table', '茶桌', 0.45, -0.46, { color: '#a17956' }),
            place('pantry-cup', 'cup', '茶杯', 0.83, -0.5, { y: 0.7, parentId: 'pantry-table' }),
        ] },
    ] };
    if (theme === 'ancient') return { ...base, door: 'paper', description: '移开纸门，案上朱笔、卷轴和一盏小灯静静等着。', rooms: [
        { id: 'ink-room', name: '听松斋', width: 6.3, depth: 6.8, wall: '#e4ccaa', floor: '#89644d', light: 'sunset', items: [
            windowAt('ink-window', -3.33, 0.65),
            place('ink-desk', 'desk', '临窗木案', 0.69, -1.63, { color: '#714936', camera: { height: 1.12, distance: 0.78, angle: 0 } }),
            place('ink-scroll', 'scroll', '江南闻见录', 0.9, -1.58, { y: 0.79, parentId: 'ink-desk', color: '#a16c51', pages: ['松声入牖，茶气横窗。', '暮归小记：芦花深处泊舟一叶。'], camera: { height: 0.59, distance: 0.39, angle: 0 } }),
            place('ink-lamp', 'lamp', '暖色灯盏', 0.04, -1.75, { y: 0.79, parentId: 'ink-desk', color: '#b2844d' }),
            place('ink-cup', 'cup', '笔洗', 1.41, -1.78, { y: 0.79, parentId: 'ink-desk', color: '#567777' }),
            place('ink-chair', 'chair', '案前坐具', 0.69, -0.65, { color: '#917054' }),
            place('ink-shelf', 'shelf', '边柜书格', -2.63, -0.95, { rotation: 90, color: '#76503a' }),
            place('ink-picture', 'picture', '挂轴', 2.94, -1.08, { y: 1.38, rotation: -90, color: '#caaa77' }),
            place('ink-plant', 'plant', '门边松枝', 2.43, 1.65, { color: '#66794c' }),
        ] },
    ] };
    if (theme === 'fantasy') return { ...base, description: '星光从半掩的窗透进来，镜面偶尔留下一行字。', rooms: [
        { id: 'crystal-room', name: '观星居', width: 6.4, depth: 6.7, wall: '#555772', floor: '#4c3f53', light: 'night', items: [
            windowAt('crystal-window', -3.27, -0.72),
            place('crystal-table', 'table', '石面小桌', 1.02, -1.25, { color: '#776484' }),
            place('crystal-mirror', 'mirror', '水晶镜', 1.06, -1.27, { y: 0.7, parentId: 'crystal-table', color: '#9ba7d3', pages: ['云已经散开，群星在水面上多亮了一会儿。'], camera: { height: 0.78, distance: 0.67, angle: -8 } }),
            place('crystal-sofa', 'sofa', '观星座椅', -1.94, -0.38, { rotation: 28, color: '#757493' }),
            place('crystal-shelf', 'shelf', '夜读书架', -2.76, -1.81, { rotation: 90, color: '#604c65' }),
            place('crystal-rug', 'rug', '月白织毯', 0.3, 0.65, { color: '#9384a3' }),
            place('crystal-lamp', 'lamp', '夜灯', 0.57, -1.39, { y: 0.7, parentId: 'crystal-table', scale: 0.8, color: '#d1a789' }),
        ] },
    ] };
    return { ...base, description: '窗在对面偏右，书架沿左墙排开。下午光停在书和杯子之间。', rooms: [
        { id: 'study', name: '书房', width: 6.6, depth: 7, wall: '#e5d2b6', floor: '#a98b67', light: 'sunset', items: [
            windowAt('study-window', -3.43, 0.84),
            place('study-desk', 'desk', '窗边书桌', 0.79, -1.97, { color: '#aa774e', camera: { height: 1.18, distance: 0.79, angle: 0, via: [{ x: 1.01, z: 0.48 }] } }),
            place('study-chair', 'chair', '藤编书椅', 0.79, -1.02, { color: '#77865c' }),
            place('study-laptop', 'laptop', '书桌电脑', 0.66, -2.04, { y: 0.79, parentId: 'study-desk', app: 'feed', camera: { height: 0.49, distance: 0.56, angle: 0 }, html: '<main><h1>窗边小站</h1><p>今天读到哪一页？</p></main>' }),
            place('study-lamp', 'lamp', '苔绿台灯', 0.1, -2.13, { y: 0.79, parentId: 'study-desk', color: '#6c7852' }),
            place('study-book', 'book', '夹着银杏叶的书', 1.25, -1.87, { y: 0.79, parentId: 'study-desk', color: '#627154', pages: ['起风的时候，窗台先知道。', '这里夹着一片银杏叶。'], camera: { height: 0.66, distance: 0.42, angle: 0, via: [{ x: 1.55, z: -0.77 }] } }),
            place('study-cup', 'cup', '奶油色茶杯', 1.48, -2.16, { y: 0.79, parentId: 'study-desk', color: '#f1dfae' }),
            place('study-shelf', 'shelf', '老木书架', -2.78, -1.46, { rotation: 90, color: '#9b704e', camera: { height: 1.53, distance: 0.75, angle: 0 } }),
            place('study-sofa', 'sofa', '靠墙扶手椅', -1.78, 0.1, { rotation: 32, color: '#788056' }),
            place('study-rug', 'rug', '浅麻地毯', -0.32, 0.68, { color: '#b89e73' }),
            place('study-plant', 'plant', '窗下绿植', 2.62, -2.67, { color: '#75895d' }),
            place('study-picture', 'picture', '金边植物小画', -0.94, -3.37, { y: 1.25, color: '#b29b71' }),
        ] },
    ] };
}

export function blankDesign(ownerId: string): SpaceDesign {
    return { name: '新空间', ownerId, shared: false, access: ownerId === SELF ? {} : { [SELF]: 'visit' }, theme: 'home', door: 'wood', rooms: [newSpaceRoom()] };
}

type Row = Record<string, unknown>;
const row = (value: unknown, label: string): Row => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}格式有误`);
    return value as Row;
};
const list = (value: unknown, label: string, max: number): unknown[] => {
    if (!Array.isArray(value) || value.length > max) throw new Error(`${label}应为列表，最多 ${max} 项`);
    return value;
};
const cleanText = (value: unknown, label: string, max: number, required = true): string => {
    if (!required && value === undefined) return '';
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new Error(`${label}需要填写，最多 ${max} 字符`);
    return value;
};
const number = (value: unknown, label: string, min: number, max: number): number => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`${label}应在 ${min} 至 ${max} 之间`);
    return value;
};
const choice = <T extends string>(value: unknown, values: readonly T[], label: string): T => {
    if (typeof value !== 'string' || !values.includes(value as T)) throw new Error(`${label}选项无效`);
    return value as T;
};
const color = (value: unknown, label: string) => {
    if (value === undefined) return undefined;
    if (typeof value !== 'string' || !colorPattern.test(value)) throw new Error(`${label}需要六位十六进制色值`);
    return value;
};
const id = (value: unknown, label: string) => {
    if (typeof value !== 'string' || !idPattern.test(value) || Object.hasOwn(Object.prototype,value)) throw new Error(`${label}标识无效`);
    return value;
};

function parseItem(value: unknown, local: boolean): SpaceItem {
    const item = row(value, '物件');
    const name = cleanText(item.name, '物件名称', 60);
    const field = (label: string) => `${name}的${label}`;
    let camera: SpaceItem['camera'];
    if (item.camera !== undefined) {
        const pose = row(item.camera, field('镜头'));
        camera = { height: number(pose.height, field('镜头高度'), 0.18, 3), distance: number(pose.distance, field('镜头距离'), 0.15, 8), angle: number(pose.angle, field('镜头角度'), -180, 180) };
        if (pose.via !== undefined) camera.via = list(pose.via, field('路线'), 12).map(value => {
            const stop = row(value, '经由点');
            return { x: number(stop.x, '经由点 X', -8, 8), z: number(stop.z, '经由点 Z', -8, 8) };
        });
    }
    const image = item.image === undefined ? undefined : local && isSpaceMediaId(item.image) ? item.image
        : readSpaceImageUrl(cleanText(item.image, field('图片'), MAX_SPACE_PACKAGE_BYTES));
    if (item.image !== undefined && !image) throw new Error(`${field('图片')}缺失或格式不受支持`);
    const font = item.font === undefined ? undefined : local && isSpaceMediaId(item.font) ? item.font
        : spaceMediaUrl('font', cleanText(item.font, field('字体'), MAX_SPACE_PACKAGE_BYTES));
    if (item.font !== undefined && !font) throw new Error(`${field('字体')}缺失或格式不受支持`);
    const html = cleanText(item.html, field('HTML'), 12_000, false);
    const css = cleanText(item.css, field('CSS'), 12_000, false);
    if (html || css) validateSpaceTemplate(html, css);
    if (item.private !== undefined && typeof item.private !== 'boolean') throw new Error(`${field('访问权限')}格式无效`);
    const itemId = id(item.id, field('物件'));
    const kind = choice(item.kind, ITEM_KINDS, field('类型'));
    const variant = item.variant;
    if (variant !== undefined && !getSpaceItemVariant(kind, variant)) throw new Error(`${field('外形')}与物件类型不匹配`);
    return {
        id: itemId, kind, name,
        ...(variant === undefined ? {} : { variant: variant as SpaceItemVariant }),
        x: number(item.x, field('X 坐标'), -8, 8), z: number(item.z, field('Z 坐标'), -8, 8), y: number(item.y, field('高度'), 0, 4),
        rotation: number(item.rotation, field('旋转'), -180, 180), scale: number(item.scale, field('比例'), 0.15, 3),
        parentId: item.parentId === undefined ? undefined : id(item.parentId, field('承托物')),
        color: color(item.color, field('颜色')), camera, image, font, html: html || undefined, css: css || undefined,
        description: cleanText(item.description, field('说明'), 800, false) || undefined,
        pages: item.pages === undefined ? undefined : list(item.pages, field('初始内容'), 30).map(value => cleanText(value, field('一页内容'), 3000, false)),
        app: item.app === undefined ? undefined : choice(item.app, APPS, field('应用')),
        ownerId: local ? cleanText(item.ownerId, field('主人'), 120, false) || undefined : undefined,
        private: item.private === true || undefined,
    };
}

function parseRoom(value: unknown, local: boolean): SpaceRoom {
    const room = row(value, '房间');
    const name = cleanText(room.name, '房间名称', 60);
    const width = number(room.width, `${name}的宽度`, 2.6, 16);
    const doorWidth = room.doorWidth === undefined ? undefined : number(room.doorWidth, '门宽', 0.65, Math.min(2.4, width - 0.4));
    const maxOffset = (width - (doorWidth ?? 1.1)) / 2 - 0.1;
    return {
        id: id(room.id, name), name, width, depth: number(room.depth, `${name}的深度`, 2.6, 16),
        purpose: cleanText(room.purpose, '房间用途', 160, false) || undefined,
        height: room.height === undefined ? undefined : number(room.height, '层高', 2.3, 5),
        doorWidth, doorOffset: room.doorOffset === undefined ? undefined : number(room.doorOffset, '门位置', -maxOffset, maxOffset),
        doorSwing: room.doorSwing === undefined ? undefined : choice(room.doorSwing, ['left', 'right'], '门开向'),
        wall: color(room.wall, '墙面'), floor: color(room.floor, '地板'), light: room.light === undefined ? undefined : choice(room.light, LIGHTS, '光线'),
        items: list(room.items, `${name}的物件`, 64).map(item => parseItem(item, local)),
        allowed: local && room.allowed !== undefined ? list(room.allowed, '房间准入', 250).map(value => cleanText(value, '成员', 120)) : undefined,
        homeRoomId: local ? cleanText(room.homeRoomId, '家园房间', 120, false) || undefined : undefined,
    };
}

const SOLID: Partial<Record<ItemKind, readonly [number, number]>> = {
    desk: [1.95, 0.78], table: [1.38, 0.78], chair: [0.64, 0.62], sofa: [1.02, 0.95], shelf: [1.36, 0.4],
    cabinet: [1.3, 0.48], bed: [1.55, 2.1], stove: [0.72, 0.65], fridge: [0.74, 0.68], plant: [0.45, 0.45],
};
function insidePiece(item: SpaceItem, x: number, z: number, margin: number) {
    const variant = getSpaceItemVariant(item.kind, item.variant);
    const dims = variant ? (variant.solid ? variant.dimensions : undefined) : SOLID[item.kind];
    if (!dims || item.parentId || item.y > 0.05) return false;
    const angle = item.rotation * Math.PI / 180;
    const dx = x - item.x, dz = z - item.z;
    return Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle)) < dims[0] * item.scale / 2 + margin
        && Math.abs(dx * Math.sin(angle) + dz * Math.cos(angle)) < dims[1] * item.scale / 2 + margin;
}

export function spaceLayoutProblems(rooms: SpaceRoom[]): string[] {
    const problems: string[] = [];
    const ids = new Set<string>();
    const roomIds = new Set<string>();
    for (const room of rooms) {
        if (roomIds.has(room.id)) problems.push(`房间「${room.name}」的标识重复`);
        roomIds.add(room.id);
        const byId = new Map(room.items.map(item => [item.id, item]));
        const walkable = (x: number, z: number) => Math.abs(x) <= room.width / 2 - 0.11 && Math.abs(z) <= room.depth / 2 - 0.11;
        const doorX = room.doorOffset ?? 0;
        if (room.items.some(item => insidePiece(item, doorX, room.depth / 2 - 0.38, 0.16))) problems.push(`「${room.name}」门口被家具挡住`);
        for (const item of room.items) {
            if (ids.has(item.id)) problems.push(`物件「${item.name}」的标识重复`);
            ids.add(item.id);
            if (item.variant ? !sceneItemFits(room, item) : Math.abs(item.x) > room.width / 2 ||
                Math.abs(item.z) > room.depth / 2 || item.y >= (room.height ?? 3.1)) {
                problems.push(`「${item.name}」超出「${room.name}」边界`);
            }
            const ancestors = new Set([item.id]);
            for (let parentId = item.parentId; parentId;) {
                const parent = byId.get(parentId);
                if (!parent || ancestors.has(parentId)) {
                    problems.push(`「${item.name}」的承托物不存在或互相承托`);
                    break;
                }
                ancestors.add(parentId);
                parentId = parent.parentId;
            }
            if (!item.camera) continue;
            const angle = (item.rotation + item.camera.angle) * Math.PI / 180;
            const stops = [...(item.camera.via ?? []), { x: item.x + Math.sin(angle) * item.camera.distance, z: item.z + Math.cos(angle) * item.camera.distance }];
            // The last view can be a seated pose beside or above a chair. Author-specified walking waypoints need clearance.
            if (stops.some(({ x, z }, index) => !walkable(x, z) || (index < stops.length - 1 && room.items.some(piece => insidePiece(piece, x, z, 0.1))))) {
                problems.push(`「${item.name}」的镜头超出房间或经由点落在家具里`);
            }
        }
    }
    return problems;
}

function parseDesign(value: unknown, local: boolean, ownerId = SELF): SpaceDesign {
    const design = row(value, '空间');
    const rooms = list(design.rooms, '房间', 12).map(value => parseRoom(value, local));
    if (!rooms.length) throw new Error('空间至少需要一个房间作为入口');
    if (rooms.reduce((count, room) => count + room.items.length, 0) > 240) throw new Error('整套空间最多 240 件物件');
    const access: SpaceDesign['access'] = local
        ? Object.fromEntries(Object.entries(row(design.access, '访问权限')).map(([id, value]) => [cleanText(id, '成员', 120), choice(value, ACCESS, '访问权限')]))
        : ownerId === SELF ? {} : { [SELF]: 'visit' };
    if (Object.keys(access).length > 250) throw new Error('空间最多 250 位成员');
    return {
        name: cleanText(design.name, '空间名称', 60), ownerId: local ? cleanText(design.ownerId, '空间主人', 120) : ownerId,
        shared: local && design.shared === true, access, rooms,
        theme: choice(design.theme, THEMES, '空间风格'), door: choice(design.door, DOORS, '入口门'),
        description: cleanText(design.description, '空间说明', 1200, false) || undefined,
        zone: local ? cleanText(design.zone, '空间分区', 100, false) || undefined : undefined,
    };
}

export function copySpaceDesign(design: SpaceDesign): SpaceDesign {
    return parseDesign(design, true);
}

export function validateSpaceDesign(design: unknown): string[] {
    try {
        return spaceLayoutProblems(parseDesign(design, true).rooms);
    } catch (error) { return [(error as Error).message]; }
}

type SpacePackage = { format: typeof SPACE_FORMAT; version: typeof SPACE_VERSION; kind: 'space'; design: Omit<SpaceDesign, 'ownerId' | 'access' | 'shared'> }
    | { format: typeof SPACE_FORMAT; version: typeof SPACE_VERSION; kind: 'item'; item: SpaceItem };
export type SpaceDesignImport = { kind: 'space'; design: SpaceDesign } | { kind: 'item'; item: SpaceItem };

export function readSpacePackage(input: unknown, ownerId = SELF): SpaceDesignImport {
    const envelope = row(input, '空间制作包');
    const bundle = envelope.kind === 'personal-space' ? row(envelope.payload, '空间制作包') : envelope;
    if (bundle.format !== SPACE_FORMAT || bundle.version !== SPACE_VERSION) throw new Error('该文件不是受支持的个人空间 v1 制作包');
    if (bundle.kind === 'item') return { kind: 'item', item: { ...parseItem(bundle.item, false), parentId: undefined } };
    if (bundle.kind !== 'space') throw new Error('制作包需要声明整套空间或单件物件');
    return { kind: 'space', design: parseDesign(bundle.design, false, ownerId) };
}

export function parseSpacePackageText(source: string, ownerId = SELF): SpaceDesignImport {
    if (source.length > MAX_SPACE_PACKAGE_BYTES) throw new Error('制作包限 24 MB');
    const text = source.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
    return readSpacePackage(JSON.parse(text), ownerId);
}

let pendingPackage: { source: unknown; ownerId: string } | undefined;
export function stageSpacePackage(source: unknown, ownerId = SELF) {
    readSpacePackage(source, ownerId);
    pendingPackage = { source, ownerId };
}
export function hasPendingSpacePackage() { return pendingPackage !== undefined; }
export function takePendingSpacePackage(): SpaceDesignImport | undefined {
    const pending = pendingPackage;
    pendingPackage = undefined;
    return pending ? readSpacePackage(pending.source, pending.ownerId) : undefined;
}

export function makeSpacePackage(design: SpaceDesign, item?: SpaceItem, includeMedia = true, includePages = false): SpacePackage {
    const safeItem = (value: SpaceItem) => ({ ...value, ownerId: undefined, image: includeMedia && !isSpaceMediaId(value.image) ? value.image : undefined,
        font: includeMedia && !isSpaceMediaId(value.font) ? value.font : undefined, pages: includePages ? value.pages : undefined });
    if (item) return { format: SPACE_FORMAT, version: SPACE_VERSION, kind: 'item', item: { ...safeItem(parseItem(item, true)), parentId: undefined } };
    const safe = copySpaceDesign(design);
    return { format: SPACE_FORMAT, version: SPACE_VERSION, kind: 'space', design: {
        name: safe.name, description: safe.description, theme: safe.theme, door: safe.door,
        rooms: safe.rooms.map(room => ({ ...room, allowed: undefined, homeRoomId: undefined, items: room.items.map(safeItem) })),
    } };
}

export function addImportedItem(room: SpaceRoom, item: SpaceItem, asUpdate: boolean): SpaceItem {
    const existing = asUpdate ? room.items.find(entry => entry.id === item.id) : undefined;
    if (existing) return { ...item, x: existing.x, z: existing.z, y: existing.y, parentId: existing.parentId, ownerId: existing.ownerId, private: existing.private ?? item.private,
        pages: item.pages ?? existing.pages, image: item.image ?? existing.image, font: item.font ?? existing.font };
    const x = Math.max(-room.width / 2 + 0.25, Math.min(item.x, room.width / 2 - 0.25));
    const z = Math.max(-room.depth / 2 + 0.25, Math.min(item.z, room.depth / 2 - 0.25));
    return { ...item, id: key('item'), x, z, y: 0 };
}

export function applySpacePackage(current: SpaceDesign, incoming: SpaceDesign): SpaceDesign {
    return { ...current, name: incoming.name, theme: incoming.theme, door: incoming.door, description: incoming.description,
        rooms: incoming.rooms.map(room => {
            const old = current.rooms.find(entry => entry.id === room.id);
            return { ...room, homeRoomId: old?.homeRoomId, allowed: old?.allowed,
                items: room.items.map(item => {
                    const prior = old?.items.find(entry => entry.id === item.id);
                    return { ...item, ownerId: prior?.ownerId, private: prior?.private ?? item.private,
                        pages: item.pages ?? prior?.pages, image: item.image ?? prior?.image, font: item.font ?? prior?.font };
                }) };
        }) };
}
