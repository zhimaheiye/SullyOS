import { MAX_SPACE_ASSET_BYTES, readSpaceImageUrl, readSpaceMedia, spaceMediaUrl } from './designMedia';
import type { Space, SpaceDesign, SpaceItem } from './model';

const PREFIX = 'personal_space_media_';
const TABLE = 'personal_space';
const SVG_PREFIX = 'data:image/svg+xml;charset=utf-8,';
const FIELDS = ['image', 'font'] as const;
type MediaField = typeof FIELDS[number];
type MediaId = `personal_space_media_${string}`;
type MediaDetails = { spaceId: string; roomId: string; itemId: string; field: MediaField; blob: Blob };
type MediaRow = { id: MediaId; data: MediaDetails };
export interface SpaceMediaReference {
    spaceId: string;
    roomId: string;
    itemId: string;
    field: MediaField;
}

export const isSpaceMediaId = (id: unknown): id is MediaId => typeof id === 'string'
    && /^personal_space_media_[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(id);

export function referencedSpaceMedia(spaces: readonly Space[]) {
    const refs = new Map<string, SpaceMediaReference>();
    for (const space of spaces) for (const room of space.rooms) for (const item of room.items) {
        for (const field of FIELDS) {
            if (isSpaceMediaId(item[field])) refs.set(item[field]!, { spaceId: space.id, roomId: room.id, itemId: item.id, field });
        }
    }
    return refs;
}

export function matchesSpaceMediaReference(row: MediaRow, ref: SpaceMediaReference) {
    return sameAsset(row, ref.spaceId, ref.roomId, ref.itemId, ref.field);
}

export function spaceMediaReferenceLocation(ref: SpaceMediaReference) {
    return `个人空间 ${ref.spaceId} → 房间 ${ref.roomId} → 物件 ${ref.itemId} → ${ref.field === 'image' ? '图片' : '字体'}`;
}

const read = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

function validMedia(details: unknown): details is MediaDetails {
    if (!details || typeof details !== 'object') return false;
    const { spaceId, roomId, itemId, field, blob } = details as MediaDetails;
    return typeof spaceId === 'string' && typeof roomId === 'string' && typeof itemId === 'string' && blob instanceof Blob
        && blob.size > 0 && blob.size <= MAX_SPACE_ASSET_BYTES && (field === 'image' ? /^image\/(?:png|jpeg|webp|gif|avif|svg\+xml)$/.test(blob.type)
            : field === 'font' && /^font\/(?:woff2?|ttf|otf)$/.test(blob.type));
}

function mediaBlob(field: MediaField, value: string) {
    const url = field === 'image' ? readSpaceImageUrl(value) : spaceMediaUrl('font', value);
    if (!url) throw new Error('无法保存无效的个人空间素材');
    if (url.startsWith(SVG_PREFIX)) return new Blob([decodeURIComponent(url.slice(SVG_PREFIX.length))], { type: 'image/svg+xml' });
    const [meta, bytes] = url.split(',', 2);
    return new Blob([Uint8Array.from(atob(bytes), character => character.charCodeAt(0))], { type: meta.slice(5, -7) });
}

export async function saveSpaceMedia(assets: IDBObjectStore, design: SpaceDesign, spaceId: string, previous?: Space): Promise<SpaceDesign> {
    const additions: MediaRow[] = [];
    const kept = new Set<string>();
    const rooms = design.rooms.map(room => ({ ...room, items: room.items.map(item => {
        const next = { ...item };
        const original = previous?.rooms.find(entry => entry.id === room.id)?.items.find(entry => entry.id === item.id);
        for (const field of FIELDS) {
            const value = item[field];
            if (!value) continue;
            if (isSpaceMediaId(value)) {
                if (original?.[field] !== value) throw new Error('此素材不属于当前物件，请从本地文件重新选择');
                kept.add(value);
                continue;
            }
            const id = `${PREFIX}${crypto.randomUUID()}` as MediaId;
            const data = { spaceId, roomId: room.id, itemId: item.id, field, blob: mediaBlob(field, value) };
            if (!validMedia(data)) throw new Error('空间素材超出支持的大小或格式');
            next[field] = id;
            kept.add(id);
            additions.push({ id, data });
        }
        return next;
    }) }));
    const writes: Promise<unknown>[] = additions.map(asset => read(assets.add(asset)));
    for (const room of previous?.rooms ?? []) for (const item of room.items) for (const field of FIELDS) {
        const id = item[field];
        if (!isSpaceMediaId(id) || kept.has(id)) continue;
        writes.push(read(assets.get(id)).then(asset => {
            if (sameAsset(asset, spaceId, room.id, item.id, field)) return read(assets.delete(id));
        }));
    }
    await Promise.all(writes);
    return { ...design, rooms };
}

function sameAsset(asset: MediaRow | undefined, spaceId: string, roomId: string, itemId: string, field: MediaField): asset is MediaRow {
    return !!asset && validMedia(asset.data) && asset.data.spaceId === spaceId && asset.data.roomId === roomId
        && asset.data.itemId === itemId && asset.data.field === field;
}

const sourceDesigns = new WeakMap<Space, Space>();

export async function loadSpaceMedia(assets: IDBObjectStore, spaces: Space[], cached?: Space): Promise<Space[]> {
    return Promise.all(spaces.map(async space => {
        const original = cached && sourceDesigns.get(cached);
        if (cached && original?.id === space.id && JSON.stringify(original.rooms) === JSON.stringify(space.rooms)) {
            const decoded = { ...space, rooms: cached.rooms, positions: JSON.stringify(cached.positions) === JSON.stringify(space.positions)
                ? cached.positions : space.positions };
            sourceDesigns.set(decoded, space);
            return decoded;
        }
        const rooms = await Promise.all(space.rooms.map(async room => ({ ...room, items: await Promise.all(room.items.map(async item => {
            const decoded = await Promise.all(FIELDS.map(async field => {
                const value = item[field];
                if (!isSpaceMediaId(value)) return [field, value] as const;
                const asset: MediaRow | undefined = await read(assets.get(value));
                if (!sameAsset(asset, space.id, room.id, item.id, field)) return [field, value] as const;
                const { blob } = asset.data;
                const type = field === 'font' ? 'font' : blob.type === 'image/svg+xml' ? 'svg' : 'image';
                try {
                    const file = new File([blob], `media.${blob.type.split('/')[1]}`, { type: blob.type });
                    return [field, spaceMediaUrl(type, await readSpaceMedia(file, type)) ?? value] as const;
                } catch { return [field, value] as const; }
            }));
            return { ...item, ...Object.fromEntries(decoded) } as SpaceItem;
        })) })));
        const decoded = { ...space, rooms };
        sourceDesigns.set(decoded, space);
        return decoded;
    }));
}

export function retainUnchangedSpaceMedia(design: SpaceDesign, loaded?: Space): SpaceDesign {
    const source = loaded && sourceDesigns.get(loaded);
    if (!source) return design;
    return { ...design, rooms: design.rooms.map(room => {
        const storedRoom = source.rooms.find(entry => entry.id === room.id);
        const loadedRoom = loaded?.rooms.find(entry => entry.id === room.id);
        return { ...room, items: room.items.map(item => {
            const stored = storedRoom?.items.find(entry => entry.id === item.id);
            const original = loadedRoom?.items.find(entry => entry.id === item.id);
            const next = { ...item };
            for (const field of FIELDS) {
                const reference = stored?.[field];
                if (item[field] === original?.[field] && isSpaceMediaId(reference)) next[field] = reference;
            }
            return next;
        }) };
    }) };
}

/** A media-only package may fill bytes for the current design's exact reference. */
export function patchSpaceMedia(assets: IDBObjectStore, incoming: { id: unknown; data: unknown }) {
    const { id, data } = incoming;
    if (!isSpaceMediaId(id) || !validMedia(data)) return;
    const request = assets.transaction.objectStore(TABLE).get(data.spaceId);
    request.onsuccess = () => {
        const space: Space | undefined = request.result;
        if (space?.kind !== 'space' || space.rooms.find(room => room.id === data.roomId)?.items.find(item => item.id === data.itemId)?.[data.field] !== id) return;
        const existing = assets.get(id);
        existing.onsuccess = () => {
            if (!sameAsset(existing.result, data.spaceId, data.roomId, data.itemId, data.field)) assets.put({ id, data });
        };
    };
}

export async function spaceMediaKeys(db: IDBDatabase) {
    const range = IDBKeyRange.bound(PREFIX, `${PREFIX}\uffff`);
    const keys = await read(db.transaction('assets').objectStore('assets').getAllKeys(range));
    return keys.filter(isSpaceMediaId);
}
