import { rotationRetryAt, subscribeRotation, type RotationScope } from './apiChannelRotation';
import { trackEvent } from './analytics';

export type QuickActionResult =
    | { status: 'done' | 'unavailable'; message: string }
    | { status: 'failed'; message: string; rotation?: boolean; cooldownScope?: RotationScope };

type QuickAction = {
    key: string;
    label: string;
    run: () => Promise<QuickActionResult>;
    notify: (message: string, type: 'success' | 'info') => void;
};
export type QuickRetryState = {
    key: string;
    label: string;
    phase: 'running' | 'waiting' | 'failed';
    message: string;
    rotation?: boolean;
    retryAt?: number;
};

// User spaces are pinned to the page. Only pending actions survive navigation within it.
let snapshot: QuickRetryState[] = [];
const actions = new Map<string, QuickAction>();
const waiting = new Map<string, () => void>();
const listeners = new Set<() => void>();
export const getQuickRetries = () => snapshot;
export const subscribeQuickRetries = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};
function publish(next: QuickRetryState[]) {
    snapshot = next;
    listeners.forEach(listener => listener());
}
function update(state: QuickRetryState) {
    publish(snapshot.map(item => item.key === state.key ? state : item));
}

function waitForChannel(action: QuickAction, scope: RotationScope) {
    const { key, label } = action;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
        clearTimeout(timer);
        const next = rotationRetryAt(scope);
        if (next || (scope === 'main' && document.visibilityState === 'hidden')) {
            const current = snapshot.find(item => item.key === key);
            if (current?.phase !== 'waiting' || current.retryAt !== next)
                update({ key, label, phase: 'waiting', message: next ? '等待渠道恢复' : '回到前台后重试', retryAt: next });
            if (next) timer = setTimeout(refresh, Math.max(1, next - Date.now()));
            return;
        }
        stop();
        update({ key, label, phase: 'running', message: '正在重试' });
        void execute(action, true);
    };
    const unsubscribe = subscribeRotation(refresh, scope);
    const stop = () => {
        clearTimeout(timer);
        unsubscribe();
        document.removeEventListener('visibilitychange', refresh);
        waiting.delete(key);
    };
    waiting.set(key, stop);
    document.addEventListener('visibilitychange', refresh);
    refresh();
}

async function execute(action: QuickAction, manualRetry: boolean) {
    const { key, label } = action;
    let result: QuickActionResult;
    try { result = await action.run(); }
    catch (error) { result = { status: 'failed', message: error instanceof Error ? error.message : '操作未完成' }; }
    if (result.status === 'failed') {
        // cooldownScope is only supplied by a pre-dispatch cooldown. An attempted generation
        // that failed always needs another user click, even if all channels just cooled.
        if (manualRetry && result.cooldownScope) { waitForChannel(action, result.cooldownScope); return; }
        if (manualRetry) trackEvent('快速重试结果', { 结果: result.rotation ? '轮询失败' : '操作失败' });
        update({ key, label, phase: 'failed', message: result.message, rotation: result.rotation });
        return;
    }
    actions.delete(key);
    publish(snapshot.filter(item => item.key !== key));
    if (manualRetry) trackEvent('快速重试结果', { 结果: result.status === 'done' ? '已完成' : '操作已失效' });
    action.notify(result.message, result.status === 'done' ? 'success' : 'info');
}

export function startQuickAction(action: QuickAction) {
    const current = snapshot.find(item => item.key === action.key);
    if (current && current.phase !== 'failed') return false;
    actions.set(action.key, action);
    publish([{ key: action.key, label: action.label, phase: 'running', message: '正在处理' },
        ...snapshot.filter(item => item.key !== action.key)]);
    void execute(action, false);
    return true;
}

export function retryQuickAction(key: string) {
    const action = actions.get(key);
    const state = snapshot.find(item => item.key === key);
    if (!action || state?.phase !== 'failed') return;
    publish([{ key, label: action.label, phase: 'running', message: '正在重试' }, ...snapshot.filter(item => item.key !== key)]);
    trackEvent('重试上次操作');
    void execute(action, true);
}

export function cancelQuickRetryWait(key: string) {
    const stop = waiting.get(key);
    const action = actions.get(key);
    if (!stop || !action) return;
    stop();
    update({ key, label: action.label, phase: 'failed', message: '已取消等待', rotation: true });
}
