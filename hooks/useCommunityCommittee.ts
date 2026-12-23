import { useCallback, useEffect, useRef, useState } from 'react';
import { useOS } from '../context/OSContext';
import type { CharacterProfile, CommunityCommitteePractice, CommunityCommitteeSession, MemoryFragment, Message } from '../types';
import { DB, idbRequest, openDB } from '../utils/db';
import { isManualRelayEnabled } from '../utils/manualModelRelay';
import {
  createCommunityCommitteeSession,
  getActiveCommunityCommitteePractice,
  getPendingCommitteeCharIds,
  getValidCommunityCommitteeNotes,
  makeCommunityCommitteeTurn,
  newestCommunityCommitteeFirst,
} from '../utils/communityCommittee';
import {
  persistCommunityCommitteeShare,
  requestCommunityCommitteeCharacter,
  requestCommunityCommitteeSummary,
} from '../utils/communityCommitteeService';

/** Preserve the current character profile and commit the ordinary memory together with its share marker. */
async function commitSharedResult(session: CommunityCommitteeSession, charId: string, messageId: number, memory: MemoryFragment) {
  const db = await openDB();
  return new Promise<CommunityCommitteeSession>((resolve, reject) => {
    const tx = db.transaction(['characters', 'community_committee', 'messages'], 'readwrite');
    const characters = tx.objectStore('characters');
    const meetings = tx.objectStore('community_committee');
    let committed: CommunityCommitteeSession | undefined;
    let failure: unknown;
    tx.oncomplete = () => committed ? resolve(committed) : reject(Error('写回记录未完成。'));
    tx.onabort = () => reject(failure || tx.error || Error('写回记录保存失败。'));
    void Promise.all([
      idbRequest<CharacterProfile | undefined>(characters.get(charId)),
      idbRequest<CommunityCommitteeSession | undefined>(meetings.get(session.id)),
      idbRequest<Message | undefined>(tx.objectStore('messages').get(messageId)),
    ]).then(([character, current, message]) => {
      if (!character) throw Error('该角色已离开会场。');
      if (!current || current.stage !== 'summary' || current.createdAt !== session.createdAt
          || current.report !== session.report || current.reportGeneratedAt !== session.reportGeneratedAt
          || !current.charIds.includes(charId) || current.charIds.length !== session.charIds.length
          || current.charIds.some((id, index) => id !== session.charIds[index])) {
        throw Error('居委会记录已变化，请重新打开后再写回。');
      }
      if (!message || message.charId !== charId || message.metadata?.source !== 'community_committee'
          || message.metadata?.communityCommitteeSessionId !== session.id) throw Error('小结卡已变化，请重新写回。');
      const previousMarker = current.sharedMessageIds?.[charId];
      if (previousMarker && previousMarker !== messageId) throw Error('该角色的写回记录已变化，请重新打开。');
      characters.put({ ...character, memories: [...(character.memories || []).filter(item => item.id !== memory.id), memory] });
      committed = { ...current, updatedAt: Date.now(), sharedMessageIds: { ...current.sharedMessageIds, [charId]: messageId } };
      meetings.put(committed);
    }).catch(error => {
      failure = error;
      try { tx.abort(); } catch { reject(error); }
    });
  });
}

export function useCommunityCommittee() {
  const {
    characters, groups, userProfile, apiConfig, realtimeConfig, memoryPalaceConfig,
    updateCharacter, addToast,
  } = useOS();
  const [sessions, setSessions] = useState<CommunityCommitteeSession[]>([]);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [error, setError] = useState('');
  const sessionsRef = useRef<CommunityCommitteeSession[]>([]);
  const charactersRef = useRef(characters);
  charactersRef.current = characters;
  const runningRef = useRef(false);

  useEffect(() => {
    void DB.getCommunityCommitteeSessions()
      .then(items => {
        const currentIds = new Set(sessionsRef.current.map(item => item.id));
        sessionsRef.current = newestCommunityCommitteeFirst([...sessionsRef.current, ...items.filter(item => !currentIds.has(item.id))]);
        setSessions(sessionsRef.current);
      })
      .catch(cause => {
        console.error('[CommunityCommittee] session read failed:', cause);
        addToast('居委会记录读取失败', 'error');
      });
  }, [addToast]);

  const getCurrent = useCallback((session: CommunityCommitteeSession) =>
    sessionsRef.current.find(item => item.id === session.id) || session, []);

  const persist = useCallback(async (session: CommunityCommitteeSession) => {
    const next = { ...session, updatedAt: Date.now() };
    await DB.saveCommunityCommitteeSession(next);
    sessionsRef.current = newestCommunityCommitteeFirst([next, ...sessionsRef.current.filter(item => item.id !== next.id)]);
    setSessions(sessionsRef.current);
    return next;
  }, []);

  const run = useCallback(async <T,>(label: string, task: () => Promise<T>): Promise<T> => {
    if (runningRef.current) throw new Error('当前操作仍在进行，请稍等。');
    runningRef.current = true;
    setBusy(true);
    setBusyLabel(label);
    setError('');
    try {
      return await task();
    } catch (cause) {
      console.error('[CommunityCommittee] operation failed:', label, cause);
      const message = cause instanceof Error ? cause.message : '操作失败，请重试。';
      setError(message);
      throw cause;
    } finally {
      runningRef.current = false;
      setBusy(false);
      setBusyLabel('');
    }
  }, []);

  const remove = useCallback((id: string) => run('正在删除居委会记录', async () => {
    await DB.deleteCommunityCommitteeSession(id);
    sessionsRef.current = sessionsRef.current.filter(item => item.id !== id);
    setSessions(sessionsRef.current);
  }), [run]);

  const respondPending = useCallback(async (session: CommunityCommitteeSession) => {
    const manual = isManualRelayEnabled();
    let next = session;
    for (const charId of getPendingCommitteeCharIds(next)) {
      const char = charactersRef.current.find(item => item.id === charId);
      if (!char) continue;
      const practice = getActiveCommunityCommitteePractice(next);
      setBusyLabel(practice ? `${char.name} 正在回应练习` : `${char.name} 正在接话`);
      let response: Awaited<ReturnType<typeof requestCommunityCommitteeCharacter>>;
      try {
        response = await requestCommunityCommitteeCharacter({
          char, userProfile, groups, apiConfig, realtimeConfig, session: next,
        });
      } catch (cause) {
        if (charactersRef.current.some(item => item.id === charId)) throw cause;
        console.warn('[CommunityCommittee] unavailable participant response failed:', next.id, charId, cause);
        if (manual) break;
        continue;
      }
      if (!charactersRef.current.some(item => item.id === charId)) {
        if (manual) break;
        continue;
      }
      const turn = makeCommunityCommitteeTurn({
        speakerType: 'character', charId: char.id, speakerName: char.name, ...response,
        ...(practice ? { practice } : {}),
      });
      const notes = practice ? getValidCommunityCommitteeNotes(next) : undefined;
      next = await persist({
        ...next,
        notes: notes ? { ...notes, throughTurnId: turn.id } : undefined,
        turns: [...next.turns, turn],
      });
      if (manual) break;
    }
    return next;
  }, [apiConfig, groups, persist, realtimeConfig, userProfile]);

  const pendingExistingCharIds = useCallback((session: CommunityCommitteeSession) =>
    getPendingCommitteeCharIds(session).filter(charId => charactersRef.current.some(char => char.id === charId)),
  []);

  const startSession = useCallback((input: {
    openingText: string;
    charIds: string[];
    onCreated?: (session: CommunityCommitteeSession) => void;
  }) => run('正在把你的原话说给大家听', async () => {
    const session = await persist(createCommunityCommitteeSession({
      openingText: input.openingText,
      speakerName: userProfile.name || '我',
      charIds: input.charIds.filter(charId => charactersRef.current.some(char => char.id === charId)),
    }));
    input.onCreated?.(session);
    try {
      return await respondPending(session);
    } catch (cause) {
      console.error('[CommunityCommittee] opening responses failed:', session.id, cause);
      setError(`你的原话已经保存，但有人还没来得及回应：${cause instanceof Error ? cause.message : '请稍后继续。'}`);
      return getCurrent(session);
    }
  }), [getCurrent, persist, respondPending, run, userProfile.name]);

  const submitLayer = useCallback((session: CommunityCommitteeSession, content: string, practice?: CommunityCommitteePractice) => run(
    practice ? '正在试说' : '大家正在听你说',
    async () => {
      const current = getCurrent(session);
      if (current.stage !== 'peeling') throw new Error('这次讨论已经结束。');
      if (!content.trim()) throw new Error('先写下你想说的话。');
      if (pendingExistingCharIds(current).length) throw new Error('这一轮还有角色尚未回应，请先继续；练习也可以直接结束。');
      let nextPractice: CommunityCommitteePractice | undefined;
      if (practice) {
        if (!practice.scenario.trim()) throw new Error('先写下想试的情境。');
        if (!current.charIds.includes(practice.charId) || !charactersRef.current.some(char => char.id === practice.charId)) {
          throw new Error('选中的角色已不在会场，可以结束练习后继续议事。');
        }
        nextPractice = { ...practice, scenario: practice.scenario.trim() };
      }
      const turn = makeCommunityCommitteeTurn({
        speakerType: 'user', speakerName: userProfile.name || '我', content,
        ...(nextPractice ? { practice: nextPractice } : {}),
      });
      const notes = nextPractice ? getValidCommunityCommitteeNotes(current) : undefined;
      const withUser = await persist({
        ...current,
        notes: notes ? { ...notes, throughTurnId: turn.id } : undefined,
        turns: [...current.turns, turn],
      });
      try {
        return await respondPending(withUser);
      } catch (cause) {
        console.error('[CommunityCommittee] responses failed:', withUser.id, cause);
        setError(`你说的话已经保存，但有人还没来得及回应：${cause instanceof Error ? cause.message : '请稍后继续。'}`);
        return getCurrent(withUser);
      }
    },
  ), [getCurrent, pendingExistingCharIds, persist, respondPending, run, userProfile.name]);

  const retryPending = useCallback((session: CommunityCommitteeSession) => run(
    '正在请还没说完的人继续',
    async () => {
      const current = getCurrent(session);
      if (!pendingExistingCharIds(current).length) return current;
      return respondPending(current);
    },
  ), [getCurrent, pendingExistingCharIds, respondPending, run]);

  const endPractice = useCallback((session: CommunityCommitteeSession) => run(
    '正在回到议事桌', async () => {
      const current = getCurrent(session);
      if (!getActiveCommunityCommitteePractice(current)) return current;
      const lastTurn = current.turns[current.turns.length - 1];
      return persist({ ...current, practiceEndedAtTurnId: lastTurn.id });
    },
  ), [getCurrent, persist, run]);

  const shareReport = useCallback(async (session: CommunityCommitteeSession) => {
    let next = getCurrent(session);
    let sharedMessageIds = { ...(next.sharedMessageIds || {}) };
    for (const charId of next.charIds) {
      if (sharedMessageIds[charId]) continue;
      const char = charactersRef.current.find(item => item.id === charId);
      if (!char) continue;
      const participantNames = next.charIds
        .map(id => charactersRef.current.find(item => item.id === id)?.name)
        .filter((name): name is string => Boolean(name));
      setBusyLabel(`正在把总结交给 ${char.name}`);
      let result: Awaited<ReturnType<typeof persistCommunityCommitteeShare>>;
      try {
        result = await persistCommunityCommitteeShare({
          char, session: next, participantNames, userProfile, groups, realtimeConfig,
          apiConfig, memoryPalaceConfig,
          isParticipantAvailable: () => charactersRef.current.some(item => item.id === charId),
        });
      } catch (cause) {
        console.error('[CommunityCommittee] participant share failed:', next.id, charId, cause);
        if (!charactersRef.current.some(item => item.id === charId) || !await DB.getCharacter(charId)) continue;
        throw cause;
      }
      if (!charactersRef.current.some(item => item.id === charId)) continue;
      const { messageId, memories } = result;
      const memoryId = `mem-community-committee-${next.id}-${charId}`;
      const memory = memories.find(item => item.id === memoryId);
      if (!memory) throw Error('小结卡已经保存，普通记忆尚未生成，请继续写回。');
      next = await commitSharedResult(next, charId, messageId, memory);
      sharedMessageIds = { ...(next.sharedMessageIds || {}) };
      sessionsRef.current = newestCommunityCommitteeFirst([next, ...sessionsRef.current.filter(item => item.id !== next.id)]);
      setSessions(sessionsRef.current);
      // Keep the live character profile in sync after the durable transaction succeeds.
      updateCharacter(charId, previous => ({
        memories: [...(previous.memories || []).filter(item => item.id !== memoryId), memory],
      }));
    }
    return next;
  }, [apiConfig, getCurrent, groups, memoryPalaceConfig, realtimeConfig, updateCharacter, userProfile]);

  const prepareNotes = useCallback((session: CommunityCommitteeSession) => run(
    '议事记录员正在整理你目前想到的地方',
    async () => {
      const current = getCurrent(session);
      if (current.stage !== 'peeling') return current;
      const lastTurn = current.turns[current.turns.length - 1];
      if (!lastTurn || !current.turns.some(turn => turn.speakerType === 'user' && !turn.practice)) {
        throw new Error('至少先和大家说说你想讲的事。');
      }
      if (pendingExistingCharIds(current).length) throw new Error('这一轮还有角色尚未回应，请先继续；练习也可以直接结束。');
      if (getValidCommunityCommitteeNotes(current)) return current;
      const text = await requestCommunityCommitteeSummary({
        apiConfig, session: current, userName: userProfile.name || '用户',
      });
      return persist({ ...current, notes: { throughTurnId: lastTurn.id, text } });
    },
  ), [apiConfig, getCurrent, pendingExistingCharIds, persist, run, userProfile.name]);

  const completeSession = useCallback((session: CommunityCommitteeSession) => run(
    '议事记录员正在整理这次倾诉',
    async () => {
      let next = getCurrent(session);
      if (!next.report && !next.turns.some(turn => turn.speakerType === 'user' && !turn.practice)) {
        throw new Error('至少先和大家说说你想讲的事。');
      }
      if (pendingExistingCharIds(next).length) {
        throw new Error('这一轮还有角色尚未回应，请先继续；练习也可以直接结束。');
      }
      if (!next.report) {
        const report = getValidCommunityCommitteeNotes(next)?.text || await requestCommunityCommitteeSummary({
          apiConfig, session: next, userName: userProfile.name || '用户',
        });
        next = await persist({
          ...next, stage: 'summary', report, reportGeneratedAt: Date.now(),
        });
      }
      try {
        next = await shareReport(next);
      } catch (cause) {
        console.error('[CommunityCommittee] report share failed:', next.id, cause);
        setError(`总结已经保存在本机，但有角色尚未收到：${cause instanceof Error ? cause.message : '请稍后重试。'}`);
        next = getCurrent(next);
      }
      return next;
    },
  ), [apiConfig, getCurrent, pendingExistingCharIds, persist, run, shareReport, userProfile.name]);

  const retryShare = useCallback((session: CommunityCommitteeSession) => run(
    '正在继续写回聊天与记忆',
    () => shareReport(session),
  ), [run, shareReport]);

  return {
    characters,
    userProfile,
    sessions,
    busy,
    busyLabel,
    error,
    setError,
    startSession,
    submitLayer,
    retryPending,
    endPractice,
    prepareNotes,
    completeSession,
    retryShare,
    remove,
  };
}
