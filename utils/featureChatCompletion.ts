import type { APIConfig } from '../types';
import type { ApiCallMeta } from './apiCallLog';
import { currentApiRotation } from './apiChannelRotation';
import { safeFetchJson } from './safeApi';

export function hasUsableFeatureChat(api: APIConfig, options: { inheritsMain: boolean; allowRelay: boolean }) {
    return options.allowRelay || (options.inheritsMain && currentApiRotation().enabled) || !!(api.baseUrl?.trim() && api.model?.trim());
}

export function completeFeatureChat(input: {
    url: string; apiType?: APIConfig['apiType']; headers: HeadersInit; body: object;
    signal: AbortSignal; mainApiRotation: boolean; meta: ApiCallMeta;
}) {
    return safeFetchJson(input.url || '/chat/completions', {
        method: 'POST', __sullyApiType: input.apiType, signal: input.signal, headers: input.headers,
        body: JSON.stringify(input.body),
    }, 0, 120000, input.meta, undefined, { privateTransient: true, businessDiagnostic: true, rotationScope: input.mainApiRotation ? 'main' : undefined });
}
