import { useCallback, useEffect, useRef, useState } from 'react';
import type { CharacterProfile } from '../types';
import { DB } from '../utils/db';
import { readCardText, WORKBENCH_CHARACTER_EVENT, type CardText } from '../utils/characterCardWorkbenchModel';

// Only committed DB text is formal text; OS state can include optimistic, unsaved edits.
export function useSavedWorkbenchCard(character: CharacterProfile | undefined, enabled: boolean) {
    const id = character?.id;
    const [snapshot, setSnapshot] = useState<{ id: string; text: CardText }>();
    const [error, setError] = useState('');
    const sequence = useRef(0);
    const refresh = useCallback(async () => {
        const request = ++sequence.current;
        if (!id || !enabled) return;
        try {
            const saved = await DB.getCharacter(id);
            if (request !== sequence.current) return;
            setSnapshot(saved ? { id, text: readCardText(saved) } : undefined);
            setError(saved ? '' : '角色已删除，请重新选择');
        } catch {
            if (request !== sequence.current) return;
            setSnapshot(undefined);
            setError('正式卡读取失败，请重试');
        }
    }, [id, enabled]);
    useEffect(() => {
        setSnapshot(undefined);
        setError('');
        const local = (event: Event) => { if ((event as CustomEvent).detail === id) void refresh(); };
        const storage = (event: StorageEvent) => {
            if (event.key !== WORKBENCH_CHARACTER_EVENT || !event.newValue) return;
            try { if (JSON.parse(event.newValue).charId === id) void refresh(); } catch { /* malformed event */ }
        };
        const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
        window.addEventListener(WORKBENCH_CHARACTER_EVENT, local);
        window.addEventListener('storage', storage);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', visible);
        void refresh();
        return () => {
            sequence.current++;
            window.removeEventListener(WORKBENCH_CHARACTER_EVENT, local);
            window.removeEventListener('storage', storage);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', visible);
        };
    }, [refresh, id]);
    useEffect(() => { void refresh(); }, [refresh, character?.systemPrompt, character?.worldview]);
    return { current: enabled && snapshot && snapshot.id === id ? snapshot.text : undefined, error, refresh };
}
