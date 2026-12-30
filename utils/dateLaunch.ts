import { AppID } from '../types';

export interface DateLaunchIntent {
    surface: 'companion' | 'story';
}

type DateLaunchListener = (intent: DateLaunchIntent) => void;

const DATE_LAUNCH_EVENT = 'sullyos:date-launch';
let pending: DateLaunchIntent | null = null;
let awaitingOpen = false;

/**
 * 「见面」App 的轻量直达意图。
 *
 * pending 负责 App 尚未挂载时的首帧直达；接受导航后才广播给已经打开的 DateApp。
 * 两条路径共用一个意图，DateApp 应用后 consume，避免影响下一次普通打开。
 */
export const dateLaunch = {
    request(intent: DateLaunchIntent): void {
        pending = intent;
        awaitingOpen = true;
    },
    peek(): DateLaunchIntent | null {
        return pending;
    },
    cancelExcept(appId?: AppID): void {
        if (appId === AppID.Date && awaitingOpen) {
            awaitingOpen = false;
            if (pending && typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent<DateLaunchIntent>(DATE_LAUNCH_EVENT, { detail: pending }));
            }
            return;
        }
        awaitingOpen = false;
        pending = null;
    },
    consume(): DateLaunchIntent | null {
        const value = pending;
        pending = null;
        awaitingOpen = false;
        return value;
    },
    subscribe(listener: DateLaunchListener): () => void {
        if (typeof window === 'undefined') return () => {};
        const handler = (event: Event) => listener((event as CustomEvent<DateLaunchIntent>).detail);
        window.addEventListener(DATE_LAUNCH_EVENT, handler);
        return () => window.removeEventListener(DATE_LAUNCH_EVENT, handler);
    },
};
