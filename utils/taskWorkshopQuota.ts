import { Capacitor } from '@capacitor/core';

export function canUseLocalChatBridge() {
    return !Capacitor.isNativePlatform() && typeof window !== 'undefined'
        && ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname) && /^https?:$/.test(window.location.protocol);
}
async function readQuota(signal: AbortSignal) {
    if (!canUseLocalChatBridge()) throw Error('仅支持本机服务');
    const result = await fetch('/api/workshop/codex-quota', { signal, cache: 'no-store', headers: { 'X-Sully-Workshop': '1' } });
    if (!result.headers.get('Content-Type')?.includes('application/json')) throw Error('本机服务不可用');
    const data = await result.json();
    if (!result.ok || data.error) throw Object.assign(new Error('额度读取失败'), { code: data.error });
    return data;
}

export interface CodexRateLimitWindow {
    remainingPercent: number;
    windowDurationMins: number | null;
    resetsAtMs: number | null;
}

export const CODEX_RATE_LIMIT_ERRORS = {
    bridge_unavailable: '仅可在当前电脑通过 SullyOS 本机服务读取额度。',
    cli_not_found: '当前电脑未找到 Codex CLI。',
    not_logged_in: 'Codex CLI 未登录或登录已失效，请在本机登录。',
    unsupported_auth_mode: '当前 Codex CLI 登录方式不提供 ChatGPT 订阅额度。',
    method_unsupported: '当前 Codex CLI 不支持读取额度，请更新 CLI。',
    timeout: '读取 Codex CLI 额度超时。',
    unknown: '未能读取 Codex CLI 额度。',
} as const;

export type CodexRateLimitError = keyof typeof CODEX_RATE_LIMIT_ERRORS;

export function isCodexRateLimitError(code: unknown): code is CodexRateLimitError {
    return typeof code === 'string' && Object.hasOwn(CODEX_RATE_LIMIT_ERRORS, code);
}

export function isCodexRateLimitWindow(value: unknown): value is CodexRateLimitWindow {
    if (!value || typeof value !== 'object') return false;
    const { remainingPercent, windowDurationMins, resetsAtMs } = value as CodexRateLimitWindow;
    return Number.isFinite(remainingPercent) && remainingPercent >= 0 && remainingPercent <= 100
        && (windowDurationMins === null || (Number.isFinite(windowDurationMins) && windowDurationMins > 0))
        && (resetsAtMs === null || (Number.isFinite(resetsAtMs) && resetsAtMs > 0 && resetsAtMs <= 8.64e15));
}

export async function fetchCodexRateLimits(signal: AbortSignal): Promise<CodexRateLimitWindow[]> {
    const timeout = AbortSignal.timeout(13_000);
    let data;
    try {
        data = await readQuota(AbortSignal.any([signal, timeout]));
    } catch (error) {
        signal.throwIfAborted();
        const reported = (error as { code?: unknown } | null)?.code;
        const code = timeout.aborted ? 'timeout' : isCodexRateLimitError(reported) ? reported : 'bridge_unavailable';
        throw Object.assign(new Error(CODEX_RATE_LIMIT_ERRORS[code]), { code });
    }
    if (!Array.isArray(data?.windows) || !data.windows.every(isCodexRateLimitWindow)) {
        throw Object.assign(new Error(CODEX_RATE_LIMIT_ERRORS.unknown), { code: 'unknown' });
    }
    return data.windows;
}
