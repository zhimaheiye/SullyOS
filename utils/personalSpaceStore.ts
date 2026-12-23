import { idbRequest, idbTransaction, openDB } from './db';
import { createLocalId } from './localId';
import {
    ANSWER_LIMIT, PERSONAL_SPACE_STORE, QUESTION_LIMIT, QUESTION_PAGE_INDEX, QUESTION_READ_INDEX, questionBoxId,
    type BoxQuestion, type QuestionBoxModule, type QuestionPageKey, type QuestionReceipt,
} from './personalSpaceTypes';

export const PERSONAL_SPACE_CHANGED = 'sully-personal-space-changed';

async function withBox<T>(charId: string, mode: IDBTransactionMode, fallback: T,
    work: (store: IDBObjectStore, module: QuestionBoxModule | undefined) => Promise<T>, signal?: AbortSignal): Promise<T> {
    const db = await openDB();
    signal?.throwIfAborted();
    const tx = db.transaction(['characters', PERSONAL_SPACE_STORE], mode);
    const done = idbTransaction(tx);
    const abort = () => { try { tx.abort(); } catch { /* The transaction has already settled. */ } };
    signal?.addEventListener('abort', abort, { once: true });
    const store = tx.objectStore(PERSONAL_SPACE_STORE);
    try {
        const [character, module] = await Promise.all([
            idbRequest(tx.objectStore('characters').getKey(charId)),
            idbRequest<QuestionBoxModule | undefined>(store.get(questionBoxId(charId))),
        ]);
        signal?.throwIfAborted();
        const result = character === undefined || module?.enabled === false ? fallback : await work(store, module);
        await done;
        return result;
    } catch (error) {
        abort();
        await done.catch(() => {});
        throw error;
    } finally {
        signal?.removeEventListener('abort', abort);
    }
}

export async function isQuestionBoxAvailable(charId: string) {
    return withBox<boolean>(charId, 'readonly', false, async () => true);
}

export async function readQuestionForAnswer(charId: string, receipt: QuestionReceipt, signal: AbortSignal) {
    return withBox<BoxQuestion | undefined>(charId, 'readonly', undefined, async store => {
        const row = await idbRequest<BoxQuestion | undefined>(store.get(receipt.id));
        return isBoxQuestion(row, charId) && row.revision === receipt.revision && row.answerText === undefined ? row : undefined;
    }, signal);
}

const pageKey = (row: BoxQuestion): QuestionPageKey => [row.charId, row.moduleId, row.createdAt, row.id];
const pageRange = (charId: string, before?: QuestionPageKey) =>
    IDBKeyRange.bound([charId, questionBoxId(charId)], before ?? [charId, questionBoxId(charId), []], false, true);

/** Discover old boxes without creating a module for characters who have never received a question. */
export async function listBoxOwners(): Promise<string[]> {
    const db = await openDB();
    const tx = db.transaction(['characters', PERSONAL_SPACE_STORE], 'readonly');
    const done = idbTransaction(tx);
    const store = tx.objectStore(PERSONAL_SPACE_STORE);
    const prefix = IDBKeyRange.bound(questionBoxId(''), 'question_box;', false, true);
    const read = async () => {
        const [keys, modules] = await Promise.all([
            idbRequest(tx.objectStore('characters').getAllKeys()),
            idbRequest<QuestionBoxModule[]>(store.getAll(prefix)),
        ]);
        const available = new Map(modules.filter(module => module.kind === 'module' && module.type === 'question_box' &&
            module.id === questionBoxId(module.charId)).map(module => [module.charId, module.enabled]));
        const ids = keys.filter((key): key is string => typeof key === 'string');
        const index = store.index(QUESTION_PAGE_INDEX);
        const visible = await Promise.all(ids.map(async id => available.get(id) ?? (await idbRequest(index.getKey(pageRange(id))) !== undefined)));
        return ids.filter((_, i) => visible[i]);
    };
    const [owners] = await Promise.all([read(), done]);
    return owners;
}

export async function readQuestionPage(charId: string, before?: QuestionPageKey) {
    return withBox(charId, 'readonly', { rows: [] as BoxQuestion[], before: undefined as QuestionPageKey | undefined, available: false }, async store => {
        const rows: BoxQuestion[] = [];
        return new Promise<{ rows: BoxQuestion[]; before: QuestionPageKey | undefined; available: boolean }>((resolve, reject) => {
            const req = store.index(QUESTION_PAGE_INDEX).openCursor(pageRange(charId, before), 'prev');
            req.onerror = () => reject(req.error);
            req.onsuccess = () => {
                const cursor = req.result;
                if (!cursor || rows.length === 8) {
                    resolve({ rows, before: cursor ? pageKey(rows[rows.length - 1]) : undefined, available: true });
                    return;
                }
                rows.push(cursor.value as BoxQuestion);
                cursor.continue();
            };
        });
    });
}

export async function insertBoxQuestions(charId: string, content: string[], source: BoxQuestion['source'],
    signedName?: string, signal?: AbortSignal): Promise<boolean> {
    if (!content.length || content.length > 5 || content.some(text => !text.trim() || Array.from(text).length > QUESTION_LIMIT)) {
        throw new Error('问题长度或条数无效');
    }
    const name = signedName?.trim();
    return withBox<boolean>(charId, 'readwrite', false, async (store, module) => {
        const now = Date.now();
        const moduleId = questionBoxId(charId);
        if (!module) {
            const row: QuestionBoxModule = { id: moduleId, charId, kind: 'module', type: 'question_box', enabled: true,
                slot: 0, createdAt: now, updatedAt: now, revision: 1 };
            await idbRequest(store.add(row));
        }
        const batch = createLocalId();
        await Promise.all(content.map((text, index) => {
            const row: BoxQuestion = { id: `${batch}:${index}`, charId, moduleId, kind: 'question',
                content: text, source, createdAt: now, revision: 1, readState: 'unread',
                ...(name && source === 'user_input' ? { visibility: 'signed', askerDisplayName: name } : { visibility: 'anonymous' }) };
            return idbRequest(store.add(row));
        }));
        return true;
    }, signal);
}

function isBoxQuestion(row: BoxQuestion | undefined, charId: string): row is BoxQuestion {
    return row?.kind === 'question' && row.charId === charId && row.moduleId === questionBoxId(charId);
}

export async function changeBoxQuestion(charId: string, receipt: QuestionReceipt, action: { answer: string } | 'delete', signal?: AbortSignal) {
    if (action !== 'delete' && (!action.answer.trim() || Array.from(action.answer).length > ANSWER_LIMIT)) throw new Error('答案长度无效');
    return withBox<boolean>(charId, 'readwrite', false, async store => {
        const row = await idbRequest<BoxQuestion | undefined>(store.get(receipt.id));
        if (!isBoxQuestion(row, charId) || row.revision !== receipt.revision) return false;
        if (action === 'delete') await idbRequest(store.delete(row.id));
        else {
            if (row.answerText !== undefined) return false;
            const now = Date.now();
            await idbRequest(store.put({ ...row, answerText: action.answer, answeredAt: now, readAt: row.readAt ?? now,
                readState: 'read', revision: row.revision + 1 } satisfies BoxQuestion));
        }
        return true;
    }, signal);
}

export async function acceptQuestionSnapshot(charId: string, receipt: readonly QuestionReceipt[], signal?: AbortSignal) {
    if (!receipt.length) return;
    const changed = await withBox<boolean>(charId, 'readwrite', false, async store => {
        let changed = false;
        for (const ref of receipt) {
            const row = await idbRequest<BoxQuestion | undefined>(store.get(ref.id));
            if (!isBoxQuestion(row, charId) || row.revision !== ref.revision || row.readAt !== undefined) continue;
            await idbRequest(store.put({ ...row, readAt: Date.now(), readState: 'read' } satisfies BoxQuestion));
            changed = true;
        }
        return changed;
    }, signal);
    if (changed) window.dispatchEvent(new Event(PERSONAL_SPACE_CHANGED));
}

// Manual storage cleanup rechecks ownership inside the deletion transaction.
export async function deletedCharacterBoxRecords(removeIds?: readonly string[]): Promise<string[]> {
    const db = await openDB();
    const tx = db.transaction(['characters', PERSONAL_SPACE_STORE], removeIds ? 'readwrite' : 'readonly');
    const done = idbTransaction(tx);
    const target = removeIds ? new Set(removeIds) : undefined;
    const hits: string[] = [];
    const store = tx.objectStore(PERSONAL_SPACE_STORE);
    const scan = idbRequest(tx.objectStore('characters').getAllKeys()).then(keys => new Promise<void>((resolve, reject) => {
        const live = new Set(keys);
        const req = store.openCursor();
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) { resolve(); return; }
            if (cursor.value.kind !== 'question' && cursor.value.kind !== 'module') { cursor.continue(); return; }
            const { id, charId } = cursor.value as BoxQuestion | QuestionBoxModule;
            if (!live.has(charId) && (!target || target.has(id))) {
                hits.push(id);
                if (target) cursor.delete();
            }
            cursor.continue();
        };
    }));
    await Promise.all([scan, done]);
    return hits;
}

export async function collectQuestionCandidates(charId: string, onQuestion: (question: BoxQuestion) => boolean, signal?: AbortSignal) {
    return withBox<BoxQuestion[]>(charId, 'readonly', [], async store => {
        const unread = idbRequest<BoxQuestion[]>(store.index(QUESTION_READ_INDEX).getAll(
            IDBKeyRange.bound([charId, questionBoxId(charId), 'unread'], [charId, questionBoxId(charId), 'unread', []], false, true), 8));
        const scan = new Promise<void>((resolve, reject) => {
            const req = store.index(QUESTION_PAGE_INDEX).openCursor(pageRange(charId), 'prev');
            req.onerror = () => reject(req.error);
            req.onsuccess = () => {
                const cursor = req.result;
                if (!cursor) { resolve(); return; }
                if (onQuestion(cursor.value as BoxQuestion)) cursor.continue();
                else resolve();
            };
        });
        const [oldest] = await Promise.all([unread, scan]);
        return oldest;
    }, signal);
}
