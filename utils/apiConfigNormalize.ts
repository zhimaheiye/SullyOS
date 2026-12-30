import type { APIConfig, ApiPreset, CompanionVideoApiConfig, DecisionApiConfig, DecisionFormatId, DecisionProfile, DecisionUse, DialogueApiConfig, VisionApiConfig } from '../types';
import { normalizeLlmBaseUrl, OPENAI_OFFICIAL_BASE_URL } from './llmEndpoint';
import { normalizeReasoningEffort } from './reasoningEffort';

// Clipboard contents can carry zero-width characters that String.trim() does not
// remove. They are never valid at the edges of an API URL, token, or model id.
const EDGE_INVISIBLE_CHARS = /^[\s\u200B-\u200D\u2060\uFEFF]+|[\s\u200B-\u200D\u2060\uFEFF]+$/g;

const cleanEdgeCharacters = (value: unknown): string =>
  String(value ?? '').replace(EDGE_INVISIBLE_CHARS, '');

export const normalizeApiBaseUrl = (value: unknown): string =>
  cleanEdgeCharacters(value).replace(/\/+$/, '');

export const normalizeApiCredential = (value: unknown): string =>
  cleanEdgeCharacters(value);

export const normalizeApiModel = (value: unknown): string =>
  cleanEdgeCharacters(value);

export const DECISION_PROVIDERS = ['gemini', 'openai', 'openrouter'] as const;
export const DECISION_BASE_URLS: Record<DecisionFormatId, string> = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  openai: OPENAI_OFFICIAL_BASE_URL,
  openrouter: 'https://openrouter.ai/api/alpha',
};
export const EMPTY_DECISION_PROFILE: DecisionProfile = { apiKey: '', baseUrl: '', model: '' };
export const decisionKeys = (value: string, format: DecisionFormatId) => {
  const entries = format === 'gemini' ? value.split(/\r?\n/) : [value];
  return [...new Set(entries.map(normalizeApiCredential).filter(Boolean))];
};

function normalizeDecisionProfile(profile: Partial<DecisionProfile>, format: DecisionFormatId): DecisionProfile {
  return {
    apiKey: decisionKeys(typeof profile.apiKey === 'string' ? profile.apiKey : '', format).join('\n'),
    baseUrl: normalizeApiBaseUrl(profile.baseUrl),
    model: normalizeApiModel(profile.model),
  };
}

export function decisionProfile(config: DecisionApiConfig, format = config.format): DecisionProfile {
  if (config.profiles) return config.profiles[format] ?? EMPTY_DECISION_PROFILE;
  return format === config.format ? normalizeDecisionProfile(config, format) : EMPTY_DECISION_PROFILE;
}

export function editDecisionProfile(config: DecisionApiConfig, format: DecisionFormatId, patch: Partial<DecisionProfile> = {}): DecisionApiConfig {
  const profiles = config.profiles ?? { [config.format]: decisionProfile(config) };
  return { ...config, ...EMPTY_DECISION_PROFILE, format, profiles: {
    ...profiles, [format]: normalizeDecisionProfile({ ...decisionProfile(config, format), ...patch }, format),
  } };
}

export const normalizeDecision = (decision: DecisionApiConfig): DecisionApiConfig => {
  const format = DECISION_PROVIDERS.includes(decision.format) ? decision.format : 'gemini';
  const profiles = decision.profiles && Object.fromEntries(DECISION_PROVIDERS.flatMap(id => {
    const profile = decision.profiles?.[id];
    return profile && typeof profile === 'object' ? [[id, normalizeDecisionProfile(profile, id)]] : [];
  }));
  return {
    format,
    ...(profiles ? { ...EMPTY_DECISION_PROFILE, profiles } : normalizeDecisionProfile(decision, format)),
  };
};


const normalizePositiveInt = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;

const normalizePresetMeta = (slot: { presetId?: unknown; presetFp?: unknown }) => {
  const presetId = typeof slot.presetId === 'string' ? cleanEdgeCharacters(slot.presetId) : '';
  const presetFp = typeof slot.presetFp === 'string' ? cleanEdgeCharacters(slot.presetFp) : '';
  return {
    ...(presetId ? { presetId } : {}),
    ...(presetId && presetFp ? { presetFp } : {}),
  };
};

export function normalizeDialogueSlot(slot: DialogueApiConfig): DialogueApiConfig {
  const apiType = slot.apiType === 'anthropic' || slot.apiType === 'openai' ? slot.apiType : undefined;
  const maxTokens = normalizePositiveInt(slot.maxTokens);
  return {
    baseUrl: normalizeLlmBaseUrl(normalizeApiBaseUrl(slot.baseUrl), apiType),
    ...(apiType ? { apiType } : {}),
    apiKey: normalizeApiCredential(slot.apiKey),
    model: normalizeApiModel(slot.model),
    ...(typeof slot.stream === 'boolean' ? { stream: slot.stream } : {}),
    ...(typeof slot.temperature === 'number' && Number.isFinite(slot.temperature) ? { temperature: slot.temperature } : {}),
    ...(maxTokens !== undefined ? { maxTokens } : {}),
    // 键一直在：整套配置常被展开合并到全局配置上，缺了键会留下上一家的强度
    reasoningEffort: normalizeReasoningEffort(slot.reasoningEffort),
    ...normalizePresetMeta(slot),
  };
}

const normalizeOptionalDialogueSlot = (slot: DialogueApiConfig | undefined): DialogueApiConfig | undefined => {
  if (!slot || typeof slot !== 'object') return undefined;
  const normalized = normalizeDialogueSlot(slot);
  if (!normalized.presetId && !normalized.baseUrl && !normalized.apiKey && !normalized.model) {
    return undefined;
  }
  return normalized;
};

function normalizeVisionSlot(visionApi: VisionApiConfig): VisionApiConfig {
  const apiType = visionApi.apiType === 'anthropic' || visionApi.apiType === 'openai' ? visionApi.apiType : undefined;
  const maxTokens = normalizePositiveInt(visionApi.maxTokens);
  return {
    enabled: visionApi.enabled === true,
    ...(apiType ? { apiType } : {}),
    baseUrl: normalizeLlmBaseUrl(normalizeApiBaseUrl(visionApi.baseUrl), apiType),
    apiKey: normalizeApiCredential(visionApi.apiKey),
    model: normalizeApiModel(visionApi.model),
    ...(typeof visionApi.stream === 'boolean' ? { stream: visionApi.stream } : {}),
    ...(typeof visionApi.temperature === 'number' && Number.isFinite(visionApi.temperature) ? { temperature: visionApi.temperature } : {}),
    ...(maxTokens !== undefined ? { maxTokens } : {}),
    reasoningEffort: normalizeReasoningEffort(visionApi.reasoningEffort),
    ...normalizePresetMeta(visionApi),
  };
}

const videoIds = ['doubao', 'minimax', 'minimax-overseas', 'zhipu', 'custom'] as const;
// Never restore retired external-upload addresses or tokens from imported profiles.
function normalizeVideo(video: CompanionVideoApiConfig): CompanionVideoApiConfig {
  const provider = videoIds.find(id => id === video.provider);
  return { ...(video.preferSharedMiniMax === true ? { preferSharedMiniMax: true } : {}),
    ...(provider ? { provider } : {}), baseUrl: normalizeApiBaseUrl(video.baseUrl),
    apiKey: normalizeApiCredential(video.apiKey), model: normalizeApiModel(video.model) };
}

// 导入的旧备份或手改的存档里格式认不出时，退回第一种格式；Key 和地址只清掉首尾不可见字符。
// 这份文件会打进 Worker，不能引用带浏览器依赖的 decisionApi.ts，所以用途白名单在这里另列一份；
// 和 DECISION_USE_DEFAULTS 的键一致由 apiConfigNormalize.test.ts 钉住。
export const DECISION_USE_KEYS: readonly DecisionUse[] = ['study', 'smartContext', 'memoryLinks'];

const normalizeDecisionUses = (uses: unknown): DecisionApiConfig['uses'] => {
  if (!uses || typeof uses !== 'object') return undefined;
  const kept = Object.fromEntries(DECISION_USE_KEYS
    .filter(key => typeof (uses as Record<string, unknown>)[key] === 'boolean')
    .map(key => [key, (uses as Record<string, boolean>)[key]]));
  return Object.keys(kept).length ? kept : undefined;
};

// 鱼声用 s3-pro-free 顶替 s2.1-pro-free，未知模型名可能会按付费默认模型生成，
// 所以旧的免费名字在读配置和发请求时都要换成新名字，免得免费用户被悄悄扣费。
export const migrateFishModel = (model?: string): string | undefined =>
  model?.trim().toLowerCase() === 's2.1-pro-free' ? 's3-pro-free' : model;


export function normalizeApiConfig(config: APIConfig): APIConfig {
  const { imageGeneration: _removedImageApi, ...supported } = config as APIConfig & { imageGeneration?: unknown };
  const visionApi = config.visionApi;
  const videoApi = config.companionVideoApi;
  const stt = config.companionStt;
  const emotionApi = normalizeOptionalDialogueSlot(config.emotionApi);
  const thinkingTranslationApi = normalizeOptionalDialogueSlot(config.thinkingTranslationApi);
  const meta = normalizePresetMeta(config);
  const next: APIConfig = {
    ...supported,
    baseUrl: normalizeLlmBaseUrl(normalizeApiBaseUrl(config.baseUrl), config.apiType),
    apiKey: normalizeApiCredential(config.apiKey),
    model: normalizeApiModel(config.model),
    reasoningEffort: normalizeReasoningEffort(config.reasoningEffort),
    ...(stt ? { companionStt: {
      provider: stt.provider === 'doubao' ? 'doubao' as const : 'browser' as const,
      apiKey: normalizeApiCredential(stt.apiKey),
      resourceId: stt.resourceId === 'volc.seedasr.sauc.concurrent' ? 'volc.seedasr.sauc.concurrent' as const : 'volc.seedasr.sauc.duration' as const,
    } } : {}),
    companionDialogueApi: normalizeOptionalDialogueSlot(config.companionDialogueApi),
    companionQuickApi: normalizeOptionalDialogueSlot(config.companionQuickApi),
    companionVideoProvider: videoIds.find(id => id === config.companionVideoProvider),
    companionTtsProvider: ['elevenlabs', 'minimax', 'fishaudio'].includes(config.companionTtsProvider ?? '') ? config.companionTtsProvider : undefined,
    companionSttProvider: ['settings', 'browser', 'doubao', 'elevenlabs', 'minimax', 'fishaudio'].includes(config.companionSttProvider ?? '') ? config.companionSttProvider : undefined,
    ...(videoApi ? { companionVideoApi: normalizeVideo(videoApi) } : {}),
    ...(config.companionVideoProfiles ? { companionVideoProfiles: Object.fromEntries(videoIds.flatMap(id => {
      const profile = config.companionVideoProfiles?.[id];
      return profile ? [[id, normalizeVideo({ ...profile, provider: id })]] : [];
    })) } : {}),
    presetId: meta.presetId,
    presetFp: meta.presetFp,
    emotionApi,
    thinkingTranslationApi,
    ...(visionApi ? { visionApi: normalizeVisionSlot(visionApi) } : {}),
    ...(config.decisionApi ? { decisionApi: normalizeDecision(config.decisionApi) } : {}),
    ...(config.minimaxApiKey !== undefined ? { minimaxApiKey: normalizeApiCredential(config.minimaxApiKey) } : {}),
    ...(config.minimaxGroupId !== undefined ? { minimaxGroupId: normalizeApiCredential(config.minimaxGroupId) } : {}),
    ...(config.fishAudioApiKey !== undefined ? { fishAudioApiKey: normalizeApiCredential(config.fishAudioApiKey) } : {}),
    ...(config.fishAudioModel !== undefined ? { fishAudioModel: migrateFishModel(config.fishAudioModel) } : {}),
    ...(config.elevenLabsApiKey !== undefined ? { elevenLabsApiKey: normalizeApiCredential(config.elevenLabsApiKey) } : {}),
    ...(config.aceStepApiKey !== undefined ? { aceStepApiKey: normalizeApiCredential(config.aceStepApiKey) } : {}),
  };
  if (!next.presetId) delete next.presetId;
  if (!next.presetFp) delete next.presetFp;
  if (!next.emotionApi) delete next.emotionApi;
  if (!next.thinkingTranslationApi) delete next.thinkingTranslationApi;
  return next;
}

/**
 * 主对话配置的一次保存：合并、脱离预设、规范化。OSContext.updateApiConfig 与它的测试共用这一份。
 * 改了连接字段却没显式传 presetId，就是转成单独填写，旧的预设引用要一起去掉。
 */
export function mergeApiConfigUpdate(prev: APIConfig, updates: Partial<APIConfig>): APIConfig {
  const merged: APIConfig = { ...prev, ...updates };
  const touchedMainConn = 'baseUrl' in updates || 'apiKey' in updates || 'model' in updates || 'apiType' in updates;
  if (touchedMainConn && !('presetId' in updates)) {
    delete merged.presetId;
    delete merged.presetFp;
  }
  return normalizeApiConfig(merged);
}

export function normalizeApiPreset(preset: ApiPreset): ApiPreset {
  const normalizedConfig = normalizeApiConfig(preset.config);
  // 预设本身是引用源头，不嵌套指向其他预设，也不携带识图/副 API 等全局附带块。
  delete normalizedConfig.presetId;
  delete normalizedConfig.presetFp;
  delete normalizedConfig.visionApi;
  delete normalizedConfig.decisionApi;
  delete normalizedConfig.emotionApi;
  delete normalizedConfig.thinkingTranslationApi;
  return {
    ...preset,
    name: String(preset.name ?? '').trim(),
    ...(preset.group?.trim() ? { group: preset.group.trim() } : { group: undefined }),
    config: normalizedConfig,
  };
}
