import type { StudioRecord as ReadingRow } from '../studioRecords';
import { readingSessionKey } from './types';

export const isReadingRoomRow = (row: any): boolean =>
    row?.kind === 'reading_room_book' || row?.kind === 'reading_room_session' || row?.kind === 'reading_room_summary';

type MediaMap = (value: any) => any;
type Entry = Record<string, any>;

function mapField(item: Entry, key: string, map: MediaMap) {
    return item && item[key] ? { ...item, [key]: map(item[key]) } : item;
}

/** Field access is identical for live rows, portable media patches and packed archive rows. */
export function mapReadingMedia(row: ReadingRow, map: MediaMap): ReadingRow {
    const copy: ReadingRow = { ...row };
    if (row.kind === 'reading_room_summary') {
        if (row.summary) copy.summary = mapField(row.summary as Entry, 'pdfAssetId', map);
        return copy;
    }
    if (row.pdfAssetId) copy.pdfAssetId = map(row.pdfAssetId);
    if (Array.isArray(row.sections)) copy.sections = row.sections.map(section => mapField(section, 'image', map));
    for (const key of ['notes', 'messages']) {
        const entries = row[key];
        if (Array.isArray(entries)) copy[key] = entries.map(item =>
            item?.anchor?.image ? { ...item, anchor: mapField(item.anchor, 'image', map) } : item);
    }
    return copy;
}

export async function mapReadingMediaAsync(row: ReadingRow, map: (value: any) => Promise<any>) {
    const values = new Map<any, any>();
    mapReadingMedia(row, value => { values.set(value, undefined); return value; });
    for (const key of values.keys()) values.set(key, await map(key));
    return mapReadingMedia(row, value => values.get(value));
}

/** The single-user writer calls this again after transforming an already compact media patch. */
export function readingMediaOnly(row: ReadingRow): ReadingRow | undefined {
    const patch: ReadingRow = { id: row.id, kind: row.kind };
    if (row.kind === 'reading_room_summary') {
        const summary = row.summary as Entry | undefined;
        if (summary?.pdfAssetId) patch.summary = { pdfAssetId: summary.pdfAssetId };
    }
    if (row.pdfAssetId) patch.pdfAssetId = row.pdfAssetId;
    if (Array.isArray(row.sections)) {
        const sections = row.sections.flatMap((s, index) => s?.image
            ? [{ index: Number.isSafeInteger(s.index) ? s.index : index, image: s.image }] : []);
        if (sections.length) patch.sections = sections;
    }
    for (const key of ['notes', 'messages']) {
        const entries = row[key];
        if (!Array.isArray(entries)) continue;
        const saved = entries.filter(item => typeof item?.id === 'string' && item.anchor?.image)
            .map(item => ({ id: item.id, anchor: { section: item.anchor.section, image: item.anchor.image } }));
        if (saved.length) patch[key] = saved;
    }
    return Object.keys(patch).length > 2 ? patch : undefined;
}

const imageValue = (value: unknown): value is string =>
    typeof value === 'string' && (/^data:image\/(?:png|jpe?g|webp|gif|bmp|avif);base64,/i.test(value) || /^blobref:[a-zA-Z0-9_]+$/.test(value));
const pdfValue = (value: unknown): value is string => typeof value === 'string' && /^blobref:[a-zA-Z0-9_]+$/.test(value);

/** Fill missing media only. Notes or sections created/deleted since the backup retain their current state. */
export function restoreReadingMedia(current: ReadingRow, patch: ReadingRow): ReadingRow {
    if (current.id !== patch.id || current.kind !== patch.kind) return current;
    const copy = { ...current };
    if (current.kind === 'reading_room_summary') {
        const summary = current.summary as Entry | undefined;
        const asset = (patch.summary as Entry | undefined)?.pdfAssetId;
        if (summary && !summary.pdfAssetId && pdfValue(asset)) copy.summary = { ...summary, pdfAssetId: asset };
        return copy;
    }
    if (!current.pdfAssetId && pdfValue(patch.pdfAssetId)) copy.pdfAssetId = patch.pdfAssetId;
    if (Array.isArray(current.sections) && Array.isArray(patch.sections)) {
        const images = new Map(patch.sections.filter(s => Number.isSafeInteger(s?.index) && imageValue(s?.image)).map(s => [s.index, s.image]));
        copy.sections = current.sections.map((s, i) => s && !s.image && images.has(i) ? { ...s, image: images.get(i) } : s);
    }
    for (const key of ['notes', 'messages']) {
        const entries = current[key], saved = patch[key];
        if (!Array.isArray(entries) || !Array.isArray(saved)) continue;
        const byId = new Map(saved.filter(item => item?.id && imageValue(item.anchor?.image)).map(item => [item.id, item.anchor]));
        copy[key] = entries.map(item => {
            const anchor = byId.get(item?.id);
            if (!anchor || !item.anchor || item.anchor.image || item.anchor.section !== anchor.section) return item;
            return { ...item, anchor: { ...item.anchor, image: anchor.image } };
        });
    }
    return copy;
}

export function remapReadingRow(row: ReadingRow, newChar: (id: string) => string, newBlob: (id: string) => string, remapKey: (id: string) => string) {
    const copy = mapReadingMedia(row, value => pdfValue(value) ? 'blobref:' + newBlob(value.slice(8)) : value);
    const kanataPrefix = 'readingRoom:book:kanata:';
    const bookId = (id: string): string => {
        if (!id.startsWith(kanataPrefix)) return id;
        try { return kanataPrefix + encodeURIComponent(remapKey(decodeURIComponent(id.slice(kanataPrefix.length)))); }
        catch { return id; }
    };
    if (row.kind === 'reading_room_summary') {
        const summary = copy.summary as Entry | undefined;
        if (typeof summary?.id === 'string') {
            const id = bookId(summary.id);
            copy.id = 'readingRoom:summary:' + id.slice('readingRoom:book:'.length);
            copy.summary = { ...summary, id, ...(summary.sourceNovelId ? { sourceNovelId: remapKey(summary.sourceNovelId) } : {}) };
        }
        return copy;
    }
    if (row.kind === 'reading_room_book') {
        copy.id = bookId(row.id);
        if (typeof row.sourceNovelId === 'string') copy.sourceNovelId = remapKey(row.sourceNovelId);
    }
    if (Array.isArray(copy.notes)) copy.notes = copy.notes.map(n =>
        n?.authorId && n.authorId !== 'user' ? { ...n, authorId: newChar(n.authorId) } : n);
    if (row.kind === 'reading_room_session' && typeof row.charId === 'string' && typeof row.bookId === 'string' && typeof row.scope === 'string') {
        const charId = newChar(row.charId);
        copy.charId = charId;
        const source = bookId(row.bookId), scope = remapKey(row.scope);
        copy.bookId = source;
        copy.scope = scope;
        copy.id = readingSessionKey(source, scope, charId);
    }
    return copy;
}


export function studioMediaPatch(store: string, row: ReadingRow) {
    if (store === 'reading_room') return readingMediaOnly(row);
    if (row.kind === 'goods_work' && (row.sourceRef || row.previewRef)) return {
        id: row.id, kind: row.kind, sourceRef: row.sourceRef, previewRef: row.previewRef,
    };
}

export function mergeStudioMedia(store: string, existing: ReadingRow, patch: ReadingRow) {
    if (store === 'reading_room') return restoreReadingMedia(existing, patch);
    if (existing.id !== patch.id || existing.kind !== 'goods_work' || patch.kind !== existing.kind) return existing;
    return { ...existing, sourceRef: existing.sourceRef || (imageValue(patch.sourceRef) ? patch.sourceRef : ''),
        previewRef: existing.previewRef || (imageValue(patch.previewRef) ? patch.previewRef : '') };
}
