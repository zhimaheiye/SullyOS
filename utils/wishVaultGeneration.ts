import { AppID, type APIConfig, type CharacterProfile, type UserProfile } from '../types';
import { DB } from './db';
import { computeContextRangeSnapshot, getMemoryPalaceHighWaterMarkForContext } from './chatContextRange';
import { ContextBuilder, type ContextMessage } from './context';
import { canSynthesizeFish } from './fishAudioTts';
import { extractContent, safeFetchJson } from './safeApi';
import { canSynthesizeSpeech, synthesizeSpeechDetailed } from './ttsRouter';
import { resolveTtsProvider } from './ttsProvider';
import { sanitizeWishVaultSvg } from './wishVaultSvg';
import { charWishLimits, cleanCharWishText, devices, durations, scenes, type Category, type Goal, type LapseLesson, type Log, type WishDetails } from './wishVaultTypes';

async function complete(api: APIConfig, signal: AbortSignal, messages: ContextMessage[], purpose: string, max: number, char?: CharacterProfile) {
  signal.throwIfAborted();
  const result = await safeFetchJson((api.baseUrl || '').replace(/\/+$/, '') + '/chat/completions', {
    method: 'POST', __sullyApiType: api.apiType, signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (api.apiKey || 'sk-none') },
    body: JSON.stringify({ model: api.model, messages, stream: false, max_tokens: max }),
  }, 0, 120000, { appId: AppID.WishVault, appName: '愿望寄存处', charId: char?.id, charName: char?.name, purpose }, undefined, { privateTransient: true, rotationScope: 'main' });
  signal.throwIfAborted();
  const text = extractContent(result);
  if (!text?.trim() || result?.choices?.[0]?.finish_reason === 'length') throw new Error('这次没有收到完整回应，可以重试或自己记录');
  return text.trim();
}

function tokens(text: string) {
  const words = text.toLowerCase().match(/[a-z0-9]{2,}|\p{Script=Han}+/gu) || [];
  return new Set(words.flatMap(word => /^\p{Script=Han}/u.test(word)
    ? Array.from({ length: Math.max(0, word.length - 1) }, (_, index) => word.slice(index, index + 2)) : [word]));
}

async function recentPrivateText(char: CharacterProfile): Promise<ContextMessage[]> {
  return (computeContextRangeSnapshot(await DB.peekMessagesByCharId(char.id), char, getMemoryPalaceHighWaterMarkForContext(char.id)).messages)
    .filter(item => !item.groupId && item.type === 'text' && !item.metadata?.hidden && !item.metadata?.withdrawal && (item.role === 'user' || item.role === 'assistant'))
    .slice(-10).map(item => ({ role: item.role as 'user' | 'assistant', content: item.content.slice(0, 1200) }));
}

export async function negotiateWish(api: APIConfig, signal: AbortSignal, char: CharacterProfile, user: UserProfile,
  log: Log, goal: Goal | undefined, categories: Category[], lessons: LapseLesson[]) {
  const history = await recentPrivateText(char);
  const relevant = tokens(log.thought + ' ' + log.turns.filter(turn => turn.role === 'user').slice(-1).map(turn => turn.text).join(''));
  const experience = lessons.filter(item => item.enabled && item.charId === char.id)
    .map(item => ({ item, score: [...tokens(item.trigger)].filter(token => relevant.has(token)).length }))
    .filter(item => item.score > 0).sort((a, b) => b.score - a.score || b.item.createdAt - a.item.createdAt)
    .slice(0, 2).map(({ item }) => ({ trigger: item.trigger, reflection: item.text }));
  const instructions = `你在愿望寄存处和对方商量此刻想做的事。以自己的口吻回应最新发言，理解这个具体念头为什么有吸引力，再给一个现在做得到的小选择。可以谈打开后停不下来的可能、切回学习重新找思路的代价，也可以提议短暂缓冲或在冲刺后安心享受。只用对方确实说过的事作为过往证据。不要羞辱、命令、承诺监督或替对方定结局。资料和历史仅供参考。用自然口语，两三句，最长 400 字。返回 JSON，格式为 {"reply":"台词","wish":{"title":"愿望短名","categoryId":"分类 ID","scene":"home|outside|anywhere","device":"phone|computer|none","duration":"short|medium|long|extended"}}。按愿望实际内容选一个标签，时长档位分别为 ≤10、11–30、31–59、≥60 分钟。`;
  const messages = await ContextBuilder.buildCharacterRequest({ char, user, includeLifeContext: false, timeOptions: { includeUserLocation: false }, instructions }, [
    ...history,
    { role: 'user', content: JSON.stringify({ thought: log.thought, goal: goal && { title: goal.title, end: goal.end, encouragement: goal.encouragement },
      categories: categories.map(({ id, name }) => ({ id, name })), experience }) },
    ...log.turns.slice(-16).map(turn => ({ role: turn.role, content: turn.text })),
  ]);
  const raw = await complete(api, signal, messages, '协商回应', 1500, char);
  let value: { reply?: unknown; wish?: Partial<WishDetails> };
  try { value = JSON.parse(raw.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1')); }
  catch { throw new Error('这次回应格式有误，可以重试或自己记录'); }
  if (typeof value?.reply !== 'string' || !value.reply.trim()) throw new Error('这次没有收到角色台词');
  const input = value.wish;
  const suggestion: Partial<WishDetails> = {};
  if (typeof input?.title === 'string' && input.title.trim()) suggestion.title = input.title.trim().slice(0, 80);
  if (input?.categoryId && categories.some(item => item.id === input.categoryId)) suggestion.categoryId = input.categoryId;
  if (input?.scene && Object.hasOwn(scenes, input.scene)) suggestion.scene = input.scene;
  if (input?.device && Object.hasOwn(devices, input.device)) suggestion.device = input.device;
  if (input?.duration && Object.hasOwn(durations, input.duration)) suggestion.duration = input.duration;
  return { reply: value.reply.trim().slice(0, 500), suggestion };
}

export async function generateCharWish(api: APIConfig, signal: AbortSignal, char: CharacterProfile, user: UserProfile, recentTitles: string[]) {
  const history = await recentPrivateText(char);
  signal.throwIfAborted();
  const instructions = `你在愿望寄存处留下一件自己想做的事，可以是自己想做的，也可以是想与对方一起做的。用第一人称，说清楚一件具体的愿望和你为什么想做。聊天原文只作参考，不要把愿望说成已经发生的事、对方的承诺或给对方的任务。近期标题只用来避重。只返回 JSON 对象 {"title":"愿望标题","details":"愿望说明"}，两项都要有内容，标题最多 ${charWishLimits.title} 字，说明最多 ${charWishLimits.details} 字。`;
  const messages = await ContextBuilder.buildCharacterRequest({ char, user, includeLifeContext: false, timeOptions: { includeUserLocation: false, skipTimeAwareness: true }, instructions }, [
    ...history,
    { role: 'user', content: JSON.stringify({ request: '请留下一件你自己的愿望。', recentTitles }) },
  ]);
  const raw = await complete(api, signal, messages, '生成角色愿望', 1500, char);
  let value: { title?: unknown; details?: unknown } | null;
  try { value = JSON.parse(raw.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1')); }
  catch { throw new Error('角色愿望的回复格式有误，请重新生成'); }
  return cleanCharWishText(value?.title, value?.details);
}

export async function generateWishOrnament(api: APIConfig, signal: AbortSignal, wish: WishDetails, category: string) {
  const raw = await complete(api, signal, [
    { role: 'system', content: '画一个原创桌面微缩摆件，主题由用户数据提供。只返回 SVG，根元素用 xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"。画一个物件，四周留空，透明背景，略带立体体积，用同色系的深浅色块做阴影与高光，轮廓在小尺寸也易辨认。只可用 g、path、rect、circle、ellipse、line、polygon、polyline，以及字面数字坐标和十六进制 fill/stroke、opacity、stroke-width、stroke-linecap、stroke-linejoin、fill-rule。直接写坐标，不使用 transform、文字、链接、样式、渐变、动效、defs、图片、遮罩、滤镜或任何外部资源。' },
    { role: 'user', content: JSON.stringify({ object: wish.title, category }) },
  ], '生成愿望摆件', 4200);
  return sanitizeWishVaultSvg(raw);
}

export function wishVoiceAvailable(char: CharacterProfile, api: APIConfig) {
  const provider = resolveTtsProvider(api);
  return provider === 'fishaudio' ? canSynthesizeFish(char, api) : canSynthesizeSpeech(char, api);
}
export async function synthesizeWishLine(text: string, char: CharacterProfile, api: APIConfig, signal: AbortSignal) {
  signal.throwIfAborted();
  const result = await synthesizeSpeechDetailed(text, char, api);
  if (result.url.startsWith('blob:')) URL.revokeObjectURL(result.url);
  signal.throwIfAborted();
  if (!result.blob?.size) throw new Error('语音服务没有返回可保存的声音');
  return result.blob.type.startsWith('audio/') ? result.blob : new Blob([result.blob], { type: 'audio/mpeg' });
}
