import React, { useEffect, useRef, useState } from 'react';
import { useOS } from '../../context/OSContext';
import { useConfirmDialog } from '../../hooks/useConfirmDialog';
import type { CharacterProfile, NeuralRelationImpression, NeuralRelationImpressions } from '../../types';
import { trackEvent } from '../../utils/analytics';
import { generateNeuralRelationImpressions, saveNeuralRelationImpressions } from '../../utils/neuralRelationImpressions';
import TokenImg from '../os/TokenImg';

type Draft =
    | { stage: 'select'; base?: NeuralRelationImpressions; ids: string[]; direction: string }
    | { stage: 'review'; base?: NeuralRelationImpressions; entries: NeuralRelationImpression[] };

const card = 'rounded-2xl border border-slate-100 bg-white p-4 shadow-sm';
const action = 'rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40';
const quietAction = 'rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-40';
const input = 'mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm leading-relaxed text-slate-700 focus:border-primary focus:outline-none';

function Avatar({ character, name }: { character?: CharacterProfile; name: string }) {
    return (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-50 text-sm font-bold text-violet-600">
            {character?.avatar ? <TokenImg value={character.avatar} alt="" className="h-full w-full object-cover" /> : name.slice(0, 1)}
        </span>
    );
}

export default function NeuralRelationImpressionsPanel({ owner }: { owner: CharacterProfile }) {
    const { characters, apiConfig, userProfile, addToast } = useOS();
    const { requestConfirm, confirmDialog } = useConfirmDialog({ portal: true });
    const [draft, setDraft] = useState<Draft | null>(null);
    const [busy, setBusy] = useState<'generating' | 'saving' | null>(null);
    const [error, setError] = useState('');
    const generation = useRef<AbortController | null>(null);
    useEffect(() => () => generation.current?.abort(), []);

    const saved = owner.relationImpressions;
    const enabled = saved?.enabled ?? true;
    const entries = saved?.entries ?? [];
    const others = characters.filter(char => char.id !== owner.id);

    function showDraft(next: Draft | null) {
        setError('');
        setDraft(next);
    }

    async function generate() {
        if (busy || generation.current || draft?.stage !== 'select') return;
        const targets = others.filter(char => draft.ids.includes(char.id));
        if (!targets.length || targets.length !== draft.ids.length) {
            setError('所选角色发生了变化，请重新选择。');
            setDraft({ ...draft, ids: targets.map(char => char.id) });
            return;
        }
        const controller = new AbortController();
        generation.current = controller;
        setBusy('generating');
        setError('');
        try {
            const candidates = await generateNeuralRelationImpressions({
                owner: { ...owner, relationImpressions: draft.base }, targets,
                direction: draft.direction, apiConfig, userProfile, signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            trackEvent('生成关系网印象候选');
            showDraft({ stage: 'review', base: draft.base, entries: candidates });
        } catch (cause) {
            if (!controller.signal.aborted) {
                trackEvent('关系网印象生成失败');
                setError(cause instanceof Error ? cause.message : '生成失败，可以重试。');
            }
        } finally {
            generation.current = null;
            setBusy(null);
        }
    }

    async function save(base: NeuralRelationImpressions | undefined, next: NeuralRelationImpressions, mode: 'entries' | 'toggle') {
        if (busy) return;
        setBusy('saving');
        setError('');
        try {
            await saveNeuralRelationImpressions(owner.id, base, next);
            if (mode === 'entries') {
                trackEvent('保存关系网印象');
                addToast('关系印象已保存', 'success');
            } else {
                trackEvent(next.enabled ? '启用关系网印象' : '停用关系网印象');
            }
            showDraft(null);
        } catch (cause) {
            trackEvent('关系网印象保存失败');
            setError(cause instanceof Error ? cause.message : '保存失败，可以重试。');
        } finally {
            setBusy(null);
        }
    }

    function confirmDraft() {
        if (draft?.stage !== 'review') return;
        const revisions = new Map(draft.entries.map(entry => [entry.characterId, entry]));
        const merged = (draft.base?.entries ?? []).map(entry => {
            const revision = revisions.get(entry.characterId);
            revisions.delete(entry.characterId);
            return revision ?? entry;
        });
        void save(draft.base, { enabled: draft.base?.enabled ?? true, entries: [...merged, ...revisions.values()] }, 'entries');
    }

    async function remove(entry: NeuralRelationImpression) {
        const confirmed = await requestConfirm({
            title: '移除这条关系印象？', message: `从${owner.name}的关系网移除对${entry.name}的印象。`,
            confirmText: '移除', variant: 'danger',
        });
        if (confirmed) await save(saved, { enabled, entries: entries.filter(item => item.characterId !== entry.characterId) }, 'entries');
    }

    return (
        <section className="space-y-4 animate-fade-in">
            {!draft && <>
                <label className={`${card} flex items-center justify-between gap-4`}>
                    <span>
                        <span className="block text-sm font-bold text-slate-800">随人设发送</span>
                        <span className="mt-1 block text-xs leading-relaxed text-slate-500">开启后，生成时会带上已确认的关系印象。</span>
                    </span>
                    <span className="shrink-0">
                        <input type="checkbox" role="switch" aria-label="随人设发送关系印象" className="peer sr-only"
                            checked={enabled} disabled={!!busy} onChange={event => void save(saved, { entries, enabled: event.target.checked }, 'toggle')} />
                        <span aria-hidden="true" className="relative block h-6 w-11 rounded-full bg-slate-200 transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5" />
                    </span>
                </label>
                <div className="flex items-center justify-between gap-2">
                    <h3 className="min-w-0 break-words text-sm font-bold text-slate-700">{owner.name}认识的人</h3>
                    {!!others.length && <button className={`${action} shrink-0`} disabled={!!busy}
                        onClick={() => showDraft({ stage: 'select', base: saved, ids: [], direction: '' })}>选择熟人</button>}
                </div>
                {!entries.length && <p className={`${card} text-sm leading-relaxed text-slate-500`}>
                    {others.length ? '选中几位角色，一次生成对他们各自的印象。' : '在神经链接添加其他角色后，就可以选择熟人。'}
                </p>}
                {entries.map(entry => (
                    <article key={entry.characterId} className={card}>
                        <div className="flex flex-wrap items-center gap-2">
                            <Avatar character={others.find(char => char.id === entry.characterId)} name={entry.name} />
                            <h4 className="min-w-0 flex-1 break-words text-sm font-bold text-slate-800">{entry.name}</h4>
                            <button className={quietAction} disabled={!!busy} aria-label={`编辑对${entry.name}的印象`}
                                onClick={() => showDraft({ stage: 'review', base: saved, entries: [entry] })}>编辑</button>
                            <button className="px-1 py-2 text-xs text-slate-500" disabled={!!busy} aria-label={`移除对${entry.name}的印象`}
                                onClick={() => void remove(entry)}>移除</button>
                        </div>
                        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">{entry.impression}</p>
                    </article>
                ))}
            </>}
            {draft?.stage === 'select' && <div className={`${card} space-y-4`}>
                <fieldset disabled={!!busy}>
                    <legend className="mb-2 text-sm font-bold text-slate-800">选择这次生成或更新印象的熟人</legend>
                    <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                        {others.map(char => (
                            <label key={char.id} className="flex cursor-pointer items-center gap-3 py-2">
                                <Avatar character={char} name={char.name} />
                                <span className="min-w-0 flex-1 break-words text-sm text-slate-700">{char.name}</span>
                                <input type="checkbox" className="h-4 w-4 accent-primary" checked={draft.ids.includes(char.id)} onChange={event => {
                                    setDraft({ ...draft, ids: event.target.checked ? [...draft.ids, char.id] : draft.ids.filter(id => id !== char.id) });
                                }} />
                            </label>
                        ))}
                    </div>
                </fieldset>
                <label className="block text-xs font-semibold text-slate-600">关系或近期变化（可选）
                    <textarea disabled={!!busy} rows={3} value={draft.direction} className={input}
                        placeholder="例如：他们是老同学，最近刚刚和好。" onChange={event => setDraft({ ...draft, direction: event.target.value })} />
                </label>
                <div className="flex flex-wrap justify-end gap-2">
                    {busy === 'generating'
                        ? <button className={quietAction} onClick={() => generation.current?.abort()}>停止生成</button>
                        : <button className={quietAction} onClick={() => showDraft(null)}>取消</button>}
                    <button className={action} disabled={!!busy || !draft.ids.length} onClick={() => void generate()}>
                        {busy === 'generating' ? '生成中…' : `生成印象${draft.ids.length ? `（${draft.ids.length}）` : ''}`}
                    </button>
                </div>
            </div>}
            {draft?.stage === 'review' && <div className={`${card} space-y-4`}>
                <h3 className="text-sm font-bold text-slate-800">确认{owner.name}的关系印象</h3>
                {draft.entries.map((entry, index) => (
                    <label key={entry.characterId} className="block text-xs font-semibold text-slate-600">
                        对{entry.name}的印象
                        <textarea className={input} rows={4} value={entry.impression} disabled={!!busy} onChange={event => {
                            const text = event.target.value;
                            setDraft({ ...draft, entries: draft.entries.map((item, i) => i === index ? { ...item, impression: text } : item) });
                        }} />
                    </label>
                ))}
                <div className="flex flex-wrap justify-end gap-2">
                    <button className={quietAction} disabled={!!busy} onClick={() => showDraft(null)}>取消</button>
                    <button className={action} disabled={!!busy || draft.entries.some(entry => !entry.impression.trim())} onClick={confirmDraft}>
                        {busy === 'saving' ? '保存中…' : '确认保存'}
                    </button>
                </div>
            </div>}
            {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
            {confirmDialog}
        </section>
    );
}
