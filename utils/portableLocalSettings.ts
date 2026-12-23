type BackupMode = 'full' | 'text_only' | 'media_only';

export const LAUNCHER_RECENT_APPS_KEY = 'sully_launcher_recent_apps_v1';

const textKeys = new Set([
    'life_replay_reading_mode_v1',
    'sully-thinking-auto-translate-v1',
    'sullyos.public.meta-experience.v1',
    'sully-call-preferences-v1',
    'sully-call-incremental-voice',
    'sully.manualModelRelay.enabled.v1',
    'sully_api_rotation_v1',
    'sully_secondary_api_rotation_v1',
    LAUNCHER_RECENT_APPS_KEY,
]);

const isPortableKey = (key: string, mode: BackupMode) => mode !== 'media_only' && (
    textKeys.has(key) || key.startsWith('chat_draft_')
    || (mode === 'full' && /^like520_cc_draft_(?:user_|char_|k_(?!u_[a-zA-Z0-9_-]+:))/.test(key))
);

export function exportPortableLocalSettings(storage: Storage, mode: BackupMode): Record<string, string> {
    const entries: Array<[string, string]> = [];
    for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (!key || !isPortableKey(key, mode)) continue;
        const value = storage.getItem(key);
        if (value !== null) entries.push([key, value]);
    }
    return Object.fromEntries(entries);
}

export function portableLocalSettingEntries(values: Record<string, string>) {
    return Object.entries(values).filter(([key, value]) => isPortableKey(key, 'full') && typeof value === 'string');
}

export function restorePortableLocalSettings(storage: Storage, values: Record<string, string>) {
    for (const [key, value] of portableLocalSettingEntries(values)) storage.setItem(key, value);
}
