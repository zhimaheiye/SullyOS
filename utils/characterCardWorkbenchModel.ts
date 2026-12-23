import type { CharacterProfile } from '../types';

export const WORKBENCH_CHARACTER_EVENT = 'sully-character-card-committed';
export const WORKBENCH_TARGET_KEY = 'sully.character-card-workbench.target';
export function announceWorkbenchCharacter(charId: string) {
    window.dispatchEvent(new CustomEvent(WORKBENCH_CHARACTER_EVENT, { detail: charId }));
    try { localStorage.setItem(WORKBENCH_CHARACTER_EVENT, JSON.stringify({ charId, nonce: crypto.randomUUID() })); }
    catch { /* Same-page update already dispatched. */ }
}
export type CardField = 'systemPrompt' | 'worldview';
export const cardFields: CardField[] = ['systemPrompt', 'worldview'];
export const cardFieldNames: Record<CardField, string> = { systemPrompt: '角色设定', worldview: '世界观' };
export type CardText = Record<CardField, string>;
export type WorkbenchCardDraft = { base: CardText; text: CardText };
type CardChange = Partial<CardText>;
export const readCardText = (char: CharacterProfile): CardText => ({
    systemPrompt: char.systemPrompt || '', worldview: char.worldview || '',
});

export type MaterialRef = { kind: 'event' | 'answer'; id: string; version: string };
type MaterialVersion = { id: string; version: string; includedVersion?: string };
export type WorkbenchEvent = MaterialVersion & { title: string; text: string };
export type WorkbenchQuestion = MaterialVersion & {
    text: string; reason: string; kind: 'fact' | 'clarify' | 'hypothesis';
    quote?: string;
    answer: string; status: 'open' | 'answered' | 'skipped' | 'blank';
    answerSource?: { mode: 'spoken' | 'inner'; edited: boolean };
};

function validAnswerSource(source: unknown): source is NonNullable<WorkbenchQuestion['answerSource']> {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return false;
    const fields = source as Record<string, unknown>;
    return (fields.mode === 'spoken' || fields.mode === 'inner') && typeof fields.edited === 'boolean'
        && Object.keys(fields).every(key => key === 'mode' || key === 'edited');
}

export function workbenchAnswerSourceLabel(source?: WorkbenchQuestion['answerSource']): string {
    if (!validAnswerSource(source)) return '';
    const label = source.mode === 'spoken' ? '本人作答' : '内心作答';
    return source.edited ? `${label} · 作者编辑` : label;
}

export type QuestionBatch = { id: string; direction: string; basis: string; questions: WorkbenchQuestion[] };
type WorkbenchTurn = { id: string; role: 'user' | 'assistant'; text: string; candidateStatus?: 'pending' | 'replaced' | 'discarded' | 'applied' | 'undone' };
export type WorkbenchCandidate = {
    id: string; charId: string; base: CardText; after: CardChange; summary: string;
    materials: MaterialRef[]; adopted: MaterialRef[];
};
type WorkbenchAdoption = {
    id: string; before: CardChange; after: CardChange;
    materials: (MaterialRef & { previousVersion?: string })[];
};
export type WorkbenchStage = Pick<Workbench, 'input' | 'turns' | 'events' | 'eventDraft' | 'questions' | 'activeQuestions' | 'candidate' | 'lastAdoption'>;
export type WorkbenchDigest = {
    id: string; charId: string; base: CardText; after: CardText; summary: string; source: WorkbenchStage;
};
export type WorkbenchStageArchive = WorkbenchDigest & { restored?: boolean };
export type Workbench = {
    charId: string; revision: string | null; input: string; turns: WorkbenchTurn[];
    events: WorkbenchEvent[]; eventDraft: { id?: string; title: string; text: string };
    questions: QuestionBatch[]; activeQuestions?: string;
    candidate?: WorkbenchCandidate; lastAdoption?: WorkbenchAdoption; interrupted?: boolean;
    cardDraft?: WorkbenchCardDraft;
    digest?: WorkbenchDigest; stages?: WorkbenchStageArchive[];
};

export const emptyWorkbench = (charId: string): Workbench => ({
    charId, revision: null, input: '', turns: [], events: [], eventDraft: { title: '', text: '' }, questions: [],
});

export function snapshotWorkbenchStage(workspace: Workbench): WorkbenchStage {
    const { input, turns, events, eventDraft, questions, activeQuestions, candidate, lastAdoption } = workspace;
    return structuredClone({ input, turns, events, eventDraft, questions, activeQuestions, candidate, lastAdoption });
}

export function cardDraftConflict(draft: WorkbenchCardDraft, current: CardText) {
    return cardFields.some(field => draft.text[field] !== draft.base[field]
        && current[field] !== draft.base[field] && current[field] !== draft.text[field])
        ? '正式卡已在其他页面修改，手动稿已保留。请对照最新正式卡，或放弃手动稿后重新编辑。' : '';
}

export function saveWorkbenchCard(workspace: Workbench, char: CharacterProfile) {
    const draft = workspace.cardDraft;
    if (!draft || workspace.charId !== char.id) throw Error('没有可保存的正式卡手动稿');
    const problem = cardDraftConflict(draft, readCardText(char));
    if (problem) throw Error(problem);
    const patch = Object.fromEntries(cardFields.filter(field => draft.text[field] !== draft.base[field])
        .map(field => [field, draft.text[field]]));
    return { character: { ...char, ...patch }, workspace: { ...workspace, cardDraft: undefined } };
}

export function workbenchMaterials(workspace: Workbench) {
    return [
        ...workspace.events.map(event => ({
            ref: { kind: 'event' as const, id: event.id, version: event.version },
            title: event.title, text: event.text, included: event.includedVersion === event.version,
            answerSource: undefined,
        })),
        ...workspace.questions.flatMap(batch => batch.questions.filter(question => question.status === 'answered')
            .map(question => ({
                ref: { kind: 'answer' as const, id: question.id, version: question.version },
                title: question.text, text: question.answer, kind: question.kind,
                included: question.includedVersion === question.version,
                answerSource: question.answerSource,
            }))),
    ];
}

const sameMaterial = (a: MaterialRef, b: MaterialRef) => a.kind === b.kind && a.id === b.id && a.version === b.version;

export function candidateConflict(workspace: Workbench, candidate: WorkbenchCandidate, current: CardText) {
    if (cardFields.some(field => candidate.after[field] !== undefined && candidate.base[field] !== current[field])) {
        return '正式角色卡的同一字段已修改。请基于当前内容重新生成并对比。';
    }
    const materials = workbenchMaterials(workspace);
    if (candidate.materials.some(ref => !materials.some(material => sameMaterial(material.ref, ref)))) {
        return '本轮使用的事件或回答已修改。请用最新材料重新生成。';
    }
    return '';
}

function updateIncluded(workspace: Workbench, changes: WorkbenchAdoption['materials'], undo: boolean): Workbench {
    const update = <T extends MaterialVersion>(row: T, kind: MaterialRef['kind']): T => {
        const ref = changes.find(change => change.kind === kind && change.id === row.id && change.version === row.version);
        if (!ref || (undo && row.includedVersion !== row.version)) return row;
        return { ...row, includedVersion: undo ? ref.previousVersion : ref.version };
    };
    return {
        ...workspace,
        events: workspace.events.map(row => update(row, 'event')),
        questions: workspace.questions.map(batch => ({ ...batch, questions: batch.questions.map(row => update(row, 'answer')) })),
    };
}

export function adoptWorkbenchCandidate(workspace: Workbench, char: CharacterProfile, id: string) {
    const candidate = workspace.candidate;
    if (!candidate || candidate.id !== id || candidate.charId !== char.id) throw Error('这个候选已失效');
    const current = readCardText(char), problem = candidateConflict(workspace, candidate, current);
    if (problem) throw Error(problem);
    const before: CardChange = {}, after: CardChange = {};
    for (const field of cardFields) {
        const value = candidate.after[field];
        if (typeof value !== 'string' || value === current[field]) continue;
        before[field] = current[field];
        after[field] = value;
    }
    if (!Object.keys(after).length) throw Error('候选没有可采纳的修改');
    const questions = workspace.questions.flatMap(batch => batch.questions);
    const materials = candidate.adopted.filter(ref => candidate.materials.some(source => sameMaterial(source, ref)))
        .map(ref => {
            const row = (ref.kind === 'event' ? workspace.events : questions).find(item => item.id === ref.id);
            return { ...ref, previousVersion: row?.includedVersion };
        });
    return {
        character: { ...char, ...after },
        workspace: {
            ...updateIncluded(workspace, materials, false), candidate: undefined,
            turns: workspace.turns.map(turn => turn.id === id ? { ...turn, candidateStatus: 'applied' as const } : turn),
            lastAdoption: { id, before, after, materials },
        },
    };
}

export function undoWorkbenchAdoption(workspace: Workbench, char: CharacterProfile, id: string) {
    const adoption = workspace.lastAdoption;
    if (!adoption || adoption.id !== id) throw Error('本次采纳已不可撤回');
    const current = readCardText(char);
    if (cardFields.some(field => adoption.after[field] !== undefined && adoption.after[field] !== current[field])) {
        throw Error('角色卡已再次修改。可通过新候选逐项核对。');
    }
    return {
        character: { ...char, ...adoption.before },
        workspace: {
            ...updateIncluded(workspace, adoption.materials, true), lastAdoption: undefined,
            turns: workspace.turns.map(turn => turn.id === id ? { ...turn, candidateStatus: 'undone' as const } : turn),
        },
    };
}

export function workbenchDiff(before: string, after: string) {
    const original = Array.from(before), revised = Array.from(after);
    let start = 0, end = 0;
    while (start < Math.min(original.length, revised.length) && original[start] === revised[start]) start++;
    while (start + end < Math.min(original.length, revised.length)
        && original[original.length - 1 - end] === revised[revised.length - 1 - end]) end++;
    return {
        lead: original.slice(0, start).join(''), tail: original.slice(original.length - end).join(''),
        removed: original.slice(start, original.length - end).join(''), added: revised.slice(start, revised.length - end).join(''),
    };
}

export function restoreWorkbench(row: Workbench): Workbench | undefined {
    if (!row || typeof row.charId !== 'string' || typeof row.input !== 'string'
        || typeof row.eventDraft?.title !== 'string' || typeof row.eventDraft?.text !== 'string'
        || !Array.isArray(row.events) || !row.events.every(event => typeof event?.title === 'string' && typeof event.text === 'string')
        || !Array.isArray(row.turns) || !row.turns.every(turn => typeof turn?.text === 'string')
        || !Array.isArray(row.questions) || !row.questions.every(batch => Array.isArray(batch?.questions)
            && batch.questions.every(question => typeof question?.text === 'string' && typeof question.answer === 'string'
                && (question.answerSource === undefined || validAnswerSource(question.answerSource))))) return;
    if (row.cardDraft && cardFields.some(field => typeof row.cardDraft?.base?.[field] !== 'string'
        || typeof row.cardDraft?.text?.[field] !== 'string')) return;
    const candidate = row.candidate;
    if (candidate && (candidate.charId !== row.charId || !candidate.base || !candidate.after
        || cardFields.some(field => typeof candidate.base[field] !== 'string'
            || candidate.after[field] !== undefined && typeof candidate.after[field] !== 'string')
        || !Array.isArray(candidate.materials) || !Array.isArray(candidate.adopted))) return;
    if (row.lastAdoption && (!row.lastAdoption.before || !row.lastAdoption.after || !Array.isArray(row.lastAdoption.materials)
        || cardFields.some(field => [row.lastAdoption!.before[field], row.lastAdoption!.after[field]]
            .some(value => value !== undefined && typeof value !== 'string')))) return;
    const validDigest = (digest: WorkbenchDigest) => digest && typeof digest.id === 'string' && digest.charId === row.charId
        && typeof digest.summary === 'string' && cardFields.every(field => typeof digest.base?.[field] === 'string' && typeof digest.after?.[field] === 'string')
        && digest.source && !!restoreWorkbench({ ...digest.source, charId: row.charId, revision: null, digest: undefined, stages: undefined });
    if (row.digest && !validDigest(row.digest)) return;
    if (row.stages && (!Array.isArray(row.stages) || !row.stages.every(stage => validDigest(stage)
        && (stage.restored === undefined || typeof stage.restored === 'boolean')))) return;
    return { charId: row.charId, revision: crypto.randomUUID(), input: row.input, turns: row.turns,
        events: row.events, eventDraft: row.eventDraft, questions: row.questions, activeQuestions: row.activeQuestions,
        candidate, lastAdoption: row.lastAdoption, cardDraft: row.cardDraft, digest: row.digest, stages: row.stages, interrupted: false };
}
