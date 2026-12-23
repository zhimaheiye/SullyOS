import type { LifeReplayCardData } from '../types';

export const LIFE_REPLAY_CARD_SHARE_CONTENT = '[人生重映] 用户分享了一次模拟重映的结局。';

export function readLifeReplayCard(value: unknown): LifeReplayCardData | null {
    if (!value || typeof value !== 'object') return null;
    const card = value as Partial<LifeReplayCardData>;
    if (typeof card.summary !== 'string' || !card.summary.trim()) return null;
    return {
        title: typeof card.title === 'string' ? card.title : '',
        summary: card.summary,
        changedTrajectory: typeof card.changedTrajectory === 'string' ? card.changedTrajectory : '',
        closingImage: typeof card.closingImage === 'string' ? card.closingImage : '',
    };
}

export function lifeReplayCardSections(card: LifeReplayCardData) {
    return [
        { label: '本次重映经过', text: card.summary },
        { label: '模拟中的走向变化', text: card.changedTrajectory },
        { label: '最后的画面', text: card.closingImage },
    ].filter(section => section.text.trim());
}
