import { useCallback } from 'react';
import { useOS } from '../context/OSContext';
import { AppID, type AppConfig } from '../types';
import { SETTINGS_SEARCH_ENTRIES, searchLauncherFeatures, type LauncherSearchFeature } from '../utils/launcherSearchFeatures';
import { launchNavigationShortcut } from '../utils/navigationShortcutLaunch';
import { requestSettingsFocus } from '../utils/settingsNavigation';

export function useLauncherFeatureSearch(apps: readonly AppConfig[], active: boolean) {
    const { characters, activeCharacterId, suspendedCall, suspendedDate, openApp, openChatPanel, setActiveCharacterId, addToast } = useOS();

    const available = useCallback(({ appId }: LauncherSearchFeature) => {
        if (!active) return false;
        if (appId === AppID.Call) return !suspendedCall;
        if (appId === AppID.Date) return !suspendedDate;
        return true;
    }, [active, suspendedCall, suspendedDate]);
    const findFeatures = useCallback((query: string) => searchLauncherFeatures(apps, query).filter(available), [apps, available]);

    function openFeature(feature: LauncherSearchFeature, characterId?: string) {
        const { appId, entryId, needsCharacter } = feature;
        if (!available(feature) || !apps.some(app => app.id === appId)) {
            addToast('当前无法打开这个功能，请重新搜索', 'info');
            return;
        }
        const missing = () => addToast(characters.length ? '这个角色已不可用，请重新选择' : '暂无可用角色，请先在神经链接中添加角色', 'info');
        if (needsCharacter && !characters.some(character => character.id === characterId)) return missing();
        if (appId === AppID.Chat) {
            if (characterId && (entryId === 'collaboration' || entryId === 'favorites')) openChatPanel(characterId, entryId);
            return;
        }
        if (appId === AppID.Settings) {
            const target = SETTINGS_SEARCH_ENTRIES.find(entry => entry.entryId === entryId);
            if (!target) return;
            requestSettingsFocus(target.entryId);
            openApp(AppID.Settings);
            return;
        }
        launchNavigationShortcut({ appId, entryId, characterId }, { characters, openApp, setActiveCharacterId, onMissingTarget: missing });
    }
    return { findFeatures, openFeature, characters, activeCharacterId };
}
