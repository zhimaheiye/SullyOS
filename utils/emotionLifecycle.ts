import type { CharacterBuff, CharacterProfile } from '../types';

export const MIN_BUFF_MINUTES = 2;
export const MAX_BUFF_MINUTES = 7 * 24 * 60;
export const INNER_STATE_MS = 20 * 60 * 1000;

/** A missing timestamp is an archived emotion, never a current one. */
export function getActiveBuffsAt(buffs: CharacterBuff[] | undefined, now: number): CharacterBuff[] {
    const unique=new Map<string,CharacterBuff>();
    for(const buff of Array.isArray(buffs)?buffs:[]){if(!buff||typeof buff.id!=='string'||!buff.id||!Number.isFinite(buff.createdAt)||!Number.isFinite(buff.expiresAt)||buff.createdAt!>now||buff.expiresAt!<=now||buff.expiresAt!<=buff.createdAt!)continue;
        const prior=unique.get(buff.id);if(!prior||buff.createdAt!>prior.createdAt!)unique.set(buff.id,buff);}
    return [...unique.values()];
}

export function resolveEffectiveEmotion(char: CharacterProfile, now: number = Date.now()) {
    const buffs = getActiveBuffsAt(char.activeBuffs, now);
    // The historical monolithic injection cannot be safely split after one buff expires.
    const injection = buffs.map(buff => typeof buff.promptEffect==='string'&&buff.promptEffect.trim()
        ? `${buff.emoji || '•'} ${buff.label||buff.name||'情绪'}：${buff.promptEffect.trim()}` : '')
        .filter(Boolean).join('\n');
    return { buffs, injection: injection ? `### 当前情绪\n${injection}\n` : '' };
}

export function buffDurationMinutes(value: unknown, intensity: number): number {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1_000_000) {
        return Math.max(MIN_BUFF_MINUTES, Math.min(MAX_BUFF_MINUTES, value));
    }
    // Compatibility only: an old model omitted duration. Keep the fallback bounded and modest.
    return intensity >= 3 ? 90 : intensity === 2 ? 30 : 10;
}
