import { readBackupField } from './backupFormat';
import { idbTransaction } from './db';
import { PERSONAL_SPACE_STORE, assertPersonalSpaceRecord, portablePersonalSpaceRecord, type PersonalSpaceRecord } from './personalSpaceTypes';

export async function validatePersonalSpaceBackup(rows: PersonalSpaceRecord[]) {
    if (!Array.isArray(rows)) throw new Error('个人空间备份字段无效');
    for (const row of await readBackupField(rows)) assertPersonalSpaceRecord(row);
}

export async function restorePersonalSpaceBackup(db: IDBDatabase, rows: PersonalSpaceRecord[]) {
    const records = await readBackupField(rows);
    for (const row of records) assertPersonalSpaceRecord(row);
    const tx = db.transaction(PERSONAL_SPACE_STORE, 'readwrite');
    const done = idbTransaction(tx);
    try {
        const store = tx.objectStore(PERSONAL_SPACE_STORE);
        store.clear();
        for (const row of records) store.put(portablePersonalSpaceRecord(row));
        await done;
    } catch (error) {
        try { tx.abort(); } catch { /* settled */ }
        await done.catch(() => {});
        throw error;
    }
}
