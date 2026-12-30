import WorkbenchHabits from '../components/character/WorkbenchHabits';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowsOut, CaretLeft, ChatText, ClipboardText, DotsSixVertical, IdentificationCard, Minus, Notebook, X } from '@phosphor-icons/react';
import { useOS } from '../context/OSContext';
import { useLocalBackHandler } from '../hooks/useLocalBackHandler';
import { useCharacterCardWorkbench } from '../hooks/useCharacterCardWorkbench';
import { AppID } from '../types';
import { questionDirections } from '../utils/characterCardWorkbench';
import { hasWorkbenchStage, workbenchDigestConflict } from '../utils/characterCardWorkbenchDigest';
import { candidateConflict, cardDraftConflict, cardFieldNames, cardFields, workbenchAnswerSourceLabel, workbenchDiff, workbenchMaterials,
    type MaterialRef, type WorkbenchQuestion, type WorkbenchStage } from '../utils/characterCardWorkbenchModel';

const panel = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800';
const button = 'rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-45 dark:border-slate-600';
const primary = 'rounded-xl bg-violet-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-45';
const field = 'w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base dark:border-slate-700 dark:bg-slate-900';
const iconButton = 'grid size-10 shrink-0 place-items-center rounded-xl hover:bg-violet-100 focus-visible:outline-violet-600 dark:hover:bg-slate-700';
const statuses = { pending: '待采纳', replaced: '已替换', discarded: '已放弃', applied: '已采纳', undone: '已撤回' };
const tabs = [{ id: 'chat', label: '改卡对话', icon: ChatText }, { id: 'events', label: '事件', icon: Notebook },
    { id: 'questions', label: '问卷', icon: ClipboardText }, { id: 'card', label: '正式卡', icon: IdentificationCard }] as const;

export default function CharacterCardWorkbench() {
    const { activeApp, closeApp, openApp, characters, apiConfig, isLocked, sysOperation } = useOS();
    const full = activeApp === AppID.CharacterCardWorkbench;
    const [floating, setFloating] = useState<'closed' | 'minimized' | 'expanded'>('closed');
    const [position, setPosition] = useState({ x: 12, y: 68 });
    const [tab, setTab] = useState<(typeof tabs)[number]['id']>('chat');
    const [chosen, setChosen] = useState<Set<string> | null>(null);
    const [useCandidate, setUseCandidate] = useState(false);
    const [direction, setDirection] = useState('auto');
    const [questionCount, setQuestionCount] = useState(5);
    const [customQuestion, setCustomQuestion] = useState('');
    const [editingCandidate, setEditingCandidate] = useState(false);
    const [editingDigest, setEditingDigest] = useState(false);
    const grab = useRef<{ x: number; y: number; left: number; top: number }>();
    const floatingPanel = useRef<HTMLElement>(null);
    const reopen = useRef<HTMLButtonElement>(null);
    const priorFocus = useRef<HTMLElement>();
    const eligible = characters;
    const enabled = !isLocked && sysOperation.status === 'idle' && (full || floating !== 'closed');
    const work = useCharacterCardWorkbench({ enabled, characters: eligible, api: apiConfig });
    const state = work.workspace?.charId === work.targetId ? work.workspace : undefined;
    const char = eligible.find(item => item.id === work.targetId);
    const candidate = state?.candidate;
    const digest = state?.digest;
    const current = work.card.current;
    const draftConflict = state?.cardDraft && current ? cardDraftConflict(state.cardDraft, current) : '';
    const conflict = state && candidate && current ? candidateConflict(state, candidate, current) : '';
    const digestConflict = digest && current ? workbenchDigestConflict(digest, current) : '';
    const materials = state ? workbenchMaterials(state) : [];
    const selected = (kind?: MaterialRef['kind']) => materials.filter(item =>
        (!kind || item.ref.kind === kind) && (chosen ? chosen.has(item.ref.id) : !item.included)).map(item => item.ref);

    useEffect(() => {
        setTab('chat'); setChosen(null); setUseCandidate(false); setEditingCandidate(false); setCustomQuestion('');
    }, [work.targetId]);
    useEffect(() => {
        setEditingCandidate(false);
        if (candidate?.id) setTab('chat');
    }, [candidate?.id]);
    useEffect(() => { setUseCandidate(false); }, [current?.systemPrompt, current?.worldview]);
    useEffect(() => { setEditingDigest(false); if (digest) setTab('chat'); }, [work.targetId, digest?.id]);
    useEffect(() => { if (full) setFloating('closed'); }, [full]);
    useEffect(() => { if (isLocked) setFloating('closed'); }, [isLocked]);
    useEffect(() => {
        if (!full && floating === 'expanded') floatingPanel.current?.focus({ preventScroll: true });
    }, [full, floating]);

    const minimize = () => {
        setFloating('minimized');
        requestAnimationFrame(() => reopen.current?.focus());
    };
    const closeFloating = () => {
        if (work.applying) return;
        work.dismissAnswer();
        work.stop();
        setFloating('closed');
        requestAnimationFrame(() => priorFocus.current?.isConnected && priorFocus.current.focus({ preventScroll: true }));
    };
    useLocalBackHandler(() => { minimize(); return true; }, 48, !full && floating === 'expanded' && enabled);
    if (!full && (floating === 'closed' || isLocked)) return null;

    const submit = (instruction = state?.input || '') => {
        if (!instruction.trim()) return;
        void work.generate({ kind: 'chat', instruction: instruction.trim(), materials: [], useCandidate: useCandidate && !!candidate });
    };
    const editQuestion = (batchId: string, id: string, patch: Partial<WorkbenchQuestion>) => {
        work.edit(value => ({ ...value, questions: value.questions.map(batch => batch.id === batchId
            ? { ...batch, questions: batch.questions.map(question => question.id === id
                ? { ...question, ...patch, version: crypto.randomUUID(),
                    ...(patch.answer !== undefined && patch.answer !== question.answer ? {
                        answerSource: question.answerSource && patch.answer.trim()
                            ? { ...question.answerSource, edited: true } : undefined,
                    } : {}) } : question) } : batch) }));
    };
    const batch = state?.questions.find(value => value.id === state.activeQuestions) ?? state?.questions.at(-1);
    const addQuestion = () => {
        const text = customQuestion.trim();
        if (!text) return;
        const question: WorkbenchQuestion = { id: crypto.randomUUID(), version: crypto.randomUUID(), text,
            reason: '创作者自定义', kind: 'clarify', answer: '', status: 'open' };
        work.edit(value => {
            if (batch) return { ...value, questions: value.questions.map(row => row.id === batch.id
                ? { ...row, questions: [...row.questions, question] } : row) };
            const id = crypto.randomUUID();
            return { ...value, activeQuestions: id, questions: [...value.questions, { id, direction: 'custom', basis: JSON.stringify(current), questions: [question] }] };
        });
        setCustomQuestion('');
    };
    const materialPanel = (kind: MaterialRef['kind'], label: string, instruction: string) => {
        const rows = materials.filter(item => item.ref.kind === kind);
        if (!rows.length) return null;
        return <section className={`${panel} grid gap-2`}>
            {rows.map(item => <label className="flex items-start gap-2 text-sm" key={item.ref.id}>
                <input type="checkbox" checked={chosen ? chosen.has(item.ref.id) : !item.included} disabled={work.applying}
                    onChange={event => {
                        const next = new Set(chosen ?? materials.filter(row => !row.included).map(row => row.ref.id));
                        if (event.target.checked) next.add(item.ref.id); else next.delete(item.ref.id);
                        setChosen(next);
                    }} />
                <span className="min-w-0 break-words">{item.title}
                    {item.answerSource && <small className="ml-2 text-violet-700 dark:text-violet-300">{workbenchAnswerSourceLabel(item.answerSource)}</small>}
                    {item.included && <small className="ml-2 text-slate-500">已纳入</small>}</span>
            </label>)}
            <button type="button" className={primary} data-manual-relay-action disabled={work.busy || work.applying || !selected(kind).length}
                onClick={() => void work.generate({ kind: 'materials', instruction, materials: selected(kind) })}>{label}</button>
        </section>;
    };

    const candidatePanel = candidate && <section className={`${panel} grid gap-3`} aria-label="候选修改">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">候选修改</h2>
            <button type="button" className={button} disabled={work.applying} onClick={() => setEditingCandidate(!editingCandidate)}>
                {editingCandidate ? '查看对比' : '编辑候选'}
            </button>
        </div>
        {cardFields.map(name => candidate.after[name] !== undefined && <div className="min-w-0 space-y-1" key={name}>
            <h3 className="text-sm font-bold">{cardFieldNames[name]}</h3>
            {editingCandidate ? <textarea aria-label={`候选${cardFieldNames[name]}`} className={field} rows={8} maxLength={100_000}
                value={candidate.after[name]} disabled={work.applying} onChange={event => {
                    const text = event.target.value;
                    work.edit(value => value.candidate?.id === candidate.id ? { ...value,
                        candidate: { ...value.candidate, after: { ...value.candidate.after, [name]: text }, adopted: [] } } : value);
                }} /> : <Diff before={candidate.base[name]} after={candidate.after[name]!} />}
        </div>)}
        {candidate.materials.length > 0 && <fieldset className="space-y-1 text-sm" disabled={work.applying}>
            <legend className="font-semibold">本次采纳的材料</legend>
            {candidate.materials.map(ref => {
                const item = materials.find(row => row.ref.id === ref.id && row.ref.version === ref.version && row.ref.kind === ref.kind);
                return <label key={ref.id} className="flex items-start gap-2 break-words">
                    <input type="checkbox" checked={candidate.adopted.some(row => row.id === ref.id)} onChange={event => {
                        const checked = event.target.checked;
                        work.edit(value => value.candidate?.id === candidate.id ? { ...value, candidate: { ...value.candidate,
                            adopted: checked ? [...value.candidate.adopted, ref] : value.candidate.adopted.filter(row => row.id !== ref.id) } } : value);
                    }} />
                    <span className="min-w-0">{item?.title || '原材料已修改或删除'}
                        {item?.answerSource && <small className="ml-2 text-violet-700 dark:text-violet-300">{workbenchAnswerSourceLabel(item.answerSource)}</small>}</span>
                </label>;
            })}
        </fieldset>}
        {conflict && <p role="alert" className="text-sm text-amber-800 dark:text-amber-200">{conflict}</p>}
        <p className="text-xs text-slate-600 dark:text-slate-300">采纳会更新该角色在所有场景共用的正式角色卡。</p>
        <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={work.busy || work.applying || !!conflict || !current || !!state?.cardDraft}
                onClick={() => void work.adopt(candidate.id)}>采纳并更新角色卡</button>
            <button type="button" className={button} disabled={work.busy || work.applying}
                onClick={() => work.edit(value => value.candidate?.id === candidate.id ? { ...value, candidate: undefined,
                    turns: value.turns.map(turn => turn.id === candidate.id ? { ...turn, candidateStatus: 'discarded' } : turn) } : value)}>放弃候选</button>
        </div>
    </section>;

    const content = <>
        <header className="flex shrink-0 items-center gap-1 border-b border-violet-100 px-2 py-1.5 dark:border-slate-700">
            {full ? <button type="button" aria-label="返回桌面" className={iconButton} onClick={() => { work.dismissAnswer(); work.stop(); closeApp(); }}><CaretLeft size={20} /></button>
                : <button type="button" aria-label="移动创作浮窗" className={`${iconButton} touch-none cursor-move`}
                    onPointerDown={event => {
                        const rect = floatingPanel.current?.getBoundingClientRect(), parent = floatingPanel.current?.parentElement?.getBoundingClientRect();
                        if (!rect || !parent || event.button !== 0) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        grab.current = { x: event.clientX, y: event.clientY, left: rect.left - parent.left, top: rect.top - parent.top };
                    }}
                    onPointerMove={event => { if (grab.current) setPosition({ x: grab.current.left + event.clientX - grab.current.x, y: grab.current.top + event.clientY - grab.current.y }); }}
                    onLostPointerCapture={() => { grab.current = undefined; }}
                    onKeyDown={event => {
                        const steps: Record<string, [number, number]> = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] };
                        const step = steps[event.key];
                        if (step) { event.preventDefault(); setPosition(value => ({ x: value.x + step[0], y: value.y + step[1] })); }
                    }}><DotsSixVertical size={22} /></button>}
            <h1 className="min-w-0 flex-1 truncate text-base font-bold">{full ? '角色卡创作工坊' : char?.name || '角色卡创作工坊'}</h1>
            {full ? <button type="button" className={button} onClick={() => { setFloating('expanded'); closeApp(); }}>浮窗继续</button> : <>
                <button type="button" aria-label="最小化创作窗" className={iconButton} onClick={minimize}><Minus size={18} /></button>
                <button type="button" aria-label="恢复全屏工坊" className={iconButton} onClick={() => openApp(AppID.CharacterCardWorkbench)}><ArrowsOut size={18} /></button>
                <button type="button" aria-label="关闭创作浮窗" className={iconButton} onClick={closeFloating}><X size={18} /></button>
            </>}
        </header>
        <div className="flex shrink-0 items-center gap-2 px-3 pt-2">
            <label className="sr-only" htmlFor="workbench-character">创作角色</label>
            <select id="workbench-character" className={field} value={work.targetId} disabled={!enabled || work.applying}
                onChange={event => work.select(event.target.value)}>
                <option value="">选择创作角色</option>
                {eligible.map(role => <option value={role.id} key={role.id}>{role.name}
                    {eligible.some(other => other.id !== role.id && other.name === role.name) ? ` · ${role.id.slice(-6)}` : ''}</option>)}
            </select>
        </div>
        {state && char && <nav aria-label="工作区" className="grid shrink-0 grid-cols-4 gap-1 border-b border-violet-100 px-2 py-1 dark:border-slate-700">
            {tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={tab === id}
                className="grid min-w-0 place-items-center gap-0.5 rounded-xl p-1.5 text-xs font-semibold aria-pressed:bg-violet-100 aria-pressed:text-violet-800 dark:aria-pressed:bg-violet-900 dark:aria-pressed:text-violet-100"
                onClick={() => { setTab(id); if (id === 'card') void work.card.refresh(); }}><Icon size={16} aria-hidden="true" />{label}</button>)}
        </nav>}
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
            <div className="mx-auto grid w-full max-w-3xl gap-3">
                {work.loadError && <div role="alert" className={panel}>{work.loadError}
                    <button type="button" className="ml-2 underline" onClick={work.retryLoad}>重新读取工作区</button></div>}
                {work.card.error && <div role="alert" className={panel}>{work.card.error}
                    <button type="button" className={`${button} ml-2`} onClick={() => void work.card.refresh()}>重新读取</button></div>}
                {state?.cardDraft && tab !== 'card' && <button type="button" className={button} onClick={() => setTab('card')}>
                    正式卡有未提交的手动稿，前往保存或放弃</button>}
                {(work.notice || work.unsaved) && <div role="status" className="rounded-xl bg-amber-50 p-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
                    {work.notice || '草稿正在保存'}
                    {work.unsaved && <button type="button" className="ml-2 underline" disabled={work.applying} onClick={work.retrySave}>重新保存</button>}
                    {work.saveFailed && !work.busy && <button type="button" className="ml-2 underline" disabled={work.applying}
                        onClick={() => void work.reloadSaved()}>放弃本页未保存内容并载入已保存版本</button>}
                </div>}
                {!state || !char ? <p className="p-4 text-sm text-slate-600 dark:text-slate-300">
                    {work.targetId ? '正在读取工作区…' : '选择一个已有角色，开始对话改卡、记录事件或补全问卷。'}</p>
                    : tab === 'chat' ? <>
                        <details className={panel}>
                            <summary className="cursor-pointer font-semibold">阶段消化</summary>
                            <p className="my-2 text-sm text-slate-600 dark:text-slate-300">综合本阶段全部对话、事件、问卷和草稿，先预览核对。确认保存正式卡后才归档本轮资料，可随时查看并恢复；期间新增或修改的内容保留。</p>
                            <button type="button" className={primary} data-manual-relay-action disabled={work.busy || work.applying || !!state.cardDraft || !hasWorkbenchStage(state)}
                                onClick={() => void work.generate({ kind: 'digest' })}>{digest ? '重新消化本阶段' : '消化本阶段'}</button>
                        </details>
                        {digest && <section className={`${panel} grid gap-3`} aria-label="阶段消化预览">
                            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">消化预览</h2>
                                <button type="button" className={button} disabled={work.applying} onClick={() => setEditingDigest(!editingDigest)}>{editingDigest ? '查看消化对比' : '编辑消化结果'}</button></div>
                            <p className="whitespace-pre-wrap break-words text-sm">{digest.summary}</p>
                            {cardFields.map(name => <div className="min-w-0 space-y-1" key={name}>
                                <h3 className="text-sm font-semibold">{cardFieldNames[name]}</h3>
                                {editingDigest ? <textarea className={field} rows={8} aria-label={`消化结果${cardFieldNames[name]}`} maxLength={100_000}
                                    disabled={work.applying} value={digest.after[name]} onChange={event => { const text = event.target.value;
                                        work.edit(value => value.digest?.id === digest.id ? { ...value, digest: { ...value.digest, after: { ...value.digest.after, [name]: text } } } : value);
                                    }} /> : <Diff before={digest.base[name]} after={digest.after[name]} />}
                            </div>)}
                            <details><summary className="cursor-pointer text-sm font-semibold">本轮资料范围</summary><StageSources stage={digest.source} /></details>
                            {digestConflict && <p role="alert" className="text-sm text-amber-800 dark:text-amber-200">{digestConflict}</p>}
                            <div className="flex flex-wrap gap-2">
                                <button type="button" className={primary} disabled={work.busy || work.applying || !!state.cardDraft || !current || !!digestConflict}
                                    onClick={() => void work.acceptDigest(digest.id)}>{cardFields.some(name => digest.after[name] !== digest.base[name]) ? '保存正式卡并归档本阶段' : '确认无补充并归档本阶段'}</button>
                                <button type="button" className={button} disabled={work.busy || work.applying} onClick={() => work.edit(value => ({ ...value, digest: undefined }))}>放弃消化预览</button>
                            </div>
                        </section>}
                        <div aria-label="创作对话" className="grid min-w-0 gap-2">
                            {state.turns.map(turn => <article key={turn.id} className={`max-w-full whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${turn.role === 'user'
                                ? 'ml-6 justify-self-end bg-violet-100 dark:bg-violet-950' : 'mr-6 bg-white dark:bg-slate-800'}`}>
                                {turn.text}{turn.candidateStatus && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-300">{statuses[turn.candidateStatus]}</span>}
                            </article>)}
                        </div>
                        {candidatePanel}
                        {state.lastAdoption && <details className={panel}><summary className="cursor-pointer font-semibold">最近一次采纳</summary>
                            {cardFields.map(name => state.lastAdoption!.after[name] !== undefined && <div key={name} className="mt-2">
                                <h3 className="text-sm font-semibold">{cardFieldNames[name]}</h3>
                                <Diff before={state.lastAdoption!.before[name] || ''} after={state.lastAdoption!.after[name]!} />
                            </div>)}
                            <button type="button" className={`${button} mt-2`} disabled={work.busy || work.applying || !!state.cardDraft}
                                onClick={() => void work.adopt(state.lastAdoption!.id, true)}>撤回本次采纳</button>
                        </details>}
                        {!!state.stages?.length && <details className={panel}><summary className="cursor-pointer font-semibold">已归档阶段（{state.stages.length}）</summary>
                            {state.stages.map((stage, index) => <article className="mt-3 grid min-w-0 gap-2 border-t border-slate-200 pt-3 dark:border-slate-700" key={stage.id}>
                                <h2 className="text-sm font-semibold">阶段 {index + 1}{stage.restored ? ' · 已恢复资料' : ''}</h2>
                                <p className="whitespace-pre-wrap break-words text-sm">{stage.summary}</p>
                                <details><summary className="cursor-pointer text-sm">原始资料与正式卡对比</summary>
                                    <StageSources stage={stage.source} />
                                    {cardFields.map(name => <div className="mt-2 min-w-0" key={name}><h3 className="text-sm font-semibold">{cardFieldNames[name]}</h3><Diff before={stage.base[name]} after={stage.after[name]} /></div>)}
                                </details>
                                <button type="button" className={`${button} justify-self-start`} disabled={work.busy || work.applying || stage.restored}
                                    onClick={() => void work.restoreStage(stage.id)}>恢复阶段资料</button>
                                {!stage.restored && <p className="text-xs text-slate-600 dark:text-slate-300">恢复只补回资料，不回退正式卡，也不覆盖当前较新内容。</p>}
                            </article>)}
                        </details>}
                    </> : tab === 'events' ? <>
                        <section className={`${panel} grid gap-2`}>
                            <h2 className="font-bold">{state.eventDraft.id ? '编辑事件' : '记录事件'}</h2>
                            <label className="grid gap-1 text-sm">标题<input className={field} maxLength={120} value={state.eventDraft.title} disabled={work.applying}
                                onChange={event => { const title = event.target.value; work.edit(value => ({ ...value, eventDraft: { ...value.eventDraft, title } })); }} /></label>
                            <label className="grid gap-1 text-sm">正文<textarea className={field} rows={4} maxLength={24_000} value={state.eventDraft.text} disabled={work.applying}
                                onChange={event => { const text = event.target.value; work.edit(value => ({ ...value, eventDraft: { ...value.eventDraft, text } })); }} /></label>
                            <div className="flex flex-wrap gap-2">
                                <button type="button" className={primary} disabled={work.applying || !state.eventDraft.title.trim() || !state.eventDraft.text.trim()}
                                    onClick={() => work.edit(value => {
                                        const { id, title, text } = value.eventDraft;
                                        if (!title.trim() || !text.trim()) return value;
                                        const prior = value.events.find(row => row.id === id);
                                        const event = { ...prior, id: id || crypto.randomUUID(), title: title.trim(), text, version: crypto.randomUUID() };
                                        return { ...value, eventDraft: { title: '', text: '' }, events: prior
                                            ? value.events.map(row => row.id === id ? event : row) : [...value.events, event] };
                                    })}>保存事件</button>
                                {state.eventDraft.id && <button type="button" className={button} disabled={work.applying}
                                    onClick={() => work.edit(value => ({ ...value, eventDraft: { title: '', text: '' } }))}>取消编辑</button>}
                            </div>
                        </section>
                        {state.events.map(event => <article key={event.id} className={panel}>
                            <h3 className="break-words font-semibold">{event.title}</h3>
                            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{event.text}</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                                <button type="button" className={button} disabled={work.applying} onClick={() => work.edit(value => ({ ...value,
                                    eventDraft: { id: event.id, title: event.title, text: event.text } }))}>编辑事件</button>
                                <button type="button" className={button} disabled={work.applying} onClick={() => work.edit(value => ({ ...value,
                                    events: value.events.filter(row => row.id !== event.id),
                                    eventDraft: value.eventDraft.id === event.id ? { title: '', text: '' } : value.eventDraft }))}>删除事件</button>
                            </div>
                        </article>)}
                        {materialPanel('event', '根据事件完善角色', '根据本轮选中的事件完善已有经历，保留核心性格并考虑整体变化。已有经历应整合或更新，避免重复追加。')}
                    </> : tab === 'questions' ? <>
                        <section className={`${panel} grid gap-2`}>
                            <div className="grid grid-cols-[1fr_6rem] gap-2">
                                <label className="grid gap-1 text-sm">提问方向<select className={field} value={direction} onChange={event => setDirection(event.target.value)}>
                                    <option value="auto">根据角色卡挑选</option>
                                    {questionDirections.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
                                </select></label>
                                <label className="grid gap-1 text-sm">题数<select className={field} value={questionCount} onChange={event => setQuestionCount(Number(event.target.value))}>
                                    {[4, 5, 6].map(value => <option key={value}>{value}</option>)}
                                </select></label>
                            </div>
                            <button type="button" className={primary} data-manual-relay-action disabled={work.busy || work.applying}
                                onClick={() => void work.generate({ kind: 'questions', direction, count: questionCount })}>{batch ? '生成新一批问题' : '生成问题'}</button>
                            {state.questions.length > 1 && <label className="grid gap-1 text-sm">历史批次<select className={field} value={batch?.id || ''} disabled={work.applying}
                                onChange={event => { const id = event.target.value; work.edit(value => ({ ...value, activeQuestions: id })); }}>
                                {state.questions.map((row, index) => <option key={row.id} value={row.id}>第 {index + 1} 批 · {questionDirections.find(item => item.id === row.direction)?.title || (row.direction === 'auto' ? '综合' : '自定义')}
                                    {work.answer?.batchId === row.id && (work.answer.attempt ? ' · 作答中' : work.answer.preview ? ' · 作答待采纳' : ' · 待作答')}</option>)}
                            </select></label>}
                            <label className="grid gap-1 text-sm">自定义问题<input className={field} maxLength={350} value={customQuestion} onChange={event => setCustomQuestion(event.target.value)} /></label>
                            <button type="button" className={button} disabled={work.applying || !customQuestion.trim()} onClick={addQuestion}>添加问题</button>
                        </section>
                        {batch && batch.basis !== JSON.stringify(current) && <p className="text-xs text-slate-600 dark:text-slate-300">这批问题基于较早的人设，可继续查看或生成新题。</p>}
                        {batch?.questions.map(question => {
                            const answerOpen = work.answer?.batchId === batch.id && work.answer.questionId === question.id;
                            const switchTo = work.answer?.pendingSwitch;
                            return <article key={question.id} className={`${panel} grid gap-2`}>
                                <h3 className="break-words font-semibold">{question.text}</h3>
                                <p className="break-words text-xs text-slate-600 dark:text-slate-300">
                                    {question.kind === 'fact' ? '原文延伸' : question.kind === 'hypothesis' ? '假设情境' : '待澄清'} · {question.reason}</p>
                                {question.quote && <blockquote className="border-l-2 border-violet-300 pl-2 text-xs text-slate-600 dark:text-slate-300">{question.quote}</blockquote>}
                                {question.answerSource && <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">{workbenchAnswerSourceLabel(question.answerSource)}</p>}
                                <textarea aria-label={`回答：${question.text}`} className={field} rows={3} maxLength={12_000} value={question.answer}
                                    disabled={work.applying || answerOpen} placeholder="写下你的回答" onChange={event => editQuestion(batch.id, question.id, { answer: event.target.value, status: 'open' })} />
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" className={button} disabled={work.applying || answerOpen || !question.answer.trim() || question.status === 'answered'}
                                        onClick={() => editQuestion(batch.id, question.id, { status: 'answered' })}>{question.status === 'answered' ? '已确认' : '确认回答'}</button>
                                    <button type="button" className={button} disabled={work.applying || answerOpen || question.status === 'skipped'}
                                        onClick={() => editQuestion(batch.id, question.id, { status: 'skipped' })}>{question.status === 'skipped' ? '已跳过' : '跳过'}</button>
                                    <button type="button" className={button} disabled={work.applying || answerOpen || question.status === 'blank'}
                                        onClick={() => editQuestion(batch.id, question.id, { status: 'blank' })}>{question.status === 'blank' ? '已保留空白' : '保留空白'}</button>
                                    {!answerOpen &&
                                        <button type="button" className={`${button} text-violet-700 dark:text-violet-300`}
                                            disabled={work.applying || !!state.cardDraft || (work.busy && !work.answer?.attempt)}
                                            onClick={() => work.openAnswer(batch.id, question.id, question.version)}>让 TA 回答</button>}
                                </div>
                                {answerOpen && <AnswerPanel work={work} />}
                                {switchTo?.batchId === batch.id && switchTo.questionId === question.id && switchTo.version === question.version &&
                                    <section className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
                                        <p>上一题还有未采纳的预览或正在作答。</p>
                                        <div className="flex flex-wrap gap-2">
                                            <button type="button" className={primary} disabled={work.applying || !!state.cardDraft}
                                                onClick={() => work.openAnswer(batch.id, question.id, question.version, true)}>放弃上一题并继续</button>
                                            <button type="button" className={button} onClick={() => {
                                                if (work.answer) work.updateAnswer(work.answer.id, current => ({ ...current, pendingSwitch: undefined }));
                                            }}>取消</button>
                                        </div>
                                    </section>}
                            </article>;
                        })}
                        {materialPanel('answer', '根据回答完善角色', '将选中的回答自然融入已有设定，指出冲突。只将已确定的事实视为经历，假设回答只参考处境反应。')}
                    </> : <section className={`${panel} grid gap-3`} aria-label="正式角色卡">
                        {!current && <p role="status" className="text-sm">{work.card.error || '正在读取已保存的正式卡…'}</p>}
                        {state.cardDraft ? <>
                            {cardFields.map(name => <label className="grid min-w-0 gap-1 text-sm font-semibold" key={name}>
                                {cardFieldNames[name]}<textarea aria-label={`正式卡${cardFieldNames[name]}`} className={field} rows={name === 'systemPrompt' ? 12 : 5}
                                    value={state.cardDraft!.text[name]} disabled={work.applying}
                                    onChange={event => { const text = event.target.value; work.edit(value => value.cardDraft ? { ...value,
                                        cardDraft: { ...value.cardDraft, text: { ...value.cardDraft.text, [name]: text } } } : value); }} />
                            </label>)}
                            <p className="text-xs text-slate-600 dark:text-slate-300">手动稿独立保留；保存后更新与神经链接共用的正式卡。</p>
                            {draftConflict && <p role="alert" className="text-sm text-amber-800 dark:text-amber-200">{draftConflict}</p>}
                            <details><summary className="cursor-pointer text-sm font-semibold">对照最新已保存正式卡</summary>
                                {current && cardFields.map(name => <div key={name} className="mt-2 min-w-0"><h3 className="text-sm font-semibold">{cardFieldNames[name]}</h3>
                                    <pre className="whitespace-pre-wrap break-words font-sans text-sm">{current[name] || '尚未填写'}</pre></div>)}
                            </details>
                            <div className="flex flex-wrap gap-2">
                                <button type="button" className={primary} disabled={work.busy || work.applying || !current || !!draftConflict}
                                    onClick={() => void work.saveCard()}>保存正式卡</button>
                                <button type="button" className={button} disabled={work.applying} onClick={() => {
                                    work.edit(value => ({ ...value, cardDraft: undefined })); void work.card.refresh();
                                }}>放弃手动稿</button>
                            </div>
                        </> : <>
                            {current && cardFields.map(name => <div className="min-w-0" key={name}><h2 className="mb-1 font-semibold">{cardFieldNames[name]}</h2>
                                <pre className="whitespace-pre-wrap break-words font-sans text-sm">{current[name] || '尚未填写'}</pre></div>)}
                            <button type="button" className={`${button} justify-self-start`} disabled={work.busy || work.applying || !current}
                                onClick={() => { if (current) work.edit(value => ({ ...value, cardDraft: { base: { ...current }, text: { ...current } } })); }}>编辑正式卡</button>
                        </>}
                      {char && <WorkbenchHabits key={char.id} character={char} mainApi={apiConfig} />}
                    </section>}
                {tab !== 'chat' && candidate && <button type="button" className={button} onClick={() => setTab('chat')}>查看待采纳候选</button>}
                {work.partial && <details className={panel} open={work.busy}><summary className="text-sm font-semibold">生成中的文本</summary>
                    <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs">{work.partial}</pre></details>}
            </div>
        </main>
        {state && tab === 'chat' && <form className="shrink-0 space-y-2 border-t border-violet-100 px-3 py-2 dark:border-slate-700"
            onSubmit={event => { event.preventDefault(); submit(); }}>
            {candidate && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={useCandidate} disabled={!!conflict || !current}
                onChange={event => setUseCandidate(event.target.checked)} />沿用待采纳候选</label>}
            <div className="flex items-end gap-2">
                <textarea aria-label="改卡要求" className={`${field} max-h-28 resize-y`} rows={2} maxLength={12_000} value={state.input} disabled={work.applying}
                    placeholder="想改角色卡的哪一段？" onChange={event => { const input = event.target.value; work.edit(value => ({ ...value, input })); }} />
                {!work.busy && <button type="submit" className={`${primary} shrink-0`} data-manual-relay-action disabled={work.applying || !state.input.trim()}>发送</button>}
            </div>
            {!state.input.trim() && !work.busy && state.turns.some(turn => turn.role === 'user') && <button type="button" className={button}
                data-manual-relay-action disabled={work.applying} onClick={() => submit([...state.turns].reverse().find(turn => turn.role === 'user')?.text)}>重新生成</button>}
        </form>}
        {work.busy && <div className="flex shrink-0 items-center justify-between gap-2 border-t border-violet-100 px-3 py-2 text-sm dark:border-slate-700">
            <span role="status">正在生成…</span><button type="button" className={button} onClick={work.stop}>停止</button>
        </div>}
    </>;

    if (full) return <section aria-label="角色卡创作工坊" className="absolute inset-0 flex min-h-0 flex-col bg-violet-50 text-slate-800 dark:bg-slate-900 dark:text-slate-100">{content}</section>;
    if (floating === 'minimized') return <button ref={reopen} type="button" className="absolute bottom-5 left-3 z-[56] rounded-full bg-violet-700 px-4 py-2 text-sm font-semibold text-white shadow-lg"
        onClick={() => { priorFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : undefined; setFloating('expanded'); }}>改卡工坊</button>;
    return <section ref={floatingPanel} role="region" tabIndex={-1} aria-label="角色卡创作浮窗"
        className="absolute z-[56] flex h-[min(36rem,calc(100%-16px))] w-[min(24rem,calc(100%-16px))] min-h-0 flex-col overflow-hidden rounded-2xl border border-violet-200 bg-violet-50 text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        style={{
            left: `clamp(8px, ${position.x}px, max(8px, calc(100% - 24rem - 8px)))`,
            top: `clamp(8px, ${position.y}px, max(8px, calc(100% - 36rem - 8px)))`,
            maxHeight: 'min(calc(var(--visual-viewport-height, 100dvh) - 24px), calc(100% - 16px))',
        }}>{content}</section>;
}

function AnswerPanel({ work }: { work: ReturnType<typeof useCharacterCardWorkbench> }) {
    const answer = work.answer;
    if (!answer) return null;
    const preview = answer.preview;
    const blocked = work.busy || work.applying;
    const blockedRequest = blocked || !!work.workspace?.cardDraft;
    const choose = (mode: 'spoken' | 'inner') => { void work.askAnswer(answer.id, mode); };
    return <section aria-label="TA 作答预览" className="grid min-w-0 gap-3 rounded-xl border border-violet-200 bg-violet-50 p-3 dark:border-violet-900 dark:bg-slate-900">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold text-violet-900 dark:text-violet-200">{preview ? 'TA 作答预览' : '让 TA 回答'}</h4>
            {preview && <span className="rounded-md bg-violet-100 px-2 py-1 text-xs font-semibold text-violet-800 dark:bg-violet-950 dark:text-violet-200">
                {workbenchAnswerSourceLabel({ mode: preview.mode, edited: preview.text !== preview.original })}</span>}
        </div>
        {answer.choosing && !answer.attempt && <div className="grid min-w-0 gap-2">
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                只提供本角色名称、已保存的正式卡设定和世界观、当前问题及作答形式。选定作答形式后确认本次使用的模型。
                {preview ? '重答成功后才更新这份预览。' : '采纳后仅保存为问卷材料。'}
            </p>
            <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                <button type="button" data-manual-relay-action disabled={blockedRequest} onClick={() => choose('spoken')}
                    className="grid min-w-0 gap-1 rounded-xl border border-violet-200 bg-white p-3 text-left text-sm font-semibold text-violet-900 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-violet-200">
                    本人作答 <span className="text-xs font-normal leading-relaxed text-slate-600 dark:text-slate-300">用 TA 平时和你说话的口吻回答。</span>
                </button>
                <button type="button" data-manual-relay-action disabled={blockedRequest} onClick={() => choose('inner')}
                    className="grid min-w-0 gap-1 rounded-xl border border-violet-200 bg-white p-3 text-left text-sm font-semibold text-violet-900 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-violet-200">
                    内心作答 <span className="text-xs font-normal leading-relaxed text-slate-600 dark:text-slate-300">用独白写下 TA 没说出口的想法。</span>
                </button>
            </div>
            {preview && <button type="button" className={`${button} justify-self-start`} disabled={blocked}
                onClick={() => work.updateAnswer(answer.id, current => ({ ...current, choosing: false, error: undefined }))}>保留当前预览</button>}
        </div>}
        {answer.attempt && <p role="status" className="text-sm text-violet-800 dark:text-violet-200">
            正在生成{workbenchAnswerSourceLabel({ mode: answer.attempt, edited: false })}…
        </p>}
        {preview && (preview.editing ? <textarea className={field} rows={6} maxLength={12_000} aria-label="编辑 TA 作答预览"
            value={preview.text} disabled={blocked || answer.replacing} onChange={event => {
                const text = event.target.value;
                work.updateAnswer(answer.id, current => current.preview ? { ...current, preview: { ...current.preview, text } } : current);
            }} /> : <p tabIndex={0} className="min-w-0 max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-white p-2 text-sm leading-relaxed dark:bg-slate-800">{preview.text}</p>)}
        {answer.error && <p role="alert" className="break-words text-sm text-amber-900 dark:text-amber-200">{answer.error}</p>}
        {answer.replacing ? <div className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
            <p>本题已有回答或草稿。确认后将用这份预览替换原回答。</p>
            <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} disabled={blocked} onClick={() => void work.acceptAnswer(answer.id, true)}>确认替换并采纳</button>
                <button type="button" className={button} disabled={work.applying} onClick={() => work.updateAnswer(answer.id, current => ({ ...current, replacing: false }))}>取消替换</button>
            </div>
        </div> : <div className="flex flex-wrap gap-2">
            {preview && <>
                <button type="button" className={primary} disabled={blocked || answer.choosing || !preview.text.trim()}
                    onClick={() => void work.acceptAnswer(answer.id)}>{preview.editing ? '采纳编辑后的回答' : '采纳回答'}</button>
                <button type="button" className={button} disabled={blocked || answer.choosing}
                    onClick={() => work.updateAnswer(answer.id, current => ({ ...current, choosing: true, error: undefined }))}>重新回答</button>
                <button type="button" className={button} disabled={blocked || answer.choosing}
                    onClick={() => work.updateAnswer(answer.id, current => current.preview
                        ? { ...current, preview: { ...current.preview, editing: !current.preview.editing } } : current)}>{preview.editing ? '查看预览' : '编辑后采纳'}</button>
            </>}
            <button type="button" className={button} disabled={work.applying} onClick={work.dismissAnswer}>放弃</button>
        </div>}
    </section>;
}

function StageSources({ stage }: { stage: WorkbenchStage }) {
    const questionStatuses = { open: '待回答', answered: '已确认', skipped: '已跳过', blank: '保留空白' };
    return <div className="mt-2 grid min-w-0 gap-2 whitespace-pre-wrap break-words text-sm">
        {stage.turns.map(turn => <p key={turn.id}><strong>{turn.role === 'user' ? '作者' : '创作助手'}</strong>：{turn.text}</p>)}
        {stage.events.map(event => <p key={event.id}><strong>{event.title}</strong><br />{event.text}</p>)}
        {stage.questions.map(batch => <div key={batch.id}>{batch.questions.map(question => <p className="mb-2" key={question.id}>
            <strong>{question.text}</strong> · {questionStatuses[question.status]}
            {question.answerSource && ` · ${workbenchAnswerSourceLabel(question.answerSource)}`}<br />{question.answer || '未填写'}
            <span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">{question.kind === 'hypothesis' ? '假设情境 · ' : ''}{question.reason}{question.quote ? `\n原文：${question.quote}` : ''}</span>
        </p>)}</div>)}
        {!!stage.input && <p><strong>未发送的输入</strong><br />{stage.input}</p>}
        {!!(stage.eventDraft.title || stage.eventDraft.text) && <p><strong>事件草稿：{stage.eventDraft.title}</strong><br />{stage.eventDraft.text}</p>}
        {stage.candidate && <details><summary className="cursor-pointer">原待采纳候选</summary><p>{stage.candidate.summary}</p>{cardFields.map(name => stage.candidate!.after[name] !== undefined
            && <p key={name}>{cardFieldNames[name]}：{stage.candidate!.after[name]}</p>)}</details>}
        {stage.lastAdoption && <details><summary className="cursor-pointer">原最近采纳</summary>{cardFields.map(name => stage.lastAdoption!.after[name] !== undefined
            && <div key={name}><h4 className="font-semibold">{cardFieldNames[name]}</h4><Diff before={stage.lastAdoption!.before[name] || ''} after={stage.lastAdoption!.after[name]!} /></div>)}</details>}
    </div>;
}

function Diff({ before, after }: { before: string; after: string }) {
    const diff = workbenchDiff(before, after);
    return <div className="grid min-w-0 gap-2 sm:grid-cols-2">
        {([{ title: '修改前', value: diff.removed, color: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-100' },
            { title: '修改后', value: diff.added, color: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100' }]).map(side => <section key={side.title}
                className="min-w-0 rounded-xl bg-slate-50 p-2 dark:bg-slate-900">
                <h4 className="mb-1 text-xs font-semibold">{side.title}</h4>
                <pre tabIndex={0} className="max-h-52 overflow-y-auto whitespace-pre-wrap break-words font-sans text-sm">
                    {diff.lead}
                    {side.value && <mark className={side.color}>{side.value}</mark>}
                    {diff.tail}
                </pre>
            </section>)}
    </div>;
}
