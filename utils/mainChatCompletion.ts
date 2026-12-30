import { checkLocalAgentPermit, type LocalAgentPermit } from './localAgentPermit';
import type { LlmApiType, LlmRequestInit } from './llmEndpoint';
import { safeFetchJson, type StreamHooks } from './safeApi';
import type { ApiCallMeta } from './apiCallLog';

interface MainChatCompletionOptions {
    body: Record<string, any>;
    url: string;
    headers: HeadersInit;
    apiType?: LlmApiType;
    scope: 'private' | 'group' | 'task';
    signal?: AbortSignal;
    streamHooks?: StreamHooks;
    meta?: ApiCallMeta;
    retries?: number;
    privateTransient?: boolean;
    localAgentPermit?: LocalAgentPermit;
    onHeaders?: (status: number) => void;
    businessDiagnostic?: boolean;
    mainApiRotation?: boolean;
}

/** 普通私聊和群聊正文只走用户配置的 API URL、Key 和模型。 */
export async function completeMainChat(options: MainChatCompletionOptions): Promise<any> {
    return safeFetchJson(options.url, {
        method: 'POST', headers: options.headers, body: JSON.stringify(options.body), signal: options.signal, __sullyApiType: options.apiType,
    } satisfies LlmRequestInit, options.retries ?? 2, 0, options.meta, options.streamHooks, { privateTransient: options.privateTransient, localAgentPermit: options.localAgentPermit, onHeaders: options.onHeaders, businessDiagnostic: options.businessDiagnostic, rotationScope: options.mainApiRotation ? 'main' : undefined });
}
