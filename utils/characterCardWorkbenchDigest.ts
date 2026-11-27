import type { CharacterProfile } from '../types';
import { cardFields, readCardText, type CardText, type Workbench, type WorkbenchDigest, type WorkbenchStage } from './characterCardWorkbenchModel';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const hasWorkbenchStage = (stage: WorkbenchStage) => !!(stage.turns.length || stage.events.length || stage.questions.length
    || stage.input.trim() || stage.eventDraft.title.trim() || stage.eventDraft.text.trim() || stage.candidate || stage.lastAdoption);

export function workbenchDigestConflict(digest: WorkbenchDigest, current: CardText) {
    return cardFields.some(field => current[field] !== digest.base[field])
        ? '正式卡在消化后已修改。请重新消化并核对，原资料不会清理。' : '';
}

// Remove only the exact versions reviewed in this digest; edits and additions stay active.
function remaining<T extends { id: string }>(current: T[], source: T[]) {
    return current.filter(row => !source.some(old => old.id === row.id && same(old, row)));
}

export function acceptWorkbenchDigest(workspace: Workbench, character: CharacterProfile, id: string) {
    const digest = workspace.digest;
    if (!digest || digest.id !== id || digest.charId !== character.id || workspace.charId !== character.id) throw Error('本次消化预览已失效');
    if (workspace.cardDraft) throw Error('请先保存或放弃正式卡手动稿，再确认消化');
    const problem = workbenchDigestConflict(digest, readCardText(character));
    if (problem) throw Error(problem);
    const source = digest.source;
    const questions = workspace.questions.flatMap(batch => {
        const old = source.questions.find(row => row.id === batch.id);
        if (!old) return [batch];
        const kept = remaining(batch.questions, old.questions);
        // Preserve a changed batch header too, even if all its question versions were reviewed.
        return kept.length || !same({ ...batch, questions: [] }, { ...old, questions: [] }) ? [{ ...batch, questions: kept }] : [];
    });
    return {
        character: { ...character, ...digest.after },
        workspace: { ...workspace, digest: undefined, stages: [...(workspace.stages || []), digest],
            turns: remaining(workspace.turns, source.turns), events: remaining(workspace.events, source.events), questions,
            activeQuestions: questions.some(batch => batch.id === workspace.activeQuestions) ? workspace.activeQuestions : questions.at(-1)?.id,
            input: workspace.input === source.input ? '' : workspace.input,
            eventDraft: same(workspace.eventDraft, source.eventDraft) ? { title: '', text: '' } : workspace.eventDraft,
            candidate: same(workspace.candidate, source.candidate) ? undefined : workspace.candidate,
            lastAdoption: same(workspace.lastAdoption, source.lastAdoption) ? undefined : workspace.lastAdoption,
        },
    };
}

const mergeMissing = <T extends { id: string }>(active: T[], old: T[]) => [
    ...old.filter(row => !active.some(item => item.id === row.id)), ...active,
];

// Restoring materials never rolls back a formal identity, newer drafts, or newer material versions.
export function restoreWorkbenchStage(workspace: Workbench, id: string): Workbench {
    const archive = workspace.stages?.find(stage => stage.id === id);
    if (!archive || archive.restored) throw Error('该阶段已恢复或不存在');
    const source = archive.source;
    const questions = mergeMissing(workspace.questions, source.questions).map(batch => {
        const old = source.questions.find(row => row.id === batch.id);
        return old ? { ...batch, questions: mergeMissing(batch.questions, old.questions) } : batch;
    });
    return { ...workspace,
        turns: mergeMissing(workspace.turns, source.turns), events: mergeMissing(workspace.events, source.events), questions,
        input: workspace.input || source.input,
        eventDraft: workspace.eventDraft.id || workspace.eventDraft.title || workspace.eventDraft.text ? workspace.eventDraft : source.eventDraft,
        activeQuestions: workspace.activeQuestions || source.activeQuestions,
        candidate: workspace.candidate || source.candidate, lastAdoption: workspace.lastAdoption || source.lastAdoption,
        stages: workspace.stages!.map(stage => stage.id === id ? { ...stage, restored: true } : stage),
    };
}
