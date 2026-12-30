import { isOpenAiOfficialEndpoint, normalizeLlmBaseUrl, type LlmApiType } from './llmEndpoint';

export type LlmRequestInit = RequestInit & { __sullyApiType?: LlmApiType };

const COMPLETION_PATH = /\/chat\/completions\/?$/;
const LLM_PATH = /\/(chat\/completions|models)\/?$/;

export function isOpenAiReasoningModel(model: unknown): boolean {
    return typeof model === 'string' && /(?:\bgpt-?[56]|(?:^|[/:])o[134])(?:[-._:]|$)/i.test(model.trim());
}

export function adaptOpenAiOfficialBody(body: Record<string, any>): boolean {
    const reasoning = isOpenAiReasoningModel(body.model);
    const latestChat = typeof body.model === 'string' && /(?:^|\/)chat-latest$/i.test(body.model.trim());
    let changed = false;
    if (body.max_completion_tokens === undefined && body.max_tokens !== undefined) {
        body.max_completion_tokens = body.max_tokens;
        changed = true;
    }
    if (reasoning && typeof body.max_completion_tokens === 'number'
        && body.max_completion_tokens > 0 && body.max_completion_tokens <= 32) {
        body.max_completion_tokens = 1024;
        changed = true;
    }
    const unsupported = ['max_tokens', 'thinking', 'extra_body', 'top_k'];
    if (reasoning || latestChat) unsupported.push('temperature', 'top_p', 'logprobs', 'top_logprobs', 'frequency_penalty', 'presence_penalty');
    if (!reasoning) unsupported.push('reasoning_effort');
    if (body.stream !== true) unsupported.push('stream_options');
    for (const key of unsupported) {
        if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
        delete body[key];
        changed = true;
    }
    return changed;
}

export function isOpenAiOfficialRequest(url: string, init?: LlmRequestInit): boolean {
    return isOpenAiOfficialEndpoint({ baseUrl: url, apiType: init?.__sullyApiType });
}

/** Accept older root URLs and full endpoint URLs without changing the origin or a proxy prefix. */
export function normalizeOpenAiOfficialRequestUrl(value: string): string {
    try {
        const url = new URL(value);
        const operation = url.pathname.match(LLM_PATH)?.[1];
        if (!operation) return value;
        url.pathname = new URL(normalizeLlmBaseUrl(url.href, 'openai-official')).pathname + '/' + operation;
        return url.href;
    } catch { return value; }
}

/** JSON completion requests are the only requests whose body uses these fields. */
export function adaptOpenAiOfficialRequestInit(url: string, init?: LlmRequestInit): LlmRequestInit | undefined {
    if (!init || init.method?.toUpperCase() !== 'POST' || typeof init.body !== 'string'
        || !COMPLETION_PATH.test(url.split(/[?#]/, 1)[0]) || !isOpenAiOfficialRequest(url, init)) return init;
    try {
        const parsed = JSON.parse(init.body);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !adaptOpenAiOfficialBody(parsed)) return init;
        const headers = new Headers(init.headers);
        headers.delete('content-length');
        return { ...init, headers, body: JSON.stringify(parsed) };
    } catch { return init; }
}

type SavedApi = { baseUrl: string; apiKey: string; model: string; apiType?: LlmApiType };

/** Bare calls lack a tag. Match the URL and credential, using the model to resolve shared proxies. */
export function findSavedChatApiType(url: string, headers: HeadersInit | undefined, model: unknown,
    apis: readonly (SavedApi | undefined)[]): LlmApiType | undefined {
    const authorization = new Headers(headers).get('authorization') || '';
    const key = authorization.replace(/^Bearer\s+/i, '');
    const target = url.replace(/\/$/, '');
    const candidates = apis.filter(api => api?.baseUrl
        && (api.apiKey === key || (!api.apiKey && key === 'sk-none'))
        && `${api.baseUrl.replace(/\/+$/, '')}/chat/completions` === target);
    const exact = candidates.filter(api => api?.model === model);
    const matches = exact.length ? exact : candidates;
    const type = matches[0]?.apiType;
    if ((type === 'gemini-compatible' || type === 'gemini-native') && !exact.length) return undefined;
    return type && matches.every(api => api?.apiType === type) ? type : undefined;
}
