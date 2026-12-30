import { AppID, type AppConfig } from '../types';
import { APP_SHORTCUT_ENTRIES } from './navigationShortcuts';
import type { SettingsFocusTarget } from './settingsNavigation';

export type LauncherSearchFeature = {
    appId: AppID;
    entryId: string;
    name: string;
    appName: string;
    needsCharacter: boolean;
    exact: boolean;
};

type FeatureSelection = { entryId: string; name?: string; aliases?: readonly string[] };
type FeatureDestination = FeatureSelection & { name: string; needsCharacter: boolean };

export const SETTINGS_SEARCH_ENTRIES = [
    { entryId: 'navigation', name: '悬浮球设置', aliases: ['快捷导航', '悬浮窗设置', '自定义快捷入口', '悬浮球自定义'] },
    { entryId: 'api', name: 'API 配置', aliases: ['模型配置', '接口配置', 'API设置', 'API'] },
    { entryId: 'backup', name: '备份与恢复', aliases: ['数据恢复', '备份恢复'] },
    { entryId: 'vision', name: '识图 API', aliases: ['视觉理解'] },
    { entryId: 'voice', name: '语音生成设置', aliases: ['角色音色', '配音设置', 'TTS'] },
    { entryId: 'stt', name: '语音转文字', aliases: ['语音识别', '录音转写', 'STT'] },
    { entryId: 'location', name: '定位设置', aliases: ['实时定位', 'GPS'] },
    { entryId: 'amsg2', name: '主动消息 2.0 设置', aliases: ['主动消息设置'] },
    { entryId: 'api-logs', name: 'API 调用记录', aliases: ['调用日志', 'API 日志', '模型调用记录'] },
] as const satisfies readonly (FeatureSelection & { entryId: SettingsFocusTarget; name: string })[];

// Curated pages are limited to the public shortcut directory and its existing receivers.
const SELECTED_ENTRIES: Partial<Record<AppID, readonly FeatureSelection[]>> = {
    [AppID.Character]: [
        { entryId: 'identity', aliases: ['人设', '角色卡'] },
        { entryId: 'memory', name: '角色记忆', aliases: ['角色回忆'] },
    ],
    [AppID.Call]: [{ entryId: 'history', aliases: ['通话历史', '来电记录'] }],
    [AppID.Date]: [{ entryId: 'history', aliases: ['见面历史', '约会记录'] }, { entryId: 'story' }],
    [AppID.MemoryPalace]: [
        { entryId: 'all' }, { entryId: 'settings' }, { entryId: 'globalSettings', aliases: ['记忆宫殿全局设置'] },
    ],
    [AppID.Music]: [{ entryId: 'search', aliases: ['音乐搜索', '搜歌', '找歌'] }, { entryId: 'settings' }],
    [AppID.Appearance]: [
        { entryId: 'theme', aliases: ['壁纸'] }, { entryId: 'icons', aliases: ['换图标'] },
        { entryId: 'presets' }, { entryId: 'sharing', aliases: ['装扮库', '美化分享'] },
    ],
    [AppID.Bank]: [{ entryId: 'manage', aliases: ['店务'] }, { entryId: 'report', aliases: ['账本', '收支报表'] }],
    [AppID.Schedule]: [{ entryId: 'quest' }, { entryId: 'server_events' }],
    [AppID.VRWorld]: [
        { entryId: 'library', aliases: ['书库'] }, { entryId: 'music' }, { entryId: 'guestbook' },
        { entryId: 'gym' }, { entryId: 'theater' }, { entryId: 'sar' },
    ],
};

const ADDITIONAL_ENTRIES: Partial<Record<AppID, readonly FeatureDestination[]>> = {
    [AppID.Chat]: [
        { entryId: 'collaboration', name: '协同工作', needsCharacter: true, aliases: ['协作', '协同办公'] },
        { entryId: 'favorites', name: '聊天收藏', needsCharacter: true, aliases: ['消息收藏', '收藏夹'] },
    ],
    [AppID.Settings]: SETTINGS_SEARCH_ENTRIES.map(entry => ({ ...entry, needsCharacter: false })),
};

export const APP_NAME_ALIASES: Partial<Record<AppID, readonly string[]>> = {
    [AppID.Chat]: ['消息', '聊天', '私聊'],
    [AppID.GroupChat]: ['群聊'],
    [AppID.Social]: ['社交', '动态'],
    [AppID.Game]: ['游戏', '跑团'],
};

export function normalizeSearch(value: string) {
    return value.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
}

function destinationsFor(appId: AppID): FeatureDestination[] {
    const destinations: FeatureDestination[] = [];
    for (const selection of SELECTED_ENTRIES[appId] ?? []) {
        const entry = APP_SHORTCUT_ENTRIES[appId]?.find(item => item.id === selection.entryId);
        if (!entry || entry.target === 'resources') continue;
        destinations.push({
            entryId: entry.id,
            name: selection.name ?? entry.name,
            aliases: selection.aliases,
            needsCharacter: entry.target === 'characters',
        });
    }
    return destinations.concat(ADDITIONAL_ENTRIES[appId] ?? []);
}

export function searchLauncherFeatures(apps: readonly AppConfig[], query: string): LauncherSearchFeature[] {
    const search = normalizeSearch(query);
    if (!search) return [];
    const results: { feature: LauncherSearchFeature; rank: number }[] = [];
    for (const app of new Map(apps.map(app => [app.id, app])).values()) {
        const parents = [app.name, ...(APP_NAME_ALIASES[app.id] ?? [])].map(normalizeSearch);
        if (parents.some(parent => parent.includes(search))) continue;
        for (const destination of destinationsFor(app.id)) {
            const names = [destination.name, ...(destination.aliases ?? [])].map(normalizeSearch);
            const terms = names.concat(parents.flatMap(parent => names.flatMap(name => [parent + name, name + parent])));
            const exact = terms.includes(search);
            const prefix = terms.some(term => term.startsWith(search));
            if (!terms.some(term => term.includes(search))) continue;
            results.push({
                feature: { appId: app.id, entryId: destination.entryId, name: destination.name, appName: app.name, needsCharacter: destination.needsCharacter, exact },
                rank: exact ? 0 : prefix ? 1 : 2,
            });
        }
    }
    return results.sort((a, b) => a.rank - b.rank).map(result => result.feature);
}
