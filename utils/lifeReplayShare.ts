import type { LifeReplayCardData, LifeReplaySession } from '../types';
import { DB, idbRequest } from './db';
import { announceFriendFeedHistory } from './friendFeedNotes';
import { LIFE_REPLAY_CARD_SHARE_CONTENT, readLifeReplayCard } from './lifeReplayCard';
import { assertUserSpaceAvailable, SESSION_SPACE_ID } from './userSpaces';

export function lifeReplayShareCard(session: LifeReplaySession): LifeReplayCardData {
    const outcome = session.outcome;
    if (session.kind !== 'session' || session.status !== 'completed' || !outcome) throw new Error('这次重映还没有可分享的结局。');
    const card = readLifeReplayCard({ title: session.presetTitle, summary: outcome.summary,
        changedTrajectory: outcome.changedTrajectory, closingImage: outcome.closingImage });
    if (!card) throw new Error('这次重映还没有可分享的结局。');
    return card;
}

/** The ending snapshot is stored once per replay and recipient, only in the current space. */
export async function shareLifeReplayOutcome(session: LifeReplaySession, charId: string, signal: AbortSignal, spaceId: string): Promise<number> {
    const card = lifeReplayShareCard(session);
    const checkAccess = () => {
        signal.throwIfAborted();
        assertUserSpaceAvailable(spaceId);
        if (spaceId !== SESSION_SPACE_ID) throw new Error('用户空间已变化，请重新分享。');
    };
    checkAccess();
    const messageId = await DB.saveMessageOnce(`life-replay:${session.id}`, {
        charId, role: 'user', type: 'life_replay_card', content: LIFE_REPLAY_CARD_SHARE_CONTENT,
        metadata: { lifeReplay: card },
    }, checkAccess, {
        stores: ['life_replay', 'characters'],
        async check(tx) {
            checkAccess();
            const cancel = () => { try { tx.abort(); } catch { /* Already complete. */ } };
            const detach = () => signal.removeEventListener('abort', cancel);
            signal.addEventListener('abort', cancel, { once: true });
            tx.addEventListener('complete', detach, { once: true });
            tx.addEventListener('abort', detach, { once: true });
            const [saved, recipient] = await Promise.all([
                idbRequest<LifeReplaySession | undefined>(tx.objectStore('life_replay').get(session.id)),
                idbRequest(tx.objectStore('characters').getKey(charId)),
            ]);
            if (!recipient) throw new Error('所选角色已不存在，请重新选择。');
            if (!saved || saved.kind !== 'session' || saved.status !== 'completed' || saved.createdAt !== session.createdAt
                || saved.updatedAt !== session.updatedAt || saved.outcome?.generatedAt !== session.outcome?.generatedAt
                || JSON.stringify(lifeReplayShareCard(saved)) !== JSON.stringify(card)) {
                throw new Error('重映档案已变化，请重新打开结局后分享。');
            }
            checkAccess();
        },
    });
    try { announceFriendFeedHistory([charId]); } catch (error) { console.warn('[LifeReplay] 聊天记录刷新通知失败', { charId, messageId, error }); }
    return messageId;
}
