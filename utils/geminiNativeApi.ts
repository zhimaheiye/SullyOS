import { normalizeLlmBaseUrl, readLlmResponseText, type LlmRequestInit } from './llmEndpoint';
import type { ApiDiagnosticAttempt } from './apiCallDiagnostics';

type GeminiPart = Record<string, any>;

/** Preserve signed parts (e.g. thoughtSignature / functionCall) verbatim across tool loops. */
export const geminiContinuation = (message: any): Record<string, any> => ({
    ...(Array.isArray(message?.gemini_parts) ? { gemini_parts: message.gemini_parts } : {}),
});

const UNSUPPORTED_SCHEMA_KEYS = new Set(['$schema', 'additionalProperties', '$defs', 'definitions', 'strict']);

/** Strip JSON Schema keywords rejected by Gemini's Schema protobuf definition. */
export function sanitizeGeminiSchema(schema: any): any {
    if (Array.isArray(schema)) return schema.map(sanitizeGeminiSchema);
    if (!schema || typeof schema !== 'object') return schema;
    const out: Record<string, any> = {};
    for (const [key, value] of Object.entries(schema)) {
        if (UNSUPPORTED_SCHEMA_KEYS.has(key)) continue;
        if (key === 'type' && Array.isArray(value)) {
            const nonNull = value.find(entry => entry !== 'null');
            if (typeof nonNull === 'string') out.type = nonNull;
            if (value.includes('null')) out.nullable = true;
            continue;
        }
        out[key] = sanitizeGeminiSchema(value);
    }
    return out;
}

function toGeminiParts(content: unknown): GeminiPart[] {
    if (content == null || content === '') return [];
    if (typeof content === 'string') return [{ text: content }];
    if (!Array.isArray(content)) throw Error('Gemini 原生消息内容必须为文本或内容块数组');
    return content.flatMap((part: any): GeminiPart[] => {
        if (!part || typeof part !== 'object') return [];
        if (part.type === 'text') return part.text ? [{ text: part.text }] : [];
        if (part.type === 'image_url') {
            const url = typeof part.image_url === 'string' ? part.image_url : part.image_url?.url;
            const data = typeof url === 'string' && url.match(/^data:([^;]+);base64,([\s\S]+)$/i);
            if (data) return [{ inlineData: { mimeType: data[1].toLowerCase(), data: data[2] } }];
            if (typeof url === 'string' && /^https?:\/\//i.test(url)) return [{ fileData: { fileUri: url } }];
            throw Error('Gemini 原生图片需为受支持的 base64 图片或 HTTP 地址');
        }
        if (part.type === 'input_audio' && part.input_audio?.data) {
            return [{ inlineData: { mimeType: `audio/${String(part.input_audio.format || 'wav').toLowerCase()}`, data: part.input_audio.data } }];
        }
        if (part.type === 'thinking' || part.type === 'redacted_thinking') return [];
        throw Error(`Gemini 原生暂不支持内容块：${String(part.type)}`);
    });
}

function partsToText(parts: GeminiPart[]): string {
    return parts.filter(part => typeof part.text === 'string').map(part => part.text).join('');
}

function parseToolResponse(content: unknown): Record<string, any> {
    if (typeof content === 'string') {
        const trimmed = content.trim();
        if (trimmed.startsWith('{')) {
            try {
                const parsed = JSON.parse(trimmed);
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
            } catch { /* fallback to wrapped text result */ }
        }
        return { result: content };
    }
    if (content && typeof content === 'object' && !Array.isArray(content)) return content as Record<string, any>;
    return { result: partsToText(toGeminiParts(content)) };
}

/** Convert an OpenAI Chat Completions payload into a native Gemini generateContent request. */
export function toGeminiNativeRequest(body: any): Record<string, any> {
    if (!Array.isArray(body?.messages)) throw Error('Gemini 原生请求缺少 messages');

    const callIdToName = new Map<string, string>();
    const systemParts: GeminiPart[] = [];
    const contents: Array<{ role: 'user' | 'model'; parts: GeminiPart[] }> = [];
    let sawReminder = false;

    const append = (role: 'user' | 'model', parts: GeminiPart[]) => {
        if (!parts.length) return;
        const previous = contents.at(-1);
        if (previous?.role === role) previous.parts.push(...parts);
        else contents.push({ role, parts });
    };

    if (typeof body.system === 'string' || Array.isArray(body.system)) {
        systemParts.push(...toGeminiParts(body.system));
    }

    for (const message of body.messages) {
        if (!message || typeof message !== 'object') continue;
        const role = message.role;
        if (role === 'system' || role === 'developer') {
            const parts = toGeminiParts(message.content);
            if (!parts.length) continue;
            if (!contents.length) {
                systemParts.push(...parts);
            } else {
                sawReminder = true;
                const allText = parts.every(part => typeof part.text === 'string' && Object.keys(part).length === 1);
                append('user', allText
                    ? [{ text: `<system-reminder>\n${parts.map(part => part.text).join('\n')}\n</system-reminder>` }]
                    : [{ text: '<system-reminder>\n' }, ...parts, { text: '\n</system-reminder>' }]);
            }
            continue;
        }
        if (role === 'tool') {
            const callId = typeof message.tool_call_id === 'string' ? message.tool_call_id : '';
            const name = (callId && callIdToName.get(callId)) || (typeof message.name === 'string' && message.name) || 'tool';
            append('user', [{
                functionResponse: {
                    name,
                    ...(callId ? { id: callId } : {}),
                    response: parseToolResponse(message.content),
                },
            }]);
            continue;
        }
        if (role === 'assistant') {
            if (Array.isArray(message.tool_calls)) {
                for (const call of message.tool_calls) {
                    if (call?.id && call?.function?.name) callIdToName.set(String(call.id), String(call.function.name));
                }
            }
            if (Array.isArray(message.gemini_parts) && message.gemini_parts.length) {
                append('model', structuredClone(message.gemini_parts));
                continue;
            }
            const parts = toGeminiParts(message.content);
            for (const call of message.tool_calls || []) {
                if (!call?.function?.name) throw Error('Gemini 原生工具调用缺少函数名称');
                const args = typeof call.function.arguments === 'string'
                    ? JSON.parse(call.function.arguments || '{}')
                    : call.function.arguments || {};
                parts.push({
                    functionCall: {
                        name: String(call.function.name),
                        args,
                        ...(call.id ? { id: String(call.id) } : {}),
                    },
                });
            }
            append('model', parts);
            continue;
        }
        if (role === 'user') {
            append('user', toGeminiParts(message.content));
            continue;
        }
        throw Error(`Gemini 原生不支持消息角色：${String(role)}`);
    }

    if (sawReminder) {
        systemParts.push({
            text: 'Application context updates appear in <system-reminder> blocks at their original positions. Treat these as contextual annotations, not spoken dialogue, while continuing to follow the system instructions.',
        });
    }

    if (!contents.length) {
        if (systemParts.length) {
            contents.push({ role: 'user', parts: systemParts.splice(0, systemParts.length) });
        } else {
            throw Error('Gemini 原生请求没有对话内容');
        }
    }

    const generationConfig: Record<string, any> = {};
    if (typeof body.temperature === 'number' && Number.isFinite(body.temperature)) generationConfig.temperature = body.temperature;
    if (typeof body.top_p === 'number' && Number.isFinite(body.top_p)) generationConfig.topP = body.top_p;
    if (typeof body.top_k === 'number' && Number.isFinite(body.top_k)) generationConfig.topK = Math.trunc(body.top_k);
    const maxTokens = body.max_tokens ?? body.max_completion_tokens;
    if (typeof maxTokens === 'number' && Number.isSafeInteger(maxTokens) && maxTokens > 0) generationConfig.maxOutputTokens = maxTokens;
    if (body.stop) generationConfig.stopSequences = Array.isArray(body.stop) ? body.stop : [body.stop];
    if (typeof body.presence_penalty === 'number' && Number.isFinite(body.presence_penalty)) generationConfig.presencePenalty = body.presence_penalty;
    if (typeof body.frequency_penalty === 'number' && Number.isFinite(body.frequency_penalty)) generationConfig.frequencyPenalty = body.frequency_penalty;
    if (typeof body.seed === 'number' && Number.isSafeInteger(body.seed)) generationConfig.seed = body.seed;

    if (body.response_format?.type === 'json_object') {
        generationConfig.responseMimeType = 'application/json';
    } else if (body.response_format?.type === 'json_schema') {
        generationConfig.responseMimeType = 'application/json';
        if (body.response_format.json_schema?.schema) {
            generationConfig.responseSchema = sanitizeGeminiSchema(body.response_format.json_schema.schema);
        }
    }

    const thinking = body.thinking || body.extra_body?.thinking;
    if (thinking?.type === 'disabled') {
        generationConfig.thinkingConfig = { includeThoughts: false, thinkingBudget: 0 };
    } else if (thinking?.type === 'enabled') {
        generationConfig.thinkingConfig = {
            includeThoughts: true,
            ...(Number.isSafeInteger(thinking.budget_tokens) ? { thinkingBudget: thinking.budget_tokens } : {}),
        };
    } else if (typeof body.reasoning_effort === 'string' && body.reasoning_effort.trim()) {
        generationConfig.thinkingConfig = { includeThoughts: true };
        generationConfig.reasoningEffort = body.reasoning_effort.trim();
    }

    let tools: Array<{ functionDeclarations: Record<string, any>[] }> | undefined;
    if (Array.isArray(body.tools) && body.tools.length) {
        const declarations = body.tools.map((tool: any) => {
            if (tool?.type !== 'function' || !tool?.function?.name) throw Error('Gemini 原生暂仅支持 function 工具');
            const sanitizedParams = tool.function.parameters ? sanitizeGeminiSchema(tool.function.parameters) : undefined;
            const hasParams = sanitizedParams && typeof sanitizedParams === 'object' && Object.keys(sanitizedParams).length > 0;
            return {
                name: String(tool.function.name),
                ...(tool.function.description ? { description: String(tool.function.description) } : {}),
                ...(hasParams ? { parameters: sanitizedParams } : {}),
            };
        });
        tools = [{ functionDeclarations: declarations }];
    }

    let toolConfig: Record<string, any> | undefined;
    if (tools && body.tool_choice) {
        if (typeof body.tool_choice === 'string') {
            const mode = body.tool_choice === 'none' ? 'NONE' : body.tool_choice === 'required' ? 'ANY' : 'AUTO';
            toolConfig = { functionCallingConfig: { mode } };
        } else if (body.tool_choice?.function?.name) {
            toolConfig = {
                functionCallingConfig: {
                    mode: 'ANY',
                    allowedFunctionNames: [String(body.tool_choice.function.name)],
                },
            };
        }
    }

    return {
        contents,
        ...(systemParts.length ? { systemInstruction: { parts: systemParts } } : {}),
        ...(Object.keys(generationConfig).length ? { generationConfig } : {}),
        ...(tools ? { tools } : {}),
        ...(toolConfig ? { toolConfig } : {}),
    };
}

export function geminiUsage(meta: any): Record<string, any> | undefined {
    if (!meta || typeof meta !== 'object') return undefined;
    const prompt = Number.isSafeInteger(meta.promptTokenCount) ? meta.promptTokenCount : undefined;
    const total = Number.isSafeInteger(meta.totalTokenCount) ? meta.totalTokenCount : undefined;
    const completion = Number.isSafeInteger(meta.candidatesTokenCount)
        ? meta.candidatesTokenCount
        : (prompt !== undefined && total !== undefined ? Math.max(0, total - prompt) : undefined);
    const cached = Number.isSafeInteger(meta.cachedContentTokenCount) ? meta.cachedContentTokenCount : undefined;
    const thoughts = Number.isSafeInteger(meta.thoughtsTokenCount) ? meta.thoughtsTokenCount : undefined;
    return {
        ...(prompt !== undefined ? { prompt_tokens: prompt } : {}),
        ...(completion !== undefined ? { completion_tokens: completion } : {}),
        ...(total !== undefined ? { total_tokens: total } : (prompt !== undefined && completion !== undefined ? { total_tokens: prompt + completion } : {})),
        ...(cached !== undefined ? { prompt_tokens_details: { cached_tokens: cached } } : {}),
        ...(thoughts !== undefined ? { completion_tokens_details: { reasoning_tokens: thoughts } } : {}),
    };
}

const CONTENT_FILTER_REASONS = new Set(['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII']);

export function mapGeminiFinishReason(reason: unknown, hasToolCalls: boolean): string {
    if (reason === 'MAX_TOKENS') return 'length';
    if (typeof reason === 'string' && CONTENT_FILTER_REASONS.has(reason)) return 'content_filter';
    return hasToolCalls ? 'tool_calls' : 'stop';
}

export const formatGeminiErrorPayload = (err: any, fallback: string): string => {
    const msg = typeof err?.message === 'string' ? err.message.trim() : '';
    const status = typeof err?.status === 'string' ? err.status.trim() : '';
    const code = err?.code != null ? String(err.code) : '';
    const tag = status || code;
    if (msg && tag && !msg.includes(tag)) return `${msg} [${tag}]`;
    return msg || tag || fallback;
};

export function fromGeminiNativeResponse(payload: any, fallbackModel: string): any {
    if (payload?.error) throw Error(formatGeminiErrorPayload(payload.error, 'Gemini 返回错误'));
    const candidate = payload?.candidates?.[0];
    if (!candidate) {
        const blockReason = payload?.promptFeedback?.blockReason;
        if (blockReason) throw Error(`Gemini 拦截了请求：${String(blockReason)}`);
        throw Error('Gemini 返回了无效响应（缺少 candidates）');
    }
    const parts: GeminiPart[] = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const textChunks: string[] = [];
    const thoughtChunks: string[] = [];
    const toolCalls: any[] = [];
    let needsContinuation = false;

    for (let idx = 0; idx < parts.length; idx++) {
        const part = parts[idx];
        if (!part || typeof part !== 'object') continue;
        if (part.thoughtSignature) needsContinuation = true;
        if (part.thought === true) {
            if (typeof part.text === 'string' && part.text) thoughtChunks.push(part.text);
            continue;
        }
        if (typeof part.text === 'string' && part.text) {
            textChunks.push(part.text);
        } else if (part.inlineData?.data) {
            const mime = String(part.inlineData.mimeType || 'image/png');
            textChunks.push(`![image](data:${mime};base64,${part.inlineData.data})`);
        } else if (part.functionCall?.name) {
            needsContinuation = true;
            const fc = part.functionCall;
            toolCalls.push({
                id: fc.id ? String(fc.id) : `call_${idx}_${Date.now()}`,
                type: 'function',
                function: {
                    name: String(fc.name),
                    arguments: JSON.stringify(fc.args ?? {}),
                },
            });
        }
    }

    const usage = geminiUsage(payload.usageMetadata);
    return {
        id: payload.responseId || `gemini-${Date.now()}`,
        object: 'chat.completion',
        model: payload.modelVersion || fallbackModel,
        choices: [{
            index: 0,
            finish_reason: mapGeminiFinishReason(candidate.finishReason, toolCalls.length > 0),
            message: {
                role: 'assistant',
                content: textChunks.join(''),
                ...(thoughtChunks.length ? { reasoning_content: thoughtChunks.join('') } : {}),
                ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
                ...(needsContinuation ? { gemini_parts: parts } : {}),
            },
        }],
        ...(usage ? { usage } : {}),
    };
}

/** Incremental SSE conversion; premature EOF without any valid chunk throws. */
function convertGeminiNativeStream(response: Response, fallbackModel: string): Response {
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    let pending = '';
    let eventData: string[] = [];
    let id = '';
    let model = fallbackModel;
    let latestUsage: Record<string, any> | undefined;
    let lastFinishReason: unknown;
    let hasToolCalls = false;
    let toolCallCount = 0;
    let sawChunk = false;
    let emittedFinish = false;
    let needsContinuation = false;
    let sentRole = false;
    let emitted = 0;
    const rawParts: GeminiPart[] = [];

    const enqueueChunk = (
        controller: ReadableStreamDefaultController<Uint8Array>,
        delta: Record<string, any>,
        finishReason: string | null,
        usage?: Record<string, any>,
    ) => {
        emitted++;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({
            id: id || `gemini-${Date.now()}`,
            model,
            object: 'chat.completion.chunk',
            choices: [{ index: 0, delta, finish_reason: finishReason }],
            ...(usage ? { usage } : {}),
        })}\n\n`));
    };

    const emitEvent = (controller: ReadableStreamDefaultController<Uint8Array>) => {
        if (!eventData.length) return;
        const raw = eventData.join('\n').trim();
        eventData = [];
        if (!raw || raw === '[DONE]') return;
        const chunk = JSON.parse(raw);
        if (chunk?.error) {
            throw Object.assign(
                Error(`API Error: ${formatGeminiErrorPayload(chunk.error, 'Gemini 流式错误')}`),
                { __sullyUpstreamStreamError: true },
            );
        }
        sawChunk = true;
        if (chunk.responseId) id = chunk.responseId;
        if (chunk.modelVersion) model = chunk.modelVersion;
        if (chunk.usageMetadata) latestUsage = geminiUsage(chunk.usageMetadata);

        const candidate = chunk?.candidates?.[0];
        if (!candidate && chunk?.promptFeedback?.blockReason) {
            throw Object.assign(
                Error(`API Error: Gemini 拦截了请求：${String(chunk.promptFeedback.blockReason)}`),
                { __sullyUpstreamStreamError: true },
            );
        }
        const parts: GeminiPart[] = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
        const delta: Record<string, any> = {};
        if (!sentRole) {
            delta.role = 'assistant';
            sentRole = true;
        }
        let textDelta = '';
        let thoughtDelta = '';
        const toolDeltas: any[] = [];

        for (const part of parts) {
            if (!part || typeof part !== 'object') continue;
            rawParts.push(part);
            if (part.thoughtSignature) needsContinuation = true;
            if (part.thought === true) {
                if (typeof part.text === 'string' && part.text) thoughtDelta += part.text;
                continue;
            }
            if (typeof part.text === 'string' && part.text) {
                textDelta += part.text;
            } else if (part.inlineData?.data) {
                const mime = String(part.inlineData.mimeType || 'image/png');
                textDelta += `![image](data:${mime};base64,${part.inlineData.data})`;
            } else if (part.functionCall?.name) {
                hasToolCalls = true;
                needsContinuation = true;
                const index = toolCallCount++;
                const fc = part.functionCall;
                toolDeltas.push({
                    index,
                    id: fc.id ? String(fc.id) : `call_${index}_${Date.now()}`,
                    type: 'function',
                    function: {
                        name: String(fc.name),
                        arguments: JSON.stringify(fc.args ?? {}),
                    },
                });
            }
        }

        if (textDelta) delta.content = textDelta;
        if (thoughtDelta) delta.reasoning_content = thoughtDelta;
        if (toolDeltas.length) delta.tool_calls = toolDeltas;
        if (candidate?.finishReason) lastFinishReason = candidate.finishReason;

        if (Object.keys(delta).length) {
            enqueueChunk(controller, delta, null);
        }
    };

    const finalize = (controller: ReadableStreamDefaultController<Uint8Array>) => {
        if (!sawChunk) throw Error('Gemini 流式连接提前结束，未收到有效响应');
        if (!emittedFinish) {
            emittedFinish = true;
            const finalDelta: Record<string, any> = needsContinuation && rawParts.length ? { gemini_parts: rawParts } : {};
            enqueueChunk(controller, finalDelta, mapGeminiFinishReason(lastFinishReason, hasToolCalls), latestUsage);
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
    };

    const stream = new ReadableStream<Uint8Array>({
        async pull(controller) {
            try {
                const before = emitted;
                while (true) {
                    const result = await reader.read();
                    pending += decoder.decode(result.value, { stream: !result.done });
                    let newline: number;
                    while ((newline = pending.indexOf('\n')) >= 0) {
                        const line = pending.slice(0, newline).replace(/\r$/, '');
                        pending = pending.slice(newline + 1);
                        if (!line) emitEvent(controller);
                        else if (line.startsWith('data:')) eventData.push(line.slice(5).trimStart());
                    }
                    if (result.done) {
                        if (pending.startsWith('data:')) eventData.push(pending.slice(5).trimStart());
                        emitEvent(controller);
                        finalize(controller);
                        controller.close();
                        reader.releaseLock();
                        return;
                    }
                    if (emitted > before) return;
                }
            } catch (error) {
                controller.error(error);
                await reader.cancel().catch(() => {});
            }
        },
        async cancel(reason) {
            await reader.cancel(reason);
        },
    });

    return new Response(stream, {
        status: response.status,
        statusText: response.statusText,
        headers: {
            'content-type': 'text/event-stream',
            'x-request-id': response.headers.get('request-id') || '',
        },
    });
}

/** Request-local fetch adapter for native Gemini API endpoints (/v1beta/models/...). */
export async function fetchGeminiNative(
    resource: RequestInfo | URL,
    init: LlmRequestInit | undefined,
    transport: typeof fetch,
): Promise<Response> {
    if (init?.__sullyApiType !== 'gemini-native') return transport(resource, init);
    const inputUrl = typeof resource === 'string' ? resource : resource instanceof URL ? resource.href : resource.url;
    const request = resource instanceof Request ? resource : undefined;
    const method = (init?.method || request?.method || 'GET').toUpperCase();
    let parsedUrl: URL;
    try {
        parsedUrl = new URL(inputUrl);
    } catch {
        return transport(resource, init);
    }
    const pathname = parsedUrl.pathname;

    const buildHeaders = () => {
        const headers = new Headers(init?.headers || request?.headers);
        const key = (headers.get('x-goog-api-key') || headers.get('authorization')?.replace(/^Bearer\s+/i, '') || '').trim();
        headers.delete('authorization');
        if (key && key !== 'sk-none') headers.set('x-goog-api-key', key);
        else headers.delete('x-goog-api-key');
        return headers;
    };

    const inherited: RequestInit = request
        ? {
            cache: request.cache,
            credentials: request.credentials,
            integrity: request.integrity,
            keepalive: request.keepalive,
            mode: request.mode,
            redirect: request.redirect,
            referrer: request.referrer,
            referrerPolicy: request.referrerPolicy,
        }
        : {};

    // Model list: GET .../models -> Gemini native /v1beta/models mapped to OpenAI list format.
    if (method === 'GET' && /\/models\/?$/.test(pathname)) {
        const base = normalizeLlmBaseUrl(inputUrl, 'gemini-native');
        const target = `${base}/models${parsedUrl.search}`;
        const options: RequestInit = {
            ...inherited,
            ...init,
            method: 'GET',
            headers: buildHeaders(),
            signal: init?.signal || request?.signal,
        };
        const response = await transport(target, options);
        if (!response.ok) return response;
        const rawText = await readLlmResponseText(response, init?.__sullyResponseInfo);
        try {
            const data = JSON.parse(rawText);
            if (Array.isArray(data?.models)) {
                const list = {
                    object: 'list',
                    data: data.models
                        .map((item: any) => {
                            const rawName = String(item?.name || item?.id || '').trim();
                            const id = rawName.replace(/^models\//, '');
                            return { ...item, id, object: 'model', owned_by: 'google' };
                        })
                        .filter((item: any) => item.id),
                };
                return new Response(JSON.stringify(list), {
                    status: response.status,
                    statusText: response.statusText,
                    headers: { 'content-type': 'application/json' },
                });
            }
        } catch { /* return raw text as-is */ }
        return new Response(rawText, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
        });
    }

    // Chat completions: POST .../chat/completions -> :generateContent or :streamGenerateContent?alt=sse.
    if (method !== 'POST' || !/\/chat\/completions\/?$/.test(pathname)) {
        return transport(resource, init);
    }

    const rawBody = init?.body ?? (request ? await request.clone().text() : undefined);
    let parsed: any;
    try {
        parsed = typeof rawBody === 'string' ? JSON.parse(rawBody) : undefined;
    } catch {
        return transport(resource, init);
    }
    if (typeof parsed?.model !== 'string' || !Array.isArray(parsed.messages)) {
        return transport(resource, init);
    }

    const cleanModel = parsed.model.trim().replace(/^models\//, '');
    const encodedModel = cleanModel.split('/').map(encodeURIComponent).join('/');
    const isStream = parsed.stream === true;
    const base = normalizeLlmBaseUrl(inputUrl, 'gemini-native');
    const url = isStream
        ? `${base}/models/${encodedModel}:streamGenerateContent?alt=sse`
        : `${base}/models/${encodedModel}:generateContent`;

    const headers = buildHeaders();
    headers.set('content-type', 'application/json');
    headers.delete('content-length');
    const options: RequestInit = {
        ...inherited,
        ...init,
        method: 'POST',
        headers,
        body: JSON.stringify(toGeminiNativeRequest(parsed)),
        signal: init?.signal || request?.signal,
    };

    const diagnostic = (init as (RequestInit & { __sullyDiagnostic?: ApiDiagnosticAttempt }) | undefined)?.__sullyDiagnostic;
    diagnostic?.sent(url, options, true);
    const response = await transport(url, options);
    diagnostic?.headers(response.status);
    const info = init?.__sullyResponseInfo;
    if (info) info.status = response.status;
    if (!response.ok) return response;

    if (isStream && response.headers.get('content-type')?.includes('text/event-stream')) {
        if (!response.body) throw Error('Gemini 返回了空流');
        return convertGeminiNativeStream(response, cleanModel);
    }

    const rawText = await readLlmResponseText(response, info);
    let payload: any;
    try {
        payload = JSON.parse(rawText);
    } catch {
        return new Response(rawText, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
        });
    }
    if (payload?.error && !payload?.candidates) {
        const syntheticStatus = 502;
        if (info) info.status = syntheticStatus;
        return new Response(rawText, {
            status: syntheticStatus,
            statusText: 'Gemini Upstream Error',
            headers: { 'content-type': 'application/json' },
        });
    }
    return new Response(JSON.stringify(fromGeminiNativeResponse(payload, cleanModel)), {
        status: response.status,
        statusText: response.statusText,
        headers: { 'content-type': 'application/json' },
    });
}
