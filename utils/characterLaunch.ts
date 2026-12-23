export interface CharacterLaunchIntent {
    charId: string;
    openChibiStudio?: boolean;
    detailTab?: 'identity' | 'memory' | 'impression' | 'relationImpressions' | 'plates' | 'chibi' | 'stats';
}

let pending: CharacterLaunchIntent | null = null;
let awaitingOpen = false;
const listeners = new Set<() => void>();

export const characterLaunch = {
    cancel(): void { pending = null; awaitingOpen = false; },
    acceptNavigation(): void { if (!awaitingOpen) pending = null; awaitingOpen = false; },
    request(intent: CharacterLaunchIntent): void {
        pending = intent;
        awaitingOpen = true;
        listeners.forEach(listener => listener());
    },
    peek(): CharacterLaunchIntent | null {
        return pending;
    },
    consume(): CharacterLaunchIntent | null {
        const value = pending;
        pending = null;
        return value;
    },
    subscribe(listener: () => void): () => void {
        listeners.add(listener); return () => { listeners.delete(listener); };
    },
};
