// The last dispatch lives outside backups. All tabs share the same lock and clock.
export const API_ROTATION_KEY = 'sully.private.apiRotation.v1';
export const API_SITE_LAST_SEND_PREFIX = 'sully.api-site-last-send:';

export function apiSite(value: string): string {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.hostname.replace(/\.$/, '') : '';
    } catch { return ''; }
}

export function normalizeSiteIntervals(value: unknown): Record<string, number> {
    return Object.fromEntries(Object.entries(value && typeof value === 'object' ? value : {})
        .filter(([host, seconds]) => !!host && apiSite(`https://${host}`) === host
            && typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
            && seconds <= Number.MAX_SAFE_INTEGER / 1000));
}

export function apiSiteInterval(host: string): number {
    if (!host || typeof localStorage === 'undefined') return 0;
    try {
        const value = JSON.parse(localStorage.getItem(API_ROTATION_KEY) || '{}')?.siteIntervals?.[host];
        return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
    } catch { return 0; }
}

export function apiSiteReadyAt(url: string): number {
    const host = apiSite(url);
    const interval = apiSiteInterval(host);
    if (!interval) return 0;
    const lastSend = Number(localStorage.getItem(API_SITE_LAST_SEND_PREFIX + host));
    return Number.isFinite(lastSend) && lastSend > 0 ? lastSend + interval * 1000 : 0;
}

export function waitForApiSite(deadline: number, signal?: AbortSignal | null): Promise<void> {
    signal?.throwIfAborted();
    return new Promise((resolve, reject) => {
        const done = () => {
            signal?.removeEventListener('abort', abort);
            resolve();
        };
        // Periodically re-read settings, including changes made in another tab.
        const timer = setTimeout(done, Math.min(1000, Math.max(0, deadline - Date.now())));
        const abort = () => {
            clearTimeout(timer);
            reject(signal?.reason);
        };
        signal?.addEventListener('abort', abort, { once: true });
    });
}

export class ApiSiteBusy extends Error {}

let pacingDatabase: Promise<IDBDatabase> | undefined;
function withSiteTransaction<T>(callback: () => T): Promise<T> {
    pacingDatabase ??= new Promise((resolve, reject) => {
        const request = indexedDB.open('sully-api-site-pacing', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('dispatch');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    return pacingDatabase.then(db => new Promise((resolve, reject) => {
        // The readwrite transaction provides a cross-tab lock where Web Locks
        // are unavailable. It holds no credentials, prompts, or response bodies.
        const tx = db.transaction('dispatch', 'readwrite');
        tx.onabort = () => reject(tx.error);
        tx.objectStore('dispatch').get(0).onsuccess = () => {
            try { resolve(callback()); } catch (error) { reject(error); }
        };
    }));
}

export async function dispatchAtApiSite<T>(
    url: string, signal: AbortSignal | null | undefined, reselect: boolean, send: () => Promise<T>,
): Promise<T> {
    const host = apiSite(url);
    if (!host || typeof localStorage === 'undefined') return send();
    for (;;) {
        signal?.throwIfAborted();
        const claim = () => {
            signal?.throwIfAborted();
            const deadline = apiSiteReadyAt(url);
            if (deadline > Date.now()) return { deadline };
            try {
                localStorage.setItem(API_SITE_LAST_SEND_PREFIX + host, String(Date.now()));
            } catch (error) {
                if (apiSiteInterval(host)) throw error;
            }
            // Return a box so the lock is released as soon as fetch starts.
            return { pending: send() };
        };
        const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
        if (!locks?.request && typeof indexedDB === 'undefined' && apiSiteInterval(host))
            throw new Error('当前浏览器无法在标签页之间协调请求间隔');
        const result = locks?.request
            ? await locks.request(API_SITE_LAST_SEND_PREFIX + host, { signal: signal ?? undefined }, claim)
            : typeof indexedDB !== 'undefined' ? await withSiteTransaction(claim) : claim();
        if (result.pending) return result.pending;
        if (reselect) throw new ApiSiteBusy();
        await waitForApiSite(result.deadline!, signal);
    }
}
