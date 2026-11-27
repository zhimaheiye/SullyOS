/** Explicit model-list GET; never inference, retries, or global model state. */
import type { ApiPreset } from '../types';
import { llmApiType } from './llmEndpoint';
import { fetchLlm } from './anthropicApi';
import { normalizeApiBaseUrl, normalizeApiCredential } from './apiConfigNormalize';
import { rotationConnectionProblem } from './apiChannelRotation';
import { extractModelIds } from './modelList';
import { safeResponseJson } from './safeApi';
export const rotationConnectionVersion = (preset: ApiPreset) => JSON.stringify([
    normalizeApiBaseUrl(preset.config.baseUrl), normalizeApiCredential(preset.config.apiKey), preset.config.apiType || 'openai',
]);
export async function fetchRotationModels(preset: ApiPreset, signal: AbortSignal): Promise<string[]> {
    if (rotationConnectionProblem(preset)) throw new Error('该渠道连接不可用');
    const response = await fetchLlm(`${normalizeApiBaseUrl(preset.config.baseUrl)}/models`, {
        method: 'GET', __sullyApiType: llmApiType(preset.config), headers: { Authorization: `Bearer ${normalizeApiCredential(preset.config.apiKey)}` }, signal,
    });
    if (!response.ok) throw new Error('模型列表拉取失败，请手动填写或重试');
    const models = extractModelIds(await safeResponseJson(response));
    if (!models.length) throw new Error('列表为空或格式不兼容，可继续手动填写');
    return models;
}
