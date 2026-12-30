import { useEffect, useRef } from 'react';
import type { AppID } from '../types';
import type { NavigationShortcut } from './navigationShortcuts';

let pending: NavigationShortcut | null = null;
let currentApp: AppID | undefined;
let revision = 0;
let awaitingOpen = false;
const listeners = new Map<AppID, () => void>();
export const appShortcutLaunch = {
  request(intent: NavigationShortcut) {
    revision++;
    currentApp = intent.appId;
    pending = intent;
    awaitingOpen = true;
    listeners.get(intent.appId)?.();
  },
  cancelExcept(appId?: AppID) {
    if (appId && currentApp === appId && awaitingOpen) { awaitingOpen = false; return; }
    pending = null;
    currentApp = undefined;
    awaitingOpen = false;
    revision++;
  },
  consume(appId: AppID) {
    if (pending?.appId !== appId) return null;
    const intent = pending; pending = null; return intent;
  },
};
/** Consume once, including StrictMode; repeated shortcuts reach an already open App. Pass null when embedded in another App. */
export function useAppShortcut(appId: AppID | null, onLaunch: (intent: NavigationShortcut, isCurrent: () => boolean) => void) {
  const latest = useRef(onLaunch); latest.current = onLaunch;
  const generation = useRef(0), mounted = useRef(false);
  useEffect(() => {
    if (!appId) return;
    mounted.current = true;
    const apply = () => {
      const intent = appShortcutLaunch.consume(appId);
      if (intent) {
        const current = ++generation.current, issued = revision;
        latest.current(intent, () => mounted.current && current === generation.current && revision === issued);
      }
    };
    listeners.set(appId, apply); apply();
    return () => { mounted.current = false; if (listeners.get(appId) === apply) listeners.delete(appId); };
  }, [appId]);
}
