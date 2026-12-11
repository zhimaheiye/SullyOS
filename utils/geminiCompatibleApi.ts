import type { LlmRequestInit } from './llmEndpoint';

/** Only the selected Chat Completions wire request is rewritten. */
export function adaptGeminiCompatibleBody(body: Record<string, any>): boolean {
    if (!Array.isArray(body.messages)) return false;
    const messages: Record<string, any>[] = body.messages;
    const isInstruction = (message: Record<string, any>) => message?.role === 'system' || message?.role === 'developer';
    const instructions = messages.filter(isInstruction);
    if (!instructions.length) return false;
    const first = instructions[0];
    if (instructions.length === 1 && first === messages[0] && first.role === 'system') return false;

    let content = first.content;
    if (instructions.length > 1) {
        if (instructions.every(message => typeof message.content === 'string')) {
            content = instructions.map(message => message.content).join('\n\n');
        } else {
            // Keep structured parts intact, including text block boundaries and metadata.
            content = instructions.flatMap((message, index) => {
                const parts = typeof message.content === 'string'
                    ? [{ type: 'text', text: message.content }] : message.content;
                if (!Array.isArray(parts)) throw new Error('Gemini 接口的系统指令需要文本或内容块数组');
                return index ? [{ type: 'text', text: '\n\n' }, ...parts] : parts;
            });
        }
    }
    body.messages = [{ ...first, role: 'system', content }, ...messages.filter(message => !isInstruction(message))];
    return true;
}

export function adaptGeminiCompatibleRequestInit(url: string, init?: LlmRequestInit): LlmRequestInit | undefined {
    if (init?.__sullyApiType !== 'gemini-compatible' || init.method?.toUpperCase() !== 'POST'
        || typeof init.body !== 'string' || !/\/chat\/completions\/?$/.test(url.split(/[?#]/, 1)[0])) return init;
    let body;
    try { body = JSON.parse(init.body); } catch { return init; }
    if (!body || !adaptGeminiCompatibleBody(body)) return init;
    const headers = new Headers(init.headers);
    headers.delete('content-length');
    return { ...init, headers, body: JSON.stringify(body) };
}
