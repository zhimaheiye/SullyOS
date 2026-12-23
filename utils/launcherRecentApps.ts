import { INSTALLED_APPS } from '../constants';
import { AppID } from '../types';
import { LAUNCHER_RECENT_APPS_KEY } from './portableLocalSettings';
const MAX_RECENT_APPS = 32;

function readStoredRecentApps(): string[] {
    const value: unknown = JSON.parse(localStorage.getItem(LAUNCHER_RECENT_APPS_KEY) ?? '[]');
    if (!Array.isArray(value)) return [];
    const installed = new Set<string>(INSTALLED_APPS.filter(app => app.id !== AppID.CharCreatorDev).map(app => app.id));
    return [...new Set(value.filter((id): id is string => typeof id === 'string' && installed.has(id)))].slice(0, MAX_RECENT_APPS);
}

export function readRecentLauncherApps(): string[] {
    try {
        return readStoredRecentApps();
    } catch (error) {
        console.warn('[Launcher] 读取最近使用应用失败', error);
        return [];
    }
}

/** Foreground launches use the page's fixed, user-space-scoped localStorage view. */
export function recordRecentLauncherApp(appId: AppID): void {
    if (!INSTALLED_APPS.some(app => app.id === appId) || appId === AppID.CharCreatorDev) return;
    try {
        const recent = readRecentLauncherApps();
        if (recent[0] === appId) return;
        localStorage.setItem(LAUNCHER_RECENT_APPS_KEY, JSON.stringify([appId, ...recent.filter(id => id !== appId)].slice(0, MAX_RECENT_APPS)));
    } catch (error) {
        console.warn('[Launcher] 保存最近使用应用失败', error);
    }
}
