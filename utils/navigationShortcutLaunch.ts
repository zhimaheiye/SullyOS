import { AppID } from '../types';
import { characterLaunch } from './characterLaunch';
import { roomLaunch } from './roomLaunch';
import { hasShortcutChildren, isSettingsShortcut, type SettingsShortcutId, type NavigationShortcut, type ShortcutCharacter } from './navigationShortcuts';
import { appShortcutLaunch } from './appShortcutLaunch';
import { acceptSettingsNavigation, cancelSettingsFocus } from './settingsNavigation';
import { acceptPersonalSpaceDoorLaunch, cancelPersonalSpaceDoorLaunch } from './personalSpace/lifeLaunch';

/** Retain a newly requested destination only for the navigation that opens it. */
export function cancelNavigationShortcuts(exceptApp?: AppID) {
  appShortcutLaunch.cancelExcept(exceptApp);
  if (exceptApp === AppID.Character) characterLaunch.acceptNavigation(); else characterLaunch.cancel();
  if (exceptApp === AppID.Room) roomLaunch.acceptNavigation(); else roomLaunch.cancel();
  if (exceptApp === AppID.Settings) acceptSettingsNavigation(); else cancelSettingsFocus();
  if (exceptApp === AppID.PERSONAL_SPACE) acceptPersonalSpaceDoorLaunch(); else cancelPersonalSpaceDoorLaunch();
}

export function launchNavigationShortcut(shortcut: NavigationShortcut, actions: {
  characters: readonly ShortcutCharacter[];
  openApp: (id: AppID) => void;
  setActiveCharacterId: (id: string) => void;
  onMissingTarget: () => void;
  openSettingsPanel: (id: SettingsShortcutId) => void;
}) {
  if (shortcut.appId === AppID.Settings) {
    if (isSettingsShortcut(shortcut.entryId)) actions.openSettingsPanel(shortcut.entryId);
    else actions.openApp(AppID.Settings);
    return;
  }
  if (shortcut.characterId && !actions.characters.some(character => character.id === shortcut.characterId)) {
    cancelNavigationShortcuts(); actions.onMissingTarget(); return;
  }
  if (shortcut.appId === AppID.Room) roomLaunch.request({ tab: shortcut.roomTab || 'room', charId: shortcut.characterId, worldId: shortcut.worldId });
  if (shortcut.appId === AppID.Chat && shortcut.characterId) actions.setActiveCharacterId(shortcut.characterId);
  if (shortcut.appId === AppID.Character) characterLaunch.request({ charId: shortcut.characterId || '', ...(shortcut.entryId ? { detailTab: shortcut.entryId as NonNullable<Parameters<typeof characterLaunch.request>[0]['detailTab']> } : {}) });
  if (shortcut.appId !== AppID.Room && shortcut.appId !== AppID.Character && shortcut.appId !== AppID.Chat && hasShortcutChildren(shortcut.appId)) appShortcutLaunch.request(shortcut);
  actions.openApp(shortcut.appId);
}
