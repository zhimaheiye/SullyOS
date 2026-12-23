import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CaretLeft, Sparkle } from '@phosphor-icons/react';
import { useOS } from '../context/OSContext';
import { useLocalBackHandler } from '../hooks/useLocalBackHandler';
import TokenImg from '../components/os/TokenImg';
import type { CharacterProfile } from '../types';
import SpaceHome from './personalSpace/SpaceHome';
import { completeQuestionBoxJob, QuestionBoxJobError } from '../utils/personalSpaceGeneration';
import {
    changeBoxQuestion, insertBoxQuestions, PERSONAL_SPACE_CHANGED, readQuestionPage,
} from '../utils/personalSpaceStore';
import { QUESTION_LIMIT, visibleBoxQuestion, type BoxQuestion, type QuestionPageKey } from '../utils/personalSpaceTypes';
import './personalSpace.css';

const htmlEntities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, ch => htmlEntities[ch]);

function letterDocument(rows: readonly BoxQuestion[], firstNumber: number) {
    const letters = rows.map((row, i) => {
        const visible = visibleBoxQuestion(row);
        return `<article><header><span>${String(firstNumber + i).padStart(2, '0')}</span> ${escapeHtml(visible.author)}</header>
            <p>${escapeHtml(visible.content)}</p>${row.answerText === undefined ? '' :
            `<details><summary>展开角色答复</summary><p>${escapeHtml(row.answerText)}</p></details>`}</article>`;
    }).join('');
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
        <style>html{color-scheme:light}body{margin:0;padding:12px;background:#e7e8de;color:#293a30;font:15px/1.7 system-ui,sans-serif}
        article{margin:0 0 12px;padding:12px 16px;border-radius:3px 12px 12px 3px;border-left:4px solid #87a593;background:#fffdf3;box-shadow:0 2px 5px #23372a18}
        header{font-size:13px;color:#486154}span{font-variant-numeric:tabular-nums;margin-right:7px}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0}
        details{border-top:1px dashed #bfc9b9;padding-top:6px}summary{cursor:pointer}</style></head>
        <body>${letters || '<p>还没有访客留言。</p>'}</body></html>`;
}

type BoxProps = { char: CharacterProfile; onClose: () => void };

function QuestionBox(props: BoxProps) {
    return <CharacterQuestionBox key={props.char.id} {...props} />;
}

function CharacterQuestionBox({ char, onClose }: BoxProps) {
    const { apiConfig, userProfile } = useOS();
    const [selected, setSelected] = useState<string | null>(null);
    const [page, setPage] = useState(0);
    const [keys, setKeys] = useState<Array<QuestionPageKey | undefined>>([undefined]);
    const [rows, setRows] = useState<BoxQuestion[]>([]);
    const [next, setNext] = useState<QuestionPageKey>();
    const [loading, setLoading] = useState(false);
    const [available, setAvailable] = useState<boolean>();
    const [notice, setNotice] = useState('');
    const [draft, setDraft] = useState('');
    const [anonymous, setAnonymous] = useState(true);
    const [count, setCount] = useState(3);
    const [pending, setPending] = useState<'generate' | 'answer' | 'submit' | 'delete' | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const active = useRef<AbortController | null>(null);
    const detailSelect = useRef<HTMLSelectElement>(null);
    const boxTitle = useRef<HTMLHeadingElement>(null);
    const restoreSelect = useRef(false);
    const cursor = keys[page];

    const stop = useCallback(() => {
        active.current?.abort();
        active.current = null;
        setPending(null);
    }, []);
    useLayoutEffect(() => () => active.current?.abort(), []);

    useEffect(() => {
        let current = true;
        let request = 0;
        const read = () => {
            const sequence = ++request;
            setLoading(true);
            void readQuestionPage(char.id, cursor).then(result => {
                if (!current || sequence !== request) return;
                setAvailable(result.available);
                setRows(result.rows);
                setNext(result.before);
                setSelected(value => result.rows.some(row => row.id === value) ? value : null);
            }).catch(() => {
                if (!current || sequence !== request) return;
                setAvailable(undefined);
                setNotice('提问箱暂时无法读取');
            }).finally(() => {
                if (current && sequence === request) setLoading(false);
            });
        };
        read();
        window.addEventListener(PERSONAL_SPACE_CHANGED, read);
        window.addEventListener('focus', read);
        return () => {
            current = false;
            window.removeEventListener(PERSONAL_SPACE_CHANGED, read);
            window.removeEventListener('focus', read);
        };
    }, [char.id, cursor]);

    useEffect(() => { boxTitle.current?.focus(); }, []);
    useEffect(() => {
        if (!selected && restoreSelect.current) {
            restoreSelect.current = false;
            detailSelect.current?.focus();
        }
    }, [selected]);

    const back = useCallback(() => {
        if (confirmDelete) setConfirmDelete(false);
        else if (selected) {
            stop();
            restoreSelect.current = true;
            setSelected(null);
        } else { stop(); onClose(); }
        return true;
    }, [onClose, confirmDelete, selected, stop]);
    useLocalBackHandler(back, 50);

    const perform = async (action: 'submit' | 'generate' | 'answer' | 'delete', question?: BoxQuestion, trusted = false) => {
        if (active.current || !available) return;
        const controller = new AbortController();
        active.current = controller;
        setPending(action);
        setNotice('');
        const signal = controller.signal;
        let saving = action === 'submit' || action === 'delete';
        try {
            if (action === 'submit' && !draft.trim()) return;
            let committed: boolean;
            if (action === 'submit') {
                committed = await insertBoxQuestions(char.id, [draft], 'user_input', anonymous ? undefined : userProfile.name.trim() || '访客', signal);
            } else if (action === 'delete' && question) {
                committed = await changeBoxQuestion(char.id, question, 'delete', signal);
            } else if (action === 'generate' || (action === 'answer' && question)) {
                const job = question && action === 'answer' ? { question } : { count };
                const result = await completeQuestionBoxJob(char, apiConfig, job, signal, trusted);
                signal.throwIfAborted();
                saving = true;
                committed = 'questions' in result
                    ? await insertBoxQuestions(char.id, result.questions, 'visitor_generation', undefined, signal)
                    : !!question && await changeBoxQuestion(char.id, question, { answer: result.answer }, signal);
            } else return;
            if (!committed) {
                if (!signal.aborted) {
                    setNotice('内容或提问箱已变化，本次未保存。');
                    setConfirmDelete(false);
                    window.dispatchEvent(new Event(PERSONAL_SPACE_CHANGED));
                }
                return;
            }
            window.dispatchEvent(new Event(PERSONAL_SPACE_CHANGED));
            if (signal.aborted) return;
            if (action === 'submit' || action === 'generate') {
                setPage(0);
                setKeys([undefined]);
            }
            if (action === 'submit') { setDraft(''); setAnonymous(true); }
            if (action === 'delete') { setConfirmDelete(false); restoreSelect.current = true; setSelected(null); }
        } catch (error) {
            if (signal.aborted) return;
            if (error instanceof QuestionBoxJobError) setNotice(error.message);
            else if (saving) setNotice('本机存储未能保存这次操作，原有内容仍在。请重试。');
            else setNotice('生成准备失败，请重试。');
        } finally {
            if (active.current === controller) { active.current = null; setPending(null); }
        }
    };

    const detail = rows.find(row => row.id === selected);
    return <div className="personal-space">
        <header className="personal-space-bar">
            <button type="button" aria-label="返回" onClick={back}><CaretLeft size={22} /></button>
            <div className="personal-space-owner">
                {char.avatar ? <TokenImg src={char.avatar} alt="" /> : <span aria-hidden="true">{char.name.slice(0, 1)}</span>}
                <b>{char.name}的提问箱</b>
            </div>
        </header>
        <main className="personal-space-box" aria-busy={loading}>
            <h1 ref={boxTitle} tabIndex={-1}>提问箱</h1>
            {notice && <p role="status">{notice}</p>}
            {available === false && <p role="status">提问箱已停用，或对应角色已删除。</p>}
            {available && !detail && <>
                <form onSubmit={event => { event.preventDefault(); void perform('submit'); }}>
                    <label htmlFor="personal-space-question">写一张纸条</label>
                    <textarea id="personal-space-question" value={draft} onChange={event => setDraft(event.target.value)} rows={3} maxLength={QUESTION_LIMIT} disabled={pending === 'submit'} />
                    <div className="personal-space-actions">
                        <label><input type="checkbox" checked={anonymous} onChange={event => setAnonymous(event.target.checked)} /> 匿名</label>
                        {!anonymous && <span>署名：{userProfile.name.trim() || '访客'}</span>}
                        <button type="submit" disabled={!!pending || !draft.trim()}>投递</button>
                    </div>
                </form>
                <div className="personal-space-actions">
                    <label>条数 <select value={count} onChange={event => setCount(Number(event.target.value))}>
                        {[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}
                    </select></label>
                    <button type="button" disabled={!!pending} data-manual-relay-action onClick={event => void perform('generate', undefined, event.nativeEvent.isTrusted)}><Sparkle size={18} /> 生成访客提问</button>
                </div>
            </>}
            {(pending === 'generate' || pending === 'answer') && <div className="personal-space-actions" role="status">
                <span>{pending === 'generate' ? '等待访客提问…' : '等待角色回答…'}</span><button type="button" onClick={stop}>取消</button>
            </div>}
            {available && !detail && rows.length > 0 && <label className="personal-space-detail">打开一张纸条
                <select ref={detailSelect} value="" onChange={event => { stop(); setNotice(''); setSelected(event.target.value || null); }}>
                    <option value="">请选择</option>
                    {rows.map((row, i) => <option key={row.id} value={row.id}>{page * 8 + i + 1} · {row.content.replace(/\s+/g, ' ').slice(0, 40)}</option>)}
                </select>
            </label>}
            {available && <iframe key={detail ? `${detail.id}:${detail.revision}` : `${page}:${rows.map(row => `${row.id}:${row.revision}`).join(',')}`} title={detail ? '纸条正文与答复' : '访客留言'} sandbox="" srcDoc={letterDocument(detail ? [detail] : rows, page * 8 + (detail ? rows.indexOf(detail) : 0) + 1)} />}
            {available && (detail ? <div className="personal-space-actions">
                {detail.answerText === undefined && <button type="button" disabled={!!pending} data-manual-relay-action onClick={event => void perform('answer', detail, event.nativeEvent.isTrusted)}>角色回答</button>}
                {confirmDelete ? <><button type="button" disabled={!!pending} onClick={() => void perform('delete', detail)}>确认删除纸条</button>
                    <button type="button" onClick={() => setConfirmDelete(false)}>保留</button></> :
                    <button type="button" disabled={!!pending} onClick={() => setConfirmDelete(true)}>删除纸条</button>}
            </div> : <div className="personal-space-actions">
                {page > 0 && <button type="button" disabled={loading || !!pending} onClick={() => setPage(page - 1)}>上一页</button>}
                {next && <button type="button" disabled={loading || !!pending} onClick={() => {
                    setKeys([...keys.slice(0, page + 1), next]); setPage(page + 1);
                }}>下一页</button>}
            </div>)}
        </main>
    </div>;
}

export default function PersonalSpaceApp() {
    return <SpaceHome Box={QuestionBox} />;
}
