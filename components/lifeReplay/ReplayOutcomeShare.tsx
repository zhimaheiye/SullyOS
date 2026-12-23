import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CaretRight, CheckCircle, CircleNotch, FilmSlate, LockKey, MagnifyingGlass, PaperPlaneTilt } from '@phosphor-icons/react';
import { AppID, type CharacterProfile, type LifeReplaySession } from '../../types';
import { useOS } from '../../context/OSContext';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import { DB } from '../../utils/db';
import { lifeReplayCardSections } from '../../utils/lifeReplayCard';
import { lifeReplayShareCard, shareLifeReplayOutcome } from '../../utils/lifeReplayShare';
import { assertUserSpaceAvailable, SESSION_SPACE_ID } from '../../utils/userSpaces';
import Modal from '../os/Modal';
import TokenImg from '../os/TokenImg';

const primary = 'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 text-sm font-semibold text-white disabled:opacity-50';
const secondary = 'min-h-11 flex-1 rounded-xl bg-slate-100 px-3 text-sm font-semibold text-slate-700 disabled:opacity-50';

function Avatar({ char }: { char: CharacterProfile }) {
    return <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 font-semibold text-indigo-700">
        {char.avatar ? <TokenImg value={char.avatar} alt="" className="h-full w-full object-cover" /> : char.name.slice(0, 1)}
    </span>;
}

export function ReplayOutcomeShare({ session, characters, onClose }: {
    session: LifeReplaySession;
    characters: CharacterProfile[];
    onClose: () => void;
}) {
    const { clearChatLandingIntent, setActiveCharacterId, openApp } = useOS();
    const [spaceId] = useState(SESSION_SPACE_ID);
    const [query, setQuery] = useState('');
    const [recipientId, setRecipientId] = useState('');
    const [sent, setSent] = useState<{ id: string; label: string } | null>(null);
    const [notice, setNotice] = useState('');
    const [pending, setPending] = useState<'send' | 'chat' | null>(null);
    const operation = useRef<AbortController | null>(null);
    useEffect(() => () => { operation.current?.abort(); operation.current = null; }, []);
    const card = useMemo(() => {
        try { return lifeReplayShareCard(session); } catch { return null; }
    }, [session]);
    const close = () => { if (!operation.current) onClose(); };
    useLocalBackHandler(() => { close(); return true; }, 60);
    const getLabel = (char: CharacterProfile) => characters.filter(row => row.name === char.name).length > 1 ? `${char.name} · ${char.id.slice(-6)}` : char.name;
    const matches = (char: CharacterProfile) => getLabel(char).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
    const companions = characters.filter(char => char.id === session.charId && matches(char));
    const others = characters.filter(char => char.id !== session.charId && matches(char));
    const recipient = characters.find(char => char.id === recipientId);

    async function send() {
        if (!card || !recipient || sent || operation.current) return;
        const request = new AbortController();
        operation.current = request;
        setPending('send'); setNotice('');
        try {
            await shareLifeReplayOutcome(session, recipient.id, request.signal, spaceId);
            if (operation.current === request && !request.signal.aborted) setSent({ id: recipient.id, label: getLabel(recipient) });
        } catch (error) {
            if (!request.signal.aborted && operation.current === request) setNotice(error instanceof Error ? error.message : '发送失败，请重试。');
        } finally {
            if (operation.current === request) { operation.current = null; setPending(null); }
        }
    }

    async function goToChat() {
        if (!sent || operation.current) return;
        const request = new AbortController();
        operation.current = request;
        setPending('chat'); setNotice('');
        try {
            assertUserSpaceAvailable(spaceId);
            const character = await DB.getCharacter(sent.id);
            if (request.signal.aborted || operation.current !== request) return;
            assertUserSpaceAvailable(spaceId);
            if (!character || spaceId !== SESSION_SPACE_ID) throw new Error('当前无法打开这位角色的私聊。');
            clearChatLandingIntent();
            setActiveCharacterId(sent.id);
            openApp(AppID.Chat);
            onClose();
        } catch (error) {
            if (!request.signal.aborted && operation.current === request) setNotice(error instanceof Error ? error.message : '暂时无法打开聊天。');
        } finally {
            if (operation.current === request) { operation.current = null; setPending(null); }
        }
    }

    const selectRecipient = (id: string) => { setNotice(''); setRecipientId(id); };
    const rows = (list: CharacterProfile[]) => list.map(char => <button key={char.id} type="button" onClick={() => selectRecipient(char.id)}
        className="flex w-full items-center gap-3 rounded-lg border-b border-slate-100 px-1 py-3 text-left text-sm last:border-0 hover:bg-indigo-50">
        <Avatar char={char} /><span className="min-w-0 flex-1 break-words">{getLabel(char)}</span><CaretRight size={16} />
    </button>);
    const footer = sent ? <>
        <button className={secondary} disabled={!!pending} onClick={close}>返回重映</button>
        <button className={primary} disabled={!!pending} onClick={() => void goToChat()}>前往主聊天</button>
    </> : <>
        <button className={secondary} disabled={!!pending} onClick={close}>取消</button>
        {recipientId && <button className={primary} disabled={!!pending || !card || !recipient} onClick={() => void send()}>
            {pending === 'send' ? <><CircleNotch size={18} className="animate-spin" />发送中…</> : <><PaperPlaneTilt size={17} />确认发送</>}
        </button>}
    </>;

    return <Modal isOpen title={sent ? '已分享结局' : '发到主聊天'} onClose={close} footer={footer}>
        {sent ? <div className="grid justify-items-center gap-3 py-3 text-center text-sm" role="status"><CheckCircle size={42} className="text-indigo-600" />结局卡片已发送至与{sent.label}的私聊。</div>
        : !card ? <p className="text-sm text-rose-700">这次重映还没有可分享的结局。</p>
        : recipientId ? <div className="space-y-4">
            <div className="flex items-center gap-2">
                {recipient && <Avatar char={recipient} />}
                <div className="min-w-0 flex-1"><small className="text-slate-500">发送到私聊</small><strong className="block break-words">{recipient ? getLabel(recipient) : '角色已不存在'}</strong></div>
                <button type="button" disabled={!!pending} onClick={() => selectRecipient('')} className="text-sm font-semibold text-indigo-600">更换</button>
            </div>
            <article className="space-y-3 rounded-2xl border border-indigo-100 bg-indigo-50 p-4">
                <p className="flex items-center gap-2 text-xs font-semibold text-indigo-700"><FilmSlate size={18} />人生重映 · 模拟结局</p>
                <h4 className="whitespace-pre-wrap break-words text-lg font-bold">{card.title.trim() || '重映结局'}</h4>
                {lifeReplayCardSections(card).map(section => <section className="border-t border-indigo-100 pt-3" key={section.label}>
                    <h5 className="text-xs font-semibold text-indigo-700">{section.label}</h5><p className="whitespace-pre-wrap break-words text-sm leading-6">{section.text}</p>
                </section>)}
            </article>
            <p className="flex items-start gap-2 text-xs leading-5 text-slate-600"><LockKey size={17} className="shrink-0" />所选角色可以阅读这张结局卡片。其余重映内容仍为私密记录。</p>
        </div> : <div className="space-y-3">
            <p className="text-sm text-slate-600">选择一位收到结局卡片的角色。</p>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-slate-500"><MagnifyingGlass size={17} /><input className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索角色" aria-label="搜索收件角色" /></label>
            {!!companions.length && <section><h4 className="text-xs font-semibold text-slate-500">同行者</h4>{rows(companions)}</section>}
            {!!others.length && <section><h4 className="text-xs font-semibold text-slate-500">{companions.length ? '其他角色' : '角色'}</h4>{rows(others)}</section>}
            {!companions.length && !others.length && <p className="text-sm text-slate-500">{characters.length ? '没有找到匹配的角色。' : '当前没有可分享的角色。'}</p>}
        </div>}
        {notice && <p role="alert" className="mt-3 break-words text-sm text-rose-700">{notice}</p>}
    </Modal>;
}
