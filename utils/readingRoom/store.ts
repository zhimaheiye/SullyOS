import { listStudioRecords, editStudioRecord, type StudioRecord } from '../studioRecords';
import { DB, openDB } from '../db';
import { deleteBlobRef, getBlobForRef, putImageBlob } from '../blobRef';
import { readLocalCursor } from '../localRead';
import type { ReadingBook, ReadingBookSummary, ReadingFormat, ReadingNote, ReadingSection, ReadingSession } from './types';
import { readingSessionKey, readingSessionPrefix } from './types';

const books = 'readingRoom:book:';
const summaries = 'readingRoom:summary:';
const sessions = 'readingRoom:session:';
const metaId = 'readingRoom:meta';

export async function listReadingBooks(): Promise<ReadingBookSummary[]> {
  const rows = await listStudioRecords('reading_room', summaries);
  return rows.map(row => row.summary as ReadingBookSummary).sort((a, b) => b.createdAt - a.createdAt);
}

export async function getReadingBook(id: string): Promise<ReadingBook> {
  if (!id.startsWith(books)) throw new Error('书籍编号无效。');
  const [row] = await readLocalCursor<ReadingBook>(await openDB(), 'reading_room', { query: id, limit: 1 });
  if (!row) throw new Error('这本书已不在阅读室。');
  return row;
}

// Body and compact shelf entry must describe the same edition, including after concurrent imports.
async function writeBook(id: string, change: (old?: ReadingBook) => ReadingBook): Promise<ReadingBook> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('reading_room', 'readwrite');
    const table = tx.objectStore('reading_room');
    const request = table.get(id);
    let book: ReadingBook;
    let failure: unknown;
    request.onsuccess = () => {
      try {
        book = change(request.result);
        if (book === request.result) return;
        const summary: ReadingBookSummary = { id, title: book.title, author: book.author, format: book.format, sourceNovelId: book.sourceNovelId,
          createdAt: book.createdAt, sectionCount: book.sections.length, noteCount: book.notes.length };
        table.put({ ...book, kind: 'reading_room_book' });
        table.put({ id: summaries + id.slice(books.length), kind: 'reading_room_summary', summary });
      } catch (error) { failure = error; tx.abort(); }
    };
    tx.oncomplete = () => resolve(book);
    tx.onabort = tx.onerror = () => reject(failure || tx.error || new Error('书籍未保存。'));
  });
}

export async function saveFileBook(parsed: { title: string; format: ReadingFormat; sections: ReadingSection[] }, file: File): Promise<ReadingBook> {
  if (!parsed.sections.length) throw new Error('文件没有可以阅读的内容。');
  const id = books + crypto.randomUUID();
  const pdfAssetId = parsed.format === 'pdf' ? await putImageBlob(file) : undefined;
  try {
    return await writeBook(id, () => ({ ...parsed, id, pdfAssetId, notes: [], createdAt: Date.now() }));
  } catch (error) {
    if (pdfAssetId) await deleteBlobRef(pdfAssetId).catch(() => {});
    throw error;
  }
}

export const getReadingPdf = (book: ReadingBook) => book.pdfAssetId ? getBlobForRef(book.pdfAssetId) : Promise.resolve(null);

export async function listKanataBooks() {
  const [catalog, annotations] = await Promise.all([DB.getVRNovelSummaries(), DB.getVRAnnotations()]);
  const counts = new Map<string, { total: number; role: number }>();
  for (const note of annotations) {
    const count = counts.get(note.novelId) ?? { total: 0, role: 0 };
    count.total++;
    if (note.authorId !== 'user') count.role++;
    counts.set(note.novelId, count);
  }
  return catalog.sort((a, b) => (counts.get(b.id)?.role || 0) - (counts.get(a.id)?.role || 0) || b.updatedAt - a.updatedAt)
    .map(book => ({ id: book.id, title: book.title, author: book.author, noteCount: counts.get(book.id)?.total ?? 0 }));
}

export async function importKanataBook(novelId: string): Promise<ReadingBook> {
  const id = books + 'kanata:' + encodeURIComponent(novelId);
  const [existing] = await readLocalCursor<ReadingBook>(await openDB(), 'reading_room', { query: id, limit: 1 });
  if (existing) return existing;
  const [source, annotations] = await Promise.all([DB.getVRNovel(novelId), DB.getVRAnnotations(novelId)]);
  if (!source?.segments.length) throw new Error('彼方原书缺失或没有正文。');
  const indexes = new Map(source.segments.map((segment, index) => [segment.idx, index]));
  const notes = annotations.map(note => {
    const section = indexes.get(note.segIdx);
    if (section === undefined) throw new Error('这本书有找不到原段的彼方批注，请先核对原书。');
    return { id: note.id, authorId: note.authorId, authorName: note.authorName, anchor: { section, quote: source.segments[section].text },
      text: note.content, replyTo: note.targetAnnotationId, createdAt: note.createdAt };
  }).sort((a, b) => a.createdAt - b.createdAt);
  return writeBook(id, old => old ?? { id, format: 'kanata', sourceNovelId: novelId, title: source.title, author: source.author,
    sections: source.segments.map(segment => ({ text: segment.text })), notes, createdAt: Date.now() });
}

export async function attachReadingPdf(bookId: string, pdfSections: ReadingSection[], file: File): Promise<ReadingBook> {
  const book = await getReadingBook(bookId);
  if (book.format !== 'kanata' || book.pdfAssetId) throw new Error('仅能为尚未附原件的彼方书补 PDF。');
  const normalize = (text: string) => text.normalize('NFKC').replace(/\s+/g, '');
  const pages = pdfSections.map(section => normalize(section.text));
  const pageEnds: number[] = [];
  let total = 0;
  for (const page of pages) { total += page.length; pageEnds.push(total); }
  const full = pages.join('');
  const sections = book.sections.map(section => {
    const quote = normalize(section.text);
    const at = quote ? full.indexOf(quote) : -1;
    if (at < 0 || full.indexOf(quote, at + 1) !== -1) return section;
    const page = pageEnds.findIndex(end => end > at);
    return page === -1 || at + quote.length > pageEnds[page] ? section : { ...section, page: pdfSections[page].page ?? page + 1 };
  });
  if (!sections.some(section => section.page !== undefined)) throw new Error('未找到唯一对应的原页。请核对 PDF 版本，扫描件可作为新书单独导入。');
  const pdfAssetId = await putImageBlob(file);
  try {
    return await writeBook(bookId, old => {
      if (!old || old.pdfAssetId) throw new Error('书籍已变更，请重新打开。');
      return { ...old, sections, pdfAssetId };
    });
  } catch (error) {
    await deleteBlobRef(pdfAssetId).catch(() => {});
    throw error;
  }
}

export async function listReadingSessions(bookId: string): Promise<ReadingSession[]> {
  const scope = 'normal';
  const rows = await listStudioRecords('reading_room', readingSessionPrefix(bookId));
  return (rows as unknown as ReadingSession[]).filter(row => row.bookId === bookId && row.scope === scope).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function openReadingSession(bookId: string, charId: string): Promise<ReadingSession> {
  const scope = 'normal';
  const [book, char] = await Promise.all([ getReadingBook(bookId), DB.getCharacter(charId)]);
  if (!char) throw new Error('请选择当前玩法中的共读角色。');
  await editStudioRecord('reading_room', metaId, rows => ({ put: rows.length ? [] : [{ id: metaId, kind: 'reading_meta', epoch: crypto.randomUUID() }], value: undefined }));
  const id = readingSessionKey(book.id, scope, charId);
  return editStudioRecord('reading_room', id, rows => {
    const old = rows.find(row => row.id === id) as unknown as ReadingSession | undefined;
    if (old) return { value: old };
    const session: ReadingSession = { id, bookId, charId, scope, position: 0, frequency: 'low', notes: [], messages: [], updatedAt: Date.now() };
    return { put: [{ ...session, kind: 'reading_room_session' }], value: session };
  });
}

export async function getReadingSession(id: string): Promise<ReadingSession> {
  if (!id.startsWith(sessions)) throw new Error('共读场次编号无效。');
  const scope = 'normal';
  const rows = await listStudioRecords('reading_room', id);
  const value = rows.find(row => row.id === id && row.kind === 'reading_room_session' && row.scope === scope);
  if (!value) throw new Error('当前玩法找不到这场共读。');
  return value as unknown as ReadingSession;
}

export async function readingLease() {
  const rows = await listStudioRecords('reading_room', metaId);
  return { scope: 'normal', epoch: String(rows[0]?.epoch || 'initial') };
}

export async function editReadingSession(id: string, change: (value: ReadingSession) => ReadingSession,
  lease?: Awaited<ReturnType<typeof readingLease>>, character?: { id: string; fingerprint: string }): Promise<ReadingSession> {
  if (!id.startsWith(sessions)) throw new Error('共读场次编号无效。');
  const current = lease ?? await readingLease();
  return editStudioRecord('reading_room', id, rows => {
    const old = rows.find(row => row.id === id && row.kind === 'reading_room_session' && row.scope === current.scope) as unknown as ReadingSession | undefined;
    if (!old) throw new Error('共读场次已变更，请重新打开。');
    const next = change(old);
    if (next === old) return { value: old };
    const record: StudioRecord = { ...next, kind: 'reading_room_session', updatedAt: Math.max(Date.now(), old.updatedAt + 1) };
    return { put: [record], value: record as unknown as ReadingSession };
  }, { epoch: current.epoch, character });
}

export const setReadingPosition = (id: string, position: number) => editReadingSession(id, old =>
  Number.isSafeInteger(position) && position >= 0 && old.position !== position ? { ...old, position } : old);
export const setReadingFrequency = (id: string, frequency: ReadingSession['frequency']) =>
  editReadingSession(id, old => old.frequency === frequency ? old : { ...old, frequency });
export const saveReadingNote = (id: string, note: ReadingNote) => editReadingSession(id, old =>
  old.notes.some(item => item.id === note.id) ? old : { ...old, notes: [...old.notes, { ...note, position: Math.max(old.position, note.anchor.endSection ?? note.anchor.section) }] });
