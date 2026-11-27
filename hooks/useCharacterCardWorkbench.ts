import { useEffect, useRef, useState } from 'react';
import type { APIConfig, CharacterProfile } from '../types';
import { DB } from '../utils/db';
import { withCreationRunLock } from '../utils/creationRunLock';
import { isManualRelayEnabled } from '../utils/manualModelRelay';
import { apiDiagnosticErrorSummary, settleApiDiagnostic } from '../utils/apiCallDiagnostics';
import { requestWorkbench, readWorkbenchDigest, readWorkbenchProposal, readWorkbenchQuestions, type WorkbenchRequest } from '../utils/characterCardWorkbench';
import { acceptWorkbenchDigest, restoreWorkbenchStage } from '../utils/characterCardWorkbenchDigest';
import { adoptWorkbenchCandidate, announceWorkbenchCharacter, candidateConflict, emptyWorkbench, readCardText, saveWorkbenchCard, undoWorkbenchAdoption, WORKBENCH_TARGET_KEY, type Workbench } from '../utils/characterCardWorkbenchModel';
import { useSavedWorkbenchCard } from './useSavedWorkbenchCard';

type Session = { workspace: Workbench; revision: string | null; dirty: boolean; pending: Promise<boolean> };
const message = (error: unknown) => error instanceof Error ? error.message : '本次操作未完成';

export function useCharacterCardWorkbench(input: { enabled: boolean; characters: CharacterProfile[]; api: APIConfig }) {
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
    const sessions = useRef(new Map<string, Session>());
    const selected = useRef<Session>();
    const runner = useRef<AbortController>();
    const adoptionLock = useRef(false);
    const alive = useRef(false);
    const latest = useRef(input);
    latest.current = input;

    const stop = () => runner.current?.abort();
    useEffect(() => {
        alive.current = true;
        return () => { alive.current = false; stop(); };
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
                    session.workspace = saved.workspace;
                    session.dirty = false;
                    if (selected.current === session) setSaveFailed(false);
                    publish(session);
                }
                return true;
            } catch (error) {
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
        if (!allowed || !input.enabled) return;
        const cached = sessions.current.get(targetId);
        if (cached?.dirty) {
            selected.current = cached;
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
            }).catch(error => { if (active) setNotice(message(error)); });
        }
        return () => { active = false; };
    }, [targetId, allowed, input.enabled]);

    useEffect(() => { stop(); }, [input.enabled, targetId, allowed]);
    useEffect(() => {
        const invalidate = () => {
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
                check();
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
        saveCard: () => commit('manual'), acceptDigest: (id: string) => commit('digest', id), restoreStage: (id: string) => commit('restore', id),
        adopt: (id: string, undo = false) => commit(undo ? 'undo' : 'adopt', id),
        select, edit, generate, stop, reloadSaved, retrySave: () => { if (selected.current) { setNotice(''); void persist(selected.current); } },
    };
}
