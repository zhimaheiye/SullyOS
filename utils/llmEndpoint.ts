export type LlmApiType = 'openai' | 'openai-official' | 'gemini-compatible' | 'gemini-native' | 'anthropic';

/** Per-call observations, including reads performed inside a transport adapter. */
export interface LlmResponseInfo {
    status?: number;
    bodyRead?: boolean;
}
export interface LlmRequestInit extends RequestInit {
    /** Unsaved base explicitly being tested in the main model settings. */
    __sullyApiType?: LlmApiType;
    __sullySettingsModelBase?: string;
    __sullyResponseInfo?: LlmResponseInfo;
    __sullyReselectBusySite?: boolean;
    __sullyOnModelSend?: () => void;
}

export async function readLlmResponseText(response: Response, info?: LlmResponseInfo): Promise<string> {
    if (info) {
        info.status = response.status;
        info.bodyRead = false;
    }
    const text = await response.text();
    if (info) info.bodyRead = true;
    return text;
}

export const GEMINI_NATIVE_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
export const OPENAI_OFFICIAL_BASE_URL = 'https://api.openai.com/v1';

export function isLlmApiType(value: unknown): value is LlmApiType {
    return value === 'openai' || value === 'openai-official' || value === 'gemini-compatible' || value === 'gemini-native' || value === 'anthropic';
}

export function isOfficialOpenAiHost(value: string): boolean {
    try { return new URL(value).hostname.toLowerCase() === 'api.openai.com'; }
    catch { return false; }
}

export function isOpenAiOfficialEndpoint(api: { apiType?: LlmApiType; baseUrl?: string } | string): boolean {
    if (typeof api === 'string') return isOfficialOpenAiHost(api);
    return api.apiType !== 'anthropic' && api.apiType !== 'gemini-compatible' && api.apiType !== 'gemini-native'
        && (api.apiType === 'openai-official' || isOfficialOpenAiHost(api.baseUrl || ''));
}

/** Native endpoints are self-describing, including in the legacy three-field amsg credential. */
export function isAnthropicEndpoint(value: string): boolean {
    try { return /\/messages(?:\/(?:chat\/completions|models))?\/?$/.test(new URL(value).pathname); }
    catch { return false; }
}

export function normalizeLlmBaseUrl(value: string, type?: LlmApiType): string {
    const base = value.trim().replace(/\/+$/, '');
    if (!base) return base;
    if (!type) return base;
    try {
        const url = new URL(base);
        if (type === 'anthropic') {
            url.pathname = url.pathname.replace(/\/(?:messages(?:\/chat\/completions)?|chat\/completions|models)\/?$/, '').replace(/\/+$/, '');
            if (!url.pathname || url.pathname === '/') url.pathname = '/v1';
            url.pathname += '/messages';
        } else if (type === 'gemini-compatible') {
            url.pathname = url.pathname.replace(/(?:\/(?:messages|chat\/completions|models))+\/?$/, '');
        } else if (type === 'gemini-native') {
            url.pathname = url.pathname
                .replace(/\/models\/[^/]+:(?:streamGenerateContent|generateContent)\/?$/, '')
                .replace(/(?:\/(?:messages|chat\/completions|models))+\/?$/, '')
                .replace(/\/+$/, '');
            if (!/\/v1(?:beta|alpha)?$/i.test(url.pathname)) {
                url.pathname = `${url.pathname}/v1beta`;
            }
        } else if (type === 'openai-official') {
            url.pathname = url.pathname
                .replace(/\/+$/, '')
                .replace(/(?:\/(?:messages|chat\/completions|models))+$/, '')
                .replace(/\/+$/, '') || '/v1';
        } else {
            url.pathname = url.pathname.replace(/\/messages(?:\/chat\/completions)?\/?$/, '');
        }
        return url.href.replace(/\/$/, '');
    } catch { return base; }
}

export function nativeRequestUrl(value: string): string {
    const url = new URL(value);
    url.pathname = url.pathname.replace(/\/messages\/chat\/completions\/?$/, '/messages').replace(/\/messages\/models\/?$/, '/models');
    return url.href;
}

export const llmApiType = (api: {apiType?: LlmApiType; baseUrl: string}): LlmApiType =>
    isLlmApiType(api.apiType) ? api.apiType : isAnthropicEndpoint(api.baseUrl) ? 'anthropic' : isOfficialOpenAiHost(api.baseUrl) ? 'openai-official' : 'openai';

/** 有的中转把报错装在 200 里：正文写明了状态码时按那个状态码算。调用前先排除有 choices 的正常回复。本机和 Worker 共用。 */
export function statusInOkBody(data: any): number | undefined {
    const error = data.error && typeof data.error === 'object' ? data.error : {};
    return [error.status, error.http_status, error.code, data.status, data.code]
        .map(Number).find(status => Number.isInteger(status) && status >= 400 && status <= 599);
}
