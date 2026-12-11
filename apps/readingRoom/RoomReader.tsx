import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUUpLeft, BookmarkSimple, ChatCircle, Highlighter, PencilSimple, PaperPlaneTilt, X } from '@phosphor-icons/react';
import { useOS } from '../../context/OSContext';
import TokenImg from '../../components/os/TokenImg';
import type { CharacterProfile } from '../../types';
import { trackEvent } from '../../utils/analytics';
import { sendReadingTurn } from '../../utils/readingRoom/chat';
import { getReadingPdf, saveReadingNote, setReadingFrequency, setReadingPosition } from '../../utils/readingRoom/store';
import type { ReadingAnchor, ReadingBook, ReadingMessage, ReadingNote, ReadingSession } from '../../utils/readingRoom/types';
import PdfReader from './PdfReader';
import './reader.css';

type Props = { book: ReadingBook; initialSession: ReadingSession; character: CharacterProfile; onBack: () => void };
type Source = { anchor: ReadingAnchor; note?: ReadingNote };
type Turn = { kind: 'question' | 'review' | 'auto'; id: string; text: string; position: number; anchor?: ReadingAnchor; noteId?: string; allowFuture?: boolean };
const windowSize = 18;
const frequencies = { off: 0, low: 6, normal: 3, high: 1 } as const;
const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));
const blockStart = (index: number) => Math.floor(index / windowSize) * windowSize;
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : String(cause);
const excerpt = (text: string, length = 100) => text.length > length ? text.slice(0, length) + '…' : text;
const anchorEnd = (anchor: ReadingAnchor) => anchor.endSection ?? anchor.section;

function HighlightedText({ text, index, anchors, focus }: {
  text: string; index: number; anchors: ReadingAnchor[]; focus?: ReadingAnchor;
}) {
  const ranges: { start: number; end: number; focus: boolean }[] = [];
  for (const anchor of focus ? [...anchors, focus] : anchors) {
    if (anchor.section > index || anchorEnd(anchor) < index || anchor.rect || anchor.rects || anchor.start == null || anchor.end == null) continue;
    const start = index === anchor.section ? clamp(anchor.start, text.length) : 0;
    const end = index === anchorEnd(anchor) ? clamp(anchor.end, text.length) : text.length;
    if (end > start) ranges.push({ start, end, focus: anchor === focus });
  }
  if (!ranges.length) return <>{text}</>;
  const cuts = [...new Set([0, text.length, ...ranges.flatMap(range => [range.start, range.end])])].sort((a, b) => a - b);
  return <>{cuts.slice(1).map((end, i) => {
    const start = cuts[i];
    const covering = ranges.filter(range => range.start <= start && end <= range.end);
    return covering.length ? <mark key={start} className={covering.some(range => range.focus) ? 'rr-r-focus' : undefined}>{text.slice(start, end)}</mark> : text.slice(start, end);
  })}</>;
}

// Character offsets are relative to the original passage, including across nested highlight spans.
function selectedText(book: ReadingBook, root: HTMLElement): ReadingAnchor | undefined {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return;
  const range = selection.getRangeAt(0);
  function endpoint(node: Node, offset: number) {
    const element = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
    const passage = element?.closest<HTMLElement>('[data-reading-text]');
    if (!passage || !root.contains(passage)) return;
    const before = document.createRange();
    before.selectNodeContents(passage);
    before.setEnd(node, offset);
    return { section: Number(passage.dataset.readingText), offset: before.toString().length };
  }
  const first = endpoint(range.startContainer, range.startOffset), last = endpoint(range.endContainer, range.endOffset);
  if (!first || !last || first.section > last.section) return;
  const quote = book.sections.slice(first.section, last.section + 1).map((section, i) => {
    const index = first.section + i;
    return section.text.slice(index === first.section ? first.offset : 0, index === last.section ? last.offset : undefined);
  }).join('\n\n');
  if (!quote.trim()) return;
  return { section: first.section, endSection: first.section === last.section ? undefined : last.section, quote, start: first.offset, end: last.offset };
}

export default function RoomReader({ book, initialSession, character, onBack }: Props) {
  const { apiConfig, userProfile, registerBackHandler } = useOS();
  const lastIndex = Math.max(0, book.sections.length - 1);
  const firstPosition = clamp(initialSession.position, lastIndex);
  const [session, setSession] = useState(initialSession);
  const [position, setPosition] = useState(firstPosition);
  const positionRef = useRef(firstPosition);
  const [frequency, setFrequency] = useState(initialSession.frequency);
  const [start, setStart] = useState(blockStart(firstPosition));
  const [isOriginal, setOriginal] = useState(false);
  const [file, setFile] = useState<Blob | null>();
  const [fileError, setFileError] = useState('');
  const [preview, setPreview] = useState<ReadingAnchor>();
  const [selected, setSelected] = useState<ReadingAnchor>();
  const [source, setSource] = useState<Source>();
  const [review, setReview] = useState<ReadingAnchor>();
  const [reviewText, setReviewText] = useState('');
  const [draft, setDraft] = useState('');
  const [allowFuture, setAllowFuture] = useState(false);
  const [talkOpen, setTalkOpen] = useState(false);
  const [jump, setJump] = useState(String(firstPosition + 1));
  const [busy, setBusy] = useState<Turn['kind']>();
  const [error, setError] = useState('');
  const [jumpVersion, setJumpVersion] = useState(0);
  const mounted = useRef(false);
  const operation = useRef<AbortController>();
  const noteWriting = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const compose = useRef<HTMLTextAreaElement>(null);
  const reviewInput = useRef<HTMLTextAreaElement>(null);
  const pendingScroll = useRef<number | undefined>(firstPosition);
  const returnTo = useRef({ top: 0, talk: false });
  const holdPosition = useRef(true);
  const positionWrites = useRef(Promise.resolve());
  const frequencyWrites = useRef(Promise.resolve());
  const leaving = useRef(false);
  const aliveTime = useRef(0);
  const autoSent = useRef(new Set(initialSession.messages.filter(item => item.kind === 'auto' && item.position != null).map(item => item.position)));
  const knownReviews = useRef(new Set(initialSession.notes.map(note => note.id)));
  const knownReplies = useRef(new Set(initialSession.messages.filter(message => message.role === 'assistant').map(message => message.replyTo)));
  const tick = useRef<() => void>();
  const positionLabel = (index: number) => book.format === 'pdf' ? '第 ' + (book.sections[index]?.page ?? index + 1) + ' 页' : '第 ' + (index + 1) + ' 段';
  const shown = preview?.section ?? position;
  const shownSection = book.sections[shown];
  const page = shownSection?.page ?? (book.format === 'pdf' ? shown + 1 : undefined);
  const focusedAnchor = preview ?? selected;
  const usePdf = Boolean(file && page && (book.format === 'pdf' || (book.format === 'kanata' && (isOriginal || preview?.rect || preview?.rects))));
  const standalone = usePdf || book.format === 'pdf' || !!preview;
  const first = standalone ? shown : start;
  const displayed = book.sections.slice(first, preview && !usePdf ? anchorEnd(preview) + 1 : standalone ? first + 1 : first + windowSize);
  const allNotes = useMemo(() => [...book.notes, ...session.notes], [book.notes, session.notes]);
  const noteById = useMemo(() => new Map(allNotes.map(note => [note.id, note])), [allNotes]);
  const bySection = useMemo(() => {
    const result = new Map<number, ReadingNote[]>();
    for (const note of allNotes) {
      const index = note.anchor.section;
      const group = result.get(index) ?? [];
      group.push(note);
      result.set(index, group);
    }
    return result;
  }, [allNotes]);
  const highlightAnchors = useMemo(() => session.notes.map(note => note.anchor), [session.notes]);
  const answered = useMemo(() => new Set(session.messages.filter(message => message.role === 'assistant').map(message => message.replyTo)), [session.messages]);
  const latestReply = useMemo(() => [...session.messages].reverse().find(message =>
    message.role === 'assistant' && !message.allowFuture && (message.position ?? 0) <= position &&
    (message.citations || []).every(index => index <= position)), [session.messages, position]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; operation.current?.abort(); };
  }, []);
  useEffect(() => {
    let here = true;
    getReadingPdf(book).then(blob => {
      if (!here) return;
      setFile(blob);
      if (!blob && book.pdfAssetId) setFileError('原 PDF 在当前存档中缺失，可继续阅读已保存的文字。');
    }).catch(cause => { if (here) { setFile(null); setFileError('原 PDF 读取失败：' + errorText(cause)); } });
    return () => { here = false; };
  }, [book]);
  useEffect(() => { setJump(String(position + 1)); }, [position]);
  useEffect(() => { if (review) reviewInput.current?.focus(); }, [review]);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [session.messages.length, busy, talkOpen]);
  useEffect(() => {
    if (preview || usePdf) return;
    const capture = () => {
      if (!scroller.current) return;
      const value = selectedText(book, scroller.current);
      if (value) setSelected(prev => prev?.section === value.section && prev.endSection === value.endSection && prev.start === value.start && prev.end === value.end && !prev.rect ? prev : value);
    };
    document.addEventListener('selectionchange', capture);
    return () => document.removeEventListener('selectionchange', capture);
  }, [book, preview, usePdf]);
  useEffect(() => {
    const timer = window.setInterval(() => tick.current?.(), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const acceptConversation = useCallback((next: ReadingSession) => {
    if (mounted.current && next.id === initialSession.id) setSession(previous => next.updatedAt >= previous.updatedAt ? next : previous);
  }, [initialSession.id]);
  function recordPosition(index: number) {
    if (index === positionRef.current) return;
    positionRef.current = index;
    setPosition(index);
    positionWrites.current = positionWrites.current.then(async () => {
      await setReadingPosition(initialSession.id, index);
    }).catch(cause => { if (mounted.current) setError('共读进度未保存：' + errorText(cause)); });
  }
  function navigate(index: number) {
    const next = clamp(index, lastIndex);
    if (isOriginal && !book.sections[next]?.page) setOriginal(false);
    setSelected(undefined);
    window.getSelection()?.removeAllRanges();
    setStart(blockStart(next));
    pendingScroll.current = next;
    holdPosition.current = true;
    setJumpVersion(version => version + 1);
    recordPosition(next);
  }
  useLayoutEffect(() => {
    const host = scroller.current;
    if (!host) return;
    if (preview) {
      host.scrollTop = 0;
    } else if (pendingScroll.current != null) {
      const target = host.querySelector<HTMLElement>('[data-reading-section="' + pendingScroll.current + '"]');
      host.scrollTop = target ? host.scrollTop + target.getBoundingClientRect().top - host.getBoundingClientRect().top - 12 : 0;
      pendingScroll.current = undefined;
    }
  }, [start, preview, usePdf, jumpVersion]);
  function onScroll() {
    const root = scroller.current;
    if (!root || standalone || holdPosition.current) return;
    const threshold = root.getBoundingClientRect().top + Math.min(95, root.clientHeight * .24);
    let current = first;
    for (const row of root.querySelectorAll<HTMLElement>('[data-reading-section]')) {
      if (row.getBoundingClientRect().top > threshold) break;
      current = Number(row.dataset.readingSection);
    }
    recordPosition(current);
  }
  function chooseFrequency(value: ReadingSession['frequency']) {
    setFrequency(value); aliveTime.current = 0;
    if (value === 'off' && busy === 'auto') operation.current?.abort();
    frequencyWrites.current = frequencyWrites.current.then(async () => { await setReadingFrequency(initialSession.id, value); })
      .catch(cause => { if (mounted.current) setError('短评频率未保存：' + errorText(cause)); });
  }
  function peek(anchor: ReadingAnchor, citedWithLookahead = false) {
    if (!book.sections[anchor.section]) return;
    if (anchorEnd(anchor) > positionRef.current && !citedWithLookahead) {
      setError('这条引用还在共读进度之后。读到该段后可查看，或在本次提问中点名查后文。');
      return;
    }
    if (!preview) returnTo.current = { top: scroller.current?.scrollTop ?? 0, talk: talkOpen };
    holdPosition.current = true;
    setSelected(undefined);
    setPreview(anchor);
    setTalkOpen(false);
  }
  function closePreview() {
    setPreview(undefined);
    setTalkOpen(returnTo.current.talk);
    requestAnimationFrame(() => { if (scroller.current) scroller.current.scrollTop = returnTo.current.top; });
  }
  function back() {
    if (review) { if (!busy) setReview(undefined); return; }
    if (preview) { closePreview(); return; }
    if (selected) { setSelected(undefined); window.getSelection()?.removeAllRanges(); return; }
    if (talkOpen && (scroller.current?.closest('.rr-reader')?.clientWidth ?? 1000) <= 730) { setTalkOpen(false); return; }
    if (leaving.current) return;
    leaving.current = true;
    operation.current?.abort();
    void Promise.all([positionWrites.current, frequencyWrites.current]).then(() => { if (mounted.current) onBack(); });
  }
  useEffect(() => registerBackHandler(() => { back(); return true; }));
  function ask(target: Source) {
    if (preview) return;
    if (anchorEnd(target.anchor) > positionRef.current) recordPosition(anchorEnd(target.anchor));
    setSource(target); setSelected(undefined); setTalkOpen(true);
    requestAnimationFrame(() => compose.current?.focus());
  }
  function selectOnPdf(anchor: ReadingAnchor) {
    if (preview) return;
    // A page supplied for an old 彼方 book may contain several of its original paragraphs.
    let section = shown;
    if (book.format === 'kanata' && anchor.quote.trim()) {
      const normalize = (text: string) => text.normalize('NFKC').replace(/\s+/g, '');
      const quote = normalize(anchor.quote);
      const matches = book.sections.flatMap((item, index) =>
        item.page === page && normalize(item.text).includes(quote) ? [index] : []);
      if (matches.length === 1) section = matches[0];
    }
    setSelected({ ...anchor, section });
  }
  async function highlight(anchor: ReadingAnchor) {
    if (noteWriting.current) return;
    noteWriting.current = true;
    try {
      const next = await saveReadingNote(initialSession.id, { id: crypto.randomUUID(), anchor, authorId: 'user', authorName: userProfile.name || '我', text: '', createdAt: Date.now() });
      acceptConversation(next);
      if (mounted.current) {
        if (anchorEnd(anchor) > positionRef.current) recordPosition(anchorEnd(anchor));
        setSelected(undefined); window.getSelection()?.removeAllRanges(); setError('');
      }
    } catch (cause) { if (mounted.current) setError(errorText(cause)); }
    finally { noteWriting.current = false; }
  }
  async function runTurn(turn: Turn, onAccepted?: () => void) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    aliveTime.current = 0; setBusy(turn.kind); setError('');
    try {
      const next = await sendReadingTurn({
        ...turn, sessionId: initialSession.id, book, api: apiConfig, user: userProfile, signal: controller.signal,
        onSaved: saved => {
          acceptConversation(saved);
          if (turn.kind === 'review' && !knownReviews.current.has(turn.id) && saved.notes.some(note => note.id === turn.id)) {
            knownReviews.current.add(turn.id);
            trackEvent('阅读室保存书评');
          }
          if (mounted.current) onAccepted?.();
        },
      });
      acceptConversation(next);
      if (!knownReplies.current.has(turn.id) && next.messages.some(message => message.role === 'assistant' && message.replyTo === turn.id)) {
        knownReplies.current.add(turn.id);
        trackEvent('阅读室收到角色回复');
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        trackEvent('阅读室角色回复失败');
        if (mounted.current) setError(errorText(cause));
      }
    } finally {
      if (operation.current === controller) { operation.current = undefined; if (mounted.current) setBusy(undefined); }
    }
  }
  tick.current = () => {
    if (!frequencies[frequency] || document.visibilityState !== 'visible' || !document.hasFocus() || operation.current || review || preview || selected || source || draft.trim()) return;
    const index = positionRef.current;
    if (autoSent.current.has(index)) return;
    aliveTime.current += 5;
    if (aliveTime.current < frequencies[frequency] * 60) return;
    autoSent.current.add(index);
    void runTurn({ id: 'auto:' + index, text: '', kind: 'auto', position: index });
  };
  function sendQuestion() {
    const text = draft.trim();
    if (!text || operation.current || preview) return;
    const writing = draft;
    const anchor = source?.anchor;
    if (anchor && anchorEnd(anchor) > position && !allowFuture) {
      setError('这条引用在当前进度之后。可以回到引文位置，或勾选「本次查后文」。');
      return;
    }
    void runTurn({ id: crypto.randomUUID(), kind: 'question', text, anchor, noteId: source?.note?.id, allowFuture, position }, () => {
      setDraft(current => current === writing ? '' : current);
      setSource(undefined); setAllowFuture(false);
    });
  }
  function submitReview() {
    if (!review || !reviewText.trim() || operation.current) return;
    const anchor = review;
    void runTurn({ id: crypto.randomUUID(), kind: 'review', text: reviewText.trim(), anchor, position: Math.max(position, anchorEnd(anchor)) }, () => {
      setReview(undefined); setReviewText(''); setSelected(undefined); setTalkOpen(true); window.getSelection()?.removeAllRanges();
    });
  }
  function retry(message: ReadingMessage) {
    void runTurn({ id: message.id, kind: message.kind === 'review' ? 'review' : 'question', text: message.text,
      anchor: message.anchor, allowFuture: message.allowFuture, noteId: message.replyTo, position: message.position ?? message.anchor?.section ?? position });
  }
  const noteList = (index: number) => {
    const notes = bySection.get(index);
    if (!notes?.length) return null;
    return <section className="rr-r-notes"><h3>页边批注 · {notes.length}</h3>{notes.map(note => {
      const original = noteById.get(note.replyTo || '');
      const imported = book.notes.includes(note);
      return <article className="rr-r-note" key={note.id}>
        <div className="rr-r-meta"><strong>{note.authorName}</strong><span>{imported ? '彼方书评' : (note.text ? '阅读室书评' : '划线')}</span>{note.createdAt > 0 && <time>{new Date(note.createdAt).toLocaleDateString()}</time>}</div>
        {original && <button className="rr-r-link" onClick={() => peek(original.anchor)}>回复 {original.authorName}{original.text && original.anchor.section <= index ? '：' + excerpt(original.text, 28) : ' 的批注'}</button>}
        {!imported && note.anchor.quote && <blockquote className="rr-r-quote">{excerpt(note.anchor.quote)}</blockquote>}
        {note.text && <p>{note.text}</p>}
        {note.anchor.image && <TokenImg className="rr-r-figure" value={note.anchor.image} alt="批注所选的区域"/>}
        {!preview && <button className="rr-r-link" onClick={() => ask({ anchor: note.anchor, note })}><ChatCircle size={14}/>和 {character.name} 聊这条</button>}
      </article>;
    })}</section>;
  };
  return <div className="rr-reader" style={{ position: 'relative' }}>
    <header className="rr-r-bar">
      <button className="rr-r-icon" onClick={back} aria-label="返回"><ArrowLeft size={19}/></button>
      <h1 className="rr-r-title">{book.title}</h1>
      <span className="rr-r-position">{position + 1} / {book.sections.length} {book.format === 'pdf' ? '页' : '段'}</span>
    </header>
    {error && !review && <div className="rr-r-error" role="alert">{error} <button type="button" className="rr-r-link" onClick={() => setError('')}>关闭</button></div>}
    <div className={'rr-r-layout' + (talkOpen ? ' talk-open' : '')}>
      <main className="rr-r-main" aria-label="书籍正文">
        {preview && <div className="rr-r-return"><span>查看引用 · {positionLabel(shown)}</span><button className="rr-r-button" onClick={closePreview}><ArrowUUpLeft size={14}/>回到共读处</button></div>}
        <div ref={scroller} className="rr-r-scroll" tabIndex={0} onScroll={onScroll} onWheel={() => { holdPosition.current = false; }} onPointerDown={() => { holdPosition.current = false; }} onKeyDown={() => { holdPosition.current = false; }}>
          <div className={'rr-r-page' + (usePdf ? ' rr-r-pdf' : '')}>
            {fileError && <p className="rr-r-status" role="status">{fileError}</p>}
            {book.format === 'pdf' && file === undefined && <p className="rr-r-status" role="status">正在打开 PDF 原页…</p>}
            {usePdf && file && page ? <>
              <PdfReader file={file} page={page} readOnly={!!preview}
                anchors={allNotes.filter(note => book.sections[note.anchor.section]?.page === page && (note.anchor.rect || note.anchor.rects)).map(note => ({ ...note.anchor, section: page - 1 }))}
                focus={focusedAnchor ? { ...focusedAnchor, section: page - 1 } : undefined}
                onSelect={selectOnPdf}/>
              {noteList(shown)}
            </> : displayed.map((section, offset) => {
              const index = first + offset;
              return <section key={index} className="rr-r-section" data-reading-section={index}>
                {section.title && section.title !== section.text && (offset === 0 || displayed[offset - 1].title !== section.title) && <h2 className="rr-r-chapter">{section.title}</h2>}
                {section.image && <figure><TokenImg className="rr-r-figure" value={section.image} alt={section.text || '书中插图'}/>
                  {!preview && <button className="rr-r-link" onClick={() => setSelected({ section: index, quote: section.text || '书中插图', image: section.image })}>选中插图</button>}</figure>}
                <p className={'rr-r-passage' + (section.text === section.title ? ' rr-r-heading-text' : '')} data-reading-text={index}>
                  <HighlightedText text={section.text} index={index} anchors={highlightAnchors} focus={preview}/>
                </p>
                {!section.text && !section.image && !usePdf && <p className="rr-r-status">本页没有可提取的文字。</p>}
                {noteList(index)}
              </section>;
            })}
            {!standalone && start + windowSize <= lastIndex && <button className="rr-r-button" onClick={() => navigate(start + windowSize)}>继续下一段<ArrowRight size={14}/></button>}
          </div>
        </div>
        {selected && !preview && <div className="rr-r-tools">
          <span className="rr-r-selected">{selected.quote || '选中区域'}</span>
          <button className="rr-r-button" onClick={() => ask({ anchor: selected })}><ChatCircle size={15}/>提问</button>
          <button className="rr-r-button" onClick={() => void highlight(selected)}><Highlighter size={15}/>划线</button>
          <button className="rr-r-button" disabled={!!busy} onClick={() => {
            if (anchorEnd(selected) > positionRef.current) recordPosition(anchorEnd(selected));
            setReview(selected); setReviewText(''); setError('');
          }}><PencilSimple size={15}/>写书评</button>
          <button className="rr-r-icon" onClick={() => { setSelected(undefined); window.getSelection()?.removeAllRanges(); }} aria-label="取消选区"><X size={15}/></button>
        </div>}
        {!preview && <nav className="rr-r-nav" aria-label="阅读位置">
          <button className="rr-r-icon" onClick={() => navigate(position - 1)} disabled={!position} aria-label="上一处"><ArrowLeft size={17}/></button>
          <form className="rr-r-jump" onSubmit={event => { event.preventDefault(); const value = Number(jump); if (Number.isInteger(value) && value >= 1 && value <= book.sections.length) navigate(value - 1); }}>
            <label htmlFor="rr-jump">{book.format === 'pdf' ? '页码' : '段落'}</label>
            <input id="rr-jump" type="number" min={1} max={book.sections.length} value={jump} onChange={event => setJump(event.target.value)}/>
            <button className="rr-r-link">跳转</button>
          </form>
          {book.format === 'kanata' && page && file && <button className="rr-r-button" aria-pressed={isOriginal} onClick={() => { setSelected(undefined); pendingScroll.current = position; setOriginal(value => !value); }}>{isOriginal ? '分段原文' : '看原页 ' + page}</button>}
          <button className="rr-r-icon" onClick={() => navigate(position + 1)} disabled={position >= lastIndex} aria-label="下一处"><ArrowRight size={17}/></button>
        </nav>}
      </main>
      {!talkOpen && !preview && <button className="rr-r-talk-strip" aria-expanded={false} aria-controls="rr-discussion" onClick={() => setTalkOpen(true)}>
        <ChatCircle size={18}/><strong>{character.name}</strong><span>{busy ? '正在读这段…' : latestReply ? latestReply.text : '聊聊这一段'}</span><span aria-hidden="true">⌃</span>
      </button>}
      <aside id="rr-discussion" className="rr-r-side" aria-label="共读讨论">
        <header className="rr-r-side-head">
          <div className="rr-r-side-title">{character.avatar ? <TokenImg className="rr-r-avatar" value={character.avatar} alt=""/> : <span className="rr-r-monogram" aria-hidden="true">{Array.from(character.name)[0]}</span>}<strong>{character.name}</strong></div>
          <label className="rr-r-frequency">主动短评<select value={frequency} onChange={event => chooseFrequency(event.target.value as ReadingSession['frequency'])}>
            <option value="off">暂停</option><option value="low">偶尔 · 6 分钟</option><option value="normal">适中 · 3 分钟</option><option value="high">频繁 · 1 分钟</option>
          </select></label>
          <button className="rr-r-icon rr-r-close-talk" onClick={() => setTalkOpen(false)} aria-label="收起讨论"><X size={15}/></button>
        </header>
        <div ref={thread} className="rr-r-thread" role="log" aria-label="本场共读对话" aria-live="polite">
          {!session.messages.length && <p className="rr-r-empty">从 {positionLabel(position)} 开始聊，也可以先选一段原文。</p>}
          {session.messages.map(message => <article key={message.id} className={'rr-r-turn ' + message.role}>
            <div className="rr-r-meta"><strong>{message.role === 'user' ? userProfile.name || '我' : character.name}</strong>
              {message.kind === 'auto' && <span>读到这里</span>}{message.kind === 'review' && message.role === 'user' && <span>书评</span>}{message.allowFuture && <span>本次可查后文</span>}
            </div>
            {message.role === 'user' && message.replyTo && noteById.has(message.replyTo) && <div className="rr-r-meta">谈 {noteById.get(message.replyTo)?.authorName} 的批注</div>}
            {message.anchor && <button className="rr-r-link" onClick={() => peek(message.anchor!, message.allowFuture)}><BookmarkSimple size={13}/>{positionLabel(message.anchor.section)}{message.anchor.quote && ' · ' + excerpt(message.anchor.quote, 30)}</button>}
            <p>{message.text}</p>
            {!!message.citations?.length && <div className="rr-r-references">{message.citations.filter(index => !!book.sections[index]).map(index => <button className="rr-r-link" key={index} onClick={() => peek({ section: index, quote: '' }, message.allowFuture)}><BookmarkSimple size={13}/>{positionLabel(index)}</button>)}</div>}
            {message.role === 'user' && !answered.has(message.id) && !busy && <button className="rr-r-link" onClick={() => retry(message)}>请 {character.name} 接着回应</button>}
          </article>)}
          {busy && <p className="rr-r-status" role="status">{character.name} 正在读这段… <button className="rr-r-link" onClick={() => operation.current?.abort()}>停止</button></p>}
        </div>
        <form className="rr-r-composer" onSubmit={event => { event.preventDefault(); sendQuestion(); }}>
          {source && <div className="rr-r-meta"><span>{source.note ? source.note.authorName + ' 的批注' : positionLabel(source.anchor.section)} · {excerpt(source.note?.text || source.anchor.quote, 46)}</span><button className="rr-r-link" type="button" onClick={() => setSource(undefined)}>移除引用</button></div>}
          <textarea ref={compose} aria-label="共读提问" value={draft} onChange={event => setDraft(event.target.value)} placeholder={'和 ' + character.name + ' 聊聊这段…'} rows={2}
            onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); sendQuestion(); } }}/>
          <div className="rr-r-actions">
            <label className="rr-r-permission"><input type="checkbox" checked={allowFuture} onChange={event => setAllowFuture(event.target.checked)}/>本次查后文</label>
            <button className="rr-r-button rr-r-primary rr-r-spacer" disabled={!!busy || !draft.trim() || !!preview}><PaperPlaneTilt size={15}/>发送</button>
          </div>
        </form>
      </aside>
    </div>
    {review && <div className="rr-r-dialog-wrap" onKeyDown={event => {
      if (event.key === 'Escape' && !busy) setReview(undefined);
      if (event.key !== 'Tab') return;
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('textarea,button:not(:disabled)'));
      const firstControl = controls[0], lastControl = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === firstControl) { event.preventDefault(); lastControl?.focus(); }
      else if (!event.shiftKey && document.activeElement === lastControl) { event.preventDefault(); firstControl?.focus(); }
    }}>
      <form className="rr-r-review" role="dialog" aria-modal="true" aria-labelledby="rr-review-title" onSubmit={event => { event.preventDefault(); submitReview(); }}>
        <h2 id="rr-review-title">写书评 · {positionLabel(review.section)}</h2>
        <blockquote className="rr-r-quote">{excerpt(review.quote || '所选区域', 240)}</blockquote>
        {review.image && <TokenImg className="rr-r-figure" style={{ maxHeight: '7rem' }} value={review.image} alt="所选区域"/>}
        <textarea ref={reviewInput} rows={4} aria-label="我的书评" placeholder="把你的看法写在这段旁边…" value={reviewText} onChange={event => setReviewText(event.target.value)}/>
        {error && <p className="rr-r-error" role="alert">{error}</p>}
        <div className="rr-r-actions"><button type="button" className="rr-r-button" disabled={!!busy} onClick={() => setReview(undefined)}>取消</button><button className="rr-r-button rr-r-primary rr-r-spacer" disabled={!!busy || !reviewText.trim()}>保存并听听 {character.name} 的看法</button></div>
      </form>
    </div>}
  </div>;
}
