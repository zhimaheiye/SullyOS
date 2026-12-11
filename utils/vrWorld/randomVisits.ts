export interface RandomVisitSettings {
    enabled: boolean;
    minMinutes: number;
    maxMinutes: number;
}

export interface RandomVisitSchedule extends RandomVisitSettings {
    nextAt: number;
    individualSince: number;
}

const recordId = 'random-visits';
const defaults: RandomVisitSchedule = { enabled: false, minMinutes: 45, maxMinutes: 75, nextAt: 0, individualSince: 0 };
export const VR_RANDOM_SETTINGS_CHANGED = 'vr-random-settings-changed';
let snapshot: RandomVisitSchedule | null = null;
const listeners = new Set<() => void>();
export const randomVisitSnapshot = () => snapshot;
export function subscribeRandomVisits(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function validVisitRange(min: number, max: number) {
    return Number.isSafeInteger(min) && Number.isSafeInteger(max) && min >= 1 && max >= min
        && Number.isFinite(new Date(Date.now() + max * 60_000).getTime());
}

function nextVisit(settings: RandomVisitSettings) {
    return Date.now() + Math.round((settings.minMinutes + Math.random() * (settings.maxMinutes - settings.minMinutes)) * 60_000);
}

// Read, decide and advance the shared deadline in one transaction, including across tabs.
async function accessSchedule(change?: (current: RandomVisitSchedule) => RandomVisitSchedule): Promise<RandomVisitSchedule> {
    const { openDB } = await import('../db');
    const db = await openDB();
    const schedule = await new Promise<RandomVisitSchedule>((resolve, reject) => {
        const tx = db.transaction('vr_settings', change ? 'readwrite' : 'readonly');
        const store = tx.objectStore('vr_settings');
        const request = store.get(recordId);
        let result = defaults;
        request.onsuccess = () => {
            const row = request.result;
            const current = row && validVisitRange(row.minMinutes, row.maxMinutes) ? {
                enabled: row.enabled === true, minMinutes: row.minMinutes, maxMinutes: row.maxMinutes,
                nextAt: Number.isFinite(row.nextAt) ? row.nextAt : 0,
                individualSince: Number.isFinite(row.individualSince) ? row.individualSince : 0,
            } : defaults;
            result = change ? change(current) : current;
            if (result !== current) store.put({ id: recordId, ...result });
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = tx.onerror = () => reject(tx.error || new Error('无法读取或保存彼方随机活动安排'));
    });
    if (!snapshot || snapshot.enabled !== schedule.enabled || snapshot.minMinutes !== schedule.minMinutes
        || snapshot.maxMinutes !== schedule.maxMinutes || snapshot.nextAt !== schedule.nextAt || snapshot.individualSince !== schedule.individualSince) {
        snapshot = schedule;
        listeners.forEach(listener => listener());
    }
    return schedule;
}

export const readRandomVisits = () => accessSchedule();

export type RandomVisitChange = Pick<RandomVisitSettings, 'enabled'> | Pick<RandomVisitSettings, 'minMinutes' | 'maxMinutes'>;

export async function saveRandomVisits(change: RandomVisitChange) {
    if ('minMinutes' in change && !validVisitRange(change.minMinutes, change.maxMinutes)) throw new Error('请填写有效的最短和最长间隔');
    await accessSchedule(current => {
        const settings = { ...current, ...change };
        if (current.enabled === settings.enabled && current.minMinutes === settings.minMinutes && current.maxMinutes === settings.maxMinutes) return current;
        return { ...settings, nextAt: settings.enabled ? nextVisit(settings) : 0,
            individualSince: current.enabled && !settings.enabled ? Date.now() : current.individualSince };
    });
    window.dispatchEvent(new Event(VR_RANDOM_SETTINGS_CHANGED));
}

export async function claimRandomVisit() {
    let claimed = false;
    await accessSchedule(current => {
        if (!current.enabled || current.nextAt > Date.now()) return current;
        claimed = current.nextAt > 0;
        return { ...current, nextAt: nextVisit(current) };
    });
    return claimed;
}
