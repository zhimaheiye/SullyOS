import type { APIConfig, ApiPreset, DecisionApiConfig, DecisionFormatId, DecisionProfile } from '../types';
import { normalizeLlmBaseUrl, OPENAI_OFFICIAL_BASE_URL } from './llmEndpoint';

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

export function normalizeApiConfig(config: APIConfig): APIConfig {
  const { imageGeneration: _removedImageApi, ...supported } = config as APIConfig & { imageGeneration?: unknown };
  const visionApi = config.visionApi;
  return {
    ...supported,
    baseUrl: normalizeLlmBaseUrl(normalizeApiBaseUrl(config.baseUrl), config.apiType),
    apiKey: normalizeApiCredential(config.apiKey),
    model: normalizeApiModel(config.model),
    ...(visionApi ? {
      visionApi: {
        enabled: visionApi.enabled === true,
        baseUrl: normalizeApiBaseUrl(visionApi.baseUrl),
        apiKey: normalizeApiCredential(visionApi.apiKey),
        model: normalizeApiModel(visionApi.model),
      },
    } : {}),
  };
}

export function normalizeApiPreset(preset: ApiPreset): ApiPreset {
  return {
    ...preset,
    name: String(preset.name ?? '').trim(),
    config: normalizeApiConfig(preset.config),
  };
}
