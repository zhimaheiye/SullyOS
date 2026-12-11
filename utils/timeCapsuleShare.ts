import type { TimeCapsuleEntry } from '../types';
import { DB, idbRequest } from './db';
import { timeCapsuleBodyText } from './timeCapsuleBody';

export async function shareOpenedTimeCapsule(capsule: TimeCapsuleEntry, recipient: { id: string; name: string }, signal: AbortSignal) {
  if (!capsule.openedAt || (capsule.source !== 'invited' && capsule.source !== 'auto') || capsule.charId !== recipient.id) {
    throw new Error('只能把已开启的胶囊分享给写下它的角色');
  }
  signal.throwIfAborted();
  const card = {
    title: capsule.title,
    body: timeCapsuleBodyText(capsule),
    authorName: capsule.charName || recipient.name,
    createdAt: capsule.createdAt,
    openedAt: capsule.openedAt,
  };
  return DB.saveMessageOnce(`time-capsule:${capsule.id}`, {
    charId: recipient.id, role: 'user', type: 'time_capsule_card', content: `[分享时间胶囊]《${card.title}》`,
    metadata: { timeCapsule: card },
  }, () => signal.throwIfAborted(), {
    stores: ['time_capsule', 'characters'],
    async check(tx) {
      const [saved, author] = await Promise.all([
        idbRequest<TimeCapsuleEntry | undefined>(tx.objectStore('time_capsule').get(capsule.id)),
        idbRequest(tx.objectStore('characters').getKey(recipient.id)),
      ]);
      if (!author) throw new Error('写下这枚胶囊的角色已不存在');
      if (saved?.kind !== 'capsule' || saved.charId !== recipient.id || saved.source !== capsule.source ||
          saved.openedAt !== capsule.openedAt || saved.createdAt !== capsule.createdAt ||
          saved.title !== capsule.title || saved.content !== capsule.content || saved.charName !== capsule.charName) {
        throw new Error('胶囊已变化，请重新打开后分享');
      }
    },
  });
}
