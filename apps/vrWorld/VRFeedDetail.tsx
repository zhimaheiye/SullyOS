import React, { useEffect, useRef, useState } from 'react';
import { X } from '@phosphor-icons/react';
import type { CharacterProfile, Message, VRCardMeta, VRLetter, VRScript, VRStagedPlay, VRWorldNovel } from '../../types';
import { DB, openDB } from '../../utils/db';
import { readLocalCursor } from '../../utils/localRead';
import { getRoom } from '../../utils/vrWorld/constants';
import { ScriptView, PlaybackView } from '../theater/TheaterPanel';
import { ReaderModal } from '../VRWorldApp';

export interface FeedItem {
    sourceMessage?: Message;
    msgId: number; charId: string; charName: string; avatar: string;
    timestamp: number; meta: VRCardMeta; content: string;
}

export type FeedAnnotation = NonNullable<VRCardMeta['annotationRefs']>[number];
export type FeedTarget = { item: FeedItem; annotation?: FeedAnnotation };

type Source = { novel: VRWorldNovel } | { letter: VRLetter } | { script: VRScript } | { play: VRStagedPlay };

// Older cards have no foreign key. Only open a source when the stored evidence identifies one record.
async function findSource<T>(store: string, id: string | undefined, matches: (row: T) => boolean) {
    const db = await openDB();
    const rows = await readLocalCursor<T>(db, store, id
        ? { query: id, limit: 1 }
        : { accept: matches, limit: 2 });
    return rows.length === 1 ? rows[0] : undefined;
}

async function readSource({ charId, timestamp, meta }: FeedItem): Promise<Source | undefined> {
    const { activity = '', letterExcerpt } = meta;
    if (meta.room === 'library' && meta.novelId) {
        const novel = await DB.getVRNovel(meta.novelId);
        return novel ? { novel } : undefined;
    }
    if (meta.room === 'postoffice') {
        if (!meta.letterId && !letterExcerpt) return;
        const letter = await findSource<VRLetter>('vr_letters', meta.letterId, l =>
            l.box === 'inbox'
                ? l.reply?.charId === charId && l.reply.content === letterExcerpt && l.reply.createdAt <= timestamp
                : l.charId === charId && ((l.content === letterExcerpt && l.createdAt <= timestamp) ||
                    (!!l.reaction && l.reaction.content === letterExcerpt && l.reaction.createdAt <= timestamp)));
        return letter && { letter };
    }
    if (meta.room !== 'theater') return;
    if (meta.playId || activity.startsWith('参演的舞台剧《')) {
        const play = await findSource<VRStagedPlay>('vr_plays', meta.playId, p =>
            p.createdAt <= timestamp && p.cast.some(c => c.actorId === charId) &&
            activity === `参演的舞台剧《${p.title}》落幕了（演员：${p.cast.map(c => c.actorName).join('、')}）。综评 ${p.rating}`);
        return play && { play };
    }
    const script = await findSource<VRScript>('vr_scripts', meta.scriptId, s => {
        if (activity.startsWith('创作了')) return s.authorId === charId && s.createdAt <= timestamp
            && activity === `创作了一出${s.logline ? `关于「${s.logline}」的` : ''}舞台剧《${s.title}》。`;
        return s.createdAt <= timestamp && [`对舞台剧《${s.title}》有点抵触`, `把自己在《${s.title}》里的戏份`, `读了舞台剧《${s.title}》，觉得`]
            .some(prefix => activity.startsWith(prefix));
    });
    return script && { script };
}

function Passage({ title, children }: { title?: string; children: string }) {
    return <section>
        {title && <h3 className="mb-1.5 text-xs font-semibold text-amber-200">{title}</h3>}
        <p className="whitespace-pre-wrap break-words text-sm leading-7 text-indigo-50/90">{children}</p>
    </section>;
}

function LetterText({ letter, item }: { letter: VRLetter; item: FeedItem }) {
    const { letterExcerpt } = item.meta;
    const reply = letter.reply;
    return <>
        <Passage title={`${letter.pen}的信`}>{letter.content}</Passage>
        {letter.box === 'inbox' && letterExcerpt && <Passage title={`${item.charName}的回信`}>{letterExcerpt}</Passage>}
        {letter.box === 'inbox' && reply?.charId === item.charId && reply.content !== letterExcerpt &&
            <Passage title="邮局留存的回信">{reply.content}</Passage>}
        {letter.box === 'inbox' && reply?.charId === item.charId && reply.userNote &&
            <Passage title="随信附言">{reply.userNote}</Passage>}
        {letter.repliesReceived?.map((r, i) => <Passage key={i} title={`${r.pen}的回信`}>{r.content}</Passage>)}
        {letter.reaction?.content && <Passage title="读后感">{letter.reaction.content}</Passage>}
        {letter.box === 'outbox' && letterExcerpt && letterExcerpt !== letter.content && letterExcerpt !== letter.reaction?.content &&
            <Passage title="动态留存的原文">{letterExcerpt}</Passage>}
    </>;
}

function SavedText({ item }: { item: FeedItem }) {
    const { meta } = item;
    if (meta.room === 'postoffice' && meta.letterExcerpt)
        return <Passage title="动态留存的原文">{meta.letterExcerpt}</Passage>;
    if (meta.room === 'signal' && meta.poemLinesSoFar?.length) return <>
        <Passage title={`《${meta.poemTitle || '无题'}》 · 写下这条动态时`}>{meta.poemLinesSoFar.join('\n')}</Passage>
        {meta.signalWhisper && <Passage title="出发前的耳语">{meta.signalWhisper}</Passage>}
    </>;
    const text = item.content || meta.activity || '';
    return <><Passage>{text}</Passage>
        {meta.behavior && !text.includes(meta.behavior) && <Passage>{meta.behavior}</Passage>}
    </>;
}

export function VRFeedDetail({ item, annotation = item.meta.annotationRefs?.[0], characters, onClose, addToast }: FeedTarget & {
    characters: CharacterProfile[]; onClose: () => void; addToast?: (msg: string, type?: 'success' | 'error') => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const needsSource = item.meta.room === 'theater' || item.meta.room === 'postoffice' || (item.meta.room === 'library' && !!item.meta.novelId);
    const [source, setSource] = useState<Source>();
    const novel = source && 'novel' in source ? source.novel : undefined;
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(needsSource ? 'loading' : 'ready');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const el = dialog.current;
        if (!el) return;
        el.showModal();
        return () => el.close();
    }, [novel]);
    useEffect(() => {
        if (!needsSource) return;
        let active = true;
        setStatus('loading');
        readSource(item).then(value => {
            if (active) { setSource(value); setStatus('ready'); }
        }, () => { if (active) setStatus('error'); });
        return () => { active = false; };
    }, [item, needsSource, attempt]);

    if (novel) {
        return <ReaderModal novel={novel} characters={characters} peek
            annotation={annotation} initialSeg={annotation?.segIdx ?? item.meta.segRange?.[0] ?? 0}
            onClose={onClose} />;
    }
    const title = `${item.charName} · ${getRoom(item.meta.room).name}`;
    return <dialog ref={dialog} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }}
        onClick={e => { if (e.target === e.currentTarget) onClose(); }}
        className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none items-center bg-transparent text-white open:flex backdrop:bg-black/60"
        style={{ padding: 'calc(var(--chrome-top) + .75rem) .75rem calc(var(--safe-bottom) + .75rem)' }}>
        <article className="mx-auto flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#192031] shadow-2xl">
            <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-2">
                <h2 className="text-sm font-semibold text-amber-100">{title}</h2>
                <button autoFocus aria-label="关闭动态全文" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full text-indigo-100/75"><X size={19} /></button>
            </header>
            <div className="vr-reader-scroll space-y-4 overflow-y-auto overscroll-contain p-4">
                {status === 'loading' && <p role="status" className="text-xs text-indigo-100/70">正在读取原文…</p>}
                {status === 'error' && <p role="alert" className="text-xs text-amber-100">本机原文读取失败。 <button className="underline" onClick={() => setAttempt(a => a + 1)}>重试</button></p>}
                {status === 'ready' && needsSource && !source && <p className="text-xs text-indigo-100/65">{item.meta.room === 'library' ? '这本书已不在书库中。' : '未找到能与这条动态对应的本机原件。'}</p>}
                {source && 'letter' in source ? <LetterText item={item} letter={source.letter} />
                    : source && 'script' in source ? <>
                        {!item.meta.activity?.startsWith('创作了') && <Passage>{item.meta.activity}</Passage>}
                        {item.meta.behavior && <Passage title="角色的演法">{item.meta.behavior}</Passage>}
                        <ScriptView script={source.script} />
                    </> : source && 'play' in source ? <PlaybackView play={source.play} characters={characters} initialShowScript />
                    : <SavedText item={item} />}
            </div>
        </article>
    </dialog>;
}
