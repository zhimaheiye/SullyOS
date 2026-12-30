import { useEffect, useState } from 'react';
import type { CharacterProfile } from '../types';
import { getActiveBuffsAt } from '../utils/emotionLifecycle';

/** Public edition uses the normal character emotion scope. */
export function useScopedEmotionCharacter(character: CharacterProfile | null | undefined, _preview = false) {
    return { mode: { playMode: 'normal' as const, token: 'normal' }, character: character ?? null };
}

/** Wake once at the next natural expiration, and refresh on foreground. Never calls a model. */
export function useEffectiveBuffs(character: CharacterProfile | null | undefined, preview = false) {
    const [now, setNow] = useState(Date.now);
    const raw = character?.activeBuffs;
    useEffect(() => {
        if (preview) return;
        const refresh = () => setNow(Date.now());
        refresh();
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [character?.id, raw, preview]);
    useEffect(() => {
        if (preview) return;
        const next = getActiveBuffsAt(raw, now).reduce((min, buff) => Math.min(min, buff.expiresAt!), Infinity);
        if (!Number.isFinite(next)) return;
        const timer = window.setTimeout(() => setNow(Date.now()), Math.max(1, next - Date.now() + 1));
        return () => window.clearTimeout(timer);
    }, [raw, now, preview]);
    return preview ? (raw ?? []) : getActiveBuffsAt(raw, now);
}
