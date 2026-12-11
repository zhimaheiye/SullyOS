import React, { useLayoutEffect, useRef, useState } from 'react';
import type { Message } from '../../types';
import { trackEvent } from '../../utils/analytics';
import { getUserMessageNote, saveUserMessageNote, USER_MESSAGE_NOTE_MAX_LENGTH } from '../../utils/userMessageNote';
import Modal from '../os/Modal';

export default function UserMessageNoteEditor({ message, onClose, onSaved }: {
    message: Message;
    onClose: () => void;
    onSaved: (message: Message) => void;
}) {
    const original = getUserMessageNote(message);
    const [draft, setDraft] = useState(original);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const mounted = useRef(false);
    useLayoutEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    const note = draft.trim();
    const save = async () => {
        if (saving || note === original) return;
        setSaving(true);
        setError('');
        try {
            const updated = await saveUserMessageNote(message, note);
            trackEvent(note ? '保存消息附注' : '清除消息附注');
            if (mounted.current) onSaved(updated);
        } catch (cause) {
            trackEvent('消息附注保存失败');
            if (mounted.current) {
                setError(cause instanceof Error ? cause.message : '保存失败，请重试。');
                setSaving(false);
            }
        }
    };

    return <Modal isOpen title="消息附注" onClose={() => { if (!saving) onClose(); }} footer={<>
        <button type="button" disabled={saving} onClick={onClose}
            className="flex-1 rounded-2xl bg-slate-100 py-3 font-semibold text-slate-600">取消</button>
        <button type="button" disabled={saving || note === original} onClick={() => void save()}
            className="flex-1 rounded-2xl bg-primary py-3 font-bold text-white disabled:opacity-50">
            {saving ? '保存中…' : original && !note ? '清除附注' : '保存附注'}
        </button>
    </>}>
        {message.type === 'text' && <blockquote className="mb-4 line-clamp-2 break-words border-l-2 border-slate-300 pl-3 text-sm text-slate-600">{message.content}</blockquote>}
        <label htmlFor="user-message-note" className="mb-2 block text-sm font-semibold text-slate-700">心声或背景</label>
        <textarea id="user-message-note" autoFocus rows={4} maxLength={USER_MESSAGE_NOTE_MAX_LENGTH} disabled={saving}
            value={draft} onChange={event => { setDraft(event.target.value); setError(''); }}
            placeholder="写下没说出口的想法，或补充这个梗的来由"
            aria-describedby="user-message-note-help"
            className="w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-800 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10" />
        <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
            <button type="button" disabled={saving || !draft} onClick={() => { setDraft(''); setError(''); }} className="py-1 disabled:invisible">清空</button>
            <span className="tabular-nums">{draft.length}/{USER_MESSAGE_NOTE_MAX_LENGTH}</span>
        </div>
        <p id="user-message-note-help" className="mt-2 text-xs leading-5 text-slate-600">角色回复时以你发出的消息为准，附注只供理解语气和背景。</p>
        {error && <p role="alert" className="mt-2 text-sm text-rose-600">{error}</p>}
    </Modal>;
}
