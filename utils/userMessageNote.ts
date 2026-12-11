import type { Message } from '../types';
import { DB } from './db';
import { isWithdrawnMessage } from './messageWithdrawal';

export const USER_MESSAGE_NOTE_MAX_LENGTH = 1000;

export function canAnnotateUserMessage(message: Message | null | undefined): message is Message {
    if (!message || !Number.isSafeInteger(message.id) || message.id <= 0 || message.groupId
        || message.role !== 'user' || message.metadata?.proactiveHint || isWithdrawnMessage(message) || message.metadata?.source) return false;
    if (message.type === 'webpage_card' || message.type === 'xhs_card') {
        // Pasting a link in chat can replace the user's text bubble with a link card.
        return typeof message.metadata?.originalShareText === 'string' && !!message.metadata.originalShareText.trim();
    }
    return message.type === 'text' || message.type === 'image' || message.type === 'emoji' || message.type === 'voice';
}

export function getUserMessageNote(message: Message | null | undefined): string {
    const note = message?.metadata?.userMessageNote;
    return canAnnotateUserMessage(message) && typeof note === 'string'
        ? note.trim().slice(0, USER_MESSAGE_NOTE_MAX_LENGTH) : '';
}

export async function saveUserMessageNote(target: Message, draft: string): Promise<Message> {
    if (!canAnnotateUserMessage(target)) throw new Error('这条消息无法添加附注');
    const note = draft.trim();
    if (note.length > USER_MESSAGE_NOTE_MAX_LENGTH) throw new Error(`附注最多可写 ${USER_MESSAGE_NOTE_MAX_LENGTH} 字`);

    const originalNote = getUserMessageNote(target);
    let updated: Message | undefined;
    await DB.updateMessageMetadata(target.id, (previous, current) => {
        if (!canAnnotateUserMessage(current) || current.charId !== target.charId
            || current.timestamp !== target.timestamp || current.type !== target.type || current.content !== target.content) return previous;
        const latestNote = getUserMessageNote(current);
        if (latestNote !== originalNote && latestNote !== note) return previous;
        const metadata = { ...previous };
        if (note) metadata.userMessageNote = note;
        else delete metadata.userMessageNote;
        updated = { ...current, metadata };
        return metadata;
    });
    if (!updated) throw new Error('消息或附注已经变化，请重新打开后再编辑');
    return updated;
}
