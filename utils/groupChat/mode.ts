import type { GroupProfile, GroupTopicBox, Message } from '../../types';

export const isIndependentGroup = (group: GroupProfile): boolean => group.conversationMode === 'independent';
export const groupRevision = (group: GroupProfile): string => group.contextRevision || '';

/** 切换后旧阶段仍可阅读，但永不重新进入生成、总结或外部记忆。 */
export function currentGroupMessages<T extends Pick<Message, 'id'>>(group: GroupProfile, messages: T[]): T[] {
    return messages.filter(message => message.id > (group.contextStartMessageId || 0));
}

export function currentGroupBoxes(group: GroupProfile): GroupTopicBox[] {
    return (group.topicBoxes || []).filter(box => (box.contextRevision || '') === groupRevision(group));
}

export const INDEPENDENT_GROUP_RULE = `【独立混聊 · 最高优先级】可以沿用各角色已有私聊认知，但本群是虚构混聊空间，成员可以来自不同世界。本群内容仅在本群当前阶段连续，不是小手机里的真实生活、现实相遇或共同经历；不得据此改变私聊关系或向私聊传话。不得输出 PRIVATE 指令、调用外部工具或写入角色记忆。本群话题盒仅供本群续聊。`;
