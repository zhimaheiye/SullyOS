import type { APIConfig, CharacterProfile, NeuralRelationImpression, NeuralRelationImpressions, UserProfile } from '../types';
import { resolveDialogueApi, dialogueMaxTokens } from './characterApi';
import { announceWorkbenchCharacter } from './characterCardWorkbenchModel';
import { DB } from './db';
import { completeFeatureChat, hasUsableFeatureChat } from './featureChatCompletion';
import { isManualRelayEnabled } from './manualModelRelay';
import { extractContent } from './safeApi';
import { resolveCharacterUser } from './userPersona';
import { expandPromptMacros } from './worldbook';

function describeCharacter(char: CharacterProfile, user: UserProfile) {
    const userName = resolveCharacterUser(user, char).name;
    const expand = (value: string | undefined) => expandPromptMacros(value || '', char.name, userName);
    return {
        name: char.name,
        persona: expand(char.systemPrompt), worldview: expand(char.worldview),
    };
}

export async function generateNeuralRelationImpressions(input: {
    owner: CharacterProfile;
    targets: CharacterProfile[];
    direction: string;
    apiConfig: APIConfig;
    userProfile: UserProfile;
    signal: AbortSignal;
}): Promise<NeuralRelationImpression[]> {
    const { owner, targets, direction, userProfile, signal } = input;
    const ids = new Set(targets.map(char => char.id));
    if (!targets.length || ids.has(owner.id) || ids.size !== targets.length) throw Error('请选择这名角色认识的其他人');
    const api = resolveDialogueApi(input.apiConfig, owner);
    if (!hasUsableFeatureChat(api, { inheritsMain: !owner.dialogueApi, allowRelay: isManualRelayEnabled() })) {
        throw Error('请先配置角色或全局的对话模型，再生成关系印象');
    }
    const contacts = targets.map((char, index) => ({
        number: index + 1, ...describeCharacter(char, userProfile),
        previousImpression: owner.relationImpressions?.entries.find(entry => entry.characterId === char.id)?.impression,
    }));
    const response = await completeFeatureChat({
        url: api.baseUrl.replace(/\/+$/, '') + '/chat/completions', apiType: api.apiType,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (api.apiKey || 'sk-none') },
        signal, mainApiRotation: !owner.dialogueApi,

        meta: { appId: 'character', appName: '神经链接', charId: owner.id, charName: owner.name, purpose: '生成关系网印象', relayPriority: 'user' },
        body: {
            model: api.model, stream: !!api.stream, temperature: api.temperature ?? 0.65, max_tokens: dialogueMaxTokens(api),
            messages: [
                { role: 'system', content: [
                    '用观察者本人的第一人称，为每位已相识的人各写一段简短的私人印象，通常两三句话。让用词、留意之处、好恶和相处态度体现观察者的性格。',
                    '角色资料只为写作提供背景。仅写观察者有理由知道或感受到的内容。对方的秘密、内心和对观察者的态度不可直接当成已知事实。材料不足时可以保留陌生感，不编造他们的具体往事。',
                    '已有印象是此前由用户确认的认知。按本次关系说明更新涉及的内容，优先尊重用户说明。各熟人之间是否相识须有资料依据。',
                    '仅返回 JSON 对象 {"entries":[{"number":1,"impression":"……"}]}。每个输入编号恰好出现一次。印象正文中直接使用角色称呼。',
                ].join('\n') },
                { role: 'user', content: JSON.stringify({ observer: describeCharacter(owner, userProfile), contacts, relationshipUpdate: direction.trim() }) },
            ],
        },
    });
    let rows: unknown;
    try {
        rows = JSON.parse(extractContent(response).trim().replace(/^```(?:json)?\s*|\s*```$/gi, '')).entries;
    } catch { /* The caller retains both the selection and the confirmed version. */ }
    if (!Array.isArray(rows) || rows.length !== targets.length) throw Error('模型未完整返回所选角色的印象，可以重新生成');
    const impressions = new Map<number, string>();
    for (const row of rows) {
        const number = row?.number;
        const impression = typeof row?.impression === 'string' ? row.impression.trim() : '';
        if (!Number.isInteger(number) || number < 1 || number > targets.length || impressions.has(number) || !impression) {
            throw Error('模型返回的印象与所选角色未能一一对应，可以重新生成');
        }
        impressions.set(number, impression);
    }
    return targets.map((char, index) => ({ characterId: char.id, name: char.name, impression: impressions.get(index + 1)! }));
}

export async function saveNeuralRelationImpressions(ownerId: string, previous: NeuralRelationImpressions | undefined, next: NeuralRelationImpressions) {
    const entries = next.entries.map(entry => ({ ...entry, impression: entry.impression.trim() }));
    if (entries.some(entry => !entry.impression || !entry.name.trim() || !entry.characterId || entry.characterId === ownerId)
        || new Set(entries.map(entry => entry.characterId)).size !== entries.length) {
        throw Error('请为每位熟人保留一条完整的印象');
    }
    await DB.saveCharacterRelationImpressions(ownerId, previous, { enabled: next.enabled, entries });
    announceWorkbenchCharacter(ownerId);
}
