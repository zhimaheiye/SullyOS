export const PERSONAL_SPACE_CHAT_SHARE_PREFIX = 'sully_personal_space_chat_context_';

export function personalSpaceChatShared(charId: string): boolean {
    try {
        return localStorage.getItem(PERSONAL_SPACE_CHAT_SHARE_PREFIX + charId) === 'true';
    } catch {
        return false;
    }
}

export function setPersonalSpaceChatShared(charId: string, enabled: boolean) {
    const key = PERSONAL_SPACE_CHAT_SHARE_PREFIX + charId;
    if (enabled) localStorage.setItem(key, 'true');
    else localStorage.removeItem(key);
}
