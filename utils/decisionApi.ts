/**
 * 决策模型：对一段输入回答预先定义的封闭题，返回带概率的答案，不生成文字。
 * 题目与答案用厂商无关的类型；各家请求格式在 DECISION_FORMATS 里各占一项。
 */
import type { DecisionApiConfig } from '../types';
import { DECISION_BASE_URLS, decisionKeys, decisionProfile, normalizeDecision } from './apiConfigNormalize';

export type DecisionQuestion =
    | { type: 'yesno'; prompt: string; criteria?: { whenTrue: string; whenFalse: string } }
    /** options：选项名 → 什么时候选它（可留空字符串），2–255 项。 */
    | { type: 'choice'; prompt: string; options: Record<string, string> }
    /** levels：从最低档到最高档的描述，2–255 档。 */
    | { type: 'score'; prompt: string; levels: string[] };

export type DecisionInputBlock = { type: 'text'; text: string } | { type: 'image'; mime_type: string; data?: string; uri?: string };
type DecisionInput = string | DecisionInputBlock[];
type Questions = Record<string, DecisionQuestion>;
const imageUrl = (block: Extract<DecisionInputBlock, { type: 'image' }>) =>
    block.uri ?? `data:${block.mime_type};base64,${block.data}`;

function geminiQuestions(questions: Questions, openRouter = false) {
    return Object.fromEntries(Object.entries(questions).map(([name, q]) => {
        if (q.type !== 'yesno') return [name, { type: q.type, instructions: q.prompt, criteria: q.type === 'choice' ? q.options : q.levels }];
        const c = q.criteria;
        const criteria = c && (openRouter ? { true: c.whenTrue, false: c.whenFalse } : { true_description: c.whenTrue, false_description: c.whenFalse });
        return [name, { type: 'noul', instructions: q.prompt, ...(criteria && { criteria }) }];
    }));
}

function openAiQuestions(questions: Questions) {
    return Object.entries(questions).map(([name, q]) => {
        if (q.type === 'choice') return { name, type: q.type, instructions: q.prompt,
            choices: Object.entries(q.options).map(([value, description]) => ({ value, description })) };
        if (q.type === 'score') return { name, type: q.type, instructions: q.prompt, levels: q.levels.map(label => ({ label })) };
        const instructions = q.criteria ? `${q.prompt}\n为真：${q.criteria.whenTrue}\n为假：${q.criteria.whenFalse}` : q.prompt;
        return { name, type: 'predicate', instructions };
    });
}

interface DecisionFormat {
    label: string;
    defaultBaseUrl: string;
    defaultModel: string;
    headers: (apiKey: string) => Record<string, string>;
    body: (model: string, input: DecisionInput, questions: Questions) => unknown;
}

export const DECISION_FORMATS: Record<DecisionApiConfig['format'], DecisionFormat> = {
    gemini: {
        label: 'Gemini',
        defaultBaseUrl: DECISION_BASE_URLS.gemini,
        defaultModel: 'gemini-decision-1',
        headers: apiKey => ({ 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' }),
        body: (model, input, questions) => ({ model, input, questions: geminiQuestions(questions) }),
    },
    openai: {
        label: 'OpenAI',
        defaultBaseUrl: DECISION_BASE_URLS.openai,
        defaultModel: 'gpt-6-luna',
        headers: apiKey => ({ Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }),
        body: (model, input, questions) => ({ model, questions: openAiQuestions(questions),
            input: typeof input === 'string' ? input : [{ role: 'user', content: input.map(block => block.type === 'text'
                ? { type: 'input_text', text: block.text } : { type: 'input_image', image_url: imageUrl(block) }) }] }),
    },
    openrouter: {
        label: 'OpenRouter',
        defaultBaseUrl: DECISION_BASE_URLS.openrouter,
        defaultModel: 'google/gemini-decision-1',
        headers: apiKey => ({ Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }),
        body: (model, input, questions) => ({ model, questions: geminiQuestions(questions, true),
            state: typeof input === 'string' ? input : input.map(block => block.type === 'text'
                ? block.text : { type: 'image_url', image_url: { url: imageUrl(block) } }) }),
    },
};

/** Gemini 输入被安全过滤拦下时 400 回的错误码。填错 Key 也是 400，但不带这些码。 */
const CONTENT_BLOCKED_CODES = new Set(['safety', 'prohibited_content', 'blocklist', 'image_safety', 'content_blocked']);
const QUESTION_KEY = /^[A-Za-z0-9_-]{1,64}$/;
export const DEFAULT_DECISION_TIMEOUT_MS = 10_000;

export const isDecisionApiReady = (config?: DecisionApiConfig): config is DecisionApiConfig =>
    !!config && Object.hasOwn(DECISION_FORMATS, config.format) && !!decisionProfile(config).apiKey.trim();
export const SYSTEM_DECISION_KEY = 'sully_system_decision_profile';
export function readSystemDecision(): DecisionApiConfig {
    try {
        const value = JSON.parse(localStorage.getItem(SYSTEM_DECISION_KEY) || 'null');
        if (value && typeof value === 'object') return normalizeDecision(value);
    } catch { /* Use the empty profile until the user configures a connection. */ }
    return { format: 'gemini', baseUrl: '', apiKey: '', model: '' };
}

export function buildDecisionRequest(config: DecisionApiConfig, input: DecisionInput, questions: Questions) {
    const format = DECISION_FORMATS[config.format];
    const profile = decisionProfile(config);
    return {
        url: `${(profile.baseUrl.trim() || format.defaultBaseUrl).replace(/\/+$/, '')}/decisions`,
        headers: format.headers(decisionKeys(profile.apiKey, config.format)[0] ?? ''),
        body: format.body(profile.model.trim() || format.defaultModel, input, questions),
    };
}

const num = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined;

export class DecisionApiError extends Error {
    constructor(message: string, readonly status?: number, readonly timedOut = false, readonly contentBlocked = false) {
        super(message);
        this.name = 'DecisionApiError';
    }
}

export interface DecisionRequestOptions {
    timeoutMs?: number;
    signal?: AbortSignal;
    privateTransient?: boolean;
    pool?: 'system' | 'space';
}

type AnswerTable = Record<string, Record<string, unknown>>;

function readAnswerTable(raw: unknown, openAi: boolean): AnswerTable {
    if (openAi && Array.isArray(raw)) {
        const answers: AnswerTable = Object.create(null);
        for (const answer of raw) {
            if (!answer || typeof answer.name !== 'string') continue;
            const probabilities = Array.isArray(answer.probabilities) ? Object.fromEntries(answer.probabilities
                .filter((p: { value?: unknown; probability?: unknown } | null) => p && p.value !== undefined && num(p.probability) !== undefined)
                .map((p: { value: unknown; probability: number }) => [String(p.value), p.probability])) : undefined;
            answers[answer.name] = answer.type === 'predicate' ? { type: 'noul', noul: answer.probability } : { ...answer, probabilities };
        }
        return answers;
    }
    if (!openAi && raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as AnswerTable;
    throw new DecisionApiError('返回内容里没有答案表', 200);
}

// 在第一个 await 前预留首选位置，并发调用也轮流起步。游标不保存凭据。
const nextKey = { system: 0, space: 0 };
function orderedKeys(config: DecisionApiConfig, pool: keyof typeof nextKey) {
    const keys = decisionKeys(decisionProfile(config).apiKey, config.format);
    if (!keys.length) throw new DecisionApiError('请先填写所选决策 API 的密钥');
    if (keys.length === 1) return keys;
    const start = nextKey[pool] % keys.length;
    nextKey[pool] = (start + 1) % keys.length;
    return [...keys.slice(start), ...keys.slice(0, start)];
}

async function requestBatch(config: DecisionApiConfig, input: DecisionInput, questions: Questions, signal: AbortSignal, opts: DecisionRequestOptions) {
    const { url, body } = buildDecisionRequest(config, input, questions);
    const encoded = JSON.stringify(body);
    const keys = orderedKeys(config, opts.pool ?? 'system');
    for (const key of keys) {
        signal.throwIfAborted();
        const response = await fetch(url, { method: 'POST', headers: DECISION_FORMATS[config.format].headers(key),
            body: encoded, signal, credentials: 'omit', redirect: 'error',
            ...(opts.privateTransient && { __sullyPrivateTransient: true }) });
        signal.throwIfAborted();
        if (response.status === 429 && config.format === 'gemini') {
            void response.body?.cancel().catch(() => {});
            continue;
        }
        if (!response.ok) {
            const raw = await response.text().catch(() => '');
            signal.throwIfAborted();
            let error;
            try { error = JSON.parse(raw)?.error; } catch { /* Some gateways send a plain-text size limit. */ }
            const code = error?.code;
            const message = typeof error?.message === 'string' ? error.message : '';
            const contentBlocked = response.status === 400 && typeof code === 'string' && CONTENT_BLOCKED_CODES.has(code);
            const tooLarge = response.status === 413 || (response.status === 400 &&
                /too (?:long|large)|exceed.{0,70}(?:token|context|size)|(?:token|context|payload).{0,70}(?:exceed|limit)/i.test(message || raw));
            if (tooLarge) throw new DecisionApiError('本轮内容超过决策 API 输入上限，请缩小上下文范围', response.status);
            if (opts.privateTransient && response.status === 404) throw new DecisionApiError('决策节点找不到所选模型或 /decisions 接口（HTTP 404），请检查地址、模型或切换决策服务', 404);
            if (opts.privateTransient && [401, 403].includes(response.status)) throw new DecisionApiError('决策 API 拒绝访问（HTTP ' + response.status + '），请检查所选服务的密钥及项目权限', response.status);
            let detail = opts.privateTransient ? '' : [code, message].filter(part => typeof part === 'string' && part).join(' · ');
            if (detail) for (const credential of keys) detail = detail.replaceAll(credential, '••••');
            throw new DecisionApiError('HTTP ' + response.status + (detail ? '：' + detail : ''), response.status, false, contentBlocked);
        }
        const json = await response.json().catch(() => null);
        signal.throwIfAborted();
        return readAnswerTable(json?.answers, config.format === 'openai');
    }
    throw new DecisionApiError('Gemini 决策 API 的可用密钥均已达到项目配额或频率限制（HTTP 429）', 429);
}

export async function requestDecisionTable(config: DecisionApiConfig, input: DecisionInput, questions: Questions,
    opts: DecisionRequestOptions = {}): Promise<AnswerTable> {
    const entries = Object.entries(questions);
    if (!entries.every(([key]) => QUESTION_KEY.test(key))) throw new DecisionApiError('题目编号只能用字母、数字、下划线和短横线，最长 64 个字符');
    const controller = new AbortController();
    let timedOut = false;
    const timeout = opts.timeoutMs ?? (opts.privateTransient ? undefined : DEFAULT_DECISION_TIMEOUT_MS);
    const timer = timeout === undefined ? undefined : setTimeout(() => { timedOut = true; controller.abort(); }, timeout);
    const forwardAbort = () => controller.abort();
    if (opts.signal?.aborted) controller.abort();
    opts.signal?.addEventListener('abort', forwardAbort);
    try {
        const result: AnswerTable = Object.create(null);
        const limit = config.format === 'openai' ? 400 : 1000;
        for (let start = 0; start < entries.length; start += limit) {
            const batch = Object.fromEntries(entries.slice(start, start + limit));
            const answers = await requestBatch(config, input, batch, controller.signal, opts);
            for (const name of Object.keys(batch)) {
                if (Object.hasOwn(answers, name)) result[name] = answers[name];
            }
        }
        return result;
    } catch (error) {
        if (timedOut) throw new DecisionApiError('请求超时', undefined, true);
        if (error instanceof DecisionApiError) throw error;
        if (opts.signal?.aborted && opts.privateTransient) opts.signal.throwIfAborted();
        throw new DecisionApiError(opts.privateTransient ? '无法连接决策 API，请检查网络后重试本轮' :
            '网络错误：' + (error instanceof Error ? error.message : String(error)));
    } finally {
        clearTimeout(timer);
        opts.signal?.removeEventListener('abort', forwardAbort);
    }
}
