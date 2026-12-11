import { idbRequest, idbTransaction, openDB } from './db';

export interface StudioRecord { id: string; kind: string; [key: string]: any }
export type StudioTable = 'reading_room' | 'goods_works';

export async function listStudioRecords(table: StudioTable, prefix: string): Promise<StudioRecord[]> {
    const db = await openDB();
    return idbRequest(db.transaction(table).objectStore(table).getAll(IDBKeyRange.bound(prefix, prefix + '\uffff')));
}

export async function editStudioRecord<T>(table: StudioTable, id: string,
    edit: (rows: StudioRecord[]) => { put?: StudioRecord[]; remove?: string[]; value: T },
    lease?: { epoch: string; character?: { id: string; fingerprint: string } }) {
    const db = await openDB();
    const tx = db.transaction(lease?.character ? [table, 'characters'] : [table], 'readwrite');
    const done = idbTransaction(tx);
    const store = tx.objectStore(table);
    try {
        const [row, meta, char] = await Promise.all([
            idbRequest(store.get(id)),
            lease && idbRequest(store.get('readingRoom:meta')),
            lease?.character && idbRequest(tx.objectStore('characters').get(lease.character.id)),
        ]);
        if (lease && ((meta?.epoch || 'initial') !== lease.epoch || (lease.character && JSON.stringify(char) !== lease.character.fingerprint))) {
            throw new Error('共读资料已经变化，请重新打开。');
        }
        const change = edit(row ? [row] : []);
        for (const record of change.put ?? []) store.put(record);
        for (const key of change.remove ?? []) store.delete(key);
        await done;
        return change.value;
    } catch (error) {
        try { tx.abort(); } catch { /* transaction already settled */ }
        await done.catch(() => {});
        throw error;
    }
}
