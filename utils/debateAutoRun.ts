import type { APIConfig } from '../types';
import { ApiRotationUnavailable, currentApiRotation } from './apiChannelRotation';

function waitForForeground(signal: AbortSignal, until: number) {
    signal.throwIfAborted();
    return new Promise<void>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const cleanup = () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', wake);
            signal.removeEventListener('abort', cancel);
        };
        const cancel = () => { cleanup(); reject(signal.reason); };
        const wake = () => {
            clearTimeout(timer);
            if (document.hidden) return;
            const delay = until - Date.now();
            if (delay > 0) timer = setTimeout(wake, delay);
            else { cleanup(); resolve(); }
        };
        signal.addEventListener('abort', cancel, { once: true });
        document.addEventListener('visibilitychange', wake);
        wake();
    });
}

function coolingPool(_config: APIConfig) {
    return currentApiRotation()?.problem?.includes('冷却') ? '主 API 轮询组' : undefined;
}

function canRetryRequest(error: unknown) {
    if (!(error instanceof Error) || error.name === 'AbortError') return false;
    const { message } = error;
    if (error instanceof ApiRotationUnavailable &&
        (error.outputObserved || /明确拒绝|无法安全继续换渠/.test(message))) return false;

    const status = Number(('status' in error && error.status) || message.match(/(?:API Error |API 返回 |\(HTTP )(\d{3})/i)?.[1]);
    if (status >= 400) return status === 408 || status === 429 || status >= 500;
    if (error instanceof ApiRotationUnavailable)
        return /设备离线|均在冷却中|已达到本轮最多|当前可用候选已耗尽/.test(message);
    return error.name === 'TimeoutError' || /failed to fetch|fetch failed|load failed|networkerror|network request failed|timed?\s?out|超时/i.test(message)
        || message === '没有收到有效回复，请重试' || message === '主持人没有返回可识别的评分，请重试';
}

// The caller persists the result once, outside the repeatable model step.
export async function runDebateAutoRequest<T>(
    apiConfig: APIConfig,
    signal: AbortSignal,
    label: string,
    setStatus: (value: string) => void,
    request: () => Promise<T>,
): Promise<T> {
    let retryAt = 0;
    let delay = 30_000;
    for (;;) {
        await waitForForeground(signal, retryAt);
        signal.throwIfAborted();
        const pool = coolingPool(apiConfig);
        if (pool) {
            setStatus(`${label} · 等待${pool}冷却`);
            retryAt = Date.now() + 30_000;
            continue;
        }
        setStatus(label);
        try {
            const result = await request();
            signal.throwIfAborted();
            return result;
        } catch (error) {
            signal.throwIfAborted();
            // A main-pool request can reach dispatch after the tab has been hidden.
            if (error instanceof ApiRotationUnavailable && error.message.includes('请回到前台')) continue;
            if (!canRetryRequest(error)) throw error;
            retryAt = Date.now() + delay;
            setStatus(`${label} · ${delay / 1000} 秒后重试`);
            delay = Math.min(delay * 2, 300_000);
        }
    }
}
