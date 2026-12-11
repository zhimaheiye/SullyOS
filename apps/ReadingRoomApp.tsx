import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookBookmark, BookOpen, Books, CaretRight, ChatsCircle, FileArrowUp, MagnifyingGlass, SpinnerGap } from '@phosphor-icons/react';
import { useOS } from '../context/OSContext';
import type { CharacterProfile } from '../types';
import { useBlobRefUrl } from '../utils/blobRef';
import { trackEvent } from '../utils/analytics';
import { parseReadingFile, READING_FILE_ACCEPT } from '../utils/readingRoom/import';
import { attachReadingPdf, getReadingBook, importKanataBook, listKanataBooks, listReadingBooks, listReadingSessions, openReadingSession, saveFileBook } from '../utils/readingRoom/store';
import type { ReadingBook, ReadingBookSummary, ReadingFormat, ReadingSession } from '../utils/readingRoom/types';
import RoomReader from './readingRoom/RoomReader';
import './readingRoom/shelf.css';

const formatName: Record<ReadingFormat, string> = {
  pdf: 'PDF', md: 'Markdown', txt: 'TXT', docx: 'DOCX', doc: 'DOC', epub: 'EPUB', kanata: '彼方书库',
};
type KanataEntry = Awaited<ReturnType<typeof listKanataBooks>>[number];
type ShelfPage = 'shelf' | 'kanata' | 'book' | 'reader';

function CharacterAvatar({ character }: { character: CharacterProfile }) {
  const src = useBlobRefUrl(character.avatar);
  return <span className="rr-person-avatar">{src ? <img alt="" src={src} /> : character.name.slice(0, 1)}</span>;
}

function BookSpine({ title }: { title: string }) {
  const tone = ['spruce', 'ochre', 'clay', 'slate'][Array.from(title).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 4];
  return <span aria-hidden="true" className={'rr-spine rr-spine-' + tone}><BookBookmark size={22} /></span>;
}

export default function ReadingRoomApp() {
  const { closeApp, registerBackHandler, characters } = useOS();
  const [page, setPage] = useState<ShelfPage>('shelf');
  const [shelf, setShelf] = useState<ReadingBookSummary[]>([]);
  const [kanata, setKanata] = useState<KanataEntry[]>([]);
  const [book, setBook] = useState<ReadingBook>();
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [session, setSession] = useState<ReadingSession>();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const importInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);
  const working = useRef<symbol>();
  const mounted = useRef(false);
  const navigation = useRef(0);

  const run = useCallback(async (label: string, action: (current: () => boolean) => Promise<void>, failedEvent?: '阅读室文件导入失败' | '阅读室彼方导入失败') => {
    if (working.current) return;
    const ticket = Symbol();
    working.current = ticket;
    const stamp = navigation.current;
    const current = () => mounted.current && working.current === ticket && stamp === navigation.current;
    setBusy(label); setError('');
    try { await action(current); }
    catch (cause) {
      if (current()) {
        setError(cause instanceof Error ? cause.message : String(cause));
        if (failedEvent) trackEvent(failedEvent);
      }
    } finally {
      if (working.current === ticket) {
        working.current = undefined;
        if (mounted.current) setBusy('');
      }
    }
  }, []);

  const reloadShelf = useCallback(() => run('正在读取书架', async current => {
    const books = await listReadingBooks();
    if (current()) setShelf(books);
  }), [run]);
  const invalidate = useCallback(() => {
    ++navigation.current; working.current = undefined;
    if (mounted.current) setBusy('');
  }, []);
  useEffect(() => {
    mounted.current = true;
    void reloadShelf();
    return () => { mounted.current = false; invalidate(); };
  }, [invalidate, reloadShelf]);

  const showBook = async (value: ReadingBook, current: () => boolean) => {
    if (!current()) return;
    setBook(value); setSession(undefined); setSessions([]); setPage('book'); setQuery('');
    const recent = await listReadingSessions(value.id);
    if (current()) setSessions(recent);
  };
  const back = useCallback(() => {
    invalidate();
    if (page === 'shelf') return false;
    setError(''); setQuery('');
    if (page === 'reader' && book) {
      setSession(undefined); setPage('book');
      void run('正在读取共读进度', async current => {
        const recent = await listReadingSessions(book.id);
        if (current()) setSessions(recent);
      });
    } else {
      setPage('shelf'); setBook(undefined);
      void reloadShelf();
    }
    return true;
  }, [page, book, run, reloadShelf, invalidate]);

  const character = characters.find(item => item.id === session?.charId);
  const readerActive = page === 'reader' && !!book && !!session && !!character;
  useEffect(() => {
    if (!readerActive) return registerBackHandler(back);
  }, [readerActive, back, registerBackHandler]);
  useEffect(() => {
    if (page !== 'reader' || readerActive) return;
    invalidate();
    setSession(undefined); setPage(book ? 'book' : 'shelf');
    setError(character ? '这本书或共读记录已不可用。' : '这位角色已不在当前角色列表，可以选择其他角色。');
  }, [page, readerActive, book, character, invalidate]);

  function openFile(file: File, attach = false) {
    void run(attach ? '正在比对原 PDF 与彼方段落' : '正在整理文件', async current => {
      const parsed = await parseReadingFile(file);
      if (!current()) return;
      if (attach && (parsed.format !== 'pdf' || !book)) throw new Error('请选择这本书对应的 PDF 原件。');
      const saved = attach && book ? await attachReadingPdf(book.id, parsed.sections, file) : await saveFileBook(parsed, file);
      if (current()) {
        trackEvent(attach ? '阅读室补入原PDF' : '阅读室导入文件');
        await showBook(saved, current);
      }
    }, '阅读室文件导入失败');
  }

  function browseKanata() {
    void run('正在读取彼方书库', async current => {
      const rows = await listKanataBooks();
      if (current()) { setKanata(rows); setQuery(''); setPage('kanata'); }
    });
  }
  function chooseBook(id: string, fromKanata: boolean) {
    void run(fromKanata ? '正在带入正文和原书评' : '正在打开书籍', async current => {
      const value = fromKanata ? await importKanataBook(id) : await getReadingBook(id);
      if (!value) throw new Error('这本书已移除，请返回书架。');
      if (fromKanata && current()) trackEvent('阅读室从彼方打开书');
      await showBook(value, current);
    }, fromKanata ? '阅读室彼方导入失败' : undefined);
  }
  function start(character: CharacterProfile) {
    if (!book) return;
    void run('正在打开共读', async current => {
      const next = await openReadingSession(book.id, character.id);
      if (current()) { setSession(next); setPage('reader'); }
    });
  }

  if (readerActive && book && session && character) {
    return <RoomReader key={session.id} book={book} initialSession={session} character={character} onBack={back} />;
  }
  const choices = characters;
  const collection: readonly (Pick<ReadingBookSummary, 'id' | 'title' | 'author' | 'noteCount'> & { format?: ReadingFormat })[] = page === 'kanata' ? kanata : shelf;
  const search = query.trim().toLocaleLowerCase();
  const filtered = collection.filter(row => (row.title + ' ' + (row.author || '')).toLocaleLowerCase().includes(search));

  return <div className="rr-shelf">
    <header className="rr-shelf-bar">
      <button className="rr-back" aria-label={page === 'shelf' ? '返回桌面' : '返回书架'} onClick={() => { if (!back()) closeApp(); }}><ArrowLeft size={20} /></button>
      <span><Books size={19} weight="duotone" /> 阅读室</span>
    </header>
    <main className="rr-shelf-body">
      {(page === 'book' || page === 'reader') && book ? <>
        <div className="rr-detail-title"><BookSpine title={book.title} /><div><p>{formatName[book.format]}{book.author && ' · ' + book.author}</p><h1>{book.title}</h1></div></div>
        <p className="rr-detail-count">{book.sections.length} {book.format === 'pdf' ? '页' : '段'}{book.notes.length > 0 && ' · ' + book.notes.length + ' 条原批注'}</p>
        {book.format === 'kanata' && !book.pdfAssetId && <button className="rr-attach" disabled={!!busy} onClick={() => pdfInput.current?.click()}><FileArrowUp size={18} />补入原 PDF</button>}
        <h2 className="rr-collection-title">和谁一起读</h2>
        {choices.length === 0 ? <p className="rr-blank">先在神经链接添加一位角色，再回来一起读。</p> :
          <div className="rr-people">{choices.map(item => {
            const last = sessions.find(row => row.charId === item.id);
            return <button className="rr-person" key={item.id} disabled={!!busy} onClick={() => start(item)}>
              <CharacterAvatar character={item} /><span><strong>{item.name}</strong><small>{last ? '继续 · 第 ' + (last.position + 1) + (book.format === 'pdf' ? ' 页' : ' 段') : '开始共读'}</small></span><CaretRight size={16} />
            </button>;
          })}</div>}
      </> : <>
        <div className="rr-shelf-heading"><h1>{page === 'kanata' ? '彼方书库' : '我的书架'}</h1></div>
        {page === 'shelf' && <div className="rr-import-actions">
          <button className="rr-import-file" disabled={!!busy} onClick={() => importInput.current?.click()}><FileArrowUp size={21} />导入文件</button>
          <button className="rr-from-kanata" disabled={!!busy} onClick={browseKanata}><Books size={21} />从彼方导入</button>
        </div>}
        {page === 'kanata' && <p className="rr-import-hint">选一本带回书架，原书评会留在对应段落。</p>}
        {collection.length > 0 && <label className="rr-search"><MagnifyingGlass size={17} /><input aria-label="搜索书名或作者" placeholder="搜索书名或作者" value={query} onChange={event => setQuery(event.target.value)} /></label>}
        {filtered.length === 0 && !busy && !error && <div className="rr-blank"><BookOpen size={37} weight="light" /><p>{collection.length ? '没有找到这本书。' : page === 'kanata' ? '彼方书库还没有上架的书。' : '书架还是空的。导入一份文件，或带一本彼方的书来。'}</p></div>}
        <div className="rr-book-list">{filtered.map(row => <button className="rr-book" key={row.id} disabled={!!busy} onClick={() => chooseBook(row.id, page === 'kanata')}>
          <BookSpine title={row.title} /><span className="rr-book-text"><strong>{row.title}</strong><small>{row.author || (row.format ? formatName[row.format] : '彼方书库')}{row.noteCount > 0 && <><ChatsCircle size={14} />{row.noteCount} 条原批注</>}</small></span><CaretRight size={17} />
        </button>)}</div>
      </>}
      {busy && <p className="rr-status" role="status"><SpinnerGap className="animate-spin" />{busy}…</p>}
      {error && <div className="rr-error" role="alert">{error}{page === 'shelf' && <button onClick={reloadShelf}>重新读取书架</button>}</div>}
      <input type="file" ref={importInput} hidden accept={READING_FILE_ACCEPT} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) openFile(file); }} />
      <input type="file" ref={pdfInput} hidden accept=".pdf,application/pdf" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) openFile(file, true); }} />
    </main>
  </div>;
}
