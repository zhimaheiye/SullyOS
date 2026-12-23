import type { Message } from '../types';

export type ChatRangeOffer = { anchorId: number; targetId: number; scope: string };

export function getChatMessageRange(
    messages: readonly Message[],
    offer: ChatRangeOffer,
    selected: ReadonlySet<number>,
    canSelect: (message: Message) => boolean,
) {
    if (!selected.has(offer.anchorId) || !selected.has(offer.targetId)) return;
    const anchor = messages.findIndex(message => message.id === offer.anchorId);
    const target = messages.findIndex(message => message.id === offer.targetId);
    if (anchor < 0 || target < 0 || Math.abs(anchor - target) < 2 ||
        !canSelect(messages[anchor]) || !canSelect(messages[target])) return;
    const ids = messages.slice(Math.min(anchor, target) + 1, Math.max(anchor, target))
        .filter(message => !selected.has(message.id) && canSelect(message)).map(message => message.id);
    if (ids.length) return { ids, direction: target > anchor ? 'down' as const : 'up' as const };
}
