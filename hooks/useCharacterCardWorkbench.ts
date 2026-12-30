import { useEffect, useRef, useState } from 'react';
import type { APIConfig, CharacterProfile } from '../types';
import { DB } from '../utils/db';
import { withCreationRunLock } from '../utils/creationRunLock';
import { isManualRelayEnabled } from '../utils/manualModelRelay';
import { apiDiagnosticErrorSummary, settleApiDiagnostic } from '../utils/apiCallDiagnostics';
import { requestWorkbench, readWorkbenchDigest, readWorkbenchProposal, readWorkbenchQuestions, type WorkbenchRequest } from '../utils/characterCardWorkbench';
import { requestWorkbenchAnswer } from '../utils/characterCardWorkbenchAnswer';
import { describeDialogueApi, resolveDialogueApi } from '../utils/characterApi';
import { acceptWorkbenchDigest, restoreWorkbenchStage } from '../utils/characterCardWorkbenchDigest';
import { adoptWorkbenchCandidate, announceWorkbenchCharacter, candidateConflict, emptyWorkbench, readCardText, saveWorkbenchCard, undoWorkbenchAdoption, WORKBENCH_TARGET_KEY, type CardText, type Workbench } from '../utils/characterCardWorkbenchModel';
import { useSavedWorkbenchCard } from './useSavedWorkbenchCard';

type Session = { workspace: Workbench; revision: string | null; dirty: boolean; failure?: string; pending: Promise<boolean> };
type AnswerMode = 'spoken' | 'inner';
type AnswerPreview = { mode: AnswerMode; original: string; text: string; base: CardText; editing: boolean };
type AnswerSession = {
    id: string; session: Session; batchId: string; questionId: string; version: string;
    choosing: boolean; attempt?: AnswerMode; requestBase?: CardText; preview?: AnswerPreview; replacing: boolean; error?: string;
    pendingSwitch?: { batchId: string; questionId: string; version: string };
};
const message = (error: unknown) => error instanceof Error ? error.message : '本次操作未完成';
const sameCard = (a: CardText, b: CardText) => a.systemPrompt === b.systemPrompt && a.worldview === b.worldview;
const activeBatch = (workspace: Workbench) => workspace.questions.find(row => row.id === workspace.activeQuestions) ?? workspace.questions.at(-1);
const answerQuestion = (workspace: Workbench, target: Pick<AnswerSession, 'batchId' | 'questionId' | 'version'>) => {
    return workspace.questions.find(row => row.id === target.batchId)?.questions.find(row => row.id === target.questionId && row.version === target.version);
};

export function useCharacterCardWorkbench(input: {
    enabled: boolean; characters: CharacterProfile[]; api: APIConfig;
}) {
    const [targetId, setTargetId] = useState(() => {
        try { return localStorage.getItem(WORKBENCH_TARGET_KEY) || ''; } catch { return ''; }
    });
    const [workspace, setWorkspace] = useState<Workbench>();
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);
    const [applying, setApplying] = useState(false);
    const [partial, setPartial] = useState('');
    const [unsaved, setUnsaved] = useState(false);
    const [saveFailed, setSaveFailed] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [answer, setAnswer] = useState<AnswerSession>();
    const sessions = useRef(new Map<string, Session>());
    const selected = useRef<Session>();
    const runner = useRef<AbortController>();
    const answerRunner = useRef<AbortController>();
    const answerRef = useRef<AnswerSession>();
    const adoptionLock = useRef(false);
    const alive = useRef(false);
    const latest = useRef(input);
    latest.current = input;

    const stop = () => runner.current?.abort();
    const publishAnswer = (value: AnswerSession | undefined) => {
        answerRef.current = value;
        if (alive.current) setAnswer(value);
    };
    const dismissAnswer = () => {
        answerRunner.current?.abort();
        publishAnswer(undefined);
    };
    useEffect(() => {
        alive.current = true;
        return () => { alive.current = false; dismissAnswer(); stop(); };
    }, []);

    const publish = (session: Session) => {
        if (alive.current && selected.current === session) {
            setWorkspace(session.workspace);
            setUnsaved(session.dirty);
        }
    };

    const persist = (session: Session): Promise<boolean> => {
        session.pending = session.pending.then(async () => {
            if (!session.dirty) return true;
            const snapshot = session.workspace;
            try {
                const saved = await DB.transactCharacterWorkbench(snapshot.charId, session.revision, () => ({ workspace: snapshot }));
                session.revision = saved.workspace.revision;
                if (session.workspace === snapshot) {
                    const failure = session.failure;
                    session.failure = undefined;
                    if (failure && selected.current === session) setNotice(old => old === failure ? '' : old);
                    session.workspace = saved.workspace;
                    session.dirty = false;
                    if (selected.current === session) setSaveFailed(false);
                    publish(session);
                }
                return true;
            } catch (error) {
                session.failure = message(error);
                if (alive.current && selected.current === session) {
                    setNotice(message(error));
                    setUnsaved(true);
                    setSaveFailed(true);
                }
                return false;
            }
        });
        return session.pending;
    };
    const change = (session: Session, edit: (current: Workbench) => Workbench) => {
        session.workspace = edit(session.workspace);
        const currentAnswer = answerRef.current;
        if (currentAnswer?.session === session && !answerQuestion(session.workspace, currentAnswer)) dismissAnswer();
        session.dirty = true;
        publish(session);
        return persist(session);
    };
    const edit = (apply: (current: Workbench) => Workbench) => {
        if (selected.current && !adoptionLock.current && latest.current.enabled) void change(selected.current, apply);
    };

    const allowed = !!targetId && input.characters.some(char => char.id === targetId);
    const card = useSavedWorkbenchCard(input.characters.find(char => char.id === targetId), input.enabled && allowed);
    useEffect(() => {
        let active = true;
        selected.current = undefined;
        setWorkspace(undefined);
        setUnsaved(false);
        setSaveFailed(false);
        setLoadError('');
        setNotice('');
        if (!allowed || !input.enabled) return;
        const cached = sessions.current.get(targetId);
        if (cached?.dirty) {
            selected.current = cached;
            if (cached.failure) { setNotice(cached.failure); setSaveFailed(true); }
            publish(cached);
        } else {
            void DB.getCharacterWorkbench(targetId).then(stored => {
                if (!active) return;
                const value = stored ?? emptyWorkbench(targetId);
                const session = { workspace: value, revision: value.revision, dirty: false, pending: Promise.resolve(true) };
                sessions.current.set(targetId, session);
                selected.current = session;
                publish(session);
                if (value.interrupted) setNotice('上次生成已中断，完整候选和输入仍可继续使用');
            }).catch(error => { if (active) setLoadError(message(error)); });
        }
        return () => { active = false; };
    }, [targetId, allowed, input.enabled, loadAttempt]);

    useEffect(() => { dismissAnswer(); stop(); }, [input.enabled, targetId, allowed]);
    useEffect(() => {
        const target = answerRef.current;
        const base = target?.requestBase ?? target?.preview?.base;
        if (base && card.current && !sameCard(base, card.current)) {
            dismissAnswer();
            setNotice('正式卡已更新，请根据最新人设重新让 TA 回答');
        }
    }, [card.current?.systemPrompt, card.current?.worldview]);
    useEffect(() => {
        const invalidate = () => {
            dismissAnswer();
            stop();
            selected.current = undefined;
            sessions.current.clear();
            setWorkspace(undefined);
            setUnsaved(false);
            setSaveFailed(false);
            setTargetId('');
            setNotice('存档已变化，请重新选择创作角色');
        };
        window.addEventListener('personal-memory-reset', invalidate);
        return () => window.removeEventListener('personal-memory-reset', invalidate);
    }, []);

    const select = (id: string) => {
        if (adoptionLock.current || id === targetId) return;
        dismissAnswer();
        stop();
        selected.current = undefined;
        setNotice('');
        setPartial('');
        setTargetId(id);
        try { localStorage.setItem(WORKBENCH_TARGET_KEY, id); } catch { /* Selection remains usable in memory. */ }
    };

    const reloadSaved = async () => {
        const session = selected.current;
        if (!session || runner.current || adoptionLock.current) return;
        adoptionLock.current = true;
        setApplying(true);
        try {
            await session.pending;
            const stored = await DB.getCharacterWorkbench(session.workspace.charId);
            if (selected.current !== session || !latest.current.enabled) return;
            dismissAnswer();
            const value = stored ?? emptyWorkbench(session.workspace.charId);
            session.workspace = value;
            session.revision = value.revision;
            session.dirty = false;
            setSaveFailed(false);
            setNotice('已载入保存的工作区');
            publish(session);
        } catch (error) {
            if (selected.current === session) setNotice(message(error));
        } finally {
            adoptionLock.current = false;
            if (alive.current) setApplying(false);
        }
    };

    const isAnswerCurrent = (target: AnswerSession) => alive.current && latest.current.enabled
        && answerRef.current?.id === target.id && selected.current === target.session
        && latest.current.characters.some(char => char.id === target.session.workspace.charId)
        && !!answerQuestion(target.session.workspace, target);

    const openAnswer = (batchId: string, questionId: string, version: string, discardPrevious = false) => {
        const session = selected.current;
        if (!session || !latest.current.enabled || adoptionLock.current || (runner.current && !answerRunner.current)) return;
        if (session.workspace.cardDraft) { setNotice('请先保存正式卡手动稿或放弃手动稿，再让 TA 回答'); return; }
        if (activeBatch(session.workspace)?.id !== batchId) return;
        const target: AnswerSession = { id: crypto.randomUUID(), session,
            batchId, questionId, version, choosing: true, replacing: false };
        if (!answerQuestion(session.workspace, target)) return;
        const previous = answerRef.current;
        if (previous && isAnswerCurrent(previous)) {
            if (previous.batchId === batchId && previous.questionId === questionId) return;
            if ((previous.preview || previous.attempt) && !discardPrevious) {
                publishAnswer({ ...previous, pendingSwitch: { batchId, questionId, version } });
                return;
            }
            if (discardPrevious && (previous.pendingSwitch?.batchId !== batchId || previous.pendingSwitch?.questionId !== questionId
                || previous.pendingSwitch?.version !== version)) return;
        }
        dismissAnswer();
        publishAnswer(target);
    };

    const updateAnswer = (id: string, apply: (current: AnswerSession) => AnswerSession) => {
        const current = answerRef.current;
        if (current?.id === id && isAnswerCurrent(current) && !adoptionLock.current) publishAnswer(apply(current));
    };

    const askAnswer = async (id: string, mode: AnswerMode) => {
        const target = answerRef.current;
        if (!target || target.id !== id || !isAnswerCurrent(target) || runner.current || adoptionLock.current
            || activeBatch(target.session.workspace)?.id !== target.batchId || !target.choosing) return;
        if (target.session.workspace.cardDraft) { setNotice('请先保存正式卡手动稿或放弃手动稿，再让 TA 回答'); return; }
        const question = answerQuestion(target.session.workspace, target);
        if (!question) return;
        const source = latest.current;
        const controller = new AbortController();
        runner.current = controller;
        answerRunner.current = controller;
        const relay = isManualRelayEnabled();
        const check = () => {
            controller.signal.throwIfAborted();
            if (!isAnswerCurrent(target)) throw new DOMException('作答已中断', 'AbortError');
        };
        publishAnswer({ ...target, attempt: mode, choosing: false, replacing: false, pendingSwitch: undefined, error: undefined });
        setBusy(true);
        setNotice('');
        setPartial('');
        try {
            await withCreationRunLock(`card-workbench:${target.session.workspace.charId}`, controller.signal, async () => {
                const character = await DB.getCharacter(target.session.workspace.charId);
                check();
                if (!character) throw Error('角色已删除');
                const base = readCardText(character);
                if (latest.current.api !== source.api || isManualRelayEnabled() !== relay) throw Error('生成来源已更改，请重新发送');
                const model = resolveDialogueApi(source.api, character);
                const destination = relay ? '手动外部接力（由你自行复制）' : describeDialogueApi(model);
                const rotationHint = !relay && !character.dialogueApi ? '\n如启用主 API 轮询，将按你的主 API 配置使用渠道。' : '';
                if (!window.confirm(`确定让 ${character.name} ${mode === 'inner' ? '内心作答' : '本人作答'}？
本次将提供角色名、正式卡设定与世界观、当前问题和作答形式。
使用：${destination}${rotationHint}`)) {
                    updateAnswer(id, current => ({ ...current, attempt: undefined, choosing: true, requestBase: undefined }));
                    return;
                }
                check();
                updateAnswer(id, current => ({ ...current, requestBase: base }));
                const text = await requestWorkbenchAnswer({ character, question: question.text, mode, api: source.api,
                    signal: controller.signal });
                check();
                const saved = await DB.getCharacter(character.id);
                if (!saved || !sameCard(base, readCardText(saved))) throw Error('正式卡已更新，请按最新人设重新作答');
                if (!text.trim() || text.length > 12_000) throw Error('回答为空或超出 12000 字，请重新生成');
                updateAnswer(id, current => ({ ...current, attempt: undefined, requestBase: undefined,
                    preview: { mode, original: text, text, base, editing: false }, error: undefined }));
            });
        } catch (error) {
            const cancelled = controller.signal.aborted || error instanceof Error && error.name === 'AbortError';
            if (!cancelled) console.error('[CharacterCardWorkbench] 问卷作答失败', error);
            updateAnswer(id, current => ({ ...current, attempt: undefined, requestBase: undefined, choosing: true,
                error: cancelled ? '已停止本次作答' : apiDiagnosticErrorSummary(error) || message(error) }));
        } finally {
            if (answerRunner.current === controller) answerRunner.current = undefined;
            if (runner.current === controller) {
                runner.current = undefined;
                if (alive.current) setBusy(false);
            }
        }
    };

    const acceptAnswer = async (id: string, replace = false) => {
        const target = answerRef.current;
        const preview = target?.preview;
        if (!target || target.id !== id || !isAnswerCurrent(target) || !preview || target.choosing || runner.current || adoptionLock.current
            || activeBatch(target.session.workspace)?.id !== target.batchId) return;
        const text = preview.text;
        if (!text.trim() || text.length > 12_000) return;
        const session = target.session;
        const question = answerQuestion(session.workspace, target);
        if (!question) return;
        if ((question.answer || question.status === 'answered') && !replace) {
            publishAnswer({ ...target, replacing: true });
            return;
        }
        if (replace && !target.replacing) return;
        adoptionLock.current = true;
        setApplying(true);
        setNotice('');
        try {
            if (!await persist(session)) throw Error('当前工作区保存失败，请重试保存后再采纳');
            if (!isAnswerCurrent(target)) return;
            const saved = await DB.transactCharacterWorkbench(session.workspace.charId, session.revision, (state, character) => {
                if (!isAnswerCurrent(target)) throw new DOMException('作答已关闭', 'AbortError');
                if (!sameCard(preview.base, readCardText(character))) throw Error('正式卡已更新，请按最新人设重新作答');
                if (!answerQuestion(state, target)) throw Error('原回答或问题已变化，请重新打开该题');
                return { workspace: { ...state, questions: state.questions.map(batch => batch.id === target.batchId
                    ? { ...batch, questions: batch.questions.map(row => row.id === target.questionId
                        ? { ...row, answer: text, status: 'answered' as const, version: crypto.randomUUID(),
                            answerSource: { mode: preview.mode, edited: text !== preview.original } }
                        : row) } : batch) } };
            });
            session.workspace = saved.workspace;
            session.revision = saved.workspace.revision;
            publish(session);
            if (answerRef.current?.id === id) dismissAnswer();
            if (alive.current && selected.current === session && latest.current.enabled) setNotice('回答已采纳，可用于完善角色');
        } catch (error) {
            if (isAnswerCurrent(target)) {
                console.error('[CharacterCardWorkbench] 采纳问卷作答失败', error);
                publishAnswer({ ...target, replacing: false, error: message(error) });
                if (message(error).includes('工作区已在其他页面或备份中更新')) {
                    setNotice(message(error));
                    setSaveFailed(true);
                }
            }
        } finally {
            adoptionLock.current = false;
            if (alive.current) setApplying(false);
        }
    };

    const generate = async (request: WorkbenchRequest) => {
        const session = selected.current;
        if (!session || runner.current || adoptionLock.current || !latest.current.enabled) return;
        if (session.workspace.cardDraft) { setNotice('请先保存正式卡手动稿或放弃手动稿，再继续创作'); return; }
        const controller = new AbortController();
        runner.current = controller;
        const snapshot = session.workspace;
        const relay = isManualRelayEnabled();
        const check = () => {
            controller.signal.throwIfAborted();
            if (!alive.current || selected.current !== session || !latest.current.enabled) {
                throw new DOMException('生成已中断', 'AbortError');
            }
        };
        let diagnostic: unknown;
        setBusy(true);
        setNotice('');
        setPartial('');
        try {
            await withCreationRunLock(`card-workbench:${snapshot.charId}`, controller.signal, async () => {
                const char = await DB.getCharacter(snapshot.charId);
                check();
                if (!char) throw Error('角色已删除');
                if ((request.kind === 'chat' || request.kind === 'materials') && request.useCandidate && snapshot.candidate
                    && candidateConflict(snapshot, snapshot.candidate, readCardText(char))) {
                    throw Error('待采纳候选已过期，请取消沿用候选并基于最新正式卡创作');
                }
                if (!await change(session, state => ({ ...state, interrupted: true }))) throw Error('未能保存输入，生成尚未发送');
                check();
                if (latest.current.api !== input.api || isManualRelayEnabled() !== relay) {
                    throw Error('生成来源已更改，请重新发送');
                }
                diagnostic = await requestWorkbench({ request, character: char, workspace: snapshot, api: input.api, signal: controller.signal,
                    onDelta: text => { if (selected.current === session && !controller.signal.aborted) setPartial(text); },
                });
                check();
                const currentCard = await DB.getCharacter(snapshot.charId);
                check();
                if (!currentCard || currentCard.name !== char.name || !sameCard(readCardText(currentCard), readCardText(char))) {
                    throw Error('角色或正式卡已改变，请按最新人设重新创作');
                }
                if (request.kind === 'digest') {
                    const digest = readWorkbenchDigest(diagnostic, char, snapshot);
                    if (!await change(session, state => ({ ...state, digest, interrupted: false }))) throw Error('消化预览已留在本页，保存失败；原资料未清理');
                } else if (request.kind === 'questions') {
                    const batch = readWorkbenchQuestions(diagnostic, request, snapshot, char);
                    if (!await change(session, state => ({ ...state, questions: [...state.questions, batch], activeQuestions: batch.id, interrupted: false }))) {
                        throw Error('问卷已留在本页，保存失败');
                    }
                } else {
                    const result = readWorkbenchProposal(diagnostic, char, request.materials);
                    if (!await change(session, state => {
                        const turns = result.candidate && state.candidate ? state.turns.map(turn => turn.id === state.candidate!.id
                            ? { ...turn, candidateStatus: 'replaced' as const } : turn) : state.turns;
                        return {
                            ...state, candidate: result.candidate ?? state.candidate,
                            input: request.kind === 'chat' && state.input === snapshot.input ? '' : state.input,
                            interrupted: false, turns: [...turns,
                                { id: crypto.randomUUID(), role: 'user', text: request.instruction },
                                { id: result.candidate?.id || crypto.randomUUID(), role: 'assistant', text: result.reply,
                                    ...(result.candidate ? { candidateStatus: 'pending' } : {}) }],
                        };
                    })) throw Error('结果已留在本页，保存失败');
                }
                settleApiDiagnostic(diagnostic, 'success', '创作结果校验／保存');
                if (selected.current === session) setPartial('');
            });
        } catch (error) {
            const cancelled = controller.signal.aborted || error instanceof Error && error.name === 'AbortError';
            settleApiDiagnostic(diagnostic, cancelled ? 'cancelled' : 'failure', '创作结果校验／保存', message(error));
            if (alive.current && selected.current === session) {
                setNotice(cancelled ? '生成已中断，完整候选和输入已保留' : apiDiagnosticErrorSummary(error) || message(error));
                if (!cancelled && session.workspace.interrupted) void change(session, state => ({ ...state, interrupted: false }));
            }
        } finally {
            if (runner.current === controller) {
                runner.current = undefined;
                if (alive.current) setBusy(false);
            }
        }
    };

    const commit = async (kind: 'adopt' | 'undo' | 'manual' | 'digest' | 'restore', id = '') => {
        const session = selected.current;
        if (!session || runner.current || adoptionLock.current || !latest.current.enabled) return;
        if (kind !== 'manual' && kind !== 'restore' && session.workspace.cardDraft) { setNotice('请先保存正式卡手动稿或放弃手动稿'); return; }
        adoptionLock.current = true;
        setApplying(true);
        setNotice('');
        try {
            if (!await persist(session)) return;
            if (selected.current !== session || !latest.current.enabled) return;
            const saved = await DB.transactCharacterWorkbench(session.workspace.charId, session.revision, (state, character) =>
                kind === 'manual' ? saveWorkbenchCard(state, character)
                    : kind === 'digest' ? acceptWorkbenchDigest(state, character, id)
                    : kind === 'restore' ? { workspace: restoreWorkbenchStage(state, id) }
                    : kind === 'undo' ? undoWorkbenchAdoption(state, character, id) : adoptWorkbenchCandidate(state, character, id));
            session.workspace = saved.workspace;
            session.revision = saved.workspace.revision;
            const currentAnswer = answerRef.current;
            if (currentAnswer?.session === session && !answerQuestion(session.workspace, currentAnswer)) dismissAnswer();
            publish(session);
            if (saved.character) announceWorkbenchCharacter(saved.character.id);
            if (selected.current === session) setNotice({ manual: '正式卡已保存，后续创作将读取这份内容',
                digest: '正式卡已保存，本阶段原文已归档；期间新增或修改的材料仍留在工作区',
                restore: '阶段资料已恢复，正式卡和当前较新内容未改动', undo: '已撤回本次采纳', adopt: '已采纳并更新正式角色卡' }[kind]);
        } catch (error) {
            if (selected.current === session) setNotice(message(error));
        } finally {
            adoptionLock.current = false;
            if (alive.current) setApplying(false);
        }
    };
    return { targetId: allowed ? targetId : '', workspace, notice, busy, applying, partial, unsaved, saveFailed, card,
        loadError, retryLoad: () => setLoadAttempt(value => value + 1),
        answer: answer && isAnswerCurrent(answer) ? answer : undefined, openAnswer, askAnswer, updateAnswer, acceptAnswer, dismissAnswer,
        saveCard: () => commit('manual'), acceptDigest: (id: string) => commit('digest', id), restoreStage: (id: string) => commit('restore', id),
        adopt: (id: string, undo = false) => commit(undo ? 'undo' : 'adopt', id),
        select, edit, generate, stop, reloadSaved, retrySave: () => { if (selected.current) { setNotice(''); void persist(selected.current); } },
    };
}
