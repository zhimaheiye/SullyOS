import type {
  ActiveMsg2GlobalConfig,
  APIConfig,
  ApiPreset,
  CharacterProfile,
} from '../types';
import { resolveDialogueApi } from './characterApi';
import { toCredentialValue, type LlmCredentialRow } from './amsgLlmCredentials';

/** One encrypted user-level row shared by every cloud proactive task. */
export const CLOUD_PROACTIVE_CRED_ID = 'global/proactive';
export const API_PRESETS_STORAGE_KEY = 'os_api_presets';

export const loadApiPresetsForCloudProactive = (): ApiPreset[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(API_PRESETS_STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is ApiPreset =>
      !!item && typeof item.id === 'string' && !!item.config && typeof item.config === 'object') : [];
  } catch {
    return [];
  }
};

export type ResolvedCloudProactiveApi = {
  source: 'dedicated' | 'inherited';
  api: APIConfig;
  credentialRef: string;
  revision: number;
};

const requireUsableApi = (api: APIConfig, message: string): APIConfig => {
  if (!toCredentialValue(api)) throw new Error(message);
  return api;
};

/**
 * The single routing throat for cloud proactive body generation.
 * Manual/instant chat never calls this helper. An explicitly selected but unavailable route never falls back.
 */
export const resolveCloudProactiveApi = (input: {
  globalConfig: Pick<ActiveMsg2GlobalConfig, 'cloudProactiveApi'>;
  char: Pick<CharacterProfile, 'id' | 'dialogueApi'>;
  apiConfig: APIConfig;
  presets?: ApiPreset[];
}): ResolvedCloudProactiveApi => {
  const selection = input.globalConfig.cloudProactiveApi;
  const presets = input.presets ?? loadApiPresetsForCloudProactive();
  const preset = selection?.presetId ? presets.find((item) => item.id === selection.presetId) : undefined;
  if (selection?.enabled) {
    if (!preset) throw new Error('云端主动消息专用 API 已启用，但所选预设不存在；已停止，不会回落主 API。');
    return {
      source: 'dedicated',
      api: requireUsableApi(preset.config, '云端主动消息专用 API 配置不完整；已停止，不会回落主 API。'),
      credentialRef: CLOUD_PROACTIVE_CRED_ID,
      revision: selection?.revision ?? 0,
    };
  }
  const inherited = requireUsableApi(
    resolveDialogueApi(input.apiConfig, input.char) as APIConfig,
    '主动消息 2.0 缺少可用的 API URL / Key / Model。',
  );
  return {
    source: 'inherited',
    api: inherited,
    credentialRef: `char:${input.char.id}/chat`,
    revision: selection?.revision ?? 0,
  };
};

export const buildCloudProactiveCredentialRow = (
  resolved: ResolvedCloudProactiveApi,
): LlmCredentialRow => ({
  credId: resolved.credentialRef,
  value: toCredentialValue(resolved.api)!,
});

export const nextCloudProactiveRevision = (current: number | undefined): number =>
  Math.max(Date.now(), Number.isSafeInteger(current) ? Number(current) + 1 : 1);

export const isCloudProactiveRevisionCurrent = async (
  read: () => Promise<Pick<ActiveMsg2GlobalConfig, 'cloudProactiveApi'>>,
  revision: number,
): Promise<boolean> => (await read()).cloudProactiveApi?.revision === revision;
