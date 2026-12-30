import { mergeStudioMedia } from './readingRoom/media';
import { readStationLocalDrafts, restoreStationLocalParts, isStationPartId, patchStationAudio, isStationAudioId, stationPartRange, stationAudioRange } from './mindStationTypes';
import { patchWishMedia, isWishMediaId } from './wishVaultTypes';

import { customTagDefinitions, scheduleTagName, MY_SCHEDULE_TAG_OPTIONS, MY_SCHEDULE_COLOR_PALETTE } from './myScheduleTags';
import { groupRevision, isIndependentGroup } from './groupChat/mode';
import { CONVERSATION_PINS_KEY, beginConversationPinsRestore, readConversationPins, restoreConversationPins } from './conversationPins';
import { apiDiagnosticBytes, DIAGNOSTIC_MAX_AGE, DIAGNOSTIC_MAX_SAVED, DIAGNOSTIC_SAVED_BYTES, invalidateApiDiagnostics, type ApiDiagnostic } from './apiCallDiagnostics';
import type { MurderMysteryScript } from './murderMystery/script';
import type { MurderMysterySession, MurderMysteryEvent } from './murderMystery/session';
import { normalizeMurderMysterySession } from './murderMystery/session';
import { buildMysteryRealitySummary } from './murderMystery/report';
import { getLocalDateKey } from './localDate';
import { planMurderMysteryCommand, type MurderMysteryCommand } from './murderMystery/rules';
import type { LifeState } from './characterLife/engine';

import { saveCompanionCustomAction, type CompanionCustomAction } from './companionWardrobe';
import { syncContractNote, appointmentIndex, readContractRecords, writeCalendarRecord } from './contractCalendarStore';
import { stripContractSlots } from './contractAppointments';
import { prepareScheduleWrite, readScheduleCover } from './scheduleCover';
import { putMessageVoice, readMessageVoice, deleteMessageVoice, type TtsAudioSource, type StoredMessageVoice } from './messageVoiceStorage';
import { spaceDatabaseName, SESSION_SPACE_ID, DEFAULT_SPACE_ID, createSpaceStorage, rawSpaceStorage, listUserSpaces, assertUserSpaceAvailable } from './userSpaces';
import { clearEmojiOriginals } from './emojiOriginals';
import { restoreBankMedia } from './bank/cafeBackupMedia';
import { openLegacyMessageRows, prepareMessageBatches, restoreMessageMedia, restoreGalleryMedia } from './backupMessageRows';
import { restoreBackupTablePages } from './backupTableRestore';
import { writeBackupPage } from './backupPageWriter';
import { approxRecordBytes, PAGE_BYTE_BUDGET } from './backupPageReader';
import { BUILTIN_SULLY_ID } from './sullyIdentity';
import { patchEmojiOriginal } from './emojiBackup';
import { withSharedAssetLock, canCoordinateAssetDeletion } from './sharedAssetLock';
import { readLocalCursor } from './localRead';
import { applyFriendFeedMedia, collectFriendFeedMedia, isActivityTextAsset } from './activityBackup';
import { mediaPatchRow, mergeMediaPatch, type MediaPatchStore } from './backupMediaPatch';
import { restorePortableLocalSettings } from './portableLocalSettings';
import { HELP_HISTORY_KEY, helpTextHistory, restoreHelpMedia } from './sullyHelpBackup';
import { compactMemoryLink } from './memoryPalace/linkPrecision';
import { reportDatabaseFailure } from './databaseHealth';

import { isLargeValueReadError, readStoreByKey } from './indexedDbRead';
import { isRecordableLifeDate } from './localDate';
import { isSameCoreModel } from './apiCallLog';
import { restorePetMedia } from './desktopPet/media';
import { restoreUserProfileMedia } from './userProfileMedia';
import { legacyStickerGroupOwner, stickerGroupFor } from './desktopPet/stickerCard';
import { closetPictureOwner, withoutPetObservation } from './activityBackup';
import { isFontLibraryAsset } from './fontLibrary';

import { forgetDatabase, noteDatabaseCreated, noteDatabaseOpened } from './databaseHealth';
import { trackEvent } from './analytics';
import { notifyLifeReminderInputs } from './lifeReminderEvents';
import { buildMedSchedule } from './medSchedule';
import {
    deleteCharacterSafetySnapshots,
    deleteSpaceSafetySnapshots,
    isUnreadableRecordError,
    recoverCharacterFromSafetySnapshot,
    scheduleCharacterSafetySnapshot,
    seedMissingCharacterSafetySnapshots,
    writeCharacterSafetySnapshotNow,
} from './characterSafetySnapshots';
import { associateDatabaseOpen, beginDatabaseOpen, recordDatabaseOpen } from './databaseOpenDiagnostics';
import { storageKeys } from './storageKeyList';
import { filterBackupMirror } from './localDocumentBackup';
import {restoreDecorationMedia} from './decorationMediaBackup';
import { importBeautyPreferences } from './beautyPreferencesBackup';
import { importBeautyAuthorBackup } from './beautyAuthorBackup';
import { toMountedWorldbook, upsertMountedWorldbooks, worldbookSwitchesDiffer } from './worldbook';
import { persistCharacterWithHomeMessages } from './homeMessageBridge';
import { buildPhoneEvidenceChatCard, phoneEvidenceDeliveryId, applyPhoneEvidenceChatLink, PHONE_EVIDENCE_SYNCED } from './phoneEvidence';
import { mergePhoneGeneration, PHONE_GENERATION_COMMITTED, type PhoneGeneration, type PhoneStateStep } from './phoneGeneration';
import { calibratedDeliveryKey } from './chatDeliveryReceipts';
import {deleteLinkedSecretNotes, announceSecretNotesChanged} from './secretNote';
import { stripLeakedAttrs } from './vrWorld/leakedAttrs';
import {
    announceLibraryDeletionEffects,
    applyLibraryCardDeletionsInTx,
    isLibraryVRCard,
    restoreLibraryCardSources,
    stripDanglingAnnotationTargets,
    syncAnnotationToLibraryCard,
    VR_ANNOTATIONS_UPDATED,
} from './vrWorld/libraryAnnotations';
import { ensureStoryTimelineRepair, invalidateStoryTimelineRepair } from './storyTheaterTimeline';
import { currentTimeCapsuleInvite, timeCapsuleCharacterSignature, timeCapsuleCharacterSignatureHash } from './timeCapsule';

import { orderWorldEpisodes } from './worldHome/episodeOrder';
import type { InstalledCustomApp, CustomAppDataRecord, CustomAppWriteRecord } from './customApps/types';
import { mergeRestoredCustomAppIcon, sanitizeRestoredCustomApps } from './customApps/restoredApps';
import { fillPhotoMedia } from './photoMediaRows';
import { migrateLegacyWhiteboxPresets } from './legacyWhiteboxPresets';
import { patchSentSticker } from './emojiBackup';
import { exportAmsg2GlobalConfig } from './activeMsgStore';
import { exportUserLocationSettings } from './userLocationBackup';
import { exportSubtitleSettings } from './chatTranslationStyle';
import { exportBeautyAuthorBackup } from './beautyAuthorBackup';
import { exportBeautyPreferences } from './beautyPreferencesBackup';
import { OBSIDIAN_DIARY_EPOCH, restoreDiaryAsset } from './obsidianDiaryConfig';



import {
    CharacterProfile, ChatTheme, Message, UserProfile,
    MountedWorldbook,
    Task, Anniversary, DiaryEntry, RoomTodo, RoomNote, DailySchedule,
    GalleryImage, FullBackupData, GroupProfile, SocialPost, StudyCourse, GameSession, Worldbook, NovelBook, NovelBookUpdate, Emoji, EmojiCategory,
    BankTransaction, SavingsGoal, BankFullState, DollhouseState, XhsStockImage, XhsActivityRecord, XhsOwnedPost, SongSheet, QuizSession, GuidebookSession,
    LifeSimState, HandbookEntry, Tracker, TrackerEntry, HotNewsSnapshot,
    LifeRecord, MedPlan, LifeRecordSettings, CharacterGroup,
    VRWorldNovel, VRLibraryCategory, VRNovelAnnotation, CustomCreatorPart, VRMusicRoomState, VRGuestbookState, VRScript, VRStagedPlay, VRLetter,
    WorldProfile, WorldEpisode, StoryTheaterEntry, StoryTheaterPreset, StoryTheaterMask,
    HeartSyncRecord, HeartSyncPsychQuestion, HeartSyncPsychSession, HeartSyncQuestionnaire, HeartSyncQuestionnaireSession,
    DebateSession, BoardGameSession, CharacterStudySession, LifeReplayRecord, CommunityCommitteeSession, TaskWorkshopRecord, TaskWorkshopSettings, TaskWorkshopTool,
    TimeCapsuleRecord, TimeCapsuleSettings, TimeCapsuleInviteBatch, TimeCapsuleInviteItem, TimeCapsuleInviteStatus, TimeCapsuleEntry, MyScheduleRecord, MyScheduleSettings, MyScheduleEntry, MyScheduleArchive,
    HealingSession, HealingMessage, HealingMemoryNode, HealingMemoryVector,
    OneChangeItem, OneChangeRecord, OneChangeStandardVersion, OneChangeStateEvent, OneChangeSettings,
} from '../types';
import { exportPostOfficeLocal, forgetPublicPostOfficeBase, importPostOfficeLocal } from './vrWorld/postOffice';
import { exportSignalLocal, importSignalLocal } from './vrWorld/signal';
import { exportLuckinLocal, importLuckinLocal } from './luckinMcpClient';
import { exportMcdLocal, importMcdLocal } from './mcdMcpClient';
import { exportMcpLocal, importMcpLocal } from './mcpClient';
import { exportStickerVisionLocal, importStickerVisionLocal } from './stickerVision';

import { WorkoutRoutine } from '../types';



import { clearLuckinLocations } from './luckinLocation';


import { exportHome3DLocal, importHome3DLocal, HOME3D_LOCAL_KEYS } from './home3DBackup';
import { importAmsg2GlobalConfig } from './activeMsgStore';
import { importUserLocationSettings } from './userLocationBackup';
import { importSubtitleSettings } from './chatTranslationStyle';
import { validateUserLocationConfig } from './userLocationPrivacy';
import { exportWorldHomeLocal, importWorldHomeLocal } from './worldHome/localBackup';
import { exportDesktopSkinLocal, importDesktopSkinLocal } from './desktopSkinBackup';
import { loadChatActionOrders, saveChatActionOrders } from './chatActionOrder';
import { pendingBackupField, readBackupField } from './backupFormat';
import { PERSONAL_SPACE_STORE, QUESTION_PAGE_INDEX, QUESTION_READ_INDEX } from './personalSpaceTypes';
import { isSpaceMediaId, patchSpaceMedia } from './personalSpace/media';
import { editLibrary, VR_LIBRARY_RECORD, type LibraryEdit } from './vrWorld/library';
import type { HtmlRepairPlan } from './htmlFormatRepair';



import { fillStoreRows, PendingSecretRows, type SecretSnapshot } from './backupSecrets';
import { isMediaOnlyBackup } from './backupFormat';
import { legacyPictureBytes } from './backupBlobs';
import { applyImagePatches, createPatchReport, logPatchReport, pickImages, type ImagePatch, type PatchReport } from './backupImagePatch';
import { absentCharacters, emptyThemeAsset, isTextAsset, localStickers, MATERIAL_STORES, readThemeSetting, restoreMaterials } from './backupMediaAssets';
import { finishTextTables, keepsLocalMedia, TextTableRestore, withLocalMedia } from './backupTextRestore';
import type { UnmatchedMedia } from './backupImportPolicy';
import { MARKET_RECORD_ID, updateMarketRaw } from './vrWorld/marketStore';

import { IS_PACKAGED_APP } from './iosPackage';
import { RELOAD } from './platformWording';

const DB_NAME = spaceDatabaseName('AetherOS_Data');
// v67：两条并行线各自用掉了 v65/v66（A线: blob_assets + 生活记录；B线: room_plates 门牌 + digest_reports 消化日志），
// 合并后统一推到 67——建表全部走幂等的 if(!contains)，任一侧的 v66 老库升级时都会补齐缺的那组表。
// v68：character_groups 角色分组（神经链接"文件夹"，见 types.ts CharacterGroup）。
// v69：见面·剧情条目与糯米机原生预设。正文继续复用 messages 表，避免再造会话存储。
// v70：剧场面具箱（原创人物面具）；角色面具仍只存 characterId，不复制神经链接资料。
// 上游与本地各占过 v71—v74：上游那几次只加只读游标 helper（readLocalCursor）与 messages 索引，
// 没有新增 object store；本地线从 v71 起排的是自己的一串私密表，编号互不相通。
// v71：心心相印私密测试记录与题库设置。
// v72：辩论赛私密赛程、观点召回与结果记录。
// v73：角色自习室私密课堂、Markdown 笔记与逐轮提问记录。
// v74：人生重映私密事件预设、角色同行演绎与可续玩会话。
// v75：任务工坊任务盒、工具箱、有限角色来访便签与前台轮转设置。
// v78：时间胶囊本机胶囊、开启状态与前台角色来访设置。
// v80：我的日程现实时间轴与角色收件设置。
// v81：居委会现实两难、逐轮倾诉、议事总结与写回进度。
// v82：小红书公开笔记、收藏索引与本机私密讨论。
// v83：角色小红书伪主页；发帖归属与可删除的自由活动日志分离。
// v86：聊愈独立会话、完整原文与仅聊愈可读的用户中心向量记忆。
// v87：桌游独立会话；TRPG 的 games store 保持不变。
// v88：「只做一个改变」独立改变、日记录、标准版本、状态事件与系统设置。
// v90：曾建 online_prompt_presets（线上聊天输出风格预设）。该软件已删除。
// 表仍创建，避免旧库缺表时 transaction() 抛 NotFoundError；打开时清空，不再导出或恢复。
// v91：当时为补建碰撞旧库升过一版。不要为了删这张表再升 DB_VERSION。
// v95：上游 3D 家园在 messages 上加 charId_source / charId_homeTurn 两条索引，家园投影与增量日记
// 按 source、homeTurnId 直查，不再扫整段私聊。建索引本身是幂等的 contains 判断，但老库停在 v94
// 时不会触发 upgrade，必须占一个版本号才真正建得出来。
// v96: 每角色实际生活状态与自动回复 episode；习惯仍保存在角色资料。
// v99: 公开小宇宙的独立节目、文稿与讨论存储。
// v102: 个人空间的独立布局、来往记录和提问箱索引。
export const DB_VERSION = 102;

// v71：角色小红书伪主页；发帖归属与可删除的自由活动日志分离。
// v72: home projection reads only home-source rows, never scans private-chat history.
// v73: direct home-turn lookups for incremental journal writes.
// v74: merge master delivery lookup with both home indexes, including existing v73 databases.
// v75：桌面组件只读用得到的那一点——courses/games 加 widgetDigest 覆盖索引，guidebook 加 charId_lastPlayedAt，
//      memory_nodes 加 charId_pinnedUntil（见 docs/launcher-widgets.md「取数规则」）。都是在已有表上建索引，老数据照常可读。
// v76：只索引用户明确排入角色日程的记录。未关联和待确认的记录没有索引项。
// v78：生活记录独立 App 新增 workout_routines（跟练动作本）。
// v79：自定义 App（custom_apps 已安装的包，custom_app_data 各 App 自己的键值数据，见 docs/custom-apps.md）。
//      有的测试库在更早的版本号上就建了这两张表，所以建表和建索引都按「不存在才建」写，不看 oldVersion。
// v80：自定义 App 的写入记录 custom_app_writes（每笔写入一行，按 appId 建索引，见 docs/custom-apps.md「写入记录与撤销」）。
// v81：api_call_log 改成一次调用一行并加 usageDigest 索引；旧的整份记录 'log' 和 'usage-daily' 升级时直接删掉（见 docs/api-call-log.md「存储」）。
// v82：清掉早先点单记录里存下的设备坐标，规则在 utils/luckinLocation.ts。放在升级里做就只跑一次，且早于任何读取和导出。

const STORE_CHARACTERS = 'characters';
const STORE_CHAR_GROUPS = 'character_groups'; // 角色分组定义（角色通过 groupId 指向；与群聊 groups 无关）
const STORE_MESSAGES = 'messages';
const STORE_EMOJIS = 'emojis';
const STORE_EMOJI_CATEGORIES = 'emoji_categories'; 
const STORE_THEMES = 'themes';
const STORE_ASSETS = 'assets';
const STORE_BLOB_ASSETS = 'blob_assets'; // 图片二进制 Blob 存储（key=生成 id，value={id, blob}）；壁纸/小屋等图片改存 Blob 而非 base64，省 ~33% 空间且不占 JS 堆。见 utils/blobRef.ts
const STORE_SCHEDULED = 'scheduled_messages'; 
const STORE_GALLERY = 'gallery';
const STORE_USER = 'user_profile'; 
const STORE_DIARIES = 'diaries';
const STORE_TASKS = 'tasks'; 
const STORE_ANNIVERSARIES = 'anniversaries';
const STORE_ROOM_TODOS = 'room_todos'; 
const STORE_ROOM_NOTES = 'room_notes'; 
const STORE_GROUPS = 'groups'; 
const STORE_JOURNAL_STICKERS = 'journal_stickers';
const STORE_SOCIAL_POSTS = 'social_posts';
const STORE_COURSES = 'courses';
const STORE_CHARACTER_STUDY = 'character_study_sessions';
const STORE_GAMES = 'games';
const STORE_WORLDBOOKS = 'worldbooks';
const STORE_ONLINE_PROMPT_PRESETS = 'online_prompt_presets'; // v90：表保留并在打开时清空
const STORE_NOVELS = 'novels'; 

export type NovelUpdate = Partial<NovelBook> | ((book: NovelBook) => Partial<NovelBook>);
const STORE_BANK_TX = 'bank_transactions';
const STORE_BANK_DATA = 'bank_data';
const STORE_XHS_STOCK = 'xhs_stock';
const STORE_XHS_ACTIVITIES = 'xhs_activities';
const STORE_XHS_OWNED_POSTS = 'xhs_owned_posts';
const STORE_SONGS = 'songs';
const STORE_QUIZZES = 'quizzes';
const STORE_GUIDEBOOK = 'guidebook';
const STORE_LIFE_SIM = 'life_sim';
const STORE_DAILY_SCHEDULE = 'daily_schedule';
const STORE_CHARACTER_LIFE = 'character_life';
const STORE_HANDBOOK = 'handbook'; // 跨角色聚合手账，每天一条 entry，id = 'YYYY-MM-DD'
const STORE_TRACKERS = 'trackers';                // 手账打卡 tracker 定义
const STORE_TRACKER_ENTRIES = 'tracker_entries';  // tracker 每日打卡数据
const STORE_HOTNEWS = 'hotnews_snapshots';        // 分时段热点快照（全角色共享，key=日期#时段）
const STORE_VR_NOVELS = 'vr_novels';              // 虚拟世界「彼方」全局小说库（所有角色共享原文）
const STORE_VR_ANNOTATIONS = 'vr_annotations';    // 虚拟世界小说批注（per-segment per-char，可互相吐槽）
const STORE_CC_PARTS = 'cc_custom_parts';         // 捏脸系统自定义部件（开发模式追加，注入捏人器）
const STORE_VR_MUSIC = 'vr_music';                // 听歌房共享状态（单例 nowPlaying + 循环队列）
const STORE_VR_GUESTBOOK = 'vr_guestbook';        // 留言簿共享版聊墙（单例 messages）
const STORE_VR_SCRIPTS = 'vr_scripts';            // 剧院·投稿剧本库（每份剧本一条）
const STORE_VR_PLAYS = 'vr_plays';                // 剧院·历史舞台剧（每场演出一条）
const STORE_VR_PRESETS = 'vr_presets';            // 剧院·用户自定义写作风格预设（key 为主键）
const STORE_VR_LETTERS = 'vr_letters';            // 邮局信件（本地存档 + 待寄出/待回复队列）
const STORE_VR_SETTINGS = 'vr_settings';          // 彼方设置单例：独立 API（id='api'）+ 调用记录（id='apilog'）
const STORE_API_CALL_LOG = 'api_call_log';        // 全局 API 调用记录：一次调用一行（主键=调用 id，保留近 5 天）+ 抓包单例 'one-shot-capture'
const STORE_WORLDS = 'worlds';                    // 家园·世界定义（成员/NPC/居住/关系/模式）
const STORE_WORLD_EPISODES = 'world_episodes';    // 家园·演绎历史（每轮一条，index worldId）
const STORE_LIFE_RECORDS = 'life_records';        // 生活记录：饮食/饮水/睡眠/生理期/药盒打卡/锻炼（记账走 bank_transactions）
const STORE_MED_PLANS = 'med_plans';              // 药盒计划（每天几点吃什么药）
const STORE_LIFE_SETTINGS = 'life_record_settings'; // 生活记录设置单例（id='main'：周期长度/关注营养指标等）
const STORE_WORKOUT_ROUTINES = 'workout_routines'; // 跟练动作本（视频抽帧/AI 拆解的动作清单与时长）
const STORE_STORY_THEATERS = 'story_theaters';       // 见面·剧情条目（消息用 story-theater:${id}）
const STORE_STORY_THEATER_PRESETS = 'story_theater_presets'; // 糯米机原生剧情预设
const STORE_STORY_THEATER_MASKS = 'story_theater_masks'; // 剧场原创人物面具
const STORE_HEART_SYNC = 'heart_sync';                   // 心心相印：心理测试与问卷；旧伴侣 settings/session 会清除且不再导出
const STORE_DEBATE = 'debate_sessions';                  // 辩论赛：召回、阵容、发言与裁判结果
const STORE_MURDER_MYSTERY_SCRIPTS = 'murder_mystery_scripts';
const STORE_MURDER_MYSTERY_SESSIONS = 'murder_mystery_sessions';
const STORE_MURDER_MYSTERY_EVENTS = 'murder_mystery_events';
const STORE_BOARD_GAME_SESSIONS = 'board_game_sessions'; // 桌游：共享 session 外壳与各游戏独立状态
const STORE_LIFE_REPLAY = 'life_replay';                 // 人生重映：私密事件预设 + 演绎 session
const STORE_COMMUNITY_COMMITTEE = 'community_committee'; // 居委会：现实两难、倾诉 turns 与总结
const STORE_PODCAST = 'podcast_records';
const STORE_TASK_WORKSHOP = 'task_workshop';             // 任务工坊：任务/工具/来访便签/设置
import { emptyWorkbench, type Workbench } from './characterCardWorkbenchModel';

const STORE_CHARACTER_CARD_WORKBENCH = 'character_card_workbench';
const STORE_NEW_YEAR_COURTYARD = 'new_year_courtyard';
const STORE_TIME_CAPSULE = 'time_capsule';               // 时间胶囊：用户/角色胶囊与前台来访设置
const STORE_MY_SCHEDULE = 'my_schedule';                   // 我的日程：用户现实时间轴与角色收件设置
const STORE_XIAOHONGSHU = 'xiaohongshu_library';            // 已停用的自建小红书库；保留空表，启动时清空且不再导出
const STORE_HEALING_SESSIONS = 'healing_sessions';           // 聊愈：一次进入对应一段独立会话
const STORE_HEALING_MESSAGES = 'healing_messages';           // 聊愈：完整原始文字/图片消息
const STORE_HEALING_MEMORY_NODES = 'healing_memory_nodes';   // 聊愈：跨角色共享的用户中心记忆
const STORE_HEALING_MEMORY_VECTORS = 'healing_memory_vectors'; // 聊愈：无 charId owner 的记忆向量
const STORE_ONE_CHANGE_CHANGES = 'one_change_changes';
const STORE_ONE_CHANGE_RECORDS = 'one_change_records';
const STORE_ONE_CHANGE_STANDARD_VERSIONS = 'one_change_standard_versions';
const STORE_ONE_CHANGE_STATE_EVENTS = 'one_change_state_events';
const STORE_ONE_CHANGE_SETTINGS = 'one_change_settings';

const STORE_CUSTOM_APPS = 'custom_apps';           // 自定义 App：已安装的包（主键 id = manifest.id）
const STORE_CUSTOM_APP_DATA = 'custom_app_data';   // 自定义 App 自己的键值数据（主键 [appId, key]）
const STORE_CUSTOM_APP_WRITES = 'custom_app_writes'; // 自定义 App 写回主应用的记录（主键 id，索引 appId）

// API 调用记录：保留近 5 天，超期丢弃；再加一个硬上限，防止失控的循环调用把存储塞爆
const API_CALL_LOG_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000;
const API_CALL_LOG_MAX_ENTRIES = 5000;

// ─── 桌面组件用的摘要（docs/launcher-widgets.md「取数规则」） ───
// 课程带整本教材原文、跑团带全部日志，单条记录就很大。保存时顺手算一份几十字的摘要放在记录自己身上，
// 再在摘要上建索引：读索引键（openKeyCursor）就拿到了要显示的字段，记录本身一行都不读。
// 摘要跟记录同生同灭，备份、恢复、删除都不会让它和正文对不上；缺摘要的旧记录由读的一方补一次。
// 改了摘要里的字段就换个字段名和索引名，让旧摘要整体失效重算，不要原地改顺序。
export const WIDGET_DIGEST_INDEX = 'widgetDigest';
/** [最近学习时间, 课程名, 当前章节名, 总进度 0–100, 当前章节序号, 章节总数] */
export type CourseWidgetDigest = [number, string, string, number, number, number];
/** [最近游玩时间, 标题, 主题, HP, SAN, 金币, 地点, 最后一句 GM 台词] */
export type GameWidgetDigest = [number, string, string, number, number, number, string, string];
/** 某一天的 API 调用汇总，读的时候从调用记录的 usageDigest 索引键现算。 */
export interface ApiUsageDay { calls: number; failures: number; tokens: number }
/**
 * API 调用记录每行带的摘要，索引同名。调用记录页的合计、模型不符和桌面「API 用量」都只读索引键。
 * [时间, 已顶替, 生成中, 失败, 总 Token, 输入 Token, 输出 Token, 模型不符]，是否类的记 0 / 1。
 */
export const API_CALL_DIGEST_INDEX = 'usageDigest';
export type ApiCallUsageDigest = [number, number, number, number, number, number, number, number];

// 索引键只收数字和字符串，NaN、undefined 会让这条记录整个不进索引
const digestNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : 0;
const digestText = (value: unknown, max = 60) => typeof value === 'string' ? value.trim().slice(0, max) : '';

/** 一段话的第一句（到句末标点或换行为止），太长截断。 */
export function firstSentence(text: string, max = 60): string {
    const flat = text.replace(/[*_#>`]/g, '').trim();
    const match = flat.match(/^[^\n。！？!?…]*[。！？!?…]*/);
    const sentence = (match?.[0] || flat).trim();
    return sentence.length > max ? `${sentence.slice(0, max)}…` : sentence;
}

export function courseWidgetDigest(course: StudyCourse, studiedAt: number): CourseWidgetDigest {
    const chapters = Array.isArray(course.chapters) ? course.chapters : [];
    const index = Math.min(Math.max(0, digestNumber(course.currentChapterIndex)), Math.max(0, chapters.length - 1));
    return [digestNumber(studiedAt), digestText(course.title), digestText(chapters[index]?.title), Math.min(100, Math.max(0, Math.round(digestNumber(course.totalProgress)))), index, chapters.length];
}

export function gameWidgetDigest(game: GameSession): GameWidgetDigest {
    const logs = Array.isArray(game.logs) ? game.logs : [];
    let gmLine = '';
    for (let i = logs.length - 1; i >= 0; i--) {
        if (logs[i]?.role === 'gm' && typeof logs[i].content === 'string' && logs[i].content.trim()) { gmLine = firstSentence(logs[i].content); break; }
    }
    const status = game.status || ({} as GameSession['status']);
    return [digestNumber(game.lastPlayedAt), digestText(game.title), digestText(game.theme, 20), digestNumber(status.health), digestNumber(status.sanity), digestNumber(status.gold), digestText(status.location), gmLine];
}

/** 被顶替的那轮没有自己的请求，日用量不算一次调用；还在生成的不算失败。口径与调用记录页一致。 */
function apiCallUsageDigest(entry: any): ApiCallUsageDigest {
    const flag = (value: unknown) => value ? 1 : 0;
    const mismatch = typeof entry.model === 'string' && typeof entry.backendModel === 'string' && !!entry.backendModel
        && entry.backendModel !== entry.model && !isSameCoreModel(entry.model, entry.backendModel);
    return [digestNumber(entry.timestamp), flag(entry.superseded), flag(entry.pending), flag((!entry.ok || entry.outputLimit) && !entry.pending),
        digestNumber(entry.totalTokens), digestNumber(entry.promptTokens), digestNumber(entry.completionTokens), flag(mismatch)];
}

/** 写一行调用记录。没有时间或已过期的不落库：例如第一笔已被裁掉后才到的结算补丁（不带 timestamp），落下去就进不了时间索引、永远剪不掉。 */
function putApiCallRow(store: IDBObjectStore, row: any): void {
    if (!Number.isFinite(row.timestamp) || row.timestamp < Date.now() - API_CALL_LOG_MAX_AGE_MS) { store.delete(row.id); return; }
    store.put({ ...row, usageDigest: apiCallUsageDigest(row) });
}

/** 每个写入事务末尾：按时间索引删掉超过 5 天的，再按条数上限从最旧删。 */
function pruneApiCallLog(store: IDBObjectStore): void {
    // canary 与正式版同网址共用数据库：还在 v80 的版本打开 v81 库时走不带版本号的兜底，会继续写旧的整份记录。master 也升到 81 之后删掉这两句
    store.delete('log');
    store.delete('usage-daily');
    const index = store.index(API_CALL_DIGEST_INDEX);
    const expired = index.openKeyCursor(IDBKeyRange.upperBound([Date.now() - API_CALL_LOG_MAX_AGE_MS]));
    expired.onsuccess = () => {
        const cursor = expired.result;
        if (cursor) { store.delete(cursor.primaryKey); cursor.continue(); return; }
        const count = index.count();
        count.onsuccess = () => {
            let excess = count.result - API_CALL_LOG_MAX_ENTRIES;
            if (excess <= 0) return;
            const oldest = index.openKeyCursor();
            oldest.onsuccess = () => {
                const row = oldest.result;
                if (!row || excess-- <= 0) return;
                store.delete(row.primaryKey);
                row.continue();
            };
        };
    };
}

async function writeApiCallLog(label: string, work: (store: IDBObjectStore) => void): Promise<void> {
    const db = await openDB();
    if (!db.objectStoreNames.contains(STORE_API_CALL_LOG)) return;
    const tx = db.transaction(STORE_API_CALL_LOG, 'readwrite');
    const store = tx.objectStore(STORE_API_CALL_LOG);
    work(store);
    pruneApiCallLog(store);
    return transactionDone(tx, label);
}

export interface ScheduledMessage {
    id: string;
    charId: string;
    content: string;
    dueAt: number;
    createdAt: number;
}

// Built-in Presets
const SULLY_CATEGORY_ID = 'cat_sully_exclusive';
export const SULLY_PRESET_EMOJIS = [
    { name: 'Sully晚安', url: 'https://cdn.jsdelivr.net/gh/qegj567-cloud/SullyOS-assets@main/bgm/SULLY/night.png', categoryId: SULLY_CATEGORY_ID },
    { name: 'Sully无语', url: 'https://cdn.jsdelivr.net/gh/qegj567-cloud/SullyOS-assets@main/bgm/SULLY/w.png', categoryId: SULLY_CATEGORY_ID },
    { name: 'Sully偷看', url: 'https://cdn.jsdelivr.net/gh/qegj567-cloud/SullyOS-assets@main/bgm/SULLY/see.png', categoryId: SULLY_CATEGORY_ID },
    { name: 'Sully打气', url: 'https://cdn.jsdelivr.net/gh/qegj567-cloud/SullyOS-assets@main/bgm/SULLY/fight.png', categoryId: SULLY_CATEGORY_ID },
    { name: 'Sully生气', url: 'https://cdn.jsdelivr.net/gh/qegj567-cloud/SullyOS-assets@main/bgm/SULLY/an.png', categoryId: SULLY_CATEGORY_ID },
    { name: 'Sully疑惑', url: 'https://cdn.jsdelivr.net/gh/qegj567-cloud/SullyOS-assets@main/bgm/SULLY/sDN.png', categoryId: SULLY_CATEGORY_ID },
    { name: 'Sully道歉', url: 'https://cdn.jsdelivr.net/gh/qegj567-cloud/SullyOS-assets@main/bgm/SULLY/sorry.png', categoryId: SULLY_CATEGORY_ID },
    { name: 'Sully等你消息', url: 'https://cdn.jsdelivr.net/gh/qegj567-cloud/SullyOS-assets@main/bgm/SULLY/wait.png', categoryId: SULLY_CATEGORY_ID },
];

// 单例连接缓存。openDB 原本每次调用都新开一条 IDB 连接, 既不复用也不 close ——
// 在记忆管线 (hybridSearch / touchAccess 等) 并发读写下会瞬间堆出几十条 AetherOS_Data
// 连接, 撑爆 Chromium 底层 backing store; 一旦底层报错, 整个 origin 的 IndexedDB
// (含 Service Worker 的 dedupe / inbox 库) 可能跟着开不了或被强关, 推送消息因此确认超时。
// 改成复用同一条连接, 并在连接被外部失效 (另一 tab 升级版本 / 浏览器强制关闭) 时
// 清掉缓存, 下次 openDB 自动重开 —— 一处改, 全部 ~165 个调用点受益。
const REMOVED_XHS_CREDENTIAL_KEY = 'os_xiaohongshu_protected_bridge_v1';
const REMOVED_ONLINE_PROMPT_ACTIVE_KEY = 'online_prompt_active_v1';
const removedPrivateDataSweeps = new WeakMap<IDBDatabase, Promise<void>>();

function isRetiredHeartSyncRecord(record: { kind?: string } | null | undefined): boolean {
    return record?.kind === 'settings' || record?.kind === 'session';
}

function clearStoreIfPresent(db: IDBDatabase, name: string): Promise<void> {
    if (!db.objectStoreNames.contains(name)) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(name, 'readwrite');
        tx.objectStore(name).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

function deleteRetiredHeartSyncRecords(db: IDBDatabase): Promise<void> {
    if (!db.objectStoreNames.contains(STORE_HEART_SYNC)) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_HEART_SYNC, 'readwrite');
        const request = tx.objectStore(STORE_HEART_SYNC).openCursor();
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) return;
            if (isRetiredHeartSyncRecord(cursor.value)) cursor.delete();
            cursor.continue();
        };
        request.onerror = () => reject(request.error || tx.error);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    });
}

async function sweepRemovedPrivateData(db: IDBDatabase, spaceId: string): Promise<void> {
    try {
        if (rawSpaceStorage) {
            const storage = createSpaceStorage(rawSpaceStorage, spaceId);
            storage.removeItem(REMOVED_XHS_CREDENTIAL_KEY);
            storage.removeItem(REMOVED_ONLINE_PROMPT_ACTIVE_KEY);
            storage.removeItem('vr_po_base');
        }
    } catch { /* 私密模式或无本地存储时忽略 */ }
    await clearStoreIfPresent(db, STORE_XIAOHONGSHU);
    await clearStoreIfPresent(db, STORE_ONLINE_PROMPT_PRESETS);
    await deleteRetiredHeartSyncRecords(db);
}

async function finishDatabaseOpen(db: IDBDatabase, spaceId: string): Promise<void> {
    let sweep = removedPrivateDataSweeps.get(db);
    if (!sweep) {
        sweep = sweepRemovedPrivateData(db, spaceId).catch((error) => {
            removedPrivateDataSweeps.delete(db);
            console.warn('[DB] 清理已删除功能的本机数据失败', error);
        });
        removedPrivateDataSweeps.set(db, sweep);
    }
    await sweep;
}

/**
 * 召回结果与门牌只对算出它们的那一次请求有效，进出数据库都剥掉。
 * 很多 App 直接在共享的角色对象上跑召回，随后的任意一次保存会把这份结果写进库，
 * 下次加载后别的入口（含主动消息打包）会把几周前、别处话题的召回当成当前记忆。
 * 读的时候也剥，是为了让库里已经存下的旧值一并作废。
 */
const withoutRuntimeRecall = <T extends CharacterProfile | undefined>(character: T): T => {
    if (!character || (!('memoryPalaceInjection' in character) && !('roomPlatesInjection' in character))) return character;
    const { memoryPalaceInjection: _recall, roomPlatesInjection: _plates, ...rest } = character;
    return rest as T;
};

/** 和新消息同事务失效镜像，防止后台把刚清掉的旧水位重新恢复。 */
export function clearStaleMemoryMirror(transaction: IDBTransaction, charId: string, newId: number): void {
    const assets = transaction.objectStore(STORE_ASSETS);
    const key = `mp_hwm_v1_${charId}`;
    const request = assets.get(key);
    request.onsuccess = () => {
        const mirror = request.result?.data;
        const hwm = typeof mirror === 'number' ? mirror : Number(mirror?.msgId);
        if (Number.isFinite(hwm) && hwm >= newId) assets.delete(key);
    };
}

/** 一个自定义 App 在 custom_app_data 里的那一段。数组键排在字符串之后，所以 [appId, []] 是这一段的上界。 */
export const customAppDataRange = (appId: string) => IDBKeyRange.bound([appId], [appId, []]);

const requestResult = <T,>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

/**
 * 写事务提交后才 resolve：只等请求成功的话，调用方紧接着读可能还读到旧值，事务中止也发现不了。
 * DB 里的写函数都要等提交（配额不足时 iOS 会中止事务，不等就成了「界面说已保存、库里没有」），
 * dbWriteDurability.test.ts 有源码守卫。
 */
const transactionDone = (tx: IDBTransaction, label: string) => new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    // 事务中止时，还没完成的请求先冒泡一个 error 事件，这时 tx.error 可能还是 null，取请求自己的错误
    tx.onerror = (event) => reject(tx.error || (event.target as IDBRequest | null)?.error || new Error(`${label} failed`));
    tx.onabort = () => reject(tx.error || new Error(`${label} aborted`));
});

/** 长时间等待之后的写回：同一事务里读库中最新的一行再合并。行已删除或 update 返回 null 时不写入，返回 null。 */
const updateStoredRow = async <T,>(storeName: string, id: string, update: (current: T) => T | null, label: string): Promise<T | null> => {
    const db = await openDB();
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const request = store.get(id);
    let updated: T | null = null;
    let failure: unknown;
    request.onsuccess = () => {
        try {
            updated = request.result ? update(request.result) : null;
            if (updated) store.put(updated);
        } catch (error) {
            failure = error;
            tx.abort();
        }
    };
    await transactionDone(tx, label).catch(error => { throw failure ?? error; });
    return updated;
};

/** watchLoss：只有本页所在空间的主库参与「被清空重建」的识别，跨空间打开别人的库不算。 */
function makeSpaceOpener(DB_NAME: string, watchLoss: boolean) {
 const spaceId = DB_NAME === 'AetherOS_Data' ? DEFAULT_SPACE_ID : DB_NAME.slice('AetherOS_Data__'.length);
 let dbPromise: Promise<IDBDatabase> | null = null;
 const open = (): Promise<IDBDatabase> => {
  if (dbPromise) return dbPromise;

  const promise = new Promise<IDBDatabase>((resolve, reject) => {
    const diagnosticRequest = beginDatabaseOpen(DB_VERSION);
    const openVersions = { requestedVersion: DB_VERSION, requestId: diagnosticRequest };
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    // onblocked 不是终态: 它先 reject, 但底层 open request 还活着, 等占用方关闭后仍会
    // 触发 onsuccess。用 settled 标记 promise 已 settle, 让那条迟到的连接被 close 掉而
    // 不是泄漏成一条没人持有、却能 block 后续升级/删库的孤儿连接。
    // 清缓存一律先比对 dbPromise === promise: onclose/onerror 等都是异步回调, 期间若已
    // 重开并缓存了新 promise, 陈旧连接的回调不能误清新单例 (否则又凭空多开一条连接)。
    let settled = false;
    const openTimer = setTimeout(() => {
        recordDatabaseOpen('open-timeout', openVersions);
        settled = true;
        if (dbPromise === promise) dbPromise = null;
        reject(new Error(`本地数据库连接超时，请${IS_PACKAGED_APP ? RELOAD : '关闭其他糯米机页面'}后重试；无需清理数据`));
    }, 20_000);

    request.onerror = () => {
        if (settled) return;
        const err = request.error;
        // 版本回退兜底: 浏览器里已存在「比当前 build 的 DB_VERSION 更高」的版本时
        // (用户先跑过更新的 build / 另一个 tab 升过级 / SW 缓存了更新的 bundle),
        // 带 DB_VERSION 打开会抛 VersionError("lower version than existing")。
        // 旧逻辑直接 reject → 整个 origin 的 IndexedDB 读写全挂: SYSTEM ERROR、
        // 美化(themes 存在库里)读不出来、线下(LifeSim)进不去。其实更高版本的 store
        // 只是当前 schema 的超集, 不带版本号打开就能连到现有版本、读写完全兼容,
        // 不需要也不能降级建表。所以这里回退到「不带版本号 open」一次而不是报死。
        if (err?.name === 'VersionError') {
            recordDatabaseOpen('versionless-fallback', openVersions, err);
            console.warn('[DB] open VersionError —— 现有版本高于当前 build, 回退到不带版本号打开');
            // Keep the timeout active until the versionless request settles.
            // 原 request 已终结 (VersionError 后不会再 onsuccess)，由 fallback 负责结算。
            const fb = indexedDB.open(DB_NAME); // 不带版本号 = 连到现有(更高)版本, 不触发 upgrade
            fb.onsuccess = () => {
                const db = fb.result;
                if (settled) { db.close(); return; }
                clearTimeout(openTimer);
                associateDatabaseOpen(db, diagnosticRequest, DB_VERSION);
                recordDatabaseOpen('open-ready', { ...openVersions, actualVersion: db.version });
                // 与正常路径一致地挂上失效自愈回调 (另一 tab 升级 / 浏览器强关连接)。
                db.onversionchange = () => {
                    recordDatabaseOpen('version-change', { ...openVersions, actualVersion: db.version });
                    db.close();
                    if (dbPromise === promise) dbPromise = null;
                };
                db.onclose = () => {
                    recordDatabaseOpen('connection-closed', { ...openVersions, actualVersion: db.version });
                    if (dbPromise === promise) dbPromise = null;
                };
                void finishDatabaseOpen(db, spaceId).finally(() => {
                    if (settled) { try { db.close(); } catch { /* ignore */ } return; }
                    resolve(db);
                });
            };
            fb.onerror = () => {
                if (settled) return;
                clearTimeout(openTimer);
                recordDatabaseOpen('open-error', openVersions, fb.error);
                settled = true;
                console.error("DB Open Error (versionless fallback):", fb.error);
                if (dbPromise === promise) dbPromise = null;
                reject(fb.error);
            };
            return;
        }
        clearTimeout(openTimer);
        recordDatabaseOpen('open-error', openVersions, err);
        console.error("DB Open Error:", err);
        if (dbPromise === promise) dbPromise = null; // 打开失败别把 rejected promise 缓存住
        settled = true;
        reject(err);
    };

    request.onsuccess = () => {
        clearTimeout(openTimer);
        const db = request.result;
        // 已经 reject 过 (onblocked / onerror): 这条迟到的连接没人接收, 直接 close,
        // 否则它开着会 block 后续的版本升级 / deleteDatabase。
        if (settled) {
            try { db.close(); } catch { /* ignore */ }
            return;
        }
        associateDatabaseOpen(db, diagnosticRequest, DB_VERSION);
        recordDatabaseOpen('open-ready', { ...openVersions, actualVersion: db.version });
        // 另一个 tab 触发版本升级时必须主动 close 让位, 否则对方 open 会被 block;
        // 顺手清缓存, 下次 openDB 重开到新版本。
        db.onversionchange = () => {
            recordDatabaseOpen('version-change', { ...openVersions, actualVersion: db.version });
            db.close();
            if (dbPromise === promise) dbPromise = null;
        };
        // Chromium 因 backing store 出错等原因强制关闭连接时触发 —— 清缓存自愈,
        // 避免后续操作一直复用一条已死的连接。
        //
        // 已知残余 (有意不修): onclose 是异步派发的, 强关到回调跑之间, 命中这条 fast-path
        // 的调用方会拿到将死连接, 其 db.transaction() 同步抛 InvalidStateError —— 当次操作
        // 失败, 但下一次调用就自愈。主库这 ~165 个调用点全是记忆管线 / UI 读写, 失败是
        // 瞬时且会自然重试的 (不丢数据), 不值得为它给每个调用点铺事务级重试 (要全覆盖得上
        // 共享 runTx 层并迁移所有 DB.* 方法, 是独立大重构)。SW inbox 那条路径不一样: 同样
        // 的竞态会让 push 静默丢失 → 主线程超时, 所以那边 (worker/sw-keep-alive.ts 的
        // withInboxTx) 单独补了「InvalidStateError 清缓存重开一次」的事务级兜底。
        db.onclose = () => {
            recordDatabaseOpen('connection-closed', { ...openVersions, actualVersion: db.version });
            if (dbPromise === promise) dbPromise = null;
        };
        void finishDatabaseOpen(db, spaceId).finally(() => {
            if (settled) { try { db.close(); } catch { /* ignore */ } return; }
            resolve(db);
        });
    };

    request.onblocked = () => {
        clearTimeout(openTimer);
        recordDatabaseOpen('open-blocked', openVersions);
        // 另一个 tab 仍持有旧版本连接, 升级被挡。清缓存 + reject, 别让调用方无限挂着;
        // 与 activeMsgStore / sw-keep-alive 的 openDB 一致, 对方 tab 关闭后下次调用可重试。
        console.warn('[DB] open blocked —— 另一个 tab 仍持有旧版本连接未关闭');
        if (dbPromise === promise) dbPromise = null;
        settled = true;
        reject(new Error(IS_PACKAGED_APP ? '本机数据库正被占用，请重新打开 App 后重试' : '本机数据库被其他标签页占用，请关闭其他标签页后重试'));
    };

    request.onupgradeneeded = (event) => {
      // A legitimate schema migration may be slow; never cancel it halfway.
      clearTimeout(openTimer);
      const db = (event.target as IDBOpenDBRequest).result;
      const upgradeVersions = { ...openVersions, fromVersion: event.oldVersion, actualVersion: db.version };
      recordDatabaseOpen('upgrade-started', upgradeVersions);
      // 主库从零建出来时，对一下它以前是否存在过（docs/backup-pipeline.md「主库被清空重建时的提示」）。
      // dataLoss 是 Chromium 的非标准属性，整个网址只在清库后的第一次打开上出现一次，
      // 常被别的库先拿走，所以以本机登记为准、它只作补充。
      if (watchLoss && event.oldVersion === 0) {
          const source = noteDatabaseCreated(DB_NAME, (event as IDBVersionChangeEvent & { dataLoss?: string }).dataLoss === 'total');
          if (source) recordDatabaseOpen(source === 'reported' ? 'data-loss-reported' : 'data-loss', upgradeVersions);
      }
      const upgradeTransaction = request.transaction!;
      upgradeTransaction.addEventListener('complete', () => recordDatabaseOpen('upgrade-committed', upgradeVersions));
      upgradeTransaction.addEventListener('abort', () => recordDatabaseOpen('upgrade-aborted', upgradeVersions, upgradeTransaction.error));

      const createStore = (name: string, options?: IDBObjectStoreParameters) => {
          if (!db.objectStoreNames.contains(name)) {
              db.createObjectStore(name, options);
          }
      };

      createStore(STORE_CHARACTERS, { keyPath: 'id' });
      createStore(STORE_CHARACTER_LIFE, { keyPath: 'charId' });
      createStore(STORE_CHAR_GROUPS, { keyPath: 'id' }); // v68: 角色分组

      if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
        const msgStore = db.createObjectStore(STORE_MESSAGES, { keyPath: 'id', autoIncrement: true });
        msgStore.createIndex('charId', 'charId', { unique: false });
        msgStore.createIndex('groupId', 'groupId', { unique: false }); 
      } else {
          const msgStore = (event.target as IDBOpenDBRequest).transaction?.objectStore(STORE_MESSAGES);
          if (msgStore && !msgStore.indexNames.contains(STORE_MESSAGES) && !msgStore.indexNames.contains('groupId')) {
              try {
                  msgStore.createIndex('groupId', 'groupId', { unique: false });
              } catch (e) { console.log('Index already exists'); }
          }
      }

      // v62: messages 加 [charId, type] 复合索引。彼方动态按 (charId, 'vr_card') 直取 vr_card，
      // 成本只跟 vr_card 条数相关，跟总消息量无关——上万条聊天的用户也不必把整段历史 getAll
      // 进内存再筛。没有 type 字段的老消息不会进此索引，正好不影响（我们只查 vr_card）。
      try {
          const msgStore = (event.target as IDBOpenDBRequest).transaction?.objectStore(STORE_MESSAGES);
          if (msgStore && !msgStore.indexNames.contains('charId_type')) {
              msgStore.createIndex('charId_type', ['charId', 'type'], { unique: false });
          }
      } catch (e) { console.log('charId_type index migration skipped', e); }

      const messageStore = (event.target as IDBOpenDBRequest).transaction!.objectStore(STORE_MESSAGES);
      if (!messageStore.indexNames.contains('charId_source')) {
          messageStore.createIndex('charId_source', ['charId', 'metadata.source'], { unique: false });
      }

      if (!messageStore.indexNames.contains('charId_homeTurn')) {
          messageStore.createIndex('charId_homeTurn', ['charId', 'metadata.homeTurnId'], { unique: false });
      }

      const deliveryStore = (event.target as IDBOpenDBRequest).transaction!.objectStore(STORE_MESSAGES);
      if (!deliveryStore.indexNames.contains('charId_deliveryId')) {
          deliveryStore.createIndex('charId_deliveryId', ['charId', 'metadata.deliveryId'], { unique: false });
      }

      createStore(STORE_EMOJIS, { keyPath: 'name' });
      createStore(STORE_EMOJI_CATEGORIES, { keyPath: 'id' });

      createStore(STORE_THEMES, { keyPath: 'id' });
      createStore(STORE_ASSETS, { keyPath: 'id' });
      createStore(STORE_BLOB_ASSETS, { keyPath: 'id' }); // v65: 图片二进制 Blob 存储
      
      if (!db.objectStoreNames.contains(STORE_SCHEDULED)) {
        const schedStore = db.createObjectStore(STORE_SCHEDULED, { keyPath: 'id' });
        schedStore.createIndex('charId', 'charId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORE_GALLERY)) {
          const galleryStore = db.createObjectStore(STORE_GALLERY, { keyPath: 'id' });
          galleryStore.createIndex('charId', 'charId', { unique: false });
      }

      createStore(STORE_USER, { keyPath: 'id' });
      
      if (!db.objectStoreNames.contains(STORE_DIARIES)) {
          const diaryStore = db.createObjectStore(STORE_DIARIES, { keyPath: 'id' });
          diaryStore.createIndex('charId', 'charId', { unique: false });
      }
      
      createStore(STORE_TASKS, { keyPath: 'id' });
      createStore(STORE_ANNIVERSARIES, { keyPath: 'id' });

      if (!db.objectStoreNames.contains(STORE_ROOM_TODOS)) {
          db.createObjectStore(STORE_ROOM_TODOS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ROOM_NOTES)) {
          const notesStore = db.createObjectStore(STORE_ROOM_NOTES, { keyPath: 'id' });
          notesStore.createIndex('charId', 'charId', { unique: false });
      }

      createStore(STORE_GROUPS, { keyPath: 'id' });
      createStore(STORE_JOURNAL_STICKERS, { keyPath: 'name' });
      createStore(STORE_SOCIAL_POSTS, { keyPath: 'id' });
      createStore(STORE_COURSES, { keyPath: 'id' });
      createStore(STORE_CHARACTER_STUDY, { keyPath: 'id' });
      createStore(STORE_GAMES, { keyPath: 'id' }); 
      createStore(STORE_WORLDBOOKS, { keyPath: 'id' });
      createStore(STORE_ONLINE_PROMPT_PRESETS, { keyPath: 'id' }); // v90 新增；v91 为碰撞旧库补建
      createStore(STORE_NOVELS, { keyPath: 'id' });

      createStore(STORE_VR_NOVELS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_VR_ANNOTATIONS)) {
          const vrAnnStore = db.createObjectStore(STORE_VR_ANNOTATIONS, { keyPath: 'id' });
          vrAnnStore.createIndex('novelId', 'novelId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CC_PARTS)) {
          const ccStore = db.createObjectStore(STORE_CC_PARTS, { keyPath: 'id' });
          ccStore.createIndex('categoryKey', 'categoryKey', { unique: false });
      }
      createStore(STORE_VR_MUSIC, { keyPath: 'id' });
      createStore(STORE_VR_GUESTBOOK, { keyPath: 'id' });
      createStore(STORE_VR_SCRIPTS, { keyPath: 'id' });
      createStore(STORE_VR_PLAYS, { keyPath: 'id' });
      createStore(STORE_VR_PRESETS, { keyPath: 'key' });
      if (!db.objectStoreNames.contains(STORE_VR_LETTERS)) {
          const ltStore = db.createObjectStore(STORE_VR_LETTERS, { keyPath: 'id' });
          ltStore.createIndex('box', 'box', { unique: false });
      }
      createStore(STORE_VR_SETTINGS, { keyPath: 'id' });
      createStore(STORE_HEART_SYNC, { keyPath: 'id' });
      createStore(STORE_DEBATE, { keyPath: 'id' });
      createStore(STORE_BOARD_GAME_SESSIONS, { keyPath: 'id' });
      createStore(STORE_MURDER_MYSTERY_SCRIPTS, { keyPath: 'id' });
      createStore(STORE_MURDER_MYSTERY_SESSIONS, { keyPath: 'id' });
      createStore(STORE_MURDER_MYSTERY_EVENTS, { keyPath: 'id' });
      const mysteryEvents = upgradeTransaction.objectStore(STORE_MURDER_MYSTERY_EVENTS);
      if (!mysteryEvents.indexNames.contains('sessionId')) mysteryEvents.createIndex('sessionId', 'sessionId', { unique: false });

      createStore(STORE_LIFE_REPLAY, { keyPath: 'id' });
      createStore(STORE_COMMUNITY_COMMITTEE, { keyPath: 'id' });
      createStore(STORE_TASK_WORKSHOP, { keyPath: 'id' });
      createStore(STORE_PODCAST, { keyPath: 'id' });
      createStore(STORE_CHARACTER_CARD_WORKBENCH, { keyPath: 'charId' });
      createStore(STORE_NEW_YEAR_COURTYARD, { keyPath: 'id' });
      createStore('mind_station_records', { keyPath: 'id' });
      createStore('wish_vault_records', { keyPath: 'id' });
      createStore('reading_room', { keyPath: 'id' });
      createStore('goods_works', { keyPath: 'id' });
      createStore(STORE_TIME_CAPSULE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(PERSONAL_SPACE_STORE)) {
          const store = db.createObjectStore(PERSONAL_SPACE_STORE, { keyPath: 'id' });
          store.createIndex('module_by_type', ['charId', 'type'], { unique: true });
          store.createIndex(QUESTION_PAGE_INDEX, ['charId', 'moduleId', 'createdAt', 'id'], { unique: true });
          store.createIndex(QUESTION_READ_INDEX, ['charId', 'moduleId', 'readState', 'createdAt', 'id']);
      }
      createStore(STORE_MY_SCHEDULE, { keyPath: 'id' });
      createStore(STORE_XIAOHONGSHU, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_HEALING_SESSIONS)) {
          const store = db.createObjectStore(STORE_HEALING_SESSIONS, { keyPath: 'id' });
          store.createIndex('charId', 'charId', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_HEALING_MESSAGES)) {
          const store = db.createObjectStore(STORE_HEALING_MESSAGES, { keyPath: 'id', autoIncrement: true });
          store.createIndex('sessionId', 'sessionId', { unique: false });
          store.createIndex('timestamp', 'timestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_HEALING_MEMORY_NODES)) {
          const store = db.createObjectStore(STORE_HEALING_MEMORY_NODES, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
          store.createIndex('sourceSessionId', 'sourceSessionId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_HEALING_MEMORY_VECTORS)) {
          const store = db.createObjectStore(STORE_HEALING_MEMORY_VECTORS, { keyPath: 'memoryId' });
          store.createIndex('memoryId', 'memoryId', { unique: true });
      }
      createStore(STORE_ONE_CHANGE_CHANGES, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_ONE_CHANGE_RECORDS)) {
          const store = db.createObjectStore(STORE_ONE_CHANGE_RECORDS, { keyPath: 'id' });
          store.createIndex('changeId', 'changeId', { unique: false });
          store.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ONE_CHANGE_STANDARD_VERSIONS)) {
          const store = db.createObjectStore(STORE_ONE_CHANGE_STANDARD_VERSIONS, { keyPath: 'id' });
          store.createIndex('changeId', 'changeId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_ONE_CHANGE_STATE_EVENTS)) {
          const store = db.createObjectStore(STORE_ONE_CHANGE_STATE_EVENTS, { keyPath: 'id' });
          store.createIndex('changeId', 'changeId', { unique: false });
          store.createIndex('effectiveDate', 'effectiveDate', { unique: false });
      }
      createStore(STORE_ONE_CHANGE_SETTINGS, { keyPath: 'id' });
      createStore(STORE_API_CALL_LOG, { keyPath: 'id' });

      // v63: 家园（同世界观多角色大世界）
      createStore(STORE_WORLDS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_WORLD_EPISODES)) {
          const weStore = db.createObjectStore(STORE_WORLD_EPISODES, { keyPath: 'id' });
          weStore.createIndex('worldId', 'worldId', { unique: false });
      }

      createStore(STORE_BANK_TX, { keyPath: 'id' });
      createStore(STORE_BANK_DATA, { keyPath: 'id' });
      createStore(STORE_XHS_STOCK, { keyPath: 'id' });

      if (!db.objectStoreNames.contains(STORE_XHS_ACTIVITIES)) {
          const xhsActStore = db.createObjectStore(STORE_XHS_ACTIVITIES, { keyPath: 'id' });
          xhsActStore.createIndex('characterId', 'characterId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_XHS_OWNED_POSTS)) {
          const ownedPostStore = db.createObjectStore(STORE_XHS_OWNED_POSTS, { keyPath: 'id' });
          ownedPostStore.createIndex('characterId', 'characterId', { unique: false });
          ownedPostStore.createIndex('noteId', 'noteId', { unique: false });
      }

      createStore(STORE_SONGS, { keyPath: 'id' });
      createStore(STORE_QUIZZES, { keyPath: 'id' });
      createStore(STORE_GUIDEBOOK, { keyPath: 'id' });
      createStore(STORE_LIFE_SIM, { keyPath: 'id' });
      createStore(STORE_DAILY_SCHEDULE, { keyPath: 'id' });
      createStore(STORE_HANDBOOK, { keyPath: 'id' });

      createStore(STORE_TRACKERS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_TRACKER_ENTRIES)) {
          const teStore = db.createObjectStore(STORE_TRACKER_ENTRIES, { keyPath: 'id' });
          teStore.createIndex('trackerId', 'trackerId', { unique: false });
          teStore.createIndex('date', 'date', { unique: false });
      }

      // v65: 生活记录（档案 App）
      if (!db.objectStoreNames.contains(STORE_LIFE_RECORDS)) {
          const lrStore = db.createObjectStore(STORE_LIFE_RECORDS, { keyPath: 'id' });
          lrStore.createIndex('date', 'date', { unique: false });
          lrStore.createIndex('module', 'module', { unique: false });
      }
      createStore(STORE_MED_PLANS, { keyPath: 'id' });
      createStore(STORE_LIFE_SETTINGS, { keyPath: 'id' });
      createStore(STORE_WORKOUT_ROUTINES, { keyPath: 'id' });
      createStore(STORE_STORY_THEATERS, { keyPath: 'id' });
      createStore(STORE_STORY_THEATER_PRESETS, { keyPath: 'id' });
      createStore(STORE_STORY_THEATER_MASKS, { keyPath: 'id' });
      // v79: 自定义 App。数据表按复合主键存，按 App 取一段用 [appId] ~ [appId, []] 的键范围，不需要另建索引。
      createStore(STORE_CUSTOM_APPS, { keyPath: 'id' });
      createStore(STORE_CUSTOM_APP_DATA, { keyPath: ['appId', 'key'] });
      // v80: 写入记录。同样只看「有没有」：表在、索引缺的库也补上。
      if (!db.objectStoreNames.contains(STORE_CUSTOM_APP_WRITES)) {
          db.createObjectStore(STORE_CUSTOM_APP_WRITES, { keyPath: 'id' }).createIndex('appId', 'appId', { unique: false });
      } else {
          const writesStore = upgradeTransaction.objectStore(STORE_CUSTOM_APP_WRITES);
          if (!writesStore.indexNames.contains('appId')) writesStore.createIndex('appId', 'appId', { unique: false });
      }

      createStore(STORE_HOTNEWS, { keyPath: 'id' });

      // ─── Memory Palace (记忆宫殿) stores ───
      if (!db.objectStoreNames.contains('memory_nodes')) {
          const mnStore = db.createObjectStore('memory_nodes', { keyPath: 'id' });
          mnStore.createIndex('charId', 'charId', { unique: false });
          mnStore.createIndex('room', 'room', { unique: false });
          mnStore.createIndex('embedded', 'embedded', { unique: false });
          mnStore.createIndex('boxId', 'boxId', { unique: false }); // deprecated，保留索引兼容旧数据
          mnStore.createIndex('eventBoxId', 'eventBoxId', { unique: false });
      } else {
          // Migration: 为已有 memory_nodes 表补建 eventBoxId 索引（v47 新增）
          const mnStore = (event.target as IDBOpenDBRequest).transaction?.objectStore('memory_nodes');
          if (mnStore && !mnStore.indexNames.contains('eventBoxId')) {
              try { mnStore.createIndex('eventBoxId', 'eventBoxId', { unique: false }); }
              catch (e) { console.log('memory_nodes eventBoxId index migration skipped'); }
          }
      }

      if (!db.objectStoreNames.contains('memory_vectors')) {
          const mvStore = db.createObjectStore('memory_vectors', { keyPath: 'memoryId' });
          mvStore.createIndex('charId', 'charId', { unique: false });
      } else {
          // Migration: add charId index to existing memory_vectors store
          const mvStore = (event.target as IDBOpenDBRequest).transaction?.objectStore('memory_vectors');
          if (mvStore && !mvStore.indexNames.contains('charId')) {
              try { mvStore.createIndex('charId', 'charId', { unique: false }); } catch (e) { console.log('memory_vectors charId index migration skipped'); }
          }
      }

      if (!db.objectStoreNames.contains('memory_links')) {
          const mlStore = db.createObjectStore('memory_links', { keyPath: 'id' });
          mlStore.createIndex('sourceId', 'sourceId', { unique: false });
          mlStore.createIndex('targetId', 'targetId', { unique: false });
      }

      if (!db.objectStoreNames.contains('memory_batches')) {
          const mbStore = db.createObjectStore('memory_batches', { keyPath: 'id' });
          mbStore.createIndex('charId', 'charId', { unique: false });
      }

      if (!db.objectStoreNames.contains('topic_boxes')) {
          const tbStore = db.createObjectStore('topic_boxes', { keyPath: 'id' });
          tbStore.createIndex('charId', 'charId', { unique: false });
          tbStore.createIndex('status', 'status', { unique: false });
      }

      if (!db.objectStoreNames.contains('anticipations')) {
          const antStore = db.createObjectStore('anticipations', { keyPath: 'id' });
          antStore.createIndex('charId', 'charId', { unique: false });
          antStore.createIndex('status', 'status', { unique: false });
      }

      // ─── EventBox（事件盒，v47 新增） ───────────────
      if (!db.objectStoreNames.contains('event_boxes')) {
          const ebStore = db.createObjectStore('event_boxes', { keyPath: 'id' });
          ebStore.createIndex('charId', 'charId', { unique: false });
      }

      // ─── 房间门牌（v65 新增，情景→语义固化层） ───────
      if (!db.objectStoreNames.contains('room_plates')) {
          const rpStore = db.createObjectStore('room_plates', { keyPath: 'id' });
          rpStore.createIndex('charId', 'charId', { unique: false });
      }

      // ─── 消化日志（v66 新增，认知消化可回看记录） ─────
      if (!db.objectStoreNames.contains('digest_reports')) {
          const drStore = db.createObjectStore('digest_reports', { keyPath: 'id' });
          drStore.createIndex('charId', 'charId', { unique: false });
      }

      // ─── v48 一次性强制清空记忆宫殿（EventBox 体系，旧 boxId 数据不兼容） ───
      //     oldVersion === 0 = 全新安装，没东西可清
      //     oldVersion >= 48 = 已经清过，跳过
      //     0 < oldVersion < 48 = 现有用户升级 → 清一次
      const oldVersion = event.oldVersion || 0;
      if (oldVersion > 0 && oldVersion < 48) {
          const upgradeTx = (event.target as IDBOpenDBRequest).transaction;
          const MP_STORES_TO_CLEAR = [
              'memory_nodes', 'memory_vectors', 'memory_links',
              'memory_batches', 'topic_boxes', 'anticipations', 'event_boxes',
          ];
          let cleared = 0;
          for (const name of MP_STORES_TO_CLEAR) {
              if (db.objectStoreNames.contains(name) && upgradeTx) {
                  try {
                      upgradeTx.objectStore(name).clear();
                      cleared++;
                  } catch (e) {
                      console.warn(`[DB v48 wipe] skip ${name}:`, e);
                  }
              }
          }
          // 同步清理 localStorage 里的高水位标记
          let hwmCleared = 0;
          try {
              const toRemove: string[] = [];
              const spaceId = DB_NAME === 'AetherOS_Data' ? DEFAULT_SPACE_ID : DB_NAME.slice('AetherOS_Data__'.length);
              const storage = rawSpaceStorage ? createSpaceStorage(rawSpaceStorage, spaceId) : localStorage;
              for (const key of storageKeys(storage)) {
                  if (key && key.startsWith('mp_lastMsgId_')) toRemove.push(key);
              }
              for (const key of toRemove) { storage.removeItem(key); hwmCleared++; }
          } catch { /* ignore */ }
          console.log(`🗑️ [DB v48] 一次性清空完成：${cleared} 个 store，${hwmCleared} 个高水位（oldVersion=${oldVersion}）`);
      }

      // v75：桌面组件的取数索引。在已有表上补建，老库升级时浏览器顺着已有记录建好；
      // 取不出合法键的记录（没有 pinnedUntil、旧课程没有 widgetDigest）只是不进索引，不会让升级失败。
      const ensureIndex = (storeName: string, indexName: string, keyPath: string | string[]) => {
          const store = upgradeTransaction.objectStore(storeName);
          if (!store.indexNames.contains(indexName)) store.createIndex(indexName, keyPath, { unique: false });
      };
      ensureIndex(STORE_TASKS, appointmentIndex, 'appointment.charId');
      ensureIndex(STORE_ANNIVERSARIES, 'charId', 'charId');
      ensureIndex(STORE_ANNIVERSARIES, appointmentIndex, 'appointment.charId');
      ensureIndex(STORE_COURSES, WIDGET_DIGEST_INDEX, 'widgetDigest');
      ensureIndex(STORE_GAMES, WIDGET_DIGEST_INDEX, 'widgetDigest');
      ensureIndex(STORE_GUIDEBOOK, 'charId_lastPlayedAt', ['charId', 'lastPlayedAt']);
      ensureIndex('memory_nodes', 'charId_pinnedUntil', ['charId', 'pinnedUntil']);

      // v81：调用记录改成一次调用一行。旧的整份记录（'log'）和按天汇总直接丢掉，不搬：搬要在升级事务里读整份记录，
      // 读挂了升级中止，库就打不开。先删再建索引，建索引要把表里每行读一遍，不能让它去读那条好几 MB 的旧记录。
      const callLog = upgradeTransaction.objectStore(STORE_API_CALL_LOG);
      if (!callLog.indexNames.contains(API_CALL_DIGEST_INDEX)) {
          callLog.delete('usage-daily');
          callLog.delete('log').onsuccess = () => callLog.createIndex(API_CALL_DIGEST_INDEX, 'usageDigest', { unique: false });
      }

      if (event.oldVersion > 0 && event.oldVersion < 82) clearLuckinLocations(messageStore);

      // ─── Pixel Home（像素家园）stores ───────────────
      if (!db.objectStoreNames.contains('pixel_home_assets')) {
          const phaStore = db.createObjectStore('pixel_home_assets', { keyPath: 'id' });
          phaStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('pixel_home_layouts')) {
          const phlStore = db.createObjectStore('pixel_home_layouts', { keyPath: ['charId', 'roomId'] });
          phlStore.createIndex('charId', 'charId', { unique: false });
      }
    };
  });

  dbPromise = promise;
  // Notify the app guard even when a background caller catches the rejection.
  void promise.then(() => { if (watchLoss) noteDatabaseOpened(DB_NAME); }, reportDatabaseFailure);
  return promise;
};

 return { open, close: async () => { if (dbPromise) { try { (await dbPromise).close(); } finally { dbPromise = null; } } } };
}
const spaceOpeners = new Map<string, ReturnType<typeof makeSpaceOpener>>();
export function openSpaceDB(id: string): Promise<IDBDatabase> {
 let opener = spaceOpeners.get(id);
 if (!opener) { opener = makeSpaceOpener(spaceDatabaseName('AetherOS_Data', id), id === SESSION_SPACE_ID); spaceOpeners.set(id, opener); }
 return opener.open();
}
export const openDB = () => { assertUserSpaceAvailable(SESSION_SPACE_ID); return openSpaceDB(SESSION_SPACE_ID); };

/**
 * 家园关系条读时迁移：早期格式是无序对 {aId,bId}（双方共用一个数值），
 * 现为有向 {fromId,toId}（你对ta ≠ ta对你）。旧边拆成两条对称有向边，数值/关系名照抄，
 * 之后各自的演绎会让两边自然分化。
 */
const normalizeWorldRelationships = (world: WorldProfile): WorldProfile => {
    const rels = world.relationships || [];
    if (!rels.some((r: any) => r.aId !== undefined)) return world;
    const out: WorldProfile['relationships'] = [];
    const has = (fromId: string, toId: string) => out.some(r => r.fromId === fromId && r.toId === toId);
    for (const r of rels as any[]) {
        if (r.aId !== undefined && r.bId !== undefined) {
            if (!has(r.aId, r.bId)) out.push({ fromId: r.aId, toId: r.bId, label: r.label, value: r.value ?? 50 });
            if (!has(r.bId, r.aId)) out.push({ fromId: r.bId, toId: r.aId, label: r.label, value: r.value ?? 50 });
        } else if (r.fromId !== undefined && r.toId !== undefined && !has(r.fromId, r.toId)) {
            out.push(r);
        }
    }
    return { ...world, relationships: out };
};

export const idbRequest = <T,>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

export const idbTransaction = (transaction: IDBTransaction): Promise<void> => new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted'));
});

interface ApiDiagnosticIndexRow {
    id: string;
    completedAt: number;
    bytes: number;
    retained: ApiDiagnostic['retained'];
}

async function transactApiDiagnostics<T>(action: (
    store: IDBObjectStore, rows: ApiDiagnosticIndexRow[],
    log: { entries: { id: string; timestamp: number; diagnosticDisabled?: boolean }[]; clearedAt?: number },
    resolveValue: (value: T) => void,
) => void): Promise<T> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_API_CALL_LOG, 'readwrite');
        const store = tx.objectStore(STORE_API_CALL_LOG);
        let result: T;
        const index = store.get('diagnostic:index');
        const logRequest = store.get('log');
        logRequest.onsuccess = () => {
            const log = logRequest.result ?? { id: 'log', entries: [] };
            const now = Date.now();
            const validIds = new Set(log.entries.filter((row: { timestamp: number }) => row.timestamp > now - API_CALL_LOG_MAX_AGE_MS)
                .map((row: { id: string }) => row.id));
            const rows: ApiDiagnosticIndexRow[] = [];
            for (const row of index.result?.rows ?? []) {
                if (row.completedAt > now - DIAGNOSTIC_MAX_AGE && validIds.has(row.id)) rows.push(row);
                else store.delete(`diagnostic:${row.id}`);
            }
            action(store, rows, log, value => { result = value; });
            if (rows.length) store.put({ id: 'diagnostic:index', rows });
            else store.delete('diagnostic:index');
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(tx.error || new Error('API diagnostic transaction aborted'));
    });
}


const seededSafetySpaces = new Set<string>();
function queueIdleSafetySeed(db: IDBDatabase, spaceId: string, characters: readonly CharacterProfile[]) {
    if (!characters.length || seededSafetySpaces.has(spaceId)) return;
    seededSafetySpaces.add(spaceId);
    // 空闲回调可能晚于删除或覆盖导入。只核对当前主键，缺基线时逐个读最新档案，旧连接关闭后不重开库。
    const run = async () => {
        try {
            const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
                const req = db.transaction(STORE_CHARACTERS, 'readonly').objectStore(STORE_CHARACTERS).getAllKeys();
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            await seedMissingCharacterSafetySnapshots(spaceId, keys, async key => {
                const row = await readSingleCharacterIsolated(db, key);
                return row.ok ? row.value : undefined;
            });
        } catch { /* 故障或已关闭的库不补基线 */ }
    };
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(run, { timeout: 5000 });
    } else {
        setTimeout(run, 1500);
    }
}

function writeHealedCharacterRow(db: IDBDatabase, character: CharacterProfile): Promise<void> {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_CHARACTERS, 'readwrite');
        tx.objectStore(STORE_CHARACTERS).put(character);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('角色档案自愈写回失败'));
    });
}

function readSingleCharacterIsolated(db: IDBDatabase, key: IDBValidKey): Promise<{ ok: true; value: CharacterProfile | undefined } | { ok: false; error: unknown }> {
    return new Promise(resolve => {
        try {
            const tx = db.transaction(STORE_CHARACTERS, 'readonly');
            const req = tx.objectStore(STORE_CHARACTERS).get(key);
            req.onsuccess = () => resolve({ ok: true, value: req.result });
            req.onerror = event => {
                event.preventDefault();
                resolve({ ok: false, error: req.error });
            };
            tx.onabort = () => resolve({ ok: false, error: tx.error || req.error });
        } catch (error) {
            resolve({ ok: false, error });
        }
    });
}

async function healAllCharactersOnReadFailure(db: IDBDatabase, spaceId: string, originalError: unknown): Promise<CharacterProfile[]> {
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
        const req = db.transaction(STORE_CHARACTERS, 'readonly').objectStore(STORE_CHARACTERS).getAllKeys();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error || originalError);
    });
    const characters: CharacterProfile[] = [];
    let healedCount = 0;
    for (const rawKey of keys) {
        const single = await readSingleCharacterIsolated(db, rawKey);
        if (single.ok) {
            if (single.value) characters.push(withoutRuntimeRecall(single.value));
            continue;
        }
        if (!isUnreadableRecordError(single.error)) throw single.error || originalError;
        const recovered = await recoverCharacterFromSafetySnapshot(spaceId, String(rawKey));
        if (!recovered) {
            trackEvent('自动恢复损坏角色档案', { 结果: '无快照' });
            throw single.error || originalError;
        }
        const cleaned = withoutRuntimeRecall(recovered);
        await writeHealedCharacterRow(db, cleaned);
        characters.push(cleaned);
        healedCount++;
    }
    if (healedCount > 0) trackEvent('自动恢复损坏角色档案', { 结果: '成功' });
    return characters;
}

// 只有用药和饮水记录会影响提醒，别的条目不必惊动那条链路。
const isReminderRecord = (record: LifeRecord): boolean => record.module === 'med' || record.module === 'water';

/** 带补丁的媒体包仍要读的媒体字段：backupMediaAssets.ts 的 MATERIAL_STORES 对应的字段、自定义 App 的图标和补丁。其余的只给旧版本应用用。 */
const PATCHED_MEDIA_FIELDS: ReadonlySet<string> = new Set(['assets', 'savedEmojis', 'emojiCategories', 'customThemes', 'savedJournalStickers', 'customCreatorParts', 'pixelHomeAssets', 'pixelHomeLayouts', 'customAppIcons', 'imagePatches']);

export const DB = {
  deleteDB: async (spaceId = SESSION_SPACE_ID): Promise<void> => {
      // 删库前先关掉单例连接, 否则这条还开着的连接会 block 掉 deleteDatabase。
      await spaceOpeners.get(spaceId)?.close();
      spaceOpeners.delete(spaceId);
      const pinReset = beginConversationPinsRestore();
      try {
          seededSafetySpaces.delete(spaceId);
          await clearEmojiOriginals(spaceId);
          await deleteSpaceSafetySnapshots(spaceId);
          await new Promise<void>((resolve, reject) => {
              const name = spaceDatabaseName('AetherOS_Data', spaceId);
              const req = indexedDB.deleteDatabase(name);
              req.onsuccess = () => { forgetDatabase(name); resolve(); };
              req.onerror = () => reject(req.error);
              req.onblocked = () => reject(new Error(IS_PACKAGED_APP ? '本机数据库正被占用，请重新打开 App 后重试重置' : '请关闭其他 SullyOS 标签页后重试重置'));
          });
          if (rawSpaceStorage) createSpaceStorage(rawSpaceStorage, spaceId).removeItem(CONVERSATION_PINS_KEY);
      } finally {
          pinReset.finish();
      }
  },

  getCharacter: async (id: string): Promise<CharacterProfile | undefined> => {
    const db = await openDB();
    try {
      return await new Promise<CharacterProfile | undefined>((resolve, reject) => {
        const request = db.transaction(STORE_CHARACTERS, 'readonly').objectStore(STORE_CHARACTERS).get(id);
        request.onsuccess = () => resolve(withoutRuntimeRecall(request.result));
        request.onerror = () => reject(request.error);
      });
    } catch (error) {
      if (!isUnreadableRecordError(error)) throw error;
      const recovered = await recoverCharacterFromSafetySnapshot(SESSION_SPACE_ID, id);
      if (!recovered) {
        trackEvent('自动恢复损坏角色档案', { 结果: '无快照' });
        throw error;
      }
      const cleaned = withoutRuntimeRecall(recovered);
      await writeHealedCharacterRow(db, cleaned);
      trackEvent('自动恢复损坏角色档案', { 结果: '成功' });
      return cleaned;
    }
  },

  getCharacterWorkbench: async (charId: string): Promise<Workbench | undefined> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE_CHARACTER_CARD_WORKBENCH, 'readonly').objectStore(STORE_CHARACTER_CARD_WORKBENCH).get(charId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  transactCharacterWorkbench: async (charId: string, revision: string | null, change: (
    workspace: Workbench, character: CharacterProfile,
  ) => { workspace: Workbench; character?: CharacterProfile }): Promise<{ workspace: Workbench; character?: CharacterProfile }> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CHARACTER_CARD_WORKBENCH, STORE_CHARACTERS], 'readwrite');
      const workspaces = tx.objectStore(STORE_CHARACTER_CARD_WORKBENCH);
      const characters = tx.objectStore(STORE_CHARACTERS);
      const workspaceRequest = workspaces.get(charId);
      const characterRequest = characters.get(charId);
      let result: { workspace: Workbench; character?: CharacterProfile }, failure: unknown;
      characterRequest.onsuccess = () => {
        try {
          const char = characterRequest.result as CharacterProfile | undefined;
          if (!char) throw Error('角色已删除，无法保存工作区');
          const current: Workbench = workspaceRequest.result ?? emptyWorkbench(charId);
          if (current.revision !== revision) throw Error('工作区已在其他页面或备份中更新，本页草稿未覆盖它');
          const next = change(current, char);
          result = { ...next, workspace: { ...next.workspace, charId, revision: crypto.randomUUID() } };
          workspaces.put(result.workspace);
          if (result.character) characters.put(result.character);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure ?? tx.error ?? Error('工作区保存失败'));
    });
  },

  getAllCharacters: async (): Promise<CharacterProfile[]> => {
    const db = await openDB();
    try {
      const characters = await new Promise<CharacterProfile[]>((resolve, reject) => {
        const transaction = db.transaction(STORE_CHARACTERS, 'readonly');
        const store = transaction.objectStore(STORE_CHARACTERS);
        const request = store.getAll();
        request.onsuccess = () => resolve((request.result || []).map(withoutRuntimeRecall));
        request.onerror = () => reject(request.error);
      });
      queueIdleSafetySeed(db, SESSION_SPACE_ID, characters);
      return characters;
    } catch (error) {
      if (!isUnreadableRecordError(error)) throw error;
      const healed = await healAllCharactersOnReadFailure(db, SESSION_SPACE_ID, error);
      queueIdleSafetySeed(db, SESSION_SPACE_ID, healed);
      return healed;
    }
  },

  saveCharacter: async (character: CharacterProfile, preserveCardFields: import('./characterCardWorkbenchModel').CardField[] = []): Promise<void> => {
    const db = await openDB();
    return persistCharacterWithHomeMessages(db, withoutRuntimeRecall(character), clearStaleMemoryMirror, preserveCardFields.length ? previous => {
      if (!previous) throw Error('角色已删除');
      const next = withoutRuntimeRecall(character);
      for (const field of preserveCardFields) next[field] = previous[field] || '';
      return next;
    } : undefined);
  },

  /** An asynchronous evaluation updates only emotion fields, never its stale home/history snapshot. */
  saveCharacterEmotion: async (charId: string, activeBuffs: CharacterProfile['activeBuffs'], buffInjection: string): Promise<void> => {
    const db = await openDB();
    let updated: CharacterProfile | undefined;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CHARACTERS, 'readwrite');
      const store = tx.objectStore(STORE_CHARACTERS), get = store.get(charId);
      get.onsuccess = () => {
        if (get.result) {
          updated = { ...get.result, activeBuffs, buffInjection };
          store.put(updated);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('情绪保存失败'));
    });
    if (updated) scheduleCharacterSafetySnapshot(SESSION_SPACE_ID, withoutRuntimeRecall(updated));
  },

  /**
   * Rewrites only activeMsg2Config.tasks, reading and writing in one transaction, so a push
   * landing mid-edit cannot overwrite memories or settings the user saved in between.
   * `next` runs inside the transaction and must be synchronous; returning null skips the write.
   * Like saveCharacterEmotion it skips the home-record bridge, which is fine since tasks are outside home3D.
   * Resolves true when a row was written.
   */
  patchCharacterActiveMsgTasks: async (
    charId: string,
    next: (existing: NonNullable<NonNullable<CharacterProfile['activeMsg2Config']>['tasks']>) => NonNullable<CharacterProfile['activeMsg2Config']>['tasks'] | null,
  ): Promise<boolean> => {
    const db = await openDB();
    let updated: CharacterProfile | undefined;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CHARACTERS, 'readwrite');
      const store = tx.objectStore(STORE_CHARACTERS), get = store.get(charId);
      get.onsuccess = () => {
        const current: CharacterProfile | undefined = get.result;
        if (!current) return;
        const tasks = next(current.activeMsg2Config?.tasks ?? []);
        if (!tasks) return;
        updated = withoutRuntimeRecall({
          ...current,
          activeMsg2Config: { ...(current.activeMsg2Config ?? { enabled: false }), tasks },
        });
        store.put(updated);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('任务清单保存失败'));
    });
    if (updated) scheduleCharacterSafetySnapshot(SESSION_SPACE_ID, updated);
    return !!updated;
  },

  /**
   * 后台长任务改角色的几个字段：在一个事务里重读库里最新那份交给 apply，只写它改出来的结果。
   * 任务开始时读的那份整份写回会盖掉期间落库的记忆、情绪和设置。apply 回 null = 不用写。
   */
  patchCharacter: async (charId: string, apply: (fresh: CharacterProfile) => CharacterProfile | null): Promise<CharacterProfile | null> => {
    const db = await openDB();
    let updated: CharacterProfile | null = null;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CHARACTERS, 'readwrite');
      const store = tx.objectStore(STORE_CHARACTERS), get = store.get(charId);
      get.onsuccess = () => {
        if (!get.result) return;
        updated = apply(get.result);
        if (updated) store.put(updated);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('角色保存失败'));
    });
    if (updated) scheduleCharacterSafetySnapshot(SESSION_SPACE_ID, withoutRuntimeRecall(updated));
    return updated;
  },

  ensureStoryTheaterTimestamps: async () => ensureStoryTimelineRepair(await openDB()),

  ensureHomeContextMessages: async (charId: string): Promise<void> => {
    const db = await openDB();
    const migrated = await new Promise<boolean>((resolve, reject) => {
      const request = db.transaction(STORE_CHARACTERS, 'readonly').objectStore(STORE_CHARACTERS).get(charId);
      request.onsuccess = () => resolve(!request.result || request.result.homeContextBridgeVersion === 3);
      request.onerror = () => reject(request.error);
    });
    if (!migrated) await persistCharacterWithHomeMessages(db, charId, clearStaleMemoryMirror);
  },


  deleteCharacter: async (id: string): Promise<void> => {
    const db = await openDB();
    const transaction = db.transaction([STORE_CHARACTERS, STORE_CHARACTER_LIFE, STORE_CHARACTER_CARD_WORKBENCH], 'readwrite');
    transaction.objectStore(STORE_CHARACTERS).delete(id);
    transaction.objectStore(STORE_CHARACTER_LIFE).delete(id);
    transaction.objectStore(STORE_CHARACTER_CARD_WORKBENCH).delete(id);
  },

  getCharacterLife: async (charId: string): Promise<LifeState | null> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE_CHARACTER_LIFE, 'readonly').objectStore(STORE_CHARACTER_LIFE).get(charId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  },

  saveCharacterLife: async (state: LifeState): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CHARACTER_LIFE, 'readwrite');
      tx.objectStore(STORE_CHARACTER_LIFE).put(state);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('角色生活状态保存中止'));
    });
  },

  // ---- 角色分组（神经链接"文件夹"，与群聊 groups 无关）----

  getCharacterGroups: async (): Promise<CharacterGroup[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      if (!db.objectStoreNames.contains(STORE_CHAR_GROUPS)) {
        resolve([]);
        return;
      }
      const transaction = db.transaction(STORE_CHAR_GROUPS, 'readonly');
      const request = transaction.objectStore(STORE_CHAR_GROUPS).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  saveCharacterGroup: async (group: CharacterGroup): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_CHAR_GROUPS, 'readwrite');
      transaction.objectStore(STORE_CHAR_GROUPS).put(group);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('saveCharacterGroup aborted'));
    });
  },

  // 只删分组定义。组内角色的 groupId 回落由 OSContext.deleteCharacterGroup 负责
  // （角色 state 在 context 里，这里改了 DB 不改 state 会出现"删组后角色还挂在幽灵组里"）。
  deleteCharacterGroup: async (id: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_CHAR_GROUPS, 'readwrite');
      transaction.objectStore(STORE_CHAR_GROUPS).delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  },

  /**
   * 获取角色的私聊消息。
   * @param includeProcessed 是否包含已被记忆宫殿处理的消息（默认 false，即自动过滤）。
   *                         记忆归档、批量总结等需要完整历史的场景应传 true。
   */
  getMessagesByCharId: async (charId: string, includeProcessed: boolean = false, sealHomeActions: boolean = false): Promise<Message[]> => {
    const db = await openDB();
    await ensureStoryTimelineRepair(db);
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, sealHomeActions ? 'readwrite' : 'readonly');
      const store = transaction.objectStore(STORE_MESSAGES);
      const index = store.index('charId');
      const request = index.getAll(IDBKeyRange.only(charId));
      let snapshot: Message[] = [];
      request.onsuccess = () => {
          let results = (request.result || []).filter((m: Message) => !m.groupId);
          // A one-shot archive includes the tail. Freeze its home action segments
          // in the same transaction as the snapshot, before any LLM/network wait.
          if (sealHomeActions) for (const message of results) {
              if (message.metadata?.source === 'home' && message.metadata?.homeContextKind === 'actions' && !message.metadata.homeContextSealed) {
                  message.metadata = { ...message.metadata, homeContextSealed: true };
                  store.put(message);
              }
          }
          // 记忆宫殿：过滤已处理的消息（高水位标记之前的），用向量记忆替代
          if (!includeProcessed) {
              try {
                  const hwm = parseInt(localStorage.getItem(`mp_lastMsgId_${charId}`) || '0', 10);
                  if (hwm > 0) {
                      results = results.filter((m: Message) => m.id > hwm);
                  }
              } catch {}
          }
          snapshot = results;
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve(snapshot);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('聊天历史快照未能完成'));
    });
  },

  /** Strictly read-only private-chat snapshot for disposable generators. No timeline repair or sealing. */
  peekMessagesByCharId: async (charId: string): Promise<Message[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const request = transaction.objectStore(STORE_MESSAGES).index('charId').getAll(IDBKeyRange.only(charId));
      request.onsuccess = () => resolve((request.result as Message[]).filter(message => !message.groupId));
      request.onerror = () => reject(request.error);
    });
  },

  /** Recheck every source inside the same transaction before replacing the anchor and deleting fragments. */
  applyHtmlFormatRepair: async (plan: HtmlRepairPlan): Promise<Message> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readwrite');
      const store = transaction.objectStore(STORE_MESSAGES);
      const current: Message[] = [];
      let updated: Message | undefined;
      const fail = () => { try { transaction.abort(); } catch {} };
      const readNext = (index: number) => {
        if (index >= plan.sources.length) {
          const anchor = current[0];
          const pure = plan.segments.length === 1 && plan.segments[0].kind === 'html';
          const card = pure ? plan.segments[0] : undefined;
          updated = {
            ...anchor,
            type: 'html_card',
            content: plan.content,
            metadata: {
              ...anchor.metadata,
              ...(card?.kind === 'html' ? { htmlSource: card.html, htmlTextPreview: card.textPreview } : {}),
              ...(pure ? {} : { htmlRepairSegments: plan.segments }),
              htmlFormatRepair: {
                version: 1, repairedAt: Date.now(),
                sourceMessageIds: current.map(m => m.id),
                originalContents: current.map(m => ({ id: m.id, content: m.content, timestamp: m.timestamp })),
              },
            },
          };
          store.put(updated);
          for (const fragment of current.slice(1)) store.delete(fragment.id);
          return;
        }
        const expected = plan.sources[index];
        const request = store.get(expected.id);
        request.onsuccess = () => {
          const actual = request.result as Message | undefined;
          if (!actual || actual.content !== expected.content || actual.type !== 'text' ||
              actual.charId !== expected.charId || actual.role !== expected.role || actual.groupId ||
              actual.metadata?.withdrawal || actual.metadata?.htmlRepairSegments) { fail(); return; }
          current.push(actual);
          readNext(index + 1);
        };
      };
      readNext(0);
      transaction.oncomplete = () => updated ? resolve(updated) : reject(new Error('HTML repair was not applied'));
      transaction.onerror = () => reject(transaction.error || new Error('HTML repair failed'));
      transaction.onabort = () => reject(transaction.error || new Error('HTML repair aborted'));
    });
  },

  /** 补收去重覆盖完整私聊历史（含已归档部分），只收集本次需要核对的消息 ID。 */
  findPersistedActiveMessageIds: async (charId: string, messageIds: string[]): Promise<Set<string>> => {
    const remaining = new Set(messageIds.filter(Boolean));
    const found = new Set<string>();
    if (remaining.size === 0) return found;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_MESSAGES, STORE_ASSETS], 'readonly');
      for (const id of remaining) {
        const receipt = transaction.objectStore(STORE_ASSETS).getKey(calibratedDeliveryKey(charId, id));
        receipt.onsuccess = () => { if (receipt.result !== undefined) { remaining.delete(id); found.add(id); } };
      }
      const request = transaction.objectStore(STORE_MESSAGES).index('charId')
        .openCursor(IDBKeyRange.only(charId), 'prev');
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const message = cursor.value as Message;
        const id = message.metadata?.activeMsg2?.messageId;
        if (!message.groupId && remaining.delete(id)) found.add(id);
        if (remaining.size > 0) cursor.continue();
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve(found);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('补收历史核对未能完成'));
    });
  },

  /**
   * 某个角色的聊天条数。走 charId 索引的 count()，**一条消息都不会被读出来**，
   * IndexedDB 只回一个数字。使用统计的规模档位用它，别拿 getMessagesByCharId
   * 去 length ——那会把整段聊天记录读进内存。
   */
  countMessagesByCharId: async (charId: string): Promise<number> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const request = transaction.objectStore(STORE_MESSAGES).index('charId').count(IDBKeyRange.only(charId));
      request.onsuccess = () => resolve(request.result || 0);
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * 消息表某个索引下有多少条，同样只走 count()，不读行。
   * 不给 key 数的是索引里的全部：没有该字段的消息不进索引，所以 groupId 索引的总数就是群消息数。
   */
  countMessagesByIndex: async (indexName: string, key?: IDBValidKey): Promise<number> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const index = transaction.objectStore(STORE_MESSAGES).index(indexName);
      const request = key === undefined ? index.count() : index.count(IDBKeyRange.only(key));
      request.onsuccess = () => resolve(request.result || 0);
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * 消息表按主键每 size 个编号一段，给出每段现有行数和最大编号，只走主键、不读行。
   * 使用统计（utils/usageStats.ts）拿它判断哪一段变过。游标落进一段后直接跳到下一段开头，
   * 编号中间的大片空洞不会逐段空转。表不存在时按空处理。
   */
  getMessageSegmentFingerprints: async (size: number): Promise<{ segment: number; count: number; maxId: number }[]> => {
    const db = await openDB();
    if (!db.objectStoreNames.contains(STORE_MESSAGES)) return [];
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const store = transaction.objectStore(STORE_MESSAGES);
      const segments: { segment: number; count: number; maxId: number }[] = [];
      const cursorRequest = store.openKeyCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        // 数字键排在字符串键前面，遇到非数字键就到头了
        if (!cursor || typeof cursor.key !== 'number') return;
        const segment = Math.floor(cursor.key / size);
        const range = IDBKeyRange.bound(segment * size, (segment + 1) * size, false, true);
        const entry = { segment, count: 0, maxId: cursor.key };
        segments.push(entry);
        const countRequest = store.count(range);
        countRequest.onsuccess = () => { entry.count = countRequest.result || 0; };
        const lastRequest = store.openKeyCursor(range, 'prev');
        lastRequest.onsuccess = () => { if (lastRequest.result) entry.maxId = lastRequest.result.key as number; };
        cursor.continue((segment + 1) * size);
      };
      transaction.oncomplete = () => resolve(segments);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('getMessageSegmentFingerprints aborted'));
    });
  },

  /**
   * 按主键读一页消息：编号大于 afterId、小于 beforeId，最多 limit 条，升序。
   * 不看记忆水位线，表里有的都读出来。表不存在时返回空页。
   */
  getMessagesInIdRange: async (afterId: number, beforeId: number, limit: number): Promise<Message[]> => {
    const db = await openDB();
    if (!db.objectStoreNames.contains(STORE_MESSAGES)) return [];
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const request = transaction.objectStore(STORE_MESSAGES).getAll(IDBKeyRange.bound(afterId, beforeId, true, true), limit);
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  /** 某个角色全部消息的编号，升序，不读行。要把整段历史过一遍时先拿编号，再用 getMessagesByIds 分批读。 */
  getMessageIdsByCharId: async (charId: string): Promise<number[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE_MESSAGES, 'readonly').objectStore(STORE_MESSAGES).index('charId').getAllKeys(IDBKeyRange.only(charId));
      request.onsuccess = () => resolve((request.result || []).filter((id): id is number => typeof id === 'number'));
      request.onerror = () => reject(request.error);
    });
  },

  /** 按编号读一批消息，已经删掉的跳过。 */
  getMessagesByIds: async (ids: number[]): Promise<Message[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const store = transaction.objectStore(STORE_MESSAGES);
      const requests = ids.map(id => store.get(id));
      transaction.oncomplete = () => resolve(requests.flatMap(request => (request.result ? [request.result as Message] : [])));
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('getMessagesByIds aborted'));
    });
  },

  // Performance: Load only the most recent N messages for a character
  getRecentMessagesByCharId: async (charId: string, limit: number, includeProcessed: boolean = false, beforeId?: number): Promise<Message[]> => {
    const db = await openDB();
    await ensureStoryTimelineRepair(db);
    const hwm = includeProcessed ? 0 : (() => {
        try { return parseInt(localStorage.getItem(`mp_lastMsgId_${charId}`) || '0', 10) || 0; } catch { return 0; }
    })();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const store = transaction.objectStore(STORE_MESSAGES);
      const index = store.index('charId');
      const collected: Message[] = [];
      const cursorReq = index.openCursor(IDBKeyRange.only(charId), 'prev');
      cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor && beforeId !== undefined && Number(cursor.primaryKey) >= beforeId) {
              if (Number(cursor.primaryKey) > beforeId) cursor.continuePrimaryKey(charId, beforeId);
              else cursor.continue();
              return;
          }
          // Duplicate charId index keys are ordered by primary message ID. Once the reverse
          // cursor reaches the archive boundary, every remaining row is archived too. Do not
          // scan years of history just because the unarchived tail contains fewer than limit.
          if (cursor && collected.length < limit && (includeProcessed || Number(cursor.primaryKey) > hwm)) {
              const m = cursor.value as Message;
              if (!m.groupId && (includeProcessed || m.id > hwm)) collected.push(m);
              cursor.continue();
          } else {
              resolve(collected.reverse());
          }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  },

  /** 倒序游标找到该角色最后一条符合会话列表口径的私聊消息；不会加载完整历史。 */
  getLatestPrivateMessageByCharId: async (
    charId: string,
    accept?: (message: Message) => boolean,
  ): Promise<Message | undefined> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const cursorReq = transaction.objectStore(STORE_MESSAGES).index('charId').openCursor(IDBKeyRange.only(charId), 'prev');
      cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) { resolve(undefined); return; }
          const message = cursor.value as Message;
          if (!message.groupId && (!accept || accept(message))) { resolve(message); return; }
          cursor.continue();
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  },

  // DateApp 等按来源展示的轻量历史读取：用 charId 索引倒序扫，只收集目标 source 的最近 N 条。
  // 这样不会为了渲染见面阅读模式，把该角色全量聊天（含图片/base64消息）一次性 getAll 进内存。

  // DateApp 等按来源展示的轻量历史读取：走 [charId, metadata.source] 复合索引倒序扫，
  // 只反序列化目标 source 的消息，不会把该角色其余聊天（含图片/base64消息）逐条读进内存。
  getRecentMessagesByCharIdAndSource: async (charId: string, source: string, limit: number, beforeId?: number): Promise<Message[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const store = transaction.objectStore(STORE_MESSAGES);
      const index = store.index('charId_source');
      const indexKey = [charId, source];
      const collected: Message[] = [];
      const cursorReq = index.openCursor(IDBKeyRange.only(indexKey), 'prev');
      cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor && collected.length < limit) {
              // Index duplicates are ordered by message primary key. Seek straight to
              // the page boundary instead of deserializing every newer message again.
              if (beforeId !== undefined && Number(cursor.primaryKey) >= beforeId) {
                  if (Number(cursor.primaryKey) > beforeId) cursor.continuePrimaryKey(indexKey, beforeId);
                  else cursor.continue();
                  return;
              }
              const m = cursor.value as Message;
              if (!m.groupId) collected.push(m);
              cursor.continue();
          } else {
              resolve(collected.reverse());
          }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  },

  // 彼方动态专用：捞某角色全部 vr_card，不受"最近 N 条窗口"、记忆宫殿高水位
  // （mp_lastMsgId）、归档隐藏起点（char.hideBeforeMessageId）影响。
  // 这些机制只管「LLM 上下文能否看到」；彼方动态是用户自己的浏览界面，
  // 只要消息还在 IndexedDB 里就应当永远可见——哪怕它早被新聊天挤出聊天取数窗口、
  // 或被归档标记为「对 AI 隐藏」。（清空聊天会真删消息，删掉就没了——那是预期行为。）
  //
  // 性能：走 [charId, type] 复合索引直取 vr_card，成本只跟该角色 vr_card 条数相关，
  // 跟总消息量无关——上万条聊天的用户也不会把整段历史读进内存。
  getVRCardsByCharId: async (charId: string, limit?: number, accept: (message: Message) => boolean = () => true): Promise<Message[]> => {
    const db = await openDB();
    const indexed = db.transaction(STORE_MESSAGES, 'readonly').objectStore(STORE_MESSAGES).indexNames.contains('charId_type');
    return readLocalCursor<Message>(db, STORE_MESSAGES, {
      index: indexed ? 'charId_type' : 'charId',
      query: IDBKeyRange.only(indexed ? [charId, 'vr_card'] : charId),
      direction: limit === undefined && indexed ? 'next' : 'prev',
      limit: limit ?? (indexed ? undefined : 80),
      accept: m => !m.groupId && m.type === 'vr_card' && m.metadata?.vrCard && accept(m),
    });
  },

  getCompanionMessages: async (charId: string, sessionId?: string): Promise<Message[]> => {
    const db = await openDB();
    const indexed = db.transaction(STORE_MESSAGES).objectStore(STORE_MESSAGES).indexNames.contains('charId_deliveryId');
    return readLocalCursor<Message>(db, STORE_MESSAGES, {
      index: indexed ? 'charId_deliveryId' : 'charId',
      query: indexed ? IDBKeyRange.bound([charId, sessionId ? 'companion:' + sessionId + ':' : 'companion:'],
        [charId, sessionId ? 'companion:' + sessionId + ';' : 'companion;'], false, true) : IDBKeyRange.only(charId),
      accept: m => !m.groupId && m.metadata?.source === 'companion' && typeof m.metadata.companionSessionId === 'string'
        && (!sessionId || m.metadata.companionSessionId === sessionId),
      map: m => sessionId ? m : { ...m, content: m.content.slice(0, 64) },
    });
  },

  /** 某个角色的点单卡片，按时间先后。结账时用来找所选门店的坐标。 */
  getLuckinCards: async (charId: string): Promise<Message[]> =>
    readLocalCursor<Message>(await openDB(), STORE_MESSAGES, { index: 'charId_type', query: IDBKeyRange.only([charId, 'luckin_card']) }),

  /** Legacy market deduplication only needs IDs, never retain every card body. */
  getVRMarketEventIds: async (charId: string): Promise<string[]> => {
    const db = await openDB();
    const indexed = db.transaction(STORE_MESSAGES, 'readonly').objectStore(STORE_MESSAGES).indexNames.contains('charId_type');
    return readLocalCursor<string>(db, STORE_MESSAGES, {
      index: indexed ? 'charId_type' : 'charId',
      query: IDBKeyRange.only(indexed ? [charId, 'vr_card'] : charId),
      accept: m => !m.groupId && m.type === 'vr_card' && m.metadata?.vrCard && typeof m.metadata.marketEventId === 'string',
      map: m => m.metadata.marketEventId,
    });
  },

  // UI 的可见性判断只需要 ID；游标逐条丢弃正文，避免把图片和全量聊天留在内存。
  getPrivateMessageRefs: async (charId: string, limit: number, afterId = 0): Promise<Pick<Message, 'id' | 'groupId'>[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MESSAGES, 'readonly');
      const refs: Pick<Message, 'id' | 'groupId'>[] = [];
      const req = tx.objectStore(STORE_MESSAGES).index('charId').openCursor(IDBKeyRange.only(charId), 'prev');
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor || Number(cursor.primaryKey) <= afterId || refs.length >= limit) {
          resolve(refs.reverse());
          return;
        }
        const message = cursor.value as Message;
        if (!message.groupId) refs.push({ id: message.id });
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
      tx.onabort = () => reject(tx.error || new Error('消息读取中断'));
    });
  },

  // UI 读取不受记忆水位影响。先按展示范围筛选，再凑满 N 条，避免见面/通话占满窗口。
  // totalCount 仍是廉价的索引计数上限；游标已取尽时，调用方用实际展示条数替代它。
  // keepFromId 保留正在阅读的起点，追加新消息不会把窗口顶部旧气泡裁掉。
  getRecentMessagesWithCount: async (charId: string, limit: number, accept?: (message: Message) => boolean, keepFromId?: number): Promise<{ messages: Message[], totalCount: number }> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const store = transaction.objectStore(STORE_MESSAGES);
      const index = store.index('charId');
      const countReq = index.count(IDBKeyRange.only(charId));
      countReq.onsuccess = () => {
          const totalCount = countReq.result;
          // Use reverse cursor to only collect the last N messages
          const collected: Message[] = [];
          const cursorReq = index.openCursor(IDBKeyRange.only(charId), 'prev');
          cursorReq.onsuccess = () => {
              const cursor = cursorReq.result;
              if (cursor && (collected.length < limit || (keepFromId !== undefined && Number(cursor.primaryKey) >= keepFromId))) {
                  const m = cursor.value as Message;
                  if (!m.groupId && (!accept || accept(m))) collected.push(m);
                  cursor.continue();
              } else {
                  resolve({ messages: collected.reverse(), totalCount });
              }
          };
          cursorReq.onerror = () => reject(cursorReq.error);
      };
      countReq.onerror = () => reject(countReq.error);
    });
  },

  // Get all messages for a character from a given message ID onward (for hideBeforeMessageId)
  getMessagesFromId: async (charId: string, fromId: number): Promise<{ messages: Message[], totalCount: number }> => {
    const db = await openDB();
    await ensureStoryTimelineRepair(db);
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const store = transaction.objectStore(STORE_MESSAGES);
      const index = store.index('charId');
      const collected: Message[] = [];
      const cursorReq = index.openCursor(IDBKeyRange.only(charId), 'prev');
      cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor && Number(cursor.primaryKey) >= fromId) {
              const m = cursor.value as Message;
              if (!m.groupId && m.id >= fromId) {
                  collected.push(m);
              }
              cursor.continue();
          } else {
              resolve({ messages: collected.reverse(), totalCount: collected.length });
          }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  },

  savePhoneGeneration: async (charId: string, generation: PhoneGeneration, appName: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['characters', STORE_MESSAGES, STORE_ASSETS], 'readwrite');
      const characters = tx.objectStore('characters'), messages = tx.objectStore(STORE_MESSAGES);
      const read = characters.get(charId);
      let failure: unknown, committed: PhoneGeneration, firstId = Infinity;
      read.onsuccess = () => {
        try {
          const character = read.result as CharacterProfile | undefined;
          if (!character) throw new Error('角色已不存在，本次生成未保存');
          const existingIds = new Set(character.phoneState?.records?.map(record => record.id));
          committed = { ...generation, records: generation.records.filter(record => !existingIds.has(record.id)).map(record => ({ ...record })) };
          const persist = () => characters.put({ ...character, phoneState: mergePhoneGeneration(character.phoneState, committed) });
          if (character.phoneState?.sendToChat === false || !committed.records.length) { persist(); return; }
          let remaining = committed.records.length;
          for (const record of committed.records) {
            const card = buildPhoneEvidenceChatCard(record, appName);
            const add = messages.add({ charId, role: 'assistant', type: 'phone_card', content: card.content, metadata: card.metadata, timestamp: record.timestamp });
            add.onsuccess = () => {
              try {
                record.systemMessageId = add.result as number;
                firstId = Math.min(firstId, record.systemMessageId);
                clearStaleMemoryMirror(tx, charId, record.systemMessageId);
                if (--remaining === 0) persist();
              } catch (error) { failure = error; tx.abort(); }
            };
          }
        } catch (error) { failure = error; tx.abort(); }
      };
      tx.oncomplete = () => {
        try {
          const key = `mp_lastMsgId_${charId}`;
          if (Number(localStorage.getItem(key)) >= firstId) localStorage.removeItem(key);
        } catch { /* Durable data is already committed. */ }
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PHONE_GENERATION_COMMITTED, { detail: { charId, generation: committed } }));
        resolve();
      };
      tx.onerror = () => reject(failure || tx.error);
      tx.onabort = () => reject(failure || tx.error || new Error('手机记录未保存，请重试'));
    });
  },

  /**
   * 在一个事务里依次修改几个角色的手机内容，要么都写上，要么都不写。change 拿到库里最新的手机状态，返回 null 表示要改的对象已不在：
   * 第一步返回 null 时整次放弃、返回 false；后面的步骤返回 null 只跳过自己。角色已删除按返回 null 处理。
   */
  updatePhoneStates: async (steps: PhoneStateStep[]): Promise<boolean> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('characters', 'readwrite');
      const store = tx.objectStore('characters');
      let failure: unknown, applied = false;
      const next = (index: number) => {
        if (index >= steps.length) return;
        const read = store.get(steps[index].charId);
        read.onsuccess = () => {
          try {
            const character = read.result as CharacterProfile | undefined;
            const phoneState = character && steps[index].change(character.phoneState);
            if (phoneState) store.put({ ...character, phoneState });
            else if (index === 0) return;
            applied = true;
            next(index + 1);
          } catch (error) { failure = error; tx.abort(); }
        };
      };
      next(0);
      tx.oncomplete = () => resolve(applied);
      tx.onerror = tx.onabort = () => reject(failure || tx.error || new Error('手机内容未保存。请重试。'));
    });
  },

  /** 记录仍在但私聊卡片已删时可补发；查重、卡片、关联编号在一个事务中提交。 */
  syncPhoneEvidenceToChat: async (charId: string, recordId: string, appName: string): Promise<{ messageId: number; inserted: boolean }> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['characters', STORE_MESSAGES, STORE_ASSETS], 'readwrite');
      const characters = tx.objectStore('characters'), messages = tx.objectStore(STORE_MESSAGES);
      let result: { messageId: number; inserted: boolean }, failure: unknown;
      const fail = (error: unknown) => { failure = error; tx.abort(); };
      const read = characters.get(charId);
      read.onsuccess = () => {
        const character = read.result as CharacterProfile | undefined;
        const record = character?.phoneState?.records?.find(item => item.id === recordId);
        if (!character || !record) { fail(new Error('角色或该手机记录已不存在，无法同步')); return; }
        const deliveryId = phoneEvidenceDeliveryId(record.id);
        const isLinkedCard = (message?: Message) => message && message.charId === charId && !message.groupId
          && message.type === 'phone_card' && (!message.metadata?.deliveryId || message.metadata.deliveryId === deliveryId);
        const link = (messageId: number, inserted: boolean) => {
          try {
            result = { messageId, inserted };
            if (record.systemMessageId !== messageId) characters.put(applyPhoneEvidenceChatLink(character, { charId, recordId, messageId }));
            if (inserted) clearStaleMemoryMirror(tx, charId, messageId);
          } catch (error) { fail(error); }
        };
        const findOrCreate = () => {
          const indexed = messages.indexNames.contains('charId_deliveryId');
          const cursor = messages.index(indexed ? 'charId_deliveryId' : 'charId').openCursor(IDBKeyRange.only(indexed ? [charId, deliveryId] : charId));
          cursor.onsuccess = () => {
            const row = cursor.result;
            if (row) {
              if (row.value.metadata?.deliveryId === deliveryId && isLinkedCard(row.value)) { link(row.value.id, false); return; }
              row.continue(); return;
            }
            try {
              const card = buildPhoneEvidenceChatCard(record, appName);
              const add = messages.add({ charId, role: 'assistant', type: 'phone_card', ...card,
                // 补的是原记录，不把发生时间改成补发时刻。
                timestamp: Number.isFinite(record.timestamp) && record.timestamp > 0 ? record.timestamp : Date.now() });
              add.onsuccess = () => link(add.result as number, true);
            } catch (error) { fail(error); }
          };
        };
        if (record.systemMessageId) {
          const previous = messages.get(record.systemMessageId);
          previous.onsuccess = () => {
            if (isLinkedCard(previous.result)) link(previous.result.id, false);
            else findOrCreate();
          };
        } else findOrCreate();
      };
      tx.oncomplete = () => {
        if (result.inserted) {
          try {
            const key = `mp_lastMsgId_${charId}`;
            if (Number(localStorage.getItem(key)) >= result.messageId) localStorage.removeItem(key);
          } catch { /* Durable data is already committed. */ }
        }
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PHONE_EVIDENCE_SYNCED, { detail: { charId, recordId, messageId: result.messageId } }));
        resolve(result);
      };
      tx.onerror = () => reject(failure || tx.error);
      tx.onabort = () => reject(failure || tx.error || new Error('同步失败，请重试'));
    });
  },

  saveMessage: async (msg: Omit<Message, 'id' | 'timestamp'> & { timestamp?: number }): Promise<number> => {
    if (msg.type === 'emoji' && msg.metadata?.stickerVision?.eligible && !msg.metadata.stickerVision.description) {
      const { snapshotCachedEmoji } = await import('./visionAssetCache');
      msg = await snapshotCachedEmoji(msg);
    }
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_MESSAGES, STORE_ASSETS, STORE_GROUPS], 'readwrite');
        const store = transaction.objectStore(STORE_MESSAGES);
        const timestamp = typeof msg.timestamp === 'number' ? msg.timestamp : Date.now();
        const { timestamp: _ignored, ...payload } = msg;
        let request: IDBRequest<IDBValidKey>;
        const source = msg.metadata?.groupSource;
        const sourceId = msg.groupId || source?.id;
        const add = () => {
            request = store.add({ ...payload, timestamp });
            request.onsuccess = () => clearStaleMemoryMirror(transaction, msg.charId, request.result as number);
            request.onerror = () => reject(request.error);
        };
        if (sourceId) {
            const groupReq = transaction.objectStore(STORE_GROUPS).get(sourceId);
            groupReq.onsuccess = () => {
                const group = groupReq.result as GroupProfile | undefined;
                if (!group || (source && groupRevision(group) !== source.revision)
                    || (!msg.groupId && isIndependentGroup(group))) { transaction.abort(); return; }
                if (msg.groupId) payload.metadata = { ...payload.metadata, groupSource: {
                    id: group.id, revision: groupRevision(group), mode: group.conversationMode || 'normal',
                } };
                add();
            };
        } else add();
        // request 成功后事务仍可能回滚。主动消息通知和定时任务销账都必须等提交。
        // request 成功后事务仍可能回滚。主动消息通知和定时任务销账都必须等提交。
        transaction.oncomplete = () => {
            const newId = request.result as number;
            if (msg.metadata?.source === 'story_theater_memory' && msg.metadata.theaterTimestampVersion !== 1) invalidateStoryTimelineRepair(db);
            // 水位线自愈：新消息的自增 id 必然大于既有一切消息 id，也就必然大于水位线
            // （水位线本身是某条旧消息的 id）。出现 newId ≤ 水位线，说明水位与消息
            // ID 序列不一致（例如清库/恢复后的残留）。镜像已在同事务内清理，提交后
            // 再清本地值，避免新消息从 AI 上下文消失（请求只剩 system → 上游 400）。
            try {
                const staleKeys = [`mp_lastMsgId_${msg.charId}`];
                if (msg.groupId) staleKeys.push(`mp_lastMsgId_group_${msg.groupId}`);
                for (const key of staleKeys) {
                    const hwm = parseInt(localStorage.getItem(key) || '0', 10) || 0;
                    if (hwm >= newId) localStorage.removeItem(key);
                }
            } catch { /* localStorage 不可用时静默跳过 */ }
            resolve(newId);
        };

        transaction.onerror = () => reject(transaction.error || new Error('消息未能保存'));
        transaction.onabort = () => reject(transaction.error || new Error('消息未能保存'));
    });
  },

  /** Commit a single character's messages together, or leave the conversation unchanged. */
  saveMessagesAtomic: async (messages: Array<Omit<Message, 'id' | 'timestamp'> & { timestamp?: number }>): Promise<number[]> => {
    if (!messages.length) return [];
    const charId = messages[0].charId;
    if (!charId || messages.some(message => message.charId !== charId || 'id' in message)) {
      throw new Error('批量消息必须属于同一角色且不能复用旧 ID');
    }
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([STORE_MESSAGES, STORE_ASSETS], 'readwrite');
      const store = transaction.objectStore(STORE_MESSAGES);
      const ids: number[] = [];
      try {
        for (const message of messages) {
          const request = store.add({ ...message, timestamp: message.timestamp ?? Date.now() });
          request.onsuccess = () => {
            const id = request.result as number;
            ids.push(id);
            clearStaleMemoryMirror(transaction, charId, id);
          };
        }
      } catch (error) {
        transaction.abort();
        reject(error);
        return;
      }
      transaction.oncomplete = () => {
        try {
          const key = `mp_lastMsgId_${charId}`;
          if (parseInt(localStorage.getItem(key) || '0', 10) >= ids[0]) localStorage.removeItem(key);
        } catch { /* localStorage may be unavailable */ }
        resolve(ids);
      };
      transaction.onerror = () => reject(transaction.error || new Error('批量消息未能保存'));
      transaction.onabort = () => reject(transaction.error || new Error('批量消息已回滚'));
    });
  },

  saveCharacterRelationImpressions: async (id: string, expected: CharacterProfile['relationImpressions'],
    next: NonNullable<CharacterProfile['relationImpressions']>): Promise<void> => {
    const db = await openDB();
    await new Promise<CharacterProfile>((resolve, reject) => {
      const tx = db.transaction(STORE_CHARACTERS, 'readwrite');
      const store = tx.objectStore(STORE_CHARACTERS);
      const read = store.get(id);
      let updated: CharacterProfile;
      let failure: Error | undefined;
      read.onsuccess = () => {
        const current: CharacterProfile | undefined = read.result;
        if (!current) failure = Error('角色已删除，无法保存关系网');
        else if (JSON.stringify(current.relationImpressions) !== JSON.stringify(expected)) {
          failure = Error('这份关系网已在其他页面更新，请重新打开编辑后保存');
        } else {
          updated = { ...current, relationImpressions: next };
          store.put(updated);
          return;
        }
        tx.abort();
      };
      tx.oncomplete = () => resolve(updated);
      tx.onabort = () => reject(failure ?? tx.error ?? Error('关系网保存失败'));
    });
  },


  saveMessageOnce: async (deliveryId: string, msg: Omit<Message, 'id' | 'timestamp'> & { timestamp?: number }, checkAccess?: () => void, source?: { stores: string[]; check: (tx: IDBTransaction) => Promise<void> }): Promise<number> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_MESSAGES, STORE_ASSETS, ...(source?.stores ?? [])], 'readwrite');
      const store = tx.objectStore(STORE_MESSAGES);
      let savedId = 0;
      let inserted = false;
      const deliver = () => {
        checkAccess?.();
        const indexed = store.indexNames.contains('charId_deliveryId');
        const cursorRequest = store.index(indexed ? 'charId_deliveryId' : 'charId').openCursor(
          IDBKeyRange.only(indexed ? [msg.charId, deliveryId] : msg.charId), 'prev',
        );
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (cursor) {
            if (cursor.value.metadata?.deliveryId === deliveryId) { savedId = cursor.value.id; return; }
            cursor.continue(); return;
          }
          const request = store.add({ ...msg, timestamp: msg.timestamp ?? Date.now(), metadata: { ...msg.metadata, deliveryId } });
          request.onsuccess = () => {
            savedId = request.result as number;
            inserted = true;
            clearStaleMemoryMirror(tx, msg.charId, savedId);
          };
        };
      };
      if (source) {
        // Only read from this transaction, so source validation and delivery commit together.
        void source.check(tx).then(deliver).catch(error => {
          reject(error);
          try { tx.abort(); } catch { /* The failed request already aborted the transaction. */ }
        });
      } else { try { deliver(); } catch (error) { reject(error); tx.abort(); } }
      tx.oncomplete = () => {
        if (inserted) {
          try {
            for (const key of [`mp_lastMsgId_${msg.charId}`, ...(msg.groupId ? [`mp_lastMsgId_group_${msg.groupId}`] : [])]) {
              if (parseInt(localStorage.getItem(key) || '0', 10) >= savedId) localStorage.removeItem(key);
            }
          } catch { /* message was committed even if browser preferences are unavailable */ }
        }
        resolve(savedId);
      };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('消息未能保存'));
    });
  },

  updateMessage: async (id: number, content: string): Promise<void> => {
    const db = await openDB();
    const transaction = db.transaction([STORE_MESSAGES, STORE_ASSETS], 'readwrite');
    const store = transaction.objectStore(STORE_MESSAGES);
    
    // 同 saveAsset：等事务落盘再 resolve。put 发完就 resolve 的话，配额不足
    // （iOS Safari 常见）时改写静默丢失，界面上还是新内容、库里却是旧的。
    return new Promise((resolve, reject) => {
        const req = store.get(id);
        req.onsuccess = () => {
            const data = req.result as Message;
            if (data) {
                if (data.content !== content) deleteMessageVoice(transaction.objectStore(STORE_ASSETS), id);
                data.content = content;
                store.put(data);
            } else {
                reject(new Error('Message not found'));
            }
        };
        req.onerror = () => reject(req.error);
        transaction.oncomplete = () => resolve();
        // 不挂 onerror：事务里的子请求报错时 transaction.error 还是 null，等 onabort 拿到真正的原因再 reject。
        transaction.onabort = () => reject(transaction.error || new Error('updateMessage transaction aborted'));
    });
  },

  // 历史裸状态回填用：content 与 metadata 在同一消息事务内同时更新，不出现
  // 「正文已剥、metadata 没写上」的半状态。不碰 id / timestamp / 其它字段。
  updateMessageContentAndMetadata: async (
    id: number,
    content: string,
    metadataUpdater: (prev: any) => any,
  ): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readwrite');
      const store = transaction.objectStore(STORE_MESSAGES);
      const req = store.get(id);
      req.onsuccess = () => {
        const data = req.result as Message | undefined;
        if (!data) {
          reject(new Error('Message not found'));
          return;
        }
        data.content = content;
        (data as any).metadata = metadataUpdater((data as any).metadata);
        store.put(data);
      };
      req.onerror = () => reject(req.error);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('消息更新失败'));
      transaction.onabort = () => reject(transaction.error || new Error('消息更新已回滚'));
    });
  },

  getMessageById: async (id: number): Promise<Message | null> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const request = transaction.objectStore(STORE_MESSAGES).get(id);
      request.onsuccess = () => resolve((request.result as Message | undefined) || null);
      request.onerror = () => reject(request.error);
    });
  },

  findImageMessageByUrl: async (charId: string, url: string): Promise<Message | null> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_MESSAGES, 'readonly');
      const request = transaction.objectStore(STORE_MESSAGES).index('charId').openCursor(IDBKeyRange.only(charId));
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve(null);
          return;
        }
        const message = cursor.value as Message;
        if (!message.groupId && message.type === 'image' && message.content === url) {
          resolve(message);
          return;
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
  },

  updateMessageMetadata: async (id: number, updater: (prev: any, message: Message) => any): Promise<void> => {
    const db = await openDB();
    const transaction = db.transaction(STORE_MESSAGES, 'readwrite');
    const store = transaction.objectStore(STORE_MESSAGES);

    return new Promise((resolve, reject) => {
        const req = store.get(id);
        req.onsuccess = () => {
            const data = req.result as Message | undefined;
            if (data) {
                (data as any).metadata = updater((data as any).metadata, data);
                store.put(data);
            } else {
                reject(new Error('Message not found'));
            }
        };
        req.onerror = () => reject(req.error);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error || new Error('消息更新失败'));
        transaction.onabort = () => reject(transaction.error || new Error('消息更新已回滚'));
    });
  },

  deleteMessage: async (id: number): Promise<void> => {
    await DB.deleteMessages([id]);
  },

  deleteMessages: async (ids: number[]): Promise<void> => {
      if (!ids.length) return;
      const { preserveContentFavoritesBeforeMessageDeletion } = await import('./contentFavorites');
      await preserveContentFavoritesBeforeMessageDeletion({ ids });
      const db = await openDB();
      const storeNames = [STORE_MESSAGES, STORE_ASSETS];
      const hasAnnStore = db.objectStoreNames.contains(STORE_VR_ANNOTATIONS);
      const hasCharStore = db.objectStoreNames.contains(STORE_CHARACTERS);
      if (hasAnnStore) storeNames.push(STORE_VR_ANNOTATIONS);
      if (hasCharStore) storeNames.push(STORE_CHARACTERS);
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(storeNames, 'readwrite');
          const store = transaction.objectStore(STORE_MESSAGES);
          const assetStore = transaction.objectStore(STORE_ASSETS);
          const annStore = hasAnnStore ? transaction.objectStore(STORE_VR_ANNOTATIONS) : null;
          const charStore = hasCharStore ? transaction.objectStore(STORE_CHARACTERS) : null;
          const uniqueIds = Array.from(new Set(ids));
          const deletedMessages: Message[] = [];
          let effects: ReturnType<typeof applyLibraryCardDeletionsInTx> | null = null;
          let remaining = uniqueIds.length;

          for (const id of uniqueIds) {
              const req = store.get(id);
              req.onsuccess = () => {
                  const msg = req.result as Message | undefined;
                  if (msg) {
                      deletedMessages.push(msg);
                      deleteLinkedSecretNotes(store, msg);
                  }
                  deleteMessageVoice(assetStore, id);
                  store.delete(id);
                  if (--remaining === 0 && deletedMessages.length > 0) {
                      effects = applyLibraryCardDeletionsInTx(annStore, charStore, deletedMessages, { rewindBookmarks: true });
                  }
              };
          }

          transaction.oncomplete = () => {
              if (effects) {
                  for (const char of effects.changedCharacters) {
                      scheduleCharacterSafetySnapshot(SESSION_SPACE_ID, withoutRuntimeRecall(char));
                  }
                  announceLibraryDeletionEffects(effects);
              }
              announceSecretNotesChanged();
              resolve();
          };
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('deleteMessages aborted'));
      });
  },

  clearMessages: async (charId: string): Promise<void> => {
    const { preserveContentFavoritesBeforeMessageDeletion } = await import('./contentFavorites');
    await preserveContentFavoritesBeforeMessageDeletion({ charId });
    const db = await openDB();
    const hasAnnStore = db.objectStoreNames.contains(STORE_VR_ANNOTATIONS);
    const storeNames = hasAnnStore
        ? [STORE_MESSAGES, STORE_ASSETS, STORE_VR_ANNOTATIONS]
        : [STORE_MESSAGES, STORE_ASSETS];
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeNames, 'readwrite');
      const store = transaction.objectStore(STORE_MESSAGES);
      const assetStore = transaction.objectStore(STORE_ASSETS);
      const annStore = hasAnnStore ? transaction.objectStore(STORE_VR_ANNOTATIONS) : null;
      const index = store.index('charId');
      const request = index.openCursor(IDBKeyRange.only(charId));
      const deletedMessages: Message[] = [];
      let effects: ReturnType<typeof applyLibraryCardDeletionsInTx> | null = null;

      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) {
            const m = cursor.value as Message;
            if (!m.groupId) {
                deletedMessages.push(m);
                deleteMessageVoice(assetStore, m.id);
                store.delete(cursor.primaryKey);
            }
            cursor.continue();
        } else if (deletedMessages.length > 0) {
            effects = applyLibraryCardDeletionsInTx(annStore, null, deletedMessages, { rewindBookmarks: false });
        }
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => {
          if (effects) announceLibraryDeletionEffects(effects);
          announceSecretNotesChanged(charId);
          resolve();
      };
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('clearMessages aborted'));
    });
  },

  getGroups: async (): Promise<GroupProfile[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_GROUPS)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_GROUPS, 'readonly');
          const store = transaction.objectStore(STORE_GROUPS);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveGroup: async (group: GroupProfile): Promise<void> => {
      const db = await openDB();
      await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_GROUPS, 'readwrite');
          const store = tx.objectStore(STORE_GROUPS);
          const request = store.get(group.id);
          request.onsuccess = () => {
              const current = request.result as GroupProfile | undefined;
              if (current && (groupRevision(current) !== groupRevision(group)
                  || (current.conversationMode || 'normal') !== (group.conversationMode || 'normal'))) { tx.abort(); return; }
              store.put(group);
          };
          tx.oncomplete = () => resolve();
          tx.onerror = tx.onabort = () => reject(tx.error || new Error('群信息保存失败'));
      });
  },

  /** 模式与消息边界同事务提交，旧标签页的普通设置不能覆盖隔离边界。 */
  updateGroup: async (id: string, updates: Partial<GroupProfile> | ((latest: GroupProfile) => Partial<GroupProfile>)): Promise<GroupProfile> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction([STORE_GROUPS, STORE_MESSAGES], 'readwrite');
          const store = tx.objectStore(STORE_GROUPS);
          let next: GroupProfile;
          const req = store.get(id);
          req.onsuccess = () => {
              const current = req.result as GroupProfile | undefined;
              if (!current) { tx.abort(); return; }
              const resolved = typeof updates === 'function' ? updates(current) : updates;
              const { contextRevision: _revision, contextStartMessageId: _start, ...patch } = resolved;
              next = { ...current, ...patch };
              if ((next.conversationMode || 'normal') !== (current.conversationMode || 'normal')) {
                  const cursor = tx.objectStore(STORE_MESSAGES).index('groupId').openCursor(IDBKeyRange.only(id), 'prev');
                  cursor.onsuccess = () => {
                      next.contextRevision = crypto.randomUUID();
                      next.contextStartMessageId = cursor.result ? (cursor.result.value as Message).id : 0;
                      store.put(next);
                  };
              } else store.put(next);
          };
          tx.oncomplete = () => resolve(next);
          tx.onerror = tx.onabort = () => reject(tx.error || new Error('群已变更，未保存'));
      });
  },

  /** 本群归档与普通模式私聊投递一起提交，切换后的迟到结果全部作废。 */
  commitGroupTopicBoxes: async (expected: GroupProfile, boxes: NonNullable<GroupProfile['topicBoxes']>, through: number): Promise<GroupProfile> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction([STORE_GROUPS, STORE_MESSAGES], 'readwrite');
          const groups = tx.objectStore(STORE_GROUPS);
          let next: GroupProfile;
          const req = groups.get(expected.id);
          req.onsuccess = () => {
              const current = req.result as GroupProfile | undefined;
              if (!current || groupRevision(current) !== groupRevision(expected)
                  || (current.archivedThroughMessageId || 0) !== (expected.archivedThroughMessageId || 0)) { tx.abort(); return; }
              next = { ...current, topicBoxes: [...(current.topicBoxes || []), ...boxes], archivedThroughMessageId: through };
              groups.put(next);
              if (!isIndependentGroup(current)) {
                  for (const box of boxes) for (const charId of box.deliveredMemberIds || []) {
                      tx.objectStore(STORE_MESSAGES).add({ charId, role: 'system', type: 'group_topic_card',
                          timestamp: Date.now(), content: `[群聊话题盒：${current.name}｜${box.title}]\n${box.summary}`,
                          metadata: { groupTopicBox: { ...box, groupName: current.name } } });
                  }
              }
          };
          tx.oncomplete = () => resolve(next);
          tx.onerror = tx.onabort = () => reject(tx.error || new Error('群模式或归档进度已变更，请重新整理'));
      });
  },

  mutateGroupTopicBox: async (expected: GroupProfile, boxId: string, patch?: { title: string; summary: string }): Promise<GroupProfile> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction([STORE_GROUPS, STORE_MESSAGES], 'readwrite');
          const groups = tx.objectStore(STORE_GROUPS);
          const messages = tx.objectStore(STORE_MESSAGES);
          let next: GroupProfile;
          const req = groups.get(expected.id);
          req.onsuccess = () => {
              const current = req.result as GroupProfile | undefined;
              const box = current?.topicBoxes?.find(item => item.id === boxId);
              if (!current || !box || groupRevision(current) !== groupRevision(expected)
                  || (patch && (box.contextRevision || '') !== groupRevision(current))) { tx.abort(); return; }
              const edited = { ...box, ...patch, updatedAt: Date.now() };
              next = { ...current, topicBoxes: patch
                  ? current.topicBoxes!.map(item => item.id === boxId ? edited : item)
                  : current.topicBoxes!.filter(item => item.id !== boxId) };
              groups.put(next);
              if (box.conversationMode === 'independent') return;
              for (const charId of box.deliveredMemberIds || current.members) {
                  const cursor = messages.index('charId').openCursor(IDBKeyRange.only(charId));
                  cursor.onsuccess = () => {
                      const row = cursor.result;
                      if (!row) return;
                      const card = row.value as Message;
                      if (!card.groupId && card.type === 'group_topic_card' && card.metadata?.groupTopicBox?.id === boxId) {
                          if (!patch) row.delete();
                          else row.update({ ...card, content: '[群聊话题盒：' + current.name + '｜' + edited.title + ']\n' + edited.summary,
                              metadata: { ...card.metadata, groupTopicBox: { ...edited, groupName: current.name } } });
                      }
                      row.continue();
                  };
              }
          };
          tx.oncomplete = () => resolve(next);
          tx.onerror = tx.onabort = () => reject(tx.error || new Error('话题盒或群阶段已改变，请重新打开'));
      });
  },


  deleteGroup: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_GROUPS, 'readwrite');
      transaction.objectStore(STORE_GROUPS).delete(id);
      return transactionDone(transaction, 'deleteGroup');
  },

  getGroupMessages: async (groupId: string): Promise<Message[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_MESSAGES, 'readonly');
          const store = transaction.objectStore(STORE_MESSAGES);
          const index = store.index('groupId');
          const request = index.getAll(IDBKeyRange.only(groupId));
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  // 阅读历史时允许窗口随新消息增长；未传 keepFromId 的调用继续只取最近 limit 条。
  getRecentGroupMessagesWithCount: async (groupId: string, limit: number, keepFromId?: number): Promise<{ messages: Message[], totalCount: number }> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_MESSAGES, 'readonly');
          const store = transaction.objectStore(STORE_MESSAGES);
          const index = store.index('groupId');
          const countReq = index.count(IDBKeyRange.only(groupId));
          countReq.onsuccess = () => {
              const totalCount = countReq.result;
              const collected: Message[] = [];
              const cursorReq = index.openCursor(IDBKeyRange.only(groupId), 'prev');
              cursorReq.onsuccess = () => {
                  const cursor = cursorReq.result;
                  if (cursor && (collected.length < limit || (keepFromId !== undefined && Number(cursor.primaryKey) >= keepFromId))) {
                      collected.push(cursor.value as Message);
                      cursor.continue();
                  } else {
                      resolve({ messages: collected.reverse(), totalCount });
                  }
              };
              cursorReq.onerror = () => reject(cursorReq.error);
          };
          countReq.onerror = () => reject(countReq.error);
      });
  },

  /** 倒序游标读取群的最后一条消息；不会加载完整群史。 */
  getLatestGroupMessageByGroupId: async (
    groupId: string,
    accept?: (message: Message) => boolean,
  ): Promise<Message | undefined> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_MESSAGES, 'readonly');
          const cursorReq = transaction.objectStore(STORE_MESSAGES).index('groupId').openCursor(IDBKeyRange.only(groupId), 'prev');
          cursorReq.onsuccess = () => {
              const cursor = cursorReq.result;
              if (!cursor) { resolve(undefined); return; }
              const message = cursor.value as Message;
              if (!accept || accept(message)) { resolve(message); return; }
              cursor.continue();
          };
          cursorReq.onerror = () => reject(cursorReq.error);
      });
  },

  getLatestGroupMessageId: async (groupId: string): Promise<number> =>
      (await DB.getLatestGroupMessageByGroupId(groupId))?.id || 0,

  getSocialPosts: async (): Promise<SocialPost[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_SOCIAL_POSTS)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_SOCIAL_POSTS, 'readonly');
          const store = transaction.objectStore(STORE_SOCIAL_POSTS);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveSocialPost: async (post: SocialPost): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_SOCIAL_POSTS, 'readwrite');
      transaction.objectStore(STORE_SOCIAL_POSTS).put(post);
      return transactionDone(transaction, 'saveSocialPost');
  },

  /** 按库里最新的那份改一条帖子；帖子已被删除返回 undefined，不写回。 */
  updateSocialPost: async (id: string, update: (post: SocialPost) => SocialPost): Promise<SocialPost | undefined> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_SOCIAL_POSTS, 'readwrite');
      const store = transaction.objectStore(STORE_SOCIAL_POSTS);
      let next: SocialPost | undefined;
      const request = store.get(id);
      request.onsuccess = () => {
          if (!request.result) return;
          next = update(request.result as SocialPost);
          store.put(next);
      };
      await transactionDone(transaction, 'updateSocialPost');
      return next;
  },

  deleteSocialPost: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_SOCIAL_POSTS, 'readwrite');
      transaction.objectStore(STORE_SOCIAL_POSTS).delete(id);
      return transactionDone(transaction, 'deleteSocialPost');
  },

  /** 一个事务删一批帖子（Spark 帖子保留清理用），评论在帖子行里，跟着一起删。 */
  deleteSocialPosts: async (ids: string[]): Promise<void> => {
      if (ids.length === 0) return;
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_SOCIAL_POSTS, 'readwrite');
          const store = transaction.objectStore(STORE_SOCIAL_POSTS);
          for (const id of ids) store.delete(id);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('deleteSocialPosts aborted'));
      });
  },

  clearSocialPosts: async (): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_SOCIAL_POSTS, 'readwrite');
      transaction.objectStore(STORE_SOCIAL_POSTS).clear();
      return transactionDone(transaction, 'clearSocialPosts');
  },

  getEmojis: async (): Promise<Emoji[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_EMOJIS, 'readonly');
      const store = transaction.objectStore(STORE_EMOJIS);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  saveEmoji: async (name: string, url: string, categoryId?: string, options?: { preserveVisualFrom?: string; refreshRemote?: boolean }): Promise<void> => {
    const db = await openDB(); let copiedVision: Emoji['vision']; let failure: unknown;
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_EMOJIS, 'readwrite'), store = transaction.objectStore(STORE_EMOJIS), read = store.get(name);
      read.onsuccess = () => {
        const previous = read.result as Emoji | undefined;
        if (options?.preserveVisualFrom && previous?.url !== options.preserveVisualFrom) { failure = Error('素材已变化，旧优化结果未保存'); transaction.abort(); return; }
        const keep = previous && (previous.url === url || !!options?.preserveVisualFrom && previous.url === options.preserveVisualFrom);
        const row: Emoji = { ...(keep ? previous : {}), name, url, categoryId };
        if (options?.refreshRemote && /^https?:/.test(url)) { delete row.vision; delete row.visionError; }
        copiedVision = options?.preserveVisualFrom && options.preserveVisualFrom !== url ? row.vision : undefined;
        try { store.put(row); } catch (error) { failure = error; transaction.abort(); }
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(failure || transaction.error || Error('saveEmoji transaction aborted'));
    });
    if (copiedVision?.description && (url.startsWith('blobref:') || url.startsWith('data:image/'))) {
      const { seedKnownLocalVision } = await import('./visionAssetCache');
      await seedKnownLocalVision(url, 'meme-v1', copiedVision.description, copiedVision);
    }
  },

  touchEmoji: async (name: string, lastUsedAt = Date.now()): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_EMOJIS, 'readwrite');
      const store = transaction.objectStore(STORE_EMOJIS);
      const request = store.get(name);
      request.onsuccess = () => {
        const emoji = request.result as Emoji | undefined;
        if (emoji) store.put({ ...emoji, lastUsedAt });
      };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  },

  deleteEmoji: async (name: string): Promise<void> => {
    const db = await openDB();
    const transaction = db.transaction(STORE_EMOJIS, 'readwrite');
    transaction.objectStore(STORE_EMOJIS).delete(name);
    return transactionDone(transaction, 'deleteEmoji');
  },

  // A scan may be older than a re-import or a move in another tab.
  deleteScannedEmojis: async (items: Emoji[]): Promise<number> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_EMOJIS, 'readwrite');
          const store = tx.objectStore(STORE_EMOJIS);
          let removed = 0;
          for (const item of items) {
              const request = store.get(item.name);
              request.onsuccess = () => {
                  const current: Emoji | undefined = request.result;
                  if (current && current.url === item.url && current.categoryId === item.categoryId) {
                      store.delete(item.name);
                      removed++;
                  }
              };
          }
          tx.oncomplete = () => resolve(removed);
          tx.onabort = () => reject(tx.error || new Error('清除失败，请重试'));
      });
  },

  // 表情包重命名: name 是主键, 改名 = 删旧键 + 写新键 (保留 url / categoryId)。
  // 新名为空、与旧名相同、或已被占用都会抛错, 让调用方提示用户。
  renameEmoji: async (oldName: string, newName: string, expectedUrl?: string): Promise<void> => {
    const trimmed = newName.trim();
    if (!trimmed) throw new Error('表情包名称不能为空');
    if (trimmed === oldName) return;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_EMOJIS, 'readwrite');
      const store = tx.objectStore(STORE_EMOJIS);
      const getReq = store.get(oldName);
      getReq.onsuccess = () => {
        const record = getReq.result as Emoji | undefined;
        if (!record || (expectedUrl !== undefined && record.url !== expectedUrl)) { reject(new Error('原表情已变更，请重新选择')); return; }
        const dupReq = store.get(trimmed);
        dupReq.onsuccess = () => {
          if (dupReq.result) { reject(new Error('已存在同名表情包')); return; }
          store.delete(oldName);
          store.put({ ...record, name: trimmed });
        };
        dupReq.onerror = () => reject(dupReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  },

  getEmojiCategories: async (): Promise<EmojiCategory[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          if (!db.objectStoreNames.contains(STORE_EMOJI_CATEGORIES)) {
              resolve([]);
              return;
          }
          const transaction = db.transaction([STORE_EMOJI_CATEGORIES, STORE_CHARACTERS], 'readonly');
          const store = transaction.objectStore(STORE_EMOJI_CATEGORIES);
          const request = store.getAll();
          request.onsuccess = () => {
              // Show the current default even for already-received packs. Keep
              // this read-only, so a concurrent manual rename cannot be lost.
              request.result.forEach((group: EmojiCategory, i) => {
                  const id = legacyStickerGroupOwner(group);
                  if (!id) return;
                  const owner = transaction.objectStore(STORE_CHARACTERS).get(id);
                  owner.onsuccess = () => {
                      if (owner.result) request.result[i] = stickerGroupFor(owner.result, group);
                  };
              });
          };
          transaction.oncomplete = () => resolve(request.result);
          transaction.onabort = () => reject(transaction.error);
      });
  },

  saveEmojiCategory: async (category: EmojiCategory): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_EMOJI_CATEGORIES, 'readwrite');
      transaction.objectStore(STORE_EMOJI_CATEGORIES).put(category);
      await new Promise<void>((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onabort = () => reject(transaction.error);
      });
  },

  deleteEmojiCategory: async (id: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction([STORE_EMOJI_CATEGORIES, STORE_EMOJIS], 'readwrite');
      tx.objectStore(STORE_EMOJI_CATEGORIES).delete(id);
      const emojiStore = tx.objectStore(STORE_EMOJIS);
      const request = emojiStore.getAll();
      request.onsuccess = () => {
          const allEmojis = request.result as Emoji[];
          allEmojis.forEach(e => {
              if (e.categoryId === id) {
                  emojiStore.delete(e.name);
              }
          });
      };
      return new Promise((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
      });
  },

  // 「幽灵表情包」清理：删角色不会级联清理表情分类，导致只对已删角色可见的
  // 专属分类在单聊面板里被过滤掉（看不到也删不掉），却仍会出现在群聊表情面板
  // 和 AI 提示词里。按「现存角色 id 白名单」做三件事：
  //   1. 分类绑定里指向已删角色的 id → 剔除（部分失效只修绑定，不动表情）
  //   2. 剔除后一个角色都不剩的非系统分类 → 整个删除，连同分类下所有表情
  //   3. categoryId 指向已不存在分类的表情 → 删除（无主表情）
  // dryRun=true 只扫描统计、不落库，供 UI 做「先扫描再确认」。
  cleanupEmojiResidue: async (
      validCharacterIds: string[],
      options: { dryRun?: boolean } = {}
  ): Promise<{
      removedCategories: { id: string; name: string }[];
      fixedCategories: { id: string; name: string }[];
      removedEmojiCount: number;
  }> => {
      const validIds = new Set(validCharacterIds);
      const [categories, emojis] = await Promise.all([DB.getEmojiCategories(), DB.getEmojis()]);

      const removedCategories: { id: string; name: string }[] = [];
      const fixedCategories: EmojiCategory[] = [];
      for (const cat of categories) {
          if (!cat.allowedCharacterIds || cat.allowedCharacterIds.length === 0) continue; // 全员可见，不动
          const alive = cat.allowedCharacterIds.filter(cid => validIds.has(cid));
          if (alive.length === cat.allowedCharacterIds.length) continue; // 绑定全部有效
          if (alive.length === 0 && !cat.isSystem) {
              removedCategories.push({ id: cat.id, name: cat.name });
          } else {
              // 系统分类绑定全失效时也走这里：清空绑定回落「全员可见」，绝不删系统分类
              fixedCategories.push({ ...cat, allowedCharacterIds: alive });
          }
      }

      const removedCatIds = new Set(removedCategories.map(c => c.id));
      const remainingCatIds = new Set(categories.map(c => c.id).filter(id => !removedCatIds.has(id)));
      const emojisToDelete = emojis.filter(e => e.categoryId && !remainingCatIds.has(e.categoryId));

      if (!options.dryRun && (removedCategories.length || fixedCategories.length || emojisToDelete.length)) {
          const db = await openDB();
          const tx = db.transaction([STORE_EMOJI_CATEGORIES, STORE_EMOJIS], 'readwrite');
          const catStore = tx.objectStore(STORE_EMOJI_CATEGORIES);
          const emojiStore = tx.objectStore(STORE_EMOJIS);
          removedCategories.forEach(c => catStore.delete(c.id));
          fixedCategories.forEach(c => catStore.put(c));
          emojisToDelete.forEach(e => emojiStore.delete(e.name));
          await new Promise<void>((resolve, reject) => {
              tx.oncomplete = () => resolve();
              tx.onerror = () => reject(tx.error);
              tx.onabort = () => reject(tx.error);
          });
      }

      return {
          removedCategories,
          fixedCategories: fixedCategories.map(c => ({ id: c.id, name: c.name })),
          removedEmojiCount: emojisToDelete.length,
      };
  },

  initializeEmojiData: async (): Promise<void> => {
      const cats = await DB.getEmojiCategories();
      // 巧妙利用 UI 强制保留 default 分类的特性：
      // 只要初始化过一次，cats.length 至少为 1（必然包含 default）。
      // 只有全量清空的首次安装，cats.length 才为 0。这样无需 localStorage 即可避免内置分类无限复活。
      if (cats.length === 0) {
          await DB.saveEmojiCategory({ id: 'default', name: '默认', isSystem: true });
          // 去掉 isSystem 标记，允许用户在 UI 里直接删除此分类
          await DB.saveEmojiCategory({ id: SULLY_CATEGORY_ID, name: 'Sully 专属', isSystem: false, allowedCharacterIds: [BUILTIN_SULLY_ID] });
          const db = await openDB();
          const tx = db.transaction(STORE_EMOJIS, 'readwrite');
          const store = tx.objectStore(STORE_EMOJIS);
          SULLY_PRESET_EMOJIS.forEach(emoji => store.put({...emoji,builtIn:true}));
          await new Promise(resolve => { tx.oncomplete = resolve; });
          return;
      }
      // 老用户的「Sully 专属」建时没绑角色，所有角色都看得到。只补绑从没改过可见范围的那份：
      // 表情管理改过范围都会写下 personalOnly，凭它认出用户自己的选择，不覆盖。
      // Sully 已被删掉的不绑，免得分类凭空消失；以后删 Sully 时由 cleanupEmojiResidue 连分类一起清。
      const sullyCategory = cats.find(c => c.id === SULLY_CATEGORY_ID);
      if (!sullyCategory || sullyCategory.allowedCharacterIds !== undefined || sullyCategory.personalOnly !== undefined) return;
      const sully = await DB.getCharacter(BUILTIN_SULLY_ID).catch(() => undefined);
      if (sully) await DB.saveEmojiCategory({ ...sullyCategory, allowedCharacterIds: [BUILTIN_SULLY_ID] });
  },

  getThemes: async (): Promise<ChatTheme[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_THEMES, 'readonly');
      const store = transaction.objectStore(STORE_THEMES);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  saveTheme: async (theme: ChatTheme): Promise<void> => {
    const db = await openDB();
    // 同 saveAsset：等事务落盘，配额不足时把错误抛给调用方，别让主题「保存成功」是假的。
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_THEMES, 'readwrite');
      transaction.objectStore(STORE_THEMES).put(theme);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('saveTheme transaction aborted'));
    });
  },

  deleteTheme: async (id: string): Promise<void> => {
    const db = await openDB();
    const transaction = db.transaction(STORE_THEMES, 'readwrite');
    transaction.objectStore(STORE_THEMES).delete(id);
    return transactionDone(transaction, 'deleteTheme');
  },

  getAllAssets: async (): Promise<{id: string, data: string}[]> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_ASSETS, 'readonly');
      const store = transaction.objectStore(STORE_ASSETS);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * 启动时装载桌面外观用到的那几类资源：壁纸、锁屏壁纸、自定义字体、图标、小组件、外观预设、桌面装饰。
   * assets 表里还存着语音、语音合成缓存、歌曲缓存等大块数据，开机用不到，所以按键名和键前缀取，不整表读。
   * 返回顺序与整表读取一致（按键排序）。启动逻辑要读新的键时，在下面两份清单里登记。
   */
  getStartupAssets: async (): Promise<{id: string, data: string}[]> => {
    const exactKeys = ['wallpaper', 'lock_wallpaper', 'launcherWidgetImage', 'custom_font_data'];
    const prefixes = ['icon_', 'widget_', 'appearance_preset_', 'deco_'];
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_ASSETS, 'readonly');
      const store = transaction.objectStore(STORE_ASSETS);
      const rows: {id: string, data: string}[] = [];
      for (const key of exactKeys) {
        const request = store.get(key);
        request.onsuccess = () => { if (request.result) rows.push(request.result); };
      }
      for (const prefix of prefixes) {
        // 上界取「前缀末位字符加一」，正好圈住所有以该前缀开头的键，一个不多一个不少。
        const upper = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
        const request = store.getAll(IDBKeyRange.bound(prefix, upper, false, true));
        request.onsuccess = () => { for (const row of request.result) rows.push(row); };
      }
      transaction.oncomplete = () => resolve(rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('读取启动资源失败'));
    });
  },

  getAsset: async (id: string): Promise<string | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_ASSETS, 'readonly');
          const store = transaction.objectStore(STORE_ASSETS);
          const request = store.get(id);
          request.onsuccess = () => resolve(request.result?.data || null);
          request.onerror = () => reject(request.error);
      });
  },

  saveAsset: async (id: string, data: string): Promise<void> => {
    const db = await openDB();
    // 等事务真正落盘并把失败抛出去：旧实现发完 put 就返回，配额不足（iOS Safari 常见）
    // 时写入静默丢失，调用方还以为保存成功了。
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_ASSETS, 'readwrite');
        transaction.objectStore(STORE_ASSETS).put({ id, data });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted'));
    });
  },

  // Commit a preset together with its provenance so a failed save cannot advance its version.
  saveAssetBatch: async (entries: Array<{id:string;data:string}>): Promise<void> => {
    const db=await openDB();
    return new Promise((resolve,reject)=>{
      const transaction=db.transaction(STORE_ASSETS,'readwrite');
      const store=transaction.objectStore(STORE_ASSETS);
      for(const entry of entries)store.put(entry);
      transaction.oncomplete=()=>resolve();
      transaction.onerror=()=>reject(transaction.error);
      transaction.onabort=()=>reject(transaction.error||new Error('Asset batch aborted'));
    });
  },

  getAssetRaw: async (id: string): Promise<any | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_ASSETS, 'readonly');
          const store = transaction.objectStore(STORE_ASSETS);
          const request = store.get(id);
          request.onsuccess = () => resolve(request.result?.data ?? null);
          request.onerror = () => reject(request.error);
      });
  },

  getMessageVoice: async (id: number): Promise<StoredMessageVoice | null> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS);
      readMessageVoice(tx.objectStore(STORE_ASSETS), id, resolve);
      tx.onabort = () => reject(tx.error);
    });
  },

  // Other callers can synthesize the same request concurrently with a chat.
  // Keep the first durable take stable for every message that references it.
  cacheTtsIfMissing: async (id: string, data: { blob: Blob; createdAt: number }): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ASSETS, 'readwrite');
      const store = tx.objectStore(STORE_ASSETS);
      const read = store.get(id);
      read.onsuccess = () => {
        if (!(read.result?.data?.blob instanceof Blob)) store.put({ id, data });
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  },

  /** A late TTS response cannot attach old audio to an edited or replaced bubble. */
  saveMessageVoiceIfCurrent: async (message: Message, data: StoredMessageVoice, source?: TtsAudioSource): Promise<boolean> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_MESSAGES, STORE_ASSETS], 'readwrite');
      let matched = false;
      const read = tx.objectStore(STORE_MESSAGES).get(message.id);
      read.onsuccess = () => {
        const row = read.result as Message | undefined;
        if (row?.charId !== message.charId || row.type !== message.type || row.content !== message.content) return;
        matched = true;
        putMessageVoice(tx.objectStore(STORE_ASSETS), message.id, data, source);
      };
      tx.oncomplete = () => resolve(matched);
      tx.onabort = () => reject(tx.error || new Error('语音缓存保存失败'));
    });
  },

  saveAssetRaw: async (id: string, data: any): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_ASSETS, 'readwrite');
          transaction.objectStore(STORE_ASSETS).put({ id, data });
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('saveAssetRaw transaction aborted'));
      });
  },

  deleteAsset: async (id: string): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_ASSETS, 'readwrite');
      const store = transaction.objectStore(STORE_ASSETS);
      const voice = /^voice_msg_(\d+)$/.exec(id);
      if (voice) deleteMessageVoice(store, Number(voice[1]));
      else store.delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('deleteAsset aborted'));
    });
  },

  /** 只读键名、不读值，按前缀列出 assets 表里的键。字体库对账用：单个字体文件动辄十几 MB，不能为了数个数整条读出来。 */
  listAssetKeys: async (prefix: string): Promise<string[]> => {
    const db = await openDB();
    // 上界取「前缀末位字符加一」，正好圈住所有以该前缀开头的键。
    const upper = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE_ASSETS, 'readonly').objectStore(STORE_ASSETS)
        .getAllKeys(IDBKeyRange.bound(prefix, upper, false, true));
      request.onsuccess = () => resolve((request.result as IDBValidKey[]).filter((key): key is string => typeof key === 'string'));
      request.onerror = () => reject(request.error);
    });
  },

  /** 同一个事务里写入并删除若干 assets 行：删文件和改索引要么一起生效，要么都不生效。 */
  commitAssetChanges: async (puts: Array<{id: string; data: string}>, deletes: string[]): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_ASSETS, 'readwrite');
      const store = transaction.objectStore(STORE_ASSETS);
      for (const entry of puts) store.put(entry);
      for (const id of deletes) store.delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('Asset changes aborted'));
    });
  },

  // ─── Blob 资源（图片二进制，见 utils/blobRef.ts）───────────────
  // IndexedDB 原生支持存 Blob（结构化克隆），比 base64 省 ~33% 空间、不占 JS 堆，
  // 读出后用 URL.createObjectURL 渲染即可。旧库（<v65）可能还没有此 store，读操作做空兜底。
  getBlobAsset: async (id: string): Promise<Blob | null> => (await import('./sharedBlobPool')).readSharedBlob(id),
  /** 同上，另带图片池编号里的内容哈希，省去为算哈希再读一遍文件。 */
  getBlobPicture: async (id: string): Promise<{ blob: Blob; hash?: string } | null> => (await import('./sharedBlobPool')).readSharedPicture(id),
  putBlobAsset: async (id: string, blob: Blob): Promise<void> => (await import('./sharedBlobPool')).storeSharedBlob(id, blob),

  deleteBlobAsset: async (id: string): Promise<void> => {
    await withSharedAssetLock('exclusive', async () => {
      // Pool records are implementation details, never public deletion handles.
      if (id.startsWith('pool_') || !canCoordinateAssetDeletion() && listUserSpaces().length > 1) return;
      const { isSharedAssetReferenced } = await import('./spaceAssets');
      if (await isSharedAssetReferenced(id)) return;
      await (await import('./sharedBlobPool')).removeSharedBlob(id);
    });
  },

  // 上面那个入口的批量版，给孤儿回收用（utils/blobGc.ts）：一批候选只把全部用户空间复查一遍。
  // 守卫与单张入口逐条相同（pool_ 不删；多用户且无法跨页面协调时不删；仍被引用的不删）。
  // 「复查 + 删除」必须待在同一把独占锁里：挡的是别的页面在两者之间写入引用。
  // 复查中途出错直接上抛，此时一张都还没删。返回真正删掉的 id。
  deleteUnreferencedBlobAssets: async (ids: readonly string[]): Promise<string[]> =>
    withSharedAssetLock('exclusive', async () => {
      const candidates = [...new Set(ids)].filter(id => !id.startsWith('pool_'));
      if (!candidates.length || !canCoordinateAssetDeletion() && listUserSpaces().length > 1) return [];
      const referenced = await (await import('./spaceAssets')).findReferencedSharedAssets(candidates);
      const doomed = candidates.filter(id => !referenced.has(id));
      if (!doomed.length) return [];
      const db = await openSpaceDB(DEFAULT_SPACE_ID);
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_BLOB_ASSETS, 'readwrite'), table = tx.objectStore(STORE_BLOB_ASSETS);
        // 与 sharedBlobPool.removeSharedBlob 同义，只是整批共用一趟游标：先删各自的行，
        // 行若是别名，它指向的共享文件只有在剩下的行里再没有别名指着时才删。
        const orphaned = new Set<string>();
        let left = doomed.length;
        for (const id of doomed) {
          const req = table.get(id);
          req.onsuccess = () => {
            if (req.result?.sharedBlobId) orphaned.add(req.result.sharedBlobId);
            table.delete(id);
            if (--left || !orphaned.size) return;
            const cursor = table.openCursor();
            cursor.onsuccess = () => {
              const row = cursor.result;
              if (row) { orphaned.delete(row.value?.sharedBlobId); row.continue(); }
              else for (const canonical of orphaned) table.delete(canonical);
            };
          };
        }
        tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error || new Error('deleteUnreferencedBlobAssets aborted'));
      });
      return doomed;
    }),

  // 只列 blobRef 命名空间的 id（img_ 存量 / b_ SDK 新生成）。blob_assets 是混用表，
  // GC 的世界观必须限制在自己的前缀内；今后往这张表加新 id 族时不得使用这两个前缀。
  listBlobAssetIds: async (): Promise<string[]> => {
      const db = await openSpaceDB(DEFAULT_SPACE_ID);
      if (!db.objectStoreNames.contains(STORE_BLOB_ASSETS)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_BLOB_ASSETS, 'readonly');
          const store = transaction.objectStore(STORE_BLOB_ASSETS);
          const request = store.getAllKeys();
          request.onsuccess = () => {
              const keys = request.result || [];
              resolve(keys.filter((k): k is string =>
                  typeof k === 'string' && (k.startsWith('img_') || k.startsWith('b_'))
              ));
          };
          request.onerror = () => reject(request.error);
      });
  },

  // 按主键升序分页读一个 store 的行（afterKey 传 null 从头开始）。给 GC 的引用面
  // 枚举用（utils/blobGc.ts）：async generator 每次 yield 都会挂起、IDB 事务撑不过
  // 挂起，游标没法跨 yield 拿着用，只能每批开一个新的 readonly 事务。
  // 注意：枚举失败必须把错误抛出去——GC 的安全阀靠它整轮放弃，吞错静默返回空
  // 等于「这张表没有引用」，会把活图当孤儿删掉。
  getStoreRowsPage: async (
      storeName: string,
      afterKey: IDBValidKey | null,
      limit: number,
  ): Promise<{ rows: unknown[]; lastKey: IDBValidKey | null }> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(storeName)) return { rows: [], lastKey: null };
      return new Promise<{ rows: unknown[]; lastKey: IDBValidKey | null }>((resolve, reject) => {
          const transaction = db.transaction(storeName, 'readonly');
          const store = transaction.objectStore(storeName);
          const range = afterKey === null ? undefined : IDBKeyRange.lowerBound(afterKey, true);
          // 同一事务里 getAll + getAllKeys：行给引用扫描，键尾巴当下一页的起点。
          const rowsRequest = store.getAll(range, limit);
          const keysRequest = store.getAllKeys(range, limit);
          let rows: unknown[] | null = null;
          let keys: IDBValidKey[] | null = null;
          const maybeResolve = () => {
              if (rows !== null && keys !== null) {
                  resolve({ rows, lastKey: keys.at(-1) ?? null });
              }
          };
          rowsRequest.onsuccess = () => { rows = rowsRequest.result || []; maybeResolve(); };
          keysRequest.onsuccess = () => { keys = keysRequest.result || []; maybeResolve(); };
          rowsRequest.onerror = () => reject(rowsRequest.error);
          keysRequest.onerror = () => reject(keysRequest.error);
          transaction.onabort = () => reject(transaction.error || new Error('getStoreRowsPage aborted'));
      }).catch(async error => {
          if (!isLargeValueReadError(error)) throw error;
          // 引用扫描把短页当作表尾，重读必须覆盖原页。单条读失败也要中止，不能漏掉活图。
          const { rows, last, done } = await readStoreByKey(db, storeName, afterKey ?? undefined, limit);
          if (!done && rows.length < limit) throw error;
          return { rows, lastKey: last ?? null };
      });
  },

  // 数一张表有多少行，不读行里的内容。给「优化资源存储」算进度条总数用
  // （utils/storageOptimize.ts）：那几张表加起来能有几十 MB，只为算个总数就整表读进内存太亏，
  // count() 只回行数，代价跟表里存了多大的图基本无关。
  // 表不存在时返回 0，跟 getStoreRowsPage 的空页兜底一个口径：没有这张表 = 没有行。
  countStoreRows: async (storeName: string): Promise<number> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(storeName)) return 0;
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(storeName, 'readonly');
          const request = transaction.objectStore(storeName).count();
          request.onsuccess = () => resolve(request.result || 0);
          request.onerror = () => reject(request.error);
          transaction.onabort = () => reject(transaction.error || new Error('countStoreRows aborted'));
      });
  },

  /**
   * 通用整行写回（引用改写用，见 utils/blobDedupe.ts）。传进来的必须是从同一张表读出、
   * 原地改过的行——引用面那 7 张表都是 inline keyPath，put(row) 自带主键，不会另起新行。
   * 一页一个事务：中途失败时先前提交的页不回滚，但引用改写是幂等的（同一份 mapping
   * 再跑一遍结果相同），重跑即可补齐。
   */
  putStoreRows: async (storeName: string, rows: unknown[]): Promise<void> => {
      if (rows.length === 0) return;
      const db = await openDB();
      if (!db.objectStoreNames.contains(storeName)) return;
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(storeName, 'readwrite');
          const store = transaction.objectStore(storeName);
          for (const row of rows) store.put(row as any);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error(`putStoreRows(${storeName}) aborted`));
      });
  },

  getJournalStickers: async (): Promise<{name: string, url: string}[]> => {
    const db = await openDB();
    if (!db.objectStoreNames.contains(STORE_JOURNAL_STICKERS)) return [];
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_JOURNAL_STICKERS, 'readonly');
      const store = transaction.objectStore(STORE_JOURNAL_STICKERS);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  saveJournalSticker: async (name: string, url: string): Promise<void> => {
    const db = await openDB();
    const transaction = db.transaction(STORE_JOURNAL_STICKERS, 'readwrite');
    transaction.objectStore(STORE_JOURNAL_STICKERS).put({ name, url });
    return transactionDone(transaction, 'saveJournalSticker');
  },

  deleteJournalSticker: async (name: string): Promise<void> => {
    const db = await openDB();
    const transaction = db.transaction(STORE_JOURNAL_STICKERS, 'readwrite');
    transaction.objectStore(STORE_JOURNAL_STICKERS).delete(name);
    return transactionDone(transaction, 'deleteJournalSticker');
  },

  saveGalleryImage: async (img: GalleryImage): Promise<void> => {
      const db = await openDB();
      // 同 saveAsset：等事务落盘并把失败抛出去，配额不足时不再静默丢图。
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_GALLERY, 'readwrite');
          transaction.objectStore(STORE_GALLERY).put(img);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('saveGalleryImage transaction aborted'));
      });
  },

  getGalleryImages: async (charId?: string): Promise<GalleryImage[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_GALLERY, 'readonly');
          const store = transaction.objectStore(STORE_GALLERY);
          let request;
          if (charId) {
              const index = store.index('charId');
              request = index.getAll(IDBKeyRange.only(charId));
          } else {
              request = store.getAll();
          }
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  getGalleryImageById: async (id: string): Promise<GalleryImage | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_GALLERY, 'readonly');
          const request = transaction.objectStore(STORE_GALLERY).get(id);
          request.onsuccess = () => resolve((request.result as GalleryImage | undefined) || null);
          request.onerror = () => reject(request.error);
      });
  },

  findGalleryImageBySourceMessageId: async (charId: string, messageId: number): Promise<GalleryImage | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_GALLERY, 'readonly');
          const request = transaction.objectStore(STORE_GALLERY).index('charId').openCursor(IDBKeyRange.only(charId));
          request.onsuccess = () => {
              const cursor = request.result;
              if (!cursor) {
                  resolve(null);
                  return;
              }
              const image = cursor.value as GalleryImage;
              if (image.sourceMessageId === messageId) {
                  resolve(image);
                  return;
              }
              cursor.continue();
          };
          request.onerror = () => reject(request.error);
      });
  },

  findGalleryImageByUrl: async (charId: string, url: string): Promise<GalleryImage | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_GALLERY, 'readonly');
          const request = transaction.objectStore(STORE_GALLERY).index('charId').openCursor(IDBKeyRange.only(charId));
          request.onsuccess = () => {
              const cursor = request.result;
              if (!cursor) {
                  resolve(null);
                  return;
              }
              const image = cursor.value as GalleryImage;
              if (image.url === url) {
                  resolve(image);
                  return;
              }
              cursor.continue();
          };
          request.onerror = () => reject(request.error);
      });
  },

  updateGalleryImageReview: async (id: string, review: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_GALLERY, 'readwrite');
      const store = transaction.objectStore(STORE_GALLERY);
      return new Promise((resolve, reject) => {
          const req = store.get(id);
          req.onsuccess = () => {
              const data = req.result as GalleryImage;
              if (data) {
                  data.review = review;
                  data.reviewTimestamp = Date.now();
                  store.put(data);
              } else reject(new Error('Image not found'));
          };
          req.onerror = () => reject(req.error);
          transactionDone(transaction, 'updateGalleryImageReview').then(resolve, reject);
      });
  },

  deleteGalleryImage: async (id: string): Promise<void> => {
      const { preserveContentFavoritesBeforeGalleryDeletion } = await import('./contentFavorites');
      await preserveContentFavoritesBeforeGalleryDeletion({ ids: [id] });
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_GALLERY, 'readwrite');
          transaction.objectStore(STORE_GALLERY).delete(id);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('deleteGalleryImage aborted'));
      });
  },

  // --- XHS Stock Images ---
  getXhsStockImages: async (): Promise<XhsStockImage[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_XHS_STOCK, 'readonly');
          const request = transaction.objectStore(STORE_XHS_STOCK).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveXhsStockImage: async (img: XhsStockImage): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_XHS_STOCK, 'readwrite');
      transaction.objectStore(STORE_XHS_STOCK).put(img);
      return transactionDone(transaction, 'saveXhsStockImage');
  },

  deleteXhsStockImage: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_XHS_STOCK, 'readwrite');
      transaction.objectStore(STORE_XHS_STOCK).delete(id);
      return transactionDone(transaction, 'deleteXhsStockImage');
  },

  updateXhsStockImageUsage: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_XHS_STOCK, 'readwrite');
      const store = transaction.objectStore(STORE_XHS_STOCK);
      return new Promise((resolve, reject) => {
          const req = store.get(id);
          req.onsuccess = () => {
              const data = req.result as XhsStockImage;
              if (data) {
                  data.usedCount = (data.usedCount || 0) + 1;
                  data.lastUsedAt = Date.now();
                  store.put(data);
              } else reject(new Error('Stock image not found'));
          };
          req.onerror = () => reject(req.error);
          transactionDone(transaction, 'updateXhsStockImageUsage').then(resolve, reject);
      });
  },

  // --- XHS Activities (Free Roam) ---
  saveXhsActivity: async (activity: XhsActivityRecord): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_XHS_ACTIVITIES, 'readwrite');
      transaction.objectStore(STORE_XHS_ACTIVITIES).put(activity);
      return transactionDone(transaction, 'saveXhsActivity');
  },

  getXhsActivities: async (characterId: string, limit?: number): Promise<XhsActivityRecord[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_XHS_ACTIVITIES, 'readonly');
          const store = transaction.objectStore(STORE_XHS_ACTIVITIES);
          const index = store.index('characterId');
          const request = index.getAll(IDBKeyRange.only(characterId));
          request.onsuccess = () => {
              let results = (request.result || []) as XhsActivityRecord[];
              results.sort((a, b) => b.timestamp - a.timestamp);
              if (limit) results = results.slice(0, limit);
              resolve(results);
          };
          request.onerror = () => reject(request.error);
      });
  },

  getAllXhsActivities: async (): Promise<XhsActivityRecord[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_XHS_ACTIVITIES, 'readonly');
          const request = transaction.objectStore(STORE_XHS_ACTIVITIES).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  deleteXhsActivity: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_XHS_ACTIVITIES, 'readwrite');
      transaction.objectStore(STORE_XHS_ACTIVITIES).delete(id);
      return transactionDone(transaction, 'deleteXhsActivity');
  },

  clearXhsActivities: async (characterId: string): Promise<void> => {
      const activities = await DB.getXhsActivities(characterId);
      const db = await openDB();
      const transaction = db.transaction(STORE_XHS_ACTIVITIES, 'readwrite');
      const store = transaction.objectStore(STORE_XHS_ACTIVITIES);
      for (const a of activities) {
          store.delete(a.id);
      }
      return transactionDone(transaction, 'clearXhsActivities');
  },

  // --- XHS Character Profiles (durable ownership, independent from activity history) ---
  saveXhsOwnedPost: async (post: XhsOwnedPost): Promise<void> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_XHS_OWNED_POSTS)) return;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_XHS_OWNED_POSTS, 'readwrite');
          tx.objectStore(STORE_XHS_OWNED_POSTS).put(post);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('保存角色小红书帖子失败'));
          tx.onabort = () => reject(tx.error || new Error('保存角色小红书帖子被中止'));
      });
  },

  getXhsOwnedPosts: async (characterId: string): Promise<XhsOwnedPost[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_XHS_OWNED_POSTS)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_XHS_OWNED_POSTS, 'readonly');
          const request = tx.objectStore(STORE_XHS_OWNED_POSTS).index('characterId').getAll(IDBKeyRange.only(characterId));
          request.onsuccess = () => {
              const posts = (request.result || []) as XhsOwnedPost[];
              posts.sort((a, b) => b.publishedAt - a.publishedAt);
              resolve(posts);
          };
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  getAllXhsOwnedPosts: async (): Promise<XhsOwnedPost[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_XHS_OWNED_POSTS)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_XHS_OWNED_POSTS, 'readonly');
          const request = tx.objectStore(STORE_XHS_OWNED_POSTS).getAll();
          request.onsuccess = () => resolve((request.result || []) as XhsOwnedPost[]);
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  saveScheduledMessage: async (msg: ScheduledMessage): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_SCHEDULED, 'readwrite');
          transaction.objectStore(STORE_SCHEDULED).put(msg);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error || new Error('定时消息未能保存'));
          transaction.onabort = () => reject(transaction.error || new Error('定时消息未能保存'));
      });
  },

  getDueScheduledMessages: async (charId: string): Promise<ScheduledMessage[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_SCHEDULED, 'readonly');
          const store = transaction.objectStore(STORE_SCHEDULED);
          const index = store.index('charId');
          const request = index.getAll(IDBKeyRange.only(charId));
          request.onsuccess = () => {
              const all = request.result as ScheduledMessage[];
              const now = Date.now();
              const due = all.filter(m => m.dueAt <= now);
              resolve(due);
          };
          request.onerror = () => reject(request.error);
      });
  },

  /** 一次查询找出此刻有到期定时消息的角色。轮询先看这个集合，只对其中的角色再逐个取消息。 */
  getCharIdsWithDueScheduledMessages: async (): Promise<Set<string>> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const request = db.transaction(STORE_SCHEDULED, 'readonly').objectStore(STORE_SCHEDULED).getAll();
          request.onsuccess = () => {
              const now = Date.now();
              resolve(new Set((request.result as ScheduledMessage[]).filter(m => m.dueAt <= now).map(m => m.charId)));
          };
          request.onerror = () => reject(request.error);
      });
  },

  deleteScheduledMessage: async (id: string): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_SCHEDULED, 'readwrite');
          transaction.objectStore(STORE_SCHEDULED).delete(id);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error || new Error('定时消息未能删除'));
          transaction.onabort = () => reject(transaction.error || new Error('定时消息未能删除'));
      });
  },

  saveUserProfile: async (profile: UserProfile): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve,reject)=>{
          const transaction=db.transaction(STORE_USER,'readwrite'),store=transaction.objectStore(STORE_USER),request=store.get('me');
          request.onsuccess=()=>{
              // 桌宠造型和 3D 衣柜各自独立保存。旧档案表单不能覆盖造型室刚写入的工程。
              const vectorPet=request.result?.chibiStudio?.vectorPet;
              store.put({...profile,wardrobeOutfits:request.result?.wardrobeOutfits??profile.wardrobeOutfits,
                  ...(vectorPet && {chibiStudio:{...profile.chibiStudio,vectorPet}}),id:'me'});
          };
          transaction.oncomplete=()=>resolve();transaction.onerror=transaction.onabort=()=>reject(transaction.error);
      });
  },

  /** Wardrobe is edited independently of profile forms; merge within one transaction. */
  updateWardrobeOutfits: async (update:(items:NonNullable<UserProfile['wardrobeOutfits']>)=>NonNullable<UserProfile['wardrobeOutfits']>):Promise<NonNullable<UserProfile['wardrobeOutfits']>> => {
      const db=await openDB();
      return new Promise((resolve,reject)=>{
          const tx=db.transaction(STORE_USER,'readwrite'),store=tx.objectStore(STORE_USER),request=store.get('me');
          let items:NonNullable<UserProfile['wardrobeOutfits']>=[],failure:unknown;
          request.onsuccess=()=>{try{const profile=request.result??{id:'me',name:'我',avatar:'',bio:''};items=update(profile.wardrobeOutfits??[]);store.put({...profile,wardrobeOutfits:items});}catch(e){failure=e;tx.abort();}};
          tx.oncomplete=()=>resolve(items);tx.onerror=tx.onabort=()=>reject(failure??tx.error);
      });
  },

  getUserProfile: async (): Promise<UserProfile | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_USER, 'readonly');
          const store = transaction.objectStore(STORE_USER);
          const request = store.get('me');
          request.onsuccess = () => {
              if (request.result) {
                  const { id, ...profile } = request.result;
                  resolve(profile as UserProfile);
              } else {
                  resolve(null);
              }
          };
          request.onerror = () => reject(request.error);
      });
  },

  getDiariesByCharId: async (charId: string): Promise<DiaryEntry[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_DIARIES, 'readonly');
          const store = transaction.objectStore(STORE_DIARIES);
          const index = store.index('charId');
          const request = index.getAll(IDBKeyRange.only(charId));
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveDiary: async (diary: DiaryEntry): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_DIARIES, 'readwrite');
      transaction.objectStore(STORE_DIARIES).put(diary);
      return transactionDone(transaction, 'saveDiary');
  },

  /** 读最新的日记再改，只写 patch 改出来的部分；日记已被删时不写，返回 null。 */
  updateDiary: async (id: string, patch: (current: DiaryEntry) => DiaryEntry): Promise<DiaryEntry | null> =>
      updateStoredRow<DiaryEntry>(STORE_DIARIES, id, patch, 'updateDiary'),

  /**
   * 归档一篇日记：记忆并进角色、日记打上归档标记，在同一个事务里一起成败。
   * 日记或角色已不存在、日记已归档过时两边都不写，返回 null。
   */
  archiveDiary: async (diaryId: string, memory: CharacterProfile['memories'][number]): Promise<DiaryEntry | null> => {
      const db = await openDB();
      const transaction = db.transaction([STORE_DIARIES, STORE_CHARACTERS], 'readwrite');
      const diaries = transaction.objectStore(STORE_DIARIES), characters = transaction.objectStore(STORE_CHARACTERS);
      const readDiary = diaries.get(diaryId);
      let archived: DiaryEntry | null = null;
      let character: CharacterProfile | undefined;
      readDiary.onsuccess = () => {
          const diary: DiaryEntry | undefined = readDiary.result;
          if (!diary || diary.isArchived) return;
          const readCharacter = characters.get(diary.charId);
          readCharacter.onsuccess = () => {
              if (!readCharacter.result) return;
              const current = withoutRuntimeRecall(readCharacter.result);
              character = { ...current, memories: [...(current.memories || []), memory] };
              archived = { ...diary, isArchived: true };
              characters.put(character);
              diaries.put(archived);
          };
      };
      await transactionDone(transaction, 'archiveDiary');
      if (character) scheduleCharacterSafetySnapshot(SESSION_SPACE_ID, character);
      return archived;
  },

  deleteDiary: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_DIARIES, 'readwrite');
      transaction.objectStore(STORE_DIARIES).delete(id);
      return transactionDone(transaction, 'deleteDiary');
  },

  getContractRecords: async (charId: string) => readContractRecords(await openDB(), charId),

  getAllTasks: async (): Promise<Task[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_TASKS)) return [];
      
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_TASKS, 'readonly');
          const store = transaction.objectStore(STORE_TASKS);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveTask: async (task: Task, expected?: Task): Promise<void> =>
      writeCalendarRecord(await openDB(), 'tasks', task.id, task, undefined, expected),

  saveContractTask: async (task: Task, expected?: Task, replay = false, stamp?: { timestamp?: number; metadata?: Message['metadata'] }): Promise<void> =>
      writeCalendarRecord(await openDB(), 'tasks', task.id, task, replay ? 'insert-only' : undefined, expected, stamp ?? {}),

  saveTaskWitness: async (original: Task, text?: string, charId?: string, _content?: string): Promise<boolean> => {
      if (charId && charId !== (original.appointment?.charId || original.supervisorId)) return false;
      return syncContractNote(await openDB(), original, text);
  },

  deleteTask: async (id: string): Promise<void> =>
      writeCalendarRecord(await openDB(), 'tasks', id),

  getAllAnniversaries: async (id?: string): Promise<Anniversary[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_ANNIVERSARIES)) return [];

      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_ANNIVERSARIES, 'readonly');
          const store = transaction.objectStore(STORE_ANNIVERSARIES);
          const request = store.getAll(id);
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  getCharacterAnniversaries: async (charId: string): Promise<Anniversary[]> => {
      const db = await openDB();
      const store = db.transaction(STORE_ANNIVERSARIES).objectStore(STORE_ANNIVERSARIES);
      const indexed = store.indexNames.contains('charId');
      const request = indexed ? store.index('charId').getAll(charId) : store.getAll();
      return new Promise((resolve, reject) => {
          request.onsuccess = () => resolve(indexed ? request.result : request.result.filter(row => row.charId === charId));
          request.onerror = () => reject(request.error);
      });
  },

  saveAnniversary: async (anniversary: Anniversary, preserveThought = false, expected?: Anniversary): Promise<void> =>
      writeCalendarRecord(await openDB(), 'anniversaries', anniversary.id, anniversary, preserveThought ? 'preserve-thought' : undefined, expected),

  addChatCalendarEvent: async (anniversary: Anniversary): Promise<void> =>
      writeCalendarRecord(await openDB(), 'anniversaries', anniversary.id, anniversary, 'insert-only'),

  saveAnniversaryThought: async (original: Anniversary, text?: string): Promise<boolean> =>
      syncContractNote(await openDB(), original, text),

  deleteAnniversary: async (id: string): Promise<void> =>
      writeCalendarRecord(await openDB(), 'anniversaries', id),

  getRoomTodo: async (charId: string, date: string): Promise<RoomTodo | null> => {
      const db = await openDB();
      const id = `${charId}_${date}`;
      return new Promise((resolve, reject) => {
          if (!db.objectStoreNames.contains(STORE_ROOM_TODOS)) { resolve(null); return; }
          const transaction = db.transaction(STORE_ROOM_TODOS, 'readonly');
          const store = transaction.objectStore(STORE_ROOM_TODOS);
          const req = store.get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
      });
  },

  saveRoomTodo: async (todo: RoomTodo): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_ROOM_TODOS, 'readwrite');
      transaction.objectStore(STORE_ROOM_TODOS).put(todo);
      return transactionDone(transaction, 'saveRoomTodo');
  },

  getRoomNotes: async (charId: string): Promise<RoomNote[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          if (!db.objectStoreNames.contains(STORE_ROOM_NOTES)) { resolve([]); return; }
          const transaction = db.transaction(STORE_ROOM_NOTES, 'readonly');
          const store = transaction.objectStore(STORE_ROOM_NOTES);
          const index = store.index('charId');
          const request = index.getAll(IDBKeyRange.only(charId));
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveRoomNote: async (note: RoomNote): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_ROOM_NOTES, 'readwrite');
      transaction.objectStore(STORE_ROOM_NOTES).put(note);
      return transactionDone(transaction, 'saveRoomNote');
  },

  deleteRoomNote: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_ROOM_NOTES, 'readwrite');
      transaction.objectStore(STORE_ROOM_NOTES).delete(id);
      return transactionDone(transaction, 'deleteRoomNote');
  },

  // ─── Daily Schedule (角色日程表) ───
  getDailySchedule: async (charId: string, date: string): Promise<DailySchedule | null> => {
      const db = await openDB();
      const id = `${charId}_${date}`;
      return new Promise((resolve, reject) => {
          if (!db.objectStoreNames.contains(STORE_DAILY_SCHEDULE)) { resolve(null); return; }
          const transaction = db.transaction(STORE_DAILY_SCHEDULE, 'readonly');
          const store = transaction.objectStore(STORE_DAILY_SCHEDULE);
          const req = store.get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
      });
  },

  saveDailySchedule: async (projection: DailySchedule): Promise<void> => {
      if (!projection.generatedAt) return; // 只有确认约定，还没有当天的生成记录
      const schedule = stripContractSlots(projection);
      const db = await openDB();
      const put = await prepareScheduleWrite(db, schedule);
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_DAILY_SCHEDULE, 'readwrite');
          put(transaction.objectStore(STORE_DAILY_SCHEDULE));
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
      });
  },

  /** 在同一事务里按库中最新的日程修改；日程已不存在或 update 返回 null 时不写入，返回 null。 */
  updateDailySchedule: async (charId: string, date: string, update: (current: DailySchedule) => DailySchedule | null): Promise<DailySchedule | null> => {
      const db = await openDB();
      const tx = db.transaction(STORE_DAILY_SCHEDULE, 'readwrite');
      const store = tx.objectStore(STORE_DAILY_SCHEDULE);
      const request = store.get(`${charId}_${date}`);
      let updated: DailySchedule | null = null;
      request.onsuccess = () => {
          updated = request.result ? update(request.result) : null;
          if (updated) store.put(updated);
      };
      await transactionDone(tx, 'updateDailySchedule');
      return updated;
  },

  deleteDailySchedule: async (charId: string, date: string): Promise<void> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_DAILY_SCHEDULE)) return;
      const transaction = db.transaction(STORE_DAILY_SCHEDULE, 'readwrite');
      transaction.objectStore(STORE_DAILY_SCHEDULE).delete(`${charId}_${date}`);
      return transactionDone(transaction, 'deleteDailySchedule');
  },

  // ─── 热点快照 (分时段，全角色共享) ───
  getHotNewsSnapshot: async (id: string): Promise<HotNewsSnapshot | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          if (!db.objectStoreNames.contains(STORE_HOTNEWS)) { resolve(null); return; }
          const transaction = db.transaction(STORE_HOTNEWS, 'readonly');
          const req = transaction.objectStore(STORE_HOTNEWS).get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
      });
  },

  saveHotNewsSnapshot: async (snapshot: HotNewsSnapshot): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_HOTNEWS, 'readwrite');
      transaction.objectStore(STORE_HOTNEWS).put(snapshot);
      return transactionDone(transaction, 'saveHotNewsSnapshot');
  },

  // 拿最近一次快照（按 fetchedAt 倒序），失败兜底与 App 展示用
  getLatestHotNewsSnapshot: async (): Promise<HotNewsSnapshot | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          if (!db.objectStoreNames.contains(STORE_HOTNEWS)) { resolve(null); return; }
          const transaction = db.transaction(STORE_HOTNEWS, 'readonly');
          const req = transaction.objectStore(STORE_HOTNEWS).getAll();
          req.onsuccess = () => {
              const all = (req.result || []) as HotNewsSnapshot[];
              if (all.length === 0) { resolve(null); return; }
              all.sort((a, b) => b.fetchedAt - a.fetchedAt);
              resolve(all[0]);
          };
          req.onerror = () => reject(req.error);
      });
  },

  // 清理过期快照（保留最近 N 条），避免无限堆积
  pruneHotNewsSnapshots: async (keep = 12): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve) => {
          if (!db.objectStoreNames.contains(STORE_HOTNEWS)) { resolve(); return; }
          const transaction = db.transaction(STORE_HOTNEWS, 'readwrite');
          const store = transaction.objectStore(STORE_HOTNEWS);
          const req = store.getAll();
          req.onsuccess = () => {
              const all = (req.result || []) as HotNewsSnapshot[];
              all.sort((a, b) => b.fetchedAt - a.fetchedAt);
              all.slice(keep).forEach(s => store.delete(s.id));
          };
          // 清理是顺手的，失败了下次再清，不往外抛
          transactionDone(transaction, 'pruneHotNewsSnapshots').then(resolve, () => resolve());
      });
  },

  getScheduleCoverImage: async (charId: string) => readScheduleCover(await openDB(), charId),

  // ─── Handbook (手账) ───
  getHandbook: async (date: string): Promise<HandbookEntry | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          if (!db.objectStoreNames.contains(STORE_HANDBOOK)) { resolve(null); return; }
          const transaction = db.transaction(STORE_HANDBOOK, 'readonly');
          const store = transaction.objectStore(STORE_HANDBOOK);
          const req = store.get(date);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
      });
  },

  getAllHandbooks: async (): Promise<HandbookEntry[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_HANDBOOK)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_HANDBOOK, 'readonly');
          const store = transaction.objectStore(STORE_HANDBOOK);
          const req = store.getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
      });
  },

  saveHandbook: async (entry: HandbookEntry): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_HANDBOOK, 'readwrite');
      transaction.objectStore(STORE_HANDBOOK).put(entry);
      return transactionDone(transaction, 'saveHandbook');
  },

  deleteHandbook: async (date: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_HANDBOOK, 'readwrite');
      transaction.objectStore(STORE_HANDBOOK).delete(date);
      return transactionDone(transaction, 'deleteHandbook');
  },

  // ─── Trackers (手账打卡引擎) ───
  getAllTrackers: async (): Promise<Tracker[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_TRACKERS)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TRACKERS, 'readonly');
          const req = tx.objectStore(STORE_TRACKERS).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
      });
  },

  saveTracker: async (tracker: Tracker): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_TRACKERS, 'readwrite');
      tx.objectStore(STORE_TRACKERS).put(tracker);
      return transactionDone(tx, 'saveTracker');
  },

  deleteTracker: async (id: string): Promise<void> => {
      const db = await openDB();
      // 同时删掉该 tracker 的所有 entries
      const tx = db.transaction([STORE_TRACKERS, STORE_TRACKER_ENTRIES], 'readwrite');
      tx.objectStore(STORE_TRACKERS).delete(id);
      const teStore = tx.objectStore(STORE_TRACKER_ENTRIES);
      const idx = teStore.index('trackerId');
      const req = idx.openCursor(IDBKeyRange.only(id));
      req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) { cursor.delete(); cursor.continue(); }
      };
      return transactionDone(tx, 'deleteTracker');
  },

  getTrackerEntriesByTracker: async (trackerId: string): Promise<TrackerEntry[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_TRACKER_ENTRIES)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TRACKER_ENTRIES, 'readonly');
          const idx = tx.objectStore(STORE_TRACKER_ENTRIES).index('trackerId');
          const req = idx.getAll(IDBKeyRange.only(trackerId));
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
      });
  },

  getTrackerEntry: async (trackerId: string, date: string): Promise<TrackerEntry | null> => {
      // 复合查询:用 tracker 索引,客户端再过滤 date(简单且足够快)
      const all = await DB.getTrackerEntriesByTracker(trackerId);
      return all.find(e => e.date === date) || null;
  },

  saveTrackerEntry: async (entry: TrackerEntry): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_TRACKER_ENTRIES, 'readwrite');
      tx.objectStore(STORE_TRACKER_ENTRIES).put(entry);
      return transactionDone(tx, 'saveTrackerEntry');
  },

  deleteTrackerEntry: async (id: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_TRACKER_ENTRIES, 'readwrite');
      tx.objectStore(STORE_TRACKER_ENTRIES).delete(id);
      return transactionDone(tx, 'deleteTrackerEntry');
  },

  // ─── 生活记录（档案 App：生理期 / 药盒 / 锻炼；记账走 bank_transactions） ───
  getAllLifeRecords: async (): Promise<LifeRecord[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_LIFE_RECORDS)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_RECORDS, 'readonly');
          const req = tx.objectStore(STORE_LIFE_RECORDS).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
      });
  },

  getLifeRecordById: async (id: string): Promise<LifeRecord | null> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_LIFE_RECORDS)) return null;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_RECORDS, 'readonly');
          const req = tx.objectStore(STORE_LIFE_RECORDS).get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
      });
  },

  saveLifeRecord: async (record: LifeRecord): Promise<void> => DB.saveLifeRecords([record]),

  saveLifeRecords: async (records: LifeRecord[]): Promise<void> => {
      if (records.some(record => !isRecordableLifeDate(record.date))) throw new Error('请选择今天或更早的记录日期');
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_RECORDS, 'readwrite');
          const store = tx.objectStore(STORE_LIFE_RECORDS);
          for (const record of records) store.put(record);
          tx.oncomplete = () => {
              if (records.some(isReminderRecord)) notifyLifeReminderInputs();
              resolve();
          };
          tx.onabort = () => reject(tx.error || new Error('生活记录保存失败'));
      });
  },

  /** 原位修改，拒绝用旧表单复活已经删除或被否决的记录。拆餐与原餐同事务。 */
  editLifeRecord: async (original: LifeRecord, next: LifeRecord, second?: LifeRecord): Promise<void> => {
      if (original.id !== next.id || original.module !== next.module || !isRecordableLifeDate(next.date)
          || (second && (next.module !== 'diet' || second.module !== 'diet' || second.date !== next.date))) {
          throw new Error('请核对条目和日期');
      }
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_RECORDS, 'readwrite');
          const store = tx.objectStore(STORE_LIFE_RECORDS);
          const req = store.get(original.id);
          req.onsuccess = () => {
              if (JSON.stringify(req.result) !== JSON.stringify(original) || req.result.reviewStatus === 'rejected') {
                  tx.abort();
                  return;
              }
              const persist = () => { store.put(next); if (second) store.add(second); };
              if (next.module === 'med' && next.payload.planId && next.date !== original.date) {
                  const target = store.index('date').getAll(next.date);
                  target.onsuccess = () => {
                      if ((target.result as LifeRecord[]).some(row => row.id !== next.id && row.module === 'med'
                          && row.payload.planId === next.payload.planId && row.reviewStatus !== 'rejected')) { tx.abort(); return; }
                      persist();
                  };
              } else persist();
          };
          tx.oncomplete = () => {
              if (isReminderRecord(next)) notifyLifeReminderInputs();
              resolve();
          };
          tx.onabort = () => reject(tx.error || new Error('记录已变更，请重新打开核对'));
      });
  },

  /** 账本与角色代记镜像同时修改，原交易编号继续用于卡片撤销。 */
  editLifeTransaction: async (original: BankTransaction, next: BankTransaction, mirror?: LifeRecord) => {
      if (original.id !== next.id || !isRecordableLifeDate(next.dateStr) || (mirror && mirror.bankTxId !== next.id)) {
          throw new Error('请核对账目和日期');
      }
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
          const tx = db.transaction([STORE_BANK_TX, STORE_LIFE_RECORDS], 'readwrite');
          const ledger = tx.objectStore(STORE_BANK_TX);
          const req = ledger.get(original.id);
          req.onsuccess = () => {
              if (JSON.stringify(req.result) !== JSON.stringify(original)) { tx.abort(); return; }
              ledger.put(next);
              if (!mirror) return;
              const records = tx.objectStore(STORE_LIFE_RECORDS);
              const linked = records.get(mirror.id);
              linked.onsuccess = () => {
                  if (linked.result?.bankTxId !== next.id || linked.result.reviewStatus === 'rejected') { tx.abort(); return; }
                  records.put({ ...linked.result, date: next.dateStr, kind: next.type || 'expense',
                      payload: { ...linked.result.payload, amount: next.amount, note: next.note } });
              };
          };
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error || new Error('账目已变更，请重新打开核对'));
      });
  },

  deleteLifeRecord: async (id: string, expected?: LifeRecord): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_RECORDS, 'readwrite');
          const store = tx.objectStore(STORE_LIFE_RECORDS);
          if (expected) {
              const req = store.get(id);
              req.onsuccess = () => {
                  if (JSON.stringify(req.result) !== JSON.stringify(expected)) { tx.abort(); return; }
                  store.delete(id);
              };
          } else store.delete(id);
          tx.oncomplete = () => { notifyLifeReminderInputs(); resolve(); };
          tx.onabort = () => reject(tx.error || new Error('生活记录已变更或删除失败'));
      });
  },

  /** 同一计划同一天的点击，在读取现有药盒和打卡的同一事务中确认，防止双窗口重复打卡。 */
  addMedPlanCheckin: async (expected: MedPlan, date: string, id: string): Promise<LifeRecord> => {
      if (!isRecordableLifeDate(date)) throw new Error('请选择今天或更早的记录日期');
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction([STORE_MED_PLANS, STORE_LIFE_RECORDS], 'readwrite');
          const plans = tx.objectStore(STORE_MED_PLANS).getAll();
          const records = tx.objectStore(STORE_LIFE_RECORDS);
          const prior = records.getAll();
          let saved: LifeRecord;
          let error = '药盒打卡未保存';
          prior.onsuccess = () => {
              const plan = (plans.result as MedPlan[]).find(row => row.id === expected.id);
              if (!plan || JSON.stringify(plan) !== JSON.stringify(expected)) {
                  error = '计划已变更，请核对后重新打卡'; tx.abort(); return;
              }
              const entry = buildMedSchedule(plans.result, prior.result, date, getLocalDateKey()).entries.find(row => row.plan.id === plan.id);
              if (!entry?.due || entry.taken) {
                  error = entry?.taken ? '该计划当天已有打卡' : '该计划当天不在待服清单'; tx.abort(); return;
              }
              saved = { id, module: 'med', kind: 'taken', date, timestamp: Date.now(),
                  payload: { name: plan.name, planId: plan.id, time: plan.time, dosage: plan.dosage },
                  recordedBy: 'user', reviewStatus: 'confirmed' };
              records.add(saved);
          };
          tx.oncomplete = () => { notifyLifeReminderInputs(); resolve(saved); };
          tx.onabort = () => reject(new Error(error));
      });
  },

  // Replace only the reviewed day's active boundaries. A simultaneous edit must be shown again.
  correctPeriodDay: async (date: string, expectedIds: string[], replacement: LifeRecord | null, append = false): Promise<void> => {
      if (!isRecordableLifeDate(date) || (replacement && (replacement.date !== date ||
          replacement.module !== 'period' || !['start', 'end'].includes(replacement.kind)))) throw new Error('经期记录日期或类型有误');
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_RECORDS, 'readwrite');
          const store = tx.objectStore(STORE_LIFE_RECORDS);
          const query = store.index('date').getAll(date);
          let conflict = false;
          query.onsuccess = () => {
              const active = (query.result as LifeRecord[]).filter(r => r.module === 'period' && r.reviewStatus !== 'rejected');
              const expected = new Set(expectedIds);
              if (active.length !== expected.size || active.some(r => !expected.has(r.id))) {
                  conflict = true;
                  tx.abort();
                  return;
              }
              if (!append) for (const row of active) store.delete(row.id);
              if (replacement) store.add(replacement);
          };
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(conflict ? new Error('当天的记录已发生变动，请重新核对') : tx.error || new Error('经期更正未保存'));
      });
  },

  getAllMedPlans: async (): Promise<MedPlan[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_MED_PLANS)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_MED_PLANS, 'readonly');
          const req = tx.objectStore(STORE_MED_PLANS).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
      });
  },

  saveMedPlan: async (plan: MedPlan): Promise<void> => {
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_MED_PLANS, 'readwrite');
          tx.objectStore(STORE_MED_PLANS).put(plan);
          tx.oncomplete = () => { notifyLifeReminderInputs(); resolve(); };
          tx.onabort = () => reject(tx.error || new Error('保存失败'));
      });
  },

  // 药盒列表、编辑表单和到点提醒各改各的字段，合并到库里最新一条，不用打开时的旧副本整条覆盖。计划已删除时抛错。
  updateMedPlan: async (id: string, patch: Partial<Omit<MedPlan, 'id'>>, expected?: Partial<MedPlan>): Promise<void> => {
      const updated = await updateStoredRow<MedPlan>(STORE_MED_PLANS, id, plan => {
          if (expected && Object.entries(expected).some(([key, value]) => JSON.stringify(plan[key as keyof MedPlan]) !== JSON.stringify(value))) return null;
          return { ...plan, ...patch };
      }, 'updateMedPlan');
      if (!updated) throw new Error('药盒计划已不存在或发生变化');
      notifyLifeReminderInputs();
  },

  deleteMedPlan: async (id: string, expected?: MedPlan): Promise<void> => {
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_MED_PLANS, 'readwrite');
          const store = tx.objectStore(STORE_MED_PLANS);
          if (expected) {
              const req = store.get(id);
              req.onsuccess = () => {
                  if (JSON.stringify(req.result) !== JSON.stringify(expected)) { tx.abort(); return; }
                  store.delete(id);
              };
          } else store.delete(id);
          tx.oncomplete = () => { notifyLifeReminderInputs(); resolve(); };
          tx.onabort = () => reject(tx.error || new Error('保存失败'));
      });
  },

  getLifeRecordSettings: async (): Promise<LifeRecordSettings | null> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_LIFE_SETTINGS)) return null;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_SETTINGS, 'readonly');
          const req = tx.objectStore(STORE_LIFE_SETTINGS).get('main');
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
      });
  },

  // 周目标失焦与快捷计划保存可能紧接发生，事务内按字段合并，避免旧快照回写。
  patchLifeRecordSettings: async (patch: Partial<LifeRecordSettings> | ((current: LifeRecordSettings | null) => Partial<LifeRecordSettings>)): Promise<LifeRecordSettings> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_SETTINGS, 'readwrite');
          const store = tx.objectStore(STORE_LIFE_SETTINGS);
          const req = store.get('main');
          let next: LifeRecordSettings;
          req.onsuccess = () => {
              try {
                  next = { ...req.result, ...(typeof patch === 'function' ? patch(req.result ?? null) : patch), id: 'main' };
                  store.put(next);
              } catch { tx.abort(); }
          };
          tx.oncomplete = () => { notifyLifeReminderInputs(); resolve(next); };
          tx.onabort = () => reject(tx.error || new Error('设置保存失败'));
      });
  },

  saveLifeRecordSettings: async (settings: LifeRecordSettings): Promise<void> => {
      const db = await openDB();
      return new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_SETTINGS, 'readwrite');
          tx.objectStore(STORE_LIFE_SETTINGS).put({ ...settings, id: 'main' });
          tx.oncomplete = () => { notifyLifeReminderInputs(); resolve(); };
          tx.onabort = () => reject(tx.error || new Error('保存失败'));
      });
  },

  getAllWorkoutRoutines: async (): Promise<WorkoutRoutine[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_WORKOUT_ROUTINES)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_WORKOUT_ROUTINES, 'readonly');
          const req = tx.objectStore(STORE_WORKOUT_ROUTINES).getAll();
          req.onsuccess = () => resolve((req.result || []).sort((a: WorkoutRoutine, b: WorkoutRoutine) => (b.updatedAt || 0) - (a.updatedAt || 0)));
          req.onerror = () => reject(req.error);
      });
  },

  saveWorkoutRoutine: async (routine: WorkoutRoutine): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_WORKOUT_ROUTINES, 'readwrite');
          tx.objectStore(STORE_WORKOUT_ROUTINES).put(routine);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
      });
  },

  deleteWorkoutRoutine: async (id: string): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_WORKOUT_ROUTINES, 'readwrite');
          tx.objectStore(STORE_WORKOUT_ROUTINES).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
      });
  },

  getAllCourses: async (): Promise<StudyCourse[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_COURSES)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_COURSES, 'readonly');
          const store = transaction.objectStore(STORE_COURSES);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveCourse: async (course: StudyCourse): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_COURSES, 'readwrite');
      // 自习室每次保存都是在学（换章节、生成讲义、学完一章），保存时间就是「最近学习时间」
      transaction.objectStore(STORE_COURSES).put({ ...course, widgetDigest: courseWidgetDigest(course, Date.now()) });
      return transactionDone(transaction, 'saveCourse');
  },

  saveCourses: async (courses: StudyCourse[]): Promise<void> => {
      if (courses.length === 0) return;
      const db = await openDB();
      const transaction = db.transaction(STORE_COURSES, 'readwrite');
      const store = transaction.objectStore(STORE_COURSES);
      courses.forEach(course => store.put(course));
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
      });
  },

  updateCourse: (id: string, update: (current: StudyCourse) => StudyCourse | null): Promise<StudyCourse | null> =>
      updateStoredRow<StudyCourse>(STORE_COURSES, id, current => {
          const next = update(current);
          return next && { ...next, widgetDigest: courseWidgetDigest(next, Date.now()) };
      }, 'updateCourse'),

  deleteCourse: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_COURSES, 'readwrite');
      transaction.objectStore(STORE_COURSES).delete(id);
      return transactionDone(transaction, 'deleteCourse');
  },

  getCharacterStudySessions: async (): Promise<CharacterStudySession[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_CHARACTER_STUDY)) return [];
      return new Promise((resolve, reject) => {
          const request = db.transaction(STORE_CHARACTER_STUDY, 'readonly').objectStore(STORE_CHARACTER_STUDY).getAll();
          request.onsuccess = () => resolve((request.result || []).sort((a: CharacterStudySession, b: CharacterStudySession) => b.updatedAt - a.updatedAt));
          request.onerror = () => reject(request.error);
      });
  },

  saveCharacterStudySession: async (session: CharacterStudySession): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_CHARACTER_STUDY, 'readwrite');
      transaction.objectStore(STORE_CHARACTER_STUDY).put(session);
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
      });
  },

  deleteCharacterStudySession: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_CHARACTER_STUDY, 'readwrite');
      transaction.objectStore(STORE_CHARACTER_STUDY).delete(id);
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
      });
  },

  // --- Quiz / Practice Book ---
  getAllQuizzes: async (): Promise<QuizSession[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_QUIZZES)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_QUIZZES, 'readonly');
          const store = transaction.objectStore(STORE_QUIZZES);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveQuiz: async (quiz: QuizSession): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_QUIZZES, 'readwrite');
      transaction.objectStore(STORE_QUIZZES).put(quiz);
      return transactionDone(transaction, 'saveQuiz');
  },

  updateQuiz: (id: string, update: (current: QuizSession) => QuizSession | null): Promise<QuizSession | null> =>
      updateStoredRow<QuizSession>(STORE_QUIZZES, id, update, 'updateQuiz'),

  deleteQuiz: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_QUIZZES, 'readwrite');
      transaction.objectStore(STORE_QUIZZES).delete(id);
      return transactionDone(transaction, 'deleteQuiz');
  },

  getAllGames: async (): Promise<GameSession[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_GAMES)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_GAMES, 'readonly');
          const store = transaction.objectStore(STORE_GAMES);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveGame: async (game: GameSession): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_GAMES, 'readwrite');
      transaction.objectStore(STORE_GAMES).put({ ...game, widgetDigest: gameWidgetDigest(game) });
      return transactionDone(transaction, 'saveGame');
  },

  updateGame: (id: string, update: (current: GameSession) => GameSession | null): Promise<GameSession | null> =>
      updateStoredRow<GameSession>(STORE_GAMES, id, current => {
          const next = update(current);
          return next && { ...next, widgetDigest: gameWidgetDigest(next) };
      }, 'updateGame'),

  deleteGame: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_GAMES, 'readwrite');
      transaction.objectStore(STORE_GAMES).delete(id);
      return transactionDone(transaction, 'deleteGame');
  },

  // --- 剧本杀模板与对局 ---
  getMurderMysteryScripts: async (): Promise<MurderMysteryScript[]> => {
      const db = await openDB();
      return idbRequest(db.transaction(STORE_MURDER_MYSTERY_SCRIPTS, 'readonly').objectStore(STORE_MURDER_MYSTERY_SCRIPTS).getAll());
  },
  saveMurderMysteryScript: async (script: MurderMysteryScript): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_MURDER_MYSTERY_SCRIPTS, 'readwrite');
      tx.objectStore(STORE_MURDER_MYSTERY_SCRIPTS).put(script);
      await idbTransaction(tx);
  },
  deleteMurderMysteryScript: async (id: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_MURDER_MYSTERY_SCRIPTS, 'readwrite');
      tx.objectStore(STORE_MURDER_MYSTERY_SCRIPTS).delete(id);
      await idbTransaction(tx);
  },
  getMurderMysterySessions: async (): Promise<MurderMysterySession[]> => {
      const db = await openDB();
      return (await idbRequest<MurderMysterySession[]>(db.transaction(STORE_MURDER_MYSTERY_SESSIONS, 'readonly').objectStore(STORE_MURDER_MYSTERY_SESSIONS).getAll())).map(normalizeMurderMysterySession);
  },
  getMurderMysterySession: async (id: string): Promise<MurderMysterySession | undefined> => {
      const db = await openDB();
      const session = await idbRequest<MurderMysterySession | undefined>(db.transaction(STORE_MURDER_MYSTERY_SESSIONS, 'readonly').objectStore(STORE_MURDER_MYSTERY_SESSIONS).get(id));
      return session ? normalizeMurderMysterySession(session) : undefined;
  },
  getMurderMysteryEvents: async (sessionId: string): Promise<MurderMysteryEvent[]> => {
      const db = await openDB();
      const events = await idbRequest<MurderMysteryEvent[]>(db.transaction(STORE_MURDER_MYSTERY_EVENTS, 'readonly').objectStore(STORE_MURDER_MYSTERY_EVENTS).index('sessionId').getAll(sessionId));
      return events.sort((a, b) => a.revision - b.revision);
  },
  createMurderMysterySession: async (session: MurderMysterySession, initial: Array<Pick<MurderMysteryEvent, 'channel' | 'audienceIds' | 'speechMode' | 'content' | 'action' | 'grantId'>>): Promise<MurderMysterySession> => {
      const db = await openDB();
      const tx = db.transaction([STORE_MURDER_MYSTERY_SESSIONS, STORE_MURDER_MYSTERY_EVENTS], 'readwrite');
      const events = tx.objectStore(STORE_MURDER_MYSTERY_EVENTS);
      let revision = 0;
      for (const grant of initial) events.add({ ...grant, id: crypto.randomUUID(), sessionId: session.id, revision: ++revision, timestamp: Date.now() } satisfies MurderMysteryEvent);
      const saved = { ...session, revision, updatedAt: Date.now(),
          grantedClueIds: initial.filter(item => item.action === 'grant_clue').map(item => item.grantId!),
          grantedDeliverableIds: initial.filter(item => item.action === 'grant_deliverable').map(item => item.grantId!),
          grantedAbilityIds: initial.filter(item => item.action === 'grant_ability').map(item => item.grantId!) };
      tx.objectStore(STORE_MURDER_MYSTERY_SESSIONS).add(saved);
      await idbTransaction(tx);
      return saved;
  },
  appendMurderMysteryEvent: async (sessionId: string, expectedRevision: number, draft: Omit<MurderMysteryEvent, 'id' | 'sessionId' | 'revision' | 'timestamp'>, strategyNote?: { charId: string; text: string }): Promise<MurderMysterySession> => {
      const db = await openDB();
      const tx = db.transaction([STORE_MURDER_MYSTERY_SESSIONS, STORE_MURDER_MYSTERY_EVENTS], 'readwrite');
      const sessions = tx.objectStore(STORE_MURDER_MYSTERY_SESSIONS);
      const current = await idbRequest<MurderMysterySession | undefined>(sessions.get(sessionId));
      if (!current || current.revision !== expectedRevision || current.status === 'ended' || (current.participation && current.status === 'preparation' && draft.channel === 'public_table')) { tx.abort(); throw new Error('对局已经变化、尚未正式开始或已结束，请刷新后重试'); }
      const revision = current.revision + 1;
      tx.objectStore(STORE_MURDER_MYSTERY_EVENTS).add({ ...draft, id: crypto.randomUUID(), sessionId, revision, timestamp: Date.now() } satisfies MurderMysteryEvent);
      const next = { ...current, revision, updatedAt: Date.now(),
          status: !current.participation && draft.channel === 'public_table' && current.status === 'preparation' ? 'playing' as const : current.status,
          strategyNotes: strategyNote ? { ...current.strategyNotes, [strategyNote.charId]: strategyNote.text } : current.strategyNotes };
      sessions.put(next);
      await idbTransaction(tx);
      return next;
  },
  applyMurderMysteryCommand: async (sessionId: string, expectedRevision: number, command: MurderMysteryCommand): Promise<MurderMysterySession> => {
      const db = await openDB();
      const tx = db.transaction([STORE_MURDER_MYSTERY_SESSIONS, STORE_MURDER_MYSTERY_EVENTS], 'readwrite');
      const sessions = tx.objectStore(STORE_MURDER_MYSTERY_SESSIONS);
      const current = await idbRequest<MurderMysterySession | undefined>(sessions.get(sessionId));
      if (!current || current.revision !== expectedRevision) { tx.abort(); throw new Error('对局已经变化，请刷新后重试'); }
      let planned: ReturnType<typeof planMurderMysteryCommand>;
      const correctionTarget = command.type === 'correct_speech_mode'
          ? await idbRequest<MurderMysteryEvent | undefined>(tx.objectStore(STORE_MURDER_MYSTERY_EVENTS).get(command.eventId)) : undefined;
      try { planned = planMurderMysteryCommand(current, command, correctionTarget ? [correctionTarget] : []); }
      catch (error) { tx.abort(); throw error; }
      const store = tx.objectStore(STORE_MURDER_MYSTERY_EVENTS);
      let revision = current.revision;
      const now = Date.now();
      for (const event of planned.events) store.add({ ...event, id: crypto.randomUUID(), sessionId, revision: ++revision, timestamp: now } satisfies MurderMysteryEvent);
      const next = { ...planned.session, revision, updatedAt: now };
      sessions.put(next);
      await idbTransaction(tx);
      return next;
  },
  writebackMurderMysteryReality: async (sessionId: string, charId: string): Promise<{ written: boolean; character: CharacterProfile }> => {
      const db = await openDB();
      const tx = db.transaction([STORE_MURDER_MYSTERY_SESSIONS, STORE_MURDER_MYSTERY_EVENTS, STORE_CHARACTERS, STORE_MESSAGES], 'readwrite');
      const done = idbTransaction(tx);
      const sessionStore = tx.objectStore(STORE_MURDER_MYSTERY_SESSIONS);
      const characterStore = tx.objectStore(STORE_CHARACTERS);
      const messageStore = tx.objectStore(STORE_MESSAGES);
      const session = await idbRequest<MurderMysterySession | undefined>(sessionStore.get(sessionId));
      const character = await idbRequest<CharacterProfile | undefined>(characterStore.get(charId));
      if (!session || session.status !== 'ended' || ![...Object.values(session.seats), ...(session.participation?.investigatorCharId ? [session.participation.investigatorCharId] : [])].includes(charId) || !character) {
          tx.abort(); void done.catch(() => undefined); throw new Error('仅已结算对局中的现有玩家可写回现实');
      }
      if (session.realityWritebackCharIds?.includes(charId)) { await done; return { written: false, character }; }
      const summary = buildMysteryRealitySummary(session, charId);
      const memoryId = `mem-murder-mystery-${sessionId}-${charId}`;
      const memories = [...(character.memories || []).filter(memory => memory.id !== memoryId),
          { id: memoryId, date: getLocalDateKey(new Date()), summary, mood: 'playful' }];
      const existing = await idbRequest<Message[]>(messageStore.index('charId').getAll(charId));
      if (!existing.some(message => message.metadata?.source === 'murder_mystery' && message.metadata?.murderMysterySessionId === sessionId)) {
          messageStore.add({ charId, role: 'assistant', type: 'text', content: summary, timestamp: Date.now(),
              metadata: { source: 'murder_mystery', murderMysterySessionId: sessionId } });
      }
      const updated = { ...character, memories };
      characterStore.put(updated);
      const revision = session.revision + 1;
      sessionStore.put({ ...session, revision, updatedAt: Date.now(),
          realityWritebackCharIds: [...(session.realityWritebackCharIds || []), charId] });
      tx.objectStore(STORE_MURDER_MYSTERY_EVENTS).add({ id: crypto.randomUUID(), sessionId, revision,
          timestamp: Date.now(), channel: 'host_system', audienceIds: [], speechMode: 'system',
          content: `主持人已明确选择为玩家 ${charId} 写回共同游戏经历。`, action: 'reality_writeback' } satisfies MurderMysteryEvent);
      await done;
      return { written: true, character: updated };
  },

  // --- 聊愈：独立会话与用户中心共享记忆 ---
  getHealingSessions: async (): Promise<HealingSession[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_HEALING_SESSIONS)) return [];
      const rows = await idbRequest(db.transaction(STORE_HEALING_SESSIONS, 'readonly').objectStore(STORE_HEALING_SESSIONS).getAll()) as HealingSession[];
      return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  getHealingSession: async (id: string): Promise<HealingSession | undefined> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_HEALING_SESSIONS)) return undefined;
      return idbRequest(db.transaction(STORE_HEALING_SESSIONS, 'readonly').objectStore(STORE_HEALING_SESSIONS).get(id));
  },

  saveHealingSession: async (session: HealingSession): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_HEALING_SESSIONS, 'readwrite');
      tx.objectStore(STORE_HEALING_SESSIONS).put(session);
      await idbTransaction(tx);
  },

  saveHealingMessage: async (
      message: Omit<HealingMessage, 'id' | 'timestamp'> & { id?: number; timestamp?: number },
  ): Promise<number> => {
      const db = await openDB();
      const tx = db.transaction(STORE_HEALING_MESSAGES, 'readwrite');
      const record = { ...message, timestamp: message.timestamp ?? Date.now() };
      const request = message.id === undefined
          ? tx.objectStore(STORE_HEALING_MESSAGES).add(record)
          : tx.objectStore(STORE_HEALING_MESSAGES).put(record);
      const done = idbTransaction(tx);
      const id = Number(await idbRequest(request));
      await done;
      return id;
  },

  getHealingMessages: async (sessionId: string): Promise<HealingMessage[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_HEALING_MESSAGES)) return [];
      const store = db.transaction(STORE_HEALING_MESSAGES, 'readonly').objectStore(STORE_HEALING_MESSAGES);
      const rows = await idbRequest(store.index('sessionId').getAll(IDBKeyRange.only(sessionId))) as HealingMessage[];
      return rows.sort((a, b) => a.timestamp - b.timestamp || a.id - b.id);
  },

  getHealingMemoryNodes: async (): Promise<HealingMemoryNode[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_HEALING_MEMORY_NODES)) return [];
      return idbRequest(db.transaction(STORE_HEALING_MEMORY_NODES, 'readonly').objectStore(STORE_HEALING_MEMORY_NODES).getAll());
  },

  getHealingMemoryNode: async (id: string): Promise<HealingMemoryNode | undefined> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_HEALING_MEMORY_NODES)) return undefined;
      return idbRequest(db.transaction(STORE_HEALING_MEMORY_NODES, 'readonly').objectStore(STORE_HEALING_MEMORY_NODES).get(id));
  },

  saveHealingMemoryNode: async (node: HealingMemoryNode): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_HEALING_MEMORY_NODES, 'readwrite');
      tx.objectStore(STORE_HEALING_MEMORY_NODES).put(node);
      await idbTransaction(tx);
  },

  getHealingMemoryVectors: async (): Promise<HealingMemoryVector[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_HEALING_MEMORY_VECTORS)) return [];
      return idbRequest(db.transaction(STORE_HEALING_MEMORY_VECTORS, 'readonly').objectStore(STORE_HEALING_MEMORY_VECTORS).getAll());
  },

  saveHealingMemoryVector: async (row: HealingMemoryVector): Promise<void> => {
      const db = await openDB();
      const source = row.vector instanceof Float32Array
          ? row.vector
          : row.vector instanceof Uint8Array
              ? new Float32Array(row.vector.buffer.slice(row.vector.byteOffset, row.vector.byteOffset + row.vector.byteLength))
              : new Float32Array(row.vector);
      const vector = new Uint8Array(source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength));
      const tx = db.transaction(STORE_HEALING_MEMORY_VECTORS, 'readwrite');
      tx.objectStore(STORE_HEALING_MEMORY_VECTORS).put({ ...row, dimensions: source.length, vector });
      await idbTransaction(tx);
  },

  deleteHealingMemory: async (memoryId: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction([STORE_HEALING_MEMORY_NODES, STORE_HEALING_MEMORY_VECTORS], 'readwrite');
      tx.objectStore(STORE_HEALING_MEMORY_NODES).delete(memoryId);
      tx.objectStore(STORE_HEALING_MEMORY_VECTORS).delete(memoryId);
      await idbTransaction(tx);
  },

  // --- 只做一个改变：五表快照在同一个事务里读写 ---
  getOneChangeSnapshotData: async (): Promise<{
      changes: OneChangeItem[];
      records: OneChangeRecord[];
      standardVersions: OneChangeStandardVersion[];
      stateEvents: OneChangeStateEvent[];
      settings?: OneChangeSettings;
  }> => {
      const db = await openDB();
      const names = [
          STORE_ONE_CHANGE_CHANGES,
          STORE_ONE_CHANGE_RECORDS,
          STORE_ONE_CHANGE_STANDARD_VERSIONS,
          STORE_ONE_CHANGE_STATE_EVENTS,
          STORE_ONE_CHANGE_SETTINGS,
      ].filter(name => db.objectStoreNames.contains(name));
      if (names.length < 5) return { changes: [], records: [], standardVersions: [], stateEvents: [] };
      const tx = db.transaction(names, 'readonly');
      const [changes, records, standardVersions, stateEvents, settings] = await Promise.all([
          idbRequest(tx.objectStore(STORE_ONE_CHANGE_CHANGES).getAll()) as Promise<OneChangeItem[]>,
          idbRequest(tx.objectStore(STORE_ONE_CHANGE_RECORDS).getAll()) as Promise<OneChangeRecord[]>,
          idbRequest(tx.objectStore(STORE_ONE_CHANGE_STANDARD_VERSIONS).getAll()) as Promise<OneChangeStandardVersion[]>,
          idbRequest(tx.objectStore(STORE_ONE_CHANGE_STATE_EVENTS).getAll()) as Promise<OneChangeStateEvent[]>,
          idbRequest(tx.objectStore(STORE_ONE_CHANGE_SETTINGS).get('main')) as Promise<OneChangeSettings | undefined>,
      ]);
      return { changes, records, standardVersions, stateEvents, settings };
  },

  saveOneChangeSnapshotData: async (snapshot: {
      changes: OneChangeItem[];
      records: OneChangeRecord[];
      standardVersions: OneChangeStandardVersion[];
      stateEvents: OneChangeStateEvent[];
      settings: OneChangeSettings;
  }): Promise<void> => {
      const db = await openDB();
      const names = [
          STORE_ONE_CHANGE_CHANGES,
          STORE_ONE_CHANGE_RECORDS,
          STORE_ONE_CHANGE_STANDARD_VERSIONS,
          STORE_ONE_CHANGE_STATE_EVENTS,
          STORE_ONE_CHANGE_SETTINGS,
      ];
      const tx = db.transaction(names, 'readwrite');
      for (const name of names) tx.objectStore(name).clear();
      for (const row of snapshot.changes) tx.objectStore(STORE_ONE_CHANGE_CHANGES).put(row);
      for (const row of snapshot.records) tx.objectStore(STORE_ONE_CHANGE_RECORDS).put(row);
      for (const row of snapshot.standardVersions) tx.objectStore(STORE_ONE_CHANGE_STANDARD_VERSIONS).put(row);
      for (const row of snapshot.stateEvents) tx.objectStore(STORE_ONE_CHANGE_STATE_EVENTS).put(row);
      tx.objectStore(STORE_ONE_CHANGE_SETTINGS).put(snapshot.settings);
      await idbTransaction(tx);
  },

  getAllWorldbooks: async (): Promise<Worldbook[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_WORLDBOOKS)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_WORLDBOOKS, 'readonly');
          const store = transaction.objectStore(STORE_WORLDBOOKS);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveWorldbook: async (book: Worldbook): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_WORLDBOOKS, 'readwrite');
      transaction.objectStore(STORE_WORLDBOOKS).put(book);
  },

  deleteWorldbook: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_WORLDBOOKS, 'readwrite');
      transaction.objectStore(STORE_WORLDBOOKS).delete(id);
      return transactionDone(transaction, 'deleteWorldbook');
  },

  // Read current records and update the library + mounted caches atomically.
  // Never loop updateWorldbook with a captured React character snapshot.
  mutateWorldbooks: async (ids: string[], updates: Partial<Worldbook> | null | 'refreshMounts'): Promise<{ books: Worldbook[]; characters: CharacterProfile[] }> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction([STORE_WORLDBOOKS, STORE_CHARACTERS], 'readwrite');
          const library = tx.objectStore(STORE_WORLDBOOKS);
          const charactersStore = tx.objectStore(STORE_CHARACTERS);
          const targets = new Set(ids);
          const books: Worldbook[] = [];
          const changedCharacters: CharacterProfile[] = [];
          const request = library.getAll();
          request.onsuccess = () => {
              for (const book of request.result as Worldbook[]) {
                  if (!targets.has(book.id)) continue;
                  if (updates === null) library.delete(book.id);
                  else if (updates === 'refreshMounts') books.push(book);
                  else {
                      const next = { ...book, ...updates, id: book.id, createdAt: book.createdAt, updatedAt: Date.now() };
                      books.push(next);
                      library.put(next);
                  }
              }
              const replacements = new Map(books.map(book => [book.id, toMountedWorldbook(book)]));
              const chars = charactersStore.getAll();
              chars.onsuccess = () => {
                  for (const char of chars.result as CharacterProfile[]) {
                      const mounted = char.mountedWorldbooks || [];
                      if (updates === 'refreshMounts' && !mounted.some(entry => worldbookSwitchesDiffer(entry, replacements.get(entry.id)))) continue;
                      if (!mounted.some(book => updates === null ? targets.has(book.id) : replacements.has(book.id))) continue;
                      const next = { ...char, mountedWorldbooks: updates === null
                          ? mounted.filter(book => !targets.has(book.id))
                          : mounted.map(book => {
                              const replacement = replacements.get(book.id);
                              return replacement ? { ...replacement, ...(book.mountPaused === true ? { mountPaused: true } : {}) } : book;
                          }) };
                      changedCharacters.push(next);
                      charactersStore.put(next);
                  }
              };
          };
          tx.oncomplete = () => {
              for (const char of changedCharacters) scheduleCharacterSafetySnapshot(SESSION_SPACE_ID, withoutRuntimeRecall(char));
              resolve({ books, characters: changedCharacters });
          };
          tx.onerror = () => reject(tx.error || new Error('世界书保存失败'));
          tx.onabort = () => reject(tx.error || new Error('世界书保存已撤销'));
      });
  },

  // 新增一条世界书并挂给一个角色：库和这个角色的挂载缓存在同一个事务里写，角色读的是事务里的最新一份。
  // 角色不在了整笔不写，返回 null；否则返回改过的角色，调用方据此只把 mountedWorldbooks 并进内存。
  addWorldbookMounted: async (book: Worldbook, charId: string): Promise<CharacterProfile | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction([STORE_WORLDBOOKS, STORE_CHARACTERS], 'readwrite');
          const charactersStore = tx.objectStore(STORE_CHARACTERS);
          let changed = null as CharacterProfile | null;
          const request = charactersStore.get(charId);
          request.onsuccess = () => {
              const char = request.result as CharacterProfile | undefined;
              if (!char) return;
              changed = { ...char, mountedWorldbooks: upsertMountedWorldbooks(char.mountedWorldbooks, [book]) };
              tx.objectStore(STORE_WORLDBOOKS).put(book);
              charactersStore.put(changed);
          };
          tx.oncomplete = () => {
              if (changed) scheduleCharacterSafetySnapshot(SESSION_SPACE_ID, withoutRuntimeRecall(changed));
              resolve(changed);
          };
          tx.onerror = () => reject(tx.error || new Error('世界书保存失败'));
          tx.onabort = () => reject(tx.error || new Error('世界书保存已撤销'));
      });
  },

  // At startup and after restore these two lists are already in memory. Only open a
  // write transaction when a matching library entry and its mounted switches disagree.
  repairMountedWorldbookSwitches: async (chars: CharacterProfile[], books: Worldbook[]): Promise<Map<string, CharacterProfile>> => {
      const byId = new Map(books.map(book => [book.id, book]));
      const stale = new Set<string>();
      const candidates = new Set<string>();
      for (const char of chars) {
          for (const entry of char.mountedWorldbooks || []) {
              if (worldbookSwitchesDiffer(entry, byId.get(entry.id))) {
                  stale.add(entry.id);
                  candidates.add(char.id);
              }
          }
      }
      if (!stale.size) return new Map<string, CharacterProfile>();
      const refreshed = await DB.mutateWorldbooks([...stale], 'refreshMounts');
      const current = new Map(refreshed.characters.map(char => [char.id, withoutRuntimeRecall(char)]));
      // Another tab may already have repaired the row before our transaction.
      for (const id of candidates) if (!current.has(id)) {
          const char = await DB.getCharacter(id);
          if (char) current.set(id, char);
      }
      return current;
  },

  // --- 见面 · 剧情剧场 ---
  getStoryTheaters: async (): Promise<StoryTheaterEntry[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_STORY_THEATERS)) return [];
      return new Promise((resolve, reject) => {
          const request = db.transaction(STORE_STORY_THEATERS, 'readonly').objectStore(STORE_STORY_THEATERS).getAll();
          request.onsuccess = () => resolve((request.result || []).sort((a: StoryTheaterEntry, b: StoryTheaterEntry) => b.updatedAt - a.updatedAt));
          request.onerror = () => reject(request.error);
      });
  },

  saveStoryTheater: async (entry: StoryTheaterEntry): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_STORY_THEATERS, 'readwrite');
      transaction.objectStore(STORE_STORY_THEATERS).put(entry);
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('saveStoryTheater aborted'));
      });
  },

  deleteStoryTheater: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_STORY_THEATERS, 'readwrite');
      transaction.objectStore(STORE_STORY_THEATERS).delete(id);
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('deleteStoryTheater aborted'));
      });
  },

  getStoryTheaterPresets: async (): Promise<StoryTheaterPreset[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_STORY_THEATER_PRESETS)) return [];
      return new Promise((resolve, reject) => {
          const request = db.transaction(STORE_STORY_THEATER_PRESETS, 'readonly').objectStore(STORE_STORY_THEATER_PRESETS).getAll();
          request.onsuccess = () => resolve((request.result || []).sort((a: StoryTheaterPreset, b: StoryTheaterPreset) => b.updatedAt - a.updatedAt));
          request.onerror = () => reject(request.error);
      });
  },

  saveStoryTheaterPreset: async (preset: StoryTheaterPreset): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_STORY_THEATER_PRESETS, 'readwrite');
      transaction.objectStore(STORE_STORY_THEATER_PRESETS).put(preset);
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('saveStoryTheaterPreset aborted'));
      });
  },

  deleteStoryTheaterPreset: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_STORY_THEATER_PRESETS, 'readwrite');
      transaction.objectStore(STORE_STORY_THEATER_PRESETS).delete(id);
      return transactionDone(transaction, 'deleteStoryTheaterPreset');
  },

  getStoryTheaterMasks: async (): Promise<StoryTheaterMask[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_STORY_THEATER_MASKS)) return [];
      return new Promise((resolve, reject) => {
          const request = db.transaction(STORE_STORY_THEATER_MASKS, 'readonly').objectStore(STORE_STORY_THEATER_MASKS).getAll();
          request.onsuccess = () => resolve((request.result || []).sort((a: StoryTheaterMask, b: StoryTheaterMask) => b.updatedAt - a.updatedAt));
          request.onerror = () => reject(request.error);
      });
  },

  saveStoryTheaterMask: async (mask: StoryTheaterMask): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_STORY_THEATER_MASKS, 'readwrite');
      transaction.objectStore(STORE_STORY_THEATER_MASKS).put(mask);
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('saveStoryTheaterMask aborted'));
      });
  },

  deleteStoryTheaterMask: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_STORY_THEATER_MASKS, 'readwrite');
      transaction.objectStore(STORE_STORY_THEATER_MASKS).delete(id);
      return transactionDone(transaction, 'deleteStoryTheaterMask');
  },

  // ─── 自定义 App（docs/custom-apps.md「数据」）──────────────────
  // 数据表的方法都只按传进来的 appId 取自己那一段，没有跨 App 读写的入口。

  getCustomApps: async (): Promise<InstalledCustomApp[]> => {
      const db = await openDB();
      return requestResult(db.transaction(STORE_CUSTOM_APPS, 'readonly').objectStore(STORE_CUSTOM_APPS).getAll());
  },

  getCustomApp: async (id: string): Promise<InstalledCustomApp | undefined> => {
      const db = await openDB();
      return requestResult(db.transaction(STORE_CUSTOM_APPS, 'readonly').objectStore(STORE_CUSTOM_APPS).get(id));
  },

  saveCustomApp: async (app: InstalledCustomApp): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_CUSTOM_APPS, 'readwrite');
      tx.objectStore(STORE_CUSTOM_APPS).put(app);
      return transactionDone(tx, 'saveCustomApp');
  },

  /** 卸载：包、它的全部数据和写入记录在同一个事务里删，不会留下没有主人的数据。写进主应用的数据留着。 */
  deleteCustomApp: async (id: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction([STORE_CUSTOM_APPS, STORE_CUSTOM_APP_DATA, STORE_CUSTOM_APP_WRITES], 'readwrite');
      tx.objectStore(STORE_CUSTOM_APPS).delete(id);
      tx.objectStore(STORE_CUSTOM_APP_DATA).delete(customAppDataRange(id));
      const cursorRequest = tx.objectStore(STORE_CUSTOM_APP_WRITES).index('appId').openCursor(IDBKeyRange.only(id));
      cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          cursor.delete();
          cursor.continue();
      };
      return transactionDone(tx, 'deleteCustomApp');
  },

  saveCustomAppWrite: async (record: CustomAppWriteRecord): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_CUSTOM_APP_WRITES, 'readwrite');
      tx.objectStore(STORE_CUSTOM_APP_WRITES).put(record);
      return transactionDone(tx, 'saveCustomAppWrite');
  },

  getCustomAppWrite: async (id: string): Promise<CustomAppWriteRecord | undefined> => {
      const db = await openDB();
      return requestResult(db.transaction(STORE_CUSTOM_APP_WRITES, 'readonly').objectStore(STORE_CUSTOM_APP_WRITES).get(id));
  },

  getCustomAppWrites: async (appId: string): Promise<CustomAppWriteRecord[]> => {
      const db = await openDB();
      return requestResult(db.transaction(STORE_CUSTOM_APP_WRITES, 'readonly').objectStore(STORE_CUSTOM_APP_WRITES).index('appId').getAll(IDBKeyRange.only(appId)));
  },

  /** 在同一个事务里读出一笔写入记录、改完写回；记录不在就什么都不做，返回 false。 */
  updateCustomAppWrite: async (id: string, change: (record: CustomAppWriteRecord) => CustomAppWriteRecord): Promise<boolean> => {
      const db = await openDB();
      const tx = db.transaction(STORE_CUSTOM_APP_WRITES, 'readwrite');
      const store = tx.objectStore(STORE_CUSTOM_APP_WRITES);
      let found = false;
      const request = store.get(id);
      request.onsuccess = () => {
          if (!request.result) return;
          found = true;
          store.put(change(request.result));
      };
      await transactionDone(tx, 'updateCustomAppWrite');
      return found;
  },

  getCustomAppData: async (appId: string, key: string): Promise<CustomAppDataRecord | undefined> => {
      const db = await openDB();
      return requestResult(db.transaction(STORE_CUSTOM_APP_DATA, 'readonly').objectStore(STORE_CUSTOM_APP_DATA).get([appId, key]));
  },

  putCustomAppData: async (record: CustomAppDataRecord): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_CUSTOM_APP_DATA, 'readwrite');
      tx.objectStore(STORE_CUSTOM_APP_DATA).put(record);
      return transactionDone(tx, 'putCustomAppData');
  },

  deleteCustomAppData: async (appId: string, key: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_CUSTOM_APP_DATA, 'readwrite');
      tx.objectStore(STORE_CUSTOM_APP_DATA).delete([appId, key]);
      return transactionDone(tx, 'deleteCustomAppData');
  },

  listCustomAppDataKeys: async (appId: string): Promise<string[]> => {
      const db = await openDB();
      const keys = await requestResult(db.transaction(STORE_CUSTOM_APP_DATA, 'readonly').objectStore(STORE_CUSTOM_APP_DATA).getAllKeys(customAppDataRange(appId)));
      return keys.map(key => (key as [string, string])[1]);
  },

  clearCustomAppData: async (appId: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_CUSTOM_APP_DATA, 'readwrite');
      tx.objectStore(STORE_CUSTOM_APP_DATA).delete(customAppDataRange(appId));
      return transactionDone(tx, 'clearCustomAppData');
  },

  /** 这个 App 全部记录的 size 之和。用游标逐条累加，配额上限是几百 MB，不整段读进内存。 */
  getCustomAppDataUsage: async (appId: string): Promise<number> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          let used = 0;
          const request = db.transaction(STORE_CUSTOM_APP_DATA, 'readonly').objectStore(STORE_CUSTOM_APP_DATA).openCursor(customAppDataRange(appId));
          request.onsuccess = () => {
              const cursor = request.result;
              if (!cursor) return resolve(used);
              used += (cursor.value as CustomAppDataRecord).size;
              cursor.continue();
          };
          request.onerror = () => reject(request.error);
      });
  },

  getAllNovels: async (): Promise<NovelBook[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_NOVELS)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_NOVELS, 'readonly');
          const store = transaction.objectStore(STORE_NOVELS);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  // 续写可能在编辑设定期间完成。始终从同一读写事务取最新书稿，只合并本次改动。
  updateNovel: async (id: string, updates: NovelUpdate): Promise<NovelBook> => {
      const db = await openDB();
      const tx = db.transaction(STORE_NOVELS, 'readwrite');
      const store = tx.objectStore(STORE_NOVELS);
      const request = store.get(id);
      let updated: NovelBook | undefined;
      request.onsuccess = () => {
          const current: NovelBook | undefined = request.result;
          if (!current) return;
          const patch = typeof updates === 'function' ? updates(current) : updates;
          updated = { ...current, ...patch, id, lastActiveAt: Date.now() };
          store.put(updated);
      };
      await transactionDone(tx, 'updateNovel');
      if (!updated) throw new Error('书稿已不存在');
      return updated;
  },

  saveNovel: async (novel: NovelBook): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_NOVELS, 'readwrite');
      transaction.objectStore(STORE_NOVELS).put(novel);
      return transactionDone(transaction, 'saveNovel');
  },

  updateNovel: async (id: string, update: NovelBookUpdate): Promise<Partial<NovelBook>> => {
      const db = await openDB();
      const tx = db.transaction(STORE_NOVELS, 'readwrite');
      const store = tx.objectStore(STORE_NOVELS);
      const book = await idbRequest<NovelBook | undefined>(store.get(id));
      if (!book) throw new Error('书稿已删除');
      const patch = { ...(typeof update === 'function' ? update(book) : update), lastActiveAt: Date.now() };
      store.put({ ...book, ...patch });
      await idbTransaction(tx);
      return patch;
  },

  deleteNovel: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_NOVELS, 'readwrite');
      transaction.objectStore(STORE_NOVELS).delete(id);
      return transactionDone(transaction, 'deleteNovel');
  },

  // --- VR World 「彼方」 全局小说库 ---
  getVRLibraryCategories: async (): Promise<VRLibraryCategory[]> => {
      const db = await openDB();
      const rows = await readLocalCursor<{ categories?: VRLibraryCategory[] }>(db, STORE_VR_SETTINGS, { query: VR_LIBRARY_RECORD, limit: 1 });
      return rows[0]?.categories || [];
  },

  editVRLibrary: async (edit: LibraryEdit): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction([STORE_VR_SETTINGS, STORE_VR_NOVELS], 'readwrite');
          const settings = tx.objectStore(STORE_VR_SETTINGS), books = tx.objectStore(STORE_VR_NOVELS);
          const categoryRequest = settings.get(VR_LIBRARY_RECORD), novelRequest = books.getAll();
          let ready = 0;
          let failure: unknown;
          const apply = () => {
              if (++ready !== 2) return;
              try {
                  const result = editLibrary(categoryRequest.result?.categories || [], novelRequest.result || [], edit);
                  settings.put({ id: VR_LIBRARY_RECORD, categories: result.categories });
                  for (const novel of result.changed) books.put(novel);
              } catch (error) { failure = error; tx.abort(); }
          };
          categoryRequest.onsuccess = apply;
          novelRequest.onsuccess = apply;
          tx.oncomplete = () => resolve();
          tx.onerror = tx.onabort = () => reject(failure || tx.error || new Error('书库分类保存失败'));
      });
  },

  getVRNovelSummaries: async (): Promise<import('../types').VRWorldNovelSummary[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_NOVELS)) return [];
      return readLocalCursor<import('../types').VRWorldNovelSummary>(db, STORE_VR_NOVELS, {
          map: (book: VRWorldNovel) => {
              if (!book || !Array.isArray(book.segments)) throw new Error('书库中有无法读取的旧书目，请保留备份后重试');
              const { segments, ...metadata } = book;
              return { ...metadata, segmentCount: segments.length };
          },
      });
  },

  getVRNovel: async (id: string): Promise<VRWorldNovel | undefined> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_VR_NOVELS, 'readonly');
          const request = tx.objectStore(STORE_VR_NOVELS).get(id);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
          tx.onabort = () => reject(tx.error || new Error('书籍读取中断'));
      });
  },

  getVRNovels: async (): Promise<VRWorldNovel[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_NOVELS)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_VR_NOVELS, 'readonly');
          const request = transaction.objectStore(STORE_VR_NOVELS).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveVRNovel: async (novel: VRWorldNovel): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_VR_NOVELS, 'readwrite');
          transaction.objectStore(STORE_VR_NOVELS).put(novel);
          transaction.oncomplete = () => resolve();
          transaction.onerror = transaction.onabort = () => reject(transaction.error || new Error('书籍保存失败'));
      });
  },

  deleteVRNovel: async (id: string): Promise<void> => {
      const db = await openDB();
      // 删书时连带删掉这本书的全部批注
      const annIds: string[] = await new Promise((resolve) => {
          if (!db.objectStoreNames.contains(STORE_VR_ANNOTATIONS)) return resolve([]);
          const tx = db.transaction(STORE_VR_ANNOTATIONS, 'readonly');
          const idx = tx.objectStore(STORE_VR_ANNOTATIONS).index('novelId');
          const req = idx.getAll(id);
          req.onsuccess = () => resolve((req.result || []).map((a: VRNovelAnnotation) => a.id));
          req.onerror = () => resolve([]);
      });
      const tx = db.transaction([STORE_VR_NOVELS, STORE_VR_ANNOTATIONS], 'readwrite');
      tx.objectStore(STORE_VR_NOVELS).delete(id);
      const annStore = tx.objectStore(STORE_VR_ANNOTATIONS);
      for (const aid of annIds) annStore.delete(aid);
      return transactionDone(tx, 'deleteVRNovel');
  },

  // --- VR World 小说批注 ---
  restoreVRLibraryCardSources: async (id: number, charId: string): Promise<{ message?: Message; restored: boolean }> => {
      const db = await openDB();
      const tx = db.transaction([STORE_MESSAGES, STORE_VR_NOVELS, STORE_VR_ANNOTATIONS], 'readwrite');
      const store = tx.objectStore(STORE_MESSAGES);
      const request = store.get(id);
      const result: { message?: Message; restored: boolean } = { restored: false };
      request.onsuccess = () => {
          const card = request.result as Message | undefined;
          if (!isLibraryVRCard(card) || card.charId !== charId || card.role !== 'assistant' || card.groupId) return;
          if (card.metadata.readingTotalSegments !== undefined) { result.message = card; return; }
          const book = tx.objectStore(STORE_VR_NOVELS).get(card.metadata.novelId!);
          book.onsuccess = () => {
              if (!book.result) return;
              const notes = tx.objectStore(STORE_VR_ANNOTATIONS).index('novelId').getAll(card.metadata.novelId!);
              notes.onsuccess = () => {
                  const updated = restoreLibraryCardSources(card, book.result, notes.result);
                  if (updated) { store.put(updated); result.message = updated; result.restored = true; }
              };
          };
      };
      await transactionDone(tx, 'restoreVRLibraryCardSources');
      return result;
  },

  getVRAnnotations: async (novelId?: string): Promise<VRNovelAnnotation[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_ANNOTATIONS)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_VR_ANNOTATIONS, 'readonly');
          const store = transaction.objectStore(STORE_VR_ANNOTATIONS);
          const request = novelId ? store.index('novelId').getAll(novelId) : store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveVRAnnotation: async (annotation: VRNovelAnnotation): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_VR_ANNOTATIONS, 'readwrite');
          transaction.objectStore(STORE_VR_ANNOTATIONS).put(annotation);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('批注保存失败'));
      });
  },

  deleteVRAnnotation: async (id: string): Promise<void> => {
      await DB.editVRAnnotation(id, null);
  },

  /** 编辑或删除书内单条批注，并同步对应读书动态卡片的摘要与悬空回应引用。 */
  editVRAnnotation: async (id: string, content: string | null): Promise<void> => {
      const cleaned = content === null ? null : stripLeakedAttrs(content).trim();
      if (cleaned !== null && !cleaned) throw new Error('批注内容不能为空');
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_ANNOTATIONS)) return;
      let touchedNovelId: string | undefined;
      await new Promise<void>((resolve, reject) => {
          const hasMsgStore = db.objectStoreNames.contains(STORE_MESSAGES);
          const tx = db.transaction(
              hasMsgStore ? [STORE_VR_ANNOTATIONS, STORE_MESSAGES] : [STORE_VR_ANNOTATIONS],
              'readwrite',
          );
          const annStore = tx.objectStore(STORE_VR_ANNOTATIONS);
          const msgStore = hasMsgStore ? tx.objectStore(STORE_MESSAGES) : null;
          const getReq = annStore.get(id);
          getReq.onsuccess = () => {
              const before = getReq.result as VRNovelAnnotation | undefined;
              if (!before) return;
              touchedNovelId = before.novelId;
              if (cleaned === null) {
                  annStore.delete(id);
                  const novelAnnsReq = annStore.index('novelId').getAll(before.novelId);
                  novelAnnsReq.onsuccess = () => {
                      const all = (novelAnnsReq.result || []) as VRNovelAnnotation[];
                      for (const item of stripDanglingAnnotationTargets(all, new Set([id]))) {
                          annStore.put(item);
                      }
                  };
              } else {
                  annStore.put({ ...before, content: cleaned });
              }

              if (msgStore && msgStore.indexNames.contains('charId_type')) {
                  const cardsReq = msgStore.index('charId_type').getAll(IDBKeyRange.only([before.authorId, 'vr_card']));
                  cardsReq.onsuccess = () => {
                      for (const card of (cardsReq.result || []) as Message[]) {
                          const updatedCard = syncAnnotationToLibraryCard(card, before, cleaned);
                          if (updatedCard) msgStore.put(updatedCard);
                      }
                  };
              }
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('批注保存失败'));
          tx.onabort = () => reject(tx.error || new Error('批注保存已取消'));
      });
      if (touchedNovelId && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(VR_ANNOTATIONS_UPDATED, {
              detail: { novelIds: [touchedNovelId], annotationId: id },
          }));
      }
  },

  // --- 捏脸系统自定义部件 ---
  getCustomCreatorParts: async (): Promise<CustomCreatorPart[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_CC_PARTS)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_CC_PARTS, 'readonly');
          const request = transaction.objectStore(STORE_CC_PARTS).getAll();
          request.onsuccess = () => resolve((request.result || []).sort((a: CustomCreatorPart, b: CustomCreatorPart) => a.createdAt - b.createdAt));
          request.onerror = () => reject(request.error);
      });
  },

  saveCustomCreatorPart: async (part: CustomCreatorPart): Promise<void> => {
      const db = await openDB();
      // 同 saveAsset：等事务落盘并把失败抛出去，配额不足时不再静默丢部件。
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_CC_PARTS, 'readwrite');
          transaction.objectStore(STORE_CC_PARTS).put(part);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('saveCustomCreatorPart transaction aborted'));
      });
  },

  deleteCustomCreatorPart: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_CC_PARTS, 'readwrite');
      transaction.objectStore(STORE_CC_PARTS).delete(id);
      return transactionDone(transaction, 'deleteCustomCreatorPart');
  },

  // --- 听歌房共享状态（单例 id='state'） ---
  getVRMusicRoom: async (): Promise<VRMusicRoomState | null> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_MUSIC)) return null;
      return new Promise((resolve) => {
          const transaction = db.transaction(STORE_VR_MUSIC, 'readonly');
          const request = transaction.objectStore(STORE_VR_MUSIC).get('state');
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => resolve(null);
      });
  },

  saveVRMusicRoom: async (state: VRMusicRoomState): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_VR_MUSIC, 'readwrite');
      transaction.objectStore(STORE_VR_MUSIC).put({ ...state, id: 'state' });
      return transactionDone(transaction, 'saveVRMusicRoom');
  },

  // --- 留言簿共享状态（单例 id='board'） ---
  getVRGuestbook: async (): Promise<VRGuestbookState | null> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_GUESTBOOK)) return null;
      return new Promise((resolve) => {
          const transaction = db.transaction(STORE_VR_GUESTBOOK, 'readonly');
          const request = transaction.objectStore(STORE_VR_GUESTBOOK).get('board');
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => resolve(null);
      });
  },

  saveVRGuestbook: async (state: VRGuestbookState): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_VR_GUESTBOOK, 'readwrite');
      // 不限存储条数：留言墙已支持每 50 条翻页，旧留言全部保留可翻看
      const messages = state.messages || [];
      transaction.objectStore(STORE_VR_GUESTBOOK).put({ ...state, id: 'board', messages });
      return transactionDone(transaction, 'saveVRGuestbook');
  },

  /** Atomic append: concurrent visitors and system announcements cannot replace each other. */
  appendVRGuestbookMessages: async (messages: VRGuestbookState['messages'],source?:{stores:string[];check(tx:IDBTransaction):Promise<void>}): Promise<void> => {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_VR_GUESTBOOK,...(source?.stores||[])], 'readwrite');
      const store = tx.objectStore(STORE_VR_GUESTBOOK);
      const append=()=>{const request=store.get('board');
      request.onsuccess = () => {
        const board: VRGuestbookState = request.result || { id: 'board', messages: [], updatedAt: 0 };
        const ids = new Set(board.messages.map(m => m.id));
        const fresh = messages.filter(m => { if (ids.has(m.id)) return false; ids.add(m.id); return true; });
        if (fresh.length) store.put({ ...board, messages: [...board.messages, ...fresh], updatedAt: Date.now() });
      };};
      if(source)void source.check(tx).then(append).catch(error=>{reject(error);try{tx.abort();}catch{/* already aborted */}});else append();
      tx.oncomplete = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('vr-guestbook-updated')); resolve(); };
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('留言未能保存'));
    });
  },

  clearVRGuestbook: async (): Promise<void> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_GUESTBOOK)) return;
      const transaction = db.transaction(STORE_VR_GUESTBOOK, 'readwrite');
      transaction.objectStore(STORE_VR_GUESTBOOK).put({ id: 'board', messages: [], updatedAt: Date.now() });
      return transactionDone(transaction, 'clearVRGuestbook');
  },

  /** Edit/delete against the latest board, without replacing concurrent posts. */
  editVRGuestbookMessage: async (id: string, content: string | null): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_VR_GUESTBOOK, 'readwrite');
          const store = tx.objectStore(STORE_VR_GUESTBOOK);
          const request = store.get('board');
          request.onsuccess = () => {
              const board = request.result as VRGuestbookState | undefined;
              if (!board) return;
              const messages = content === null
                  ? board.messages.filter(m => m.id !== id)
                  : board.messages.map(m => m.id === id ? { ...m, content } : m);
              store.put({ ...board, messages, updatedAt: Date.now() });
          };
          tx.oncomplete = () => {
              if (typeof window !== 'undefined') window.dispatchEvent(new Event('vr-guestbook-updated'));
              resolve();
          };
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  // --- 剧院·投稿剧本库 ---
  getVRScripts: async (): Promise<VRScript[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_SCRIPTS)) return [];
      return new Promise((resolve) => {
          const request = db.transaction(STORE_VR_SCRIPTS, 'readonly').objectStore(STORE_VR_SCRIPTS).getAll();
          request.onsuccess = () => resolve((request.result || []).sort((a: VRScript, b: VRScript) => b.createdAt - a.createdAt));
          request.onerror = () => resolve([]);
      });
  },
  saveVRScript: async (script: VRScript): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_SCRIPTS, 'readwrite');
      tx.objectStore(STORE_VR_SCRIPTS).put(script);
      return transactionDone(tx, 'saveVRScript');
  },
  updateVRScript: (id: string, update: (current: VRScript) => VRScript | null): Promise<VRScript | null> =>
      updateStoredRow<VRScript>(STORE_VR_SCRIPTS, id, update, 'updateVRScript'),
  deleteVRScript: async (id: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_SCRIPTS, 'readwrite');
      tx.objectStore(STORE_VR_SCRIPTS).delete(id);
      return transactionDone(tx, 'deleteVRScript');
  },

  // --- 剧院·历史舞台剧 ---
  getVRStagedPlays: async (): Promise<VRStagedPlay[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_PLAYS)) return [];
      return new Promise((resolve) => {
          const request = db.transaction(STORE_VR_PLAYS, 'readonly').objectStore(STORE_VR_PLAYS).getAll();
          request.onsuccess = () => resolve((request.result || []).sort((a: VRStagedPlay, b: VRStagedPlay) => b.createdAt - a.createdAt));
          request.onerror = () => resolve([]);
      });
  },
  saveVRStagedPlay: async (play: VRStagedPlay): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_PLAYS, 'readwrite');
      tx.objectStore(STORE_VR_PLAYS).put(play);
      return transactionDone(tx, 'saveVRStagedPlay');
  },
  deleteVRStagedPlay: async (id: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_PLAYS, 'readwrite');
      tx.objectStore(STORE_VR_PLAYS).delete(id);
      return transactionDone(tx, 'deleteVRStagedPlay');
  },

  // --- 剧院·用户自定义写作风格预设 ---
  getVRPresets: async (): Promise<any[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_PRESETS)) return [];
      return new Promise((resolve) => {
          const request = db.transaction(STORE_VR_PRESETS, 'readonly').objectStore(STORE_VR_PRESETS).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => resolve([]);
      });
  },
  saveVRPreset: async (preset: { key: string; name: string; prompt: string; blurb?: string }): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_PRESETS, 'readwrite');
      tx.objectStore(STORE_VR_PRESETS).put(preset);
      return transactionDone(tx, 'saveVRPreset');
  },
  deleteVRPreset: async (key: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_PRESETS, 'readwrite');
      tx.objectStore(STORE_VR_PRESETS).delete(key);
      return transactionDone(tx, 'deleteVRPreset');
  },

  // --- 邮局信件 ---
  getVRLetters: async (): Promise<VRLetter[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_VR_LETTERS)) return [];
      const letters = await readLocalCursor<VRLetter>(db, STORE_VR_LETTERS);
      return letters.sort((a, b) => b.createdAt - a.createdAt);
  },

  saveVRLetter: async (letter: VRLetter): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_VR_LETTERS, 'readwrite');
      transaction.objectStore(STORE_VR_LETTERS).put(letter);
      return transactionDone(transaction, 'saveVRLetter');
  },

  updateVRLetter: (id: string, update: (current: VRLetter) => VRLetter | null): Promise<VRLetter | null> =>
      updateStoredRow<VRLetter>(STORE_VR_LETTERS, id, update, 'updateVRLetter'),

  saveVRLetters: async (letters: VRLetter[]): Promise<void> => {
      if (letters.length === 0) return;
      const db = await openDB();
      const transaction = db.transaction(STORE_VR_LETTERS, 'readwrite');
      const store = transaction.objectStore(STORE_VR_LETTERS);
      for (const l of letters) store.put(l);
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
      });
  },

  deleteVRLetter: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_VR_LETTERS, 'readwrite');
      transaction.objectStore(STORE_VR_LETTERS).delete(id);
      return transactionDone(transaction, 'deleteVRLetter');
  },

  // --- 家园（世界定义 + 演绎历史）---
  getWorlds: async (): Promise<WorldProfile[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_WORLDS)) return [];
      return new Promise((resolve, reject) => {
          const request = db.transaction(STORE_WORLDS, 'readonly').objectStore(STORE_WORLDS).getAll();
          request.onsuccess = () => resolve((request.result || []).map(normalizeWorldRelationships).sort((a: WorldProfile, b: WorldProfile) => b.updatedAt - a.updatedAt));
          request.onerror = () => reject(request.error);
      });
  },

  getWorld: async (id: string): Promise<WorldProfile | null> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_WORLDS)) return null;
      return new Promise((resolve, reject) => {
          const request = db.transaction(STORE_WORLDS, 'readonly').objectStore(STORE_WORLDS).get(id);
          request.onsuccess = () => resolve(request.result ? normalizeWorldRelationships(request.result) : null);
          request.onerror = () => reject(request.error);
      });
  },

  saveWorld: async (world: WorldProfile): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_WORLDS, 'readwrite');
      tx.objectStore(STORE_WORLDS).put(world);
      return new Promise((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
      });
  },

  /** Apply UI changes against the latest persisted world without rolling back engine progress. */
  updateWorld: async (id: string, patch: Partial<WorldProfile> | ((current: WorldProfile) => Partial<WorldProfile> | null)): Promise<WorldProfile | null> => {
      const db = await openDB();
      const tx = db.transaction(STORE_WORLDS, 'readwrite');
      const store = tx.objectStore(STORE_WORLDS);
      let saved: WorldProfile|null=null, failure: unknown;
      const request=store.get(id);
      request.onsuccess=()=>{
          try {
              if(!request.result)return;
              const current=normalizeWorldRelationships(request.result);
              const changes=typeof patch==='function'?patch(current):patch;
              if(changes===null)return;
              saved={...current,...changes,id};store.put(saved);
          }catch(error){failure=error;tx.abort();}
      };
      await transactionDone(tx,'updateWorld').catch(error=>{throw failure??error;});
      return saved;
  },

  /** Editor writes: distinguish new vs existing, and validate the selected member records in the same transaction. */
  saveWorldSettings: async (draft:WorldProfile, create:boolean, merge:(current:WorldProfile)=>WorldProfile):Promise<WorldProfile>=>{
      const db=await openDB(),tx=db.transaction([STORE_WORLDS,STORE_CHARACTERS,STORE_WORLD_EPISODES],'readwrite');
      const done=transactionDone(tx,'saveWorldSettings');void done.catch(()=>{});
      try{
          const store=tx.objectStore(STORE_WORLDS),current=await idbRequest(store.get(draft.id));
          if(create ? !!current : !current)throw Error(create?'世界 ID 已存在，请重新创建':'世界已删除，旧编辑不会复活它');
          const saved=create?draft:merge(normalizeWorldRelationships(current));
          const ids=[...new Set(saved.memberIds)];
          if(!ids.length)throw Error('请至少选择一位真实角色');
          const actors=await Promise.all(ids.map(id=>idbRequest(tx.objectStore(STORE_CHARACTERS).get(id))));
          if(actors.some(actor=>!actor))throw Error('所选角色已删除，请移除失效成员后保存');
          if(!create && (current.storyClock>0 || await idbRequest(tx.objectStore(STORE_WORLD_EPISODES).index('worldId').count(IDBKeyRange.only(draft.id)))>0) &&
              ((current.timeMode||'real')!==(saved.timeMode||'real')||JSON.stringify(current.simStartDate)!==JSON.stringify(saved.simStartDate)))throw Error('世界已开始，时间模式与模拟起始日期不能更改');
          const result={...saved,memberIds:ids,id:draft.id,
              houses:saved.houses.map(h=>({...h,residentIds:[...new Set(h.residentIds)].filter(id=>ids.includes(id))})),
              relationships:saved.relationships.filter(r=>ids.includes(r.fromId)&&ids.includes(r.toId)),
          };
          store.put(result);await done;return result;
      }catch(error){try{tx.abort();}catch{/* already complete */}throw error;}
  },

  deleteWorld: async (id: string): Promise<void> => {
      const db = await openDB();
      // 连带删掉该世界的全部演绎历史
      const tx = db.transaction([STORE_WORLDS, STORE_WORLD_EPISODES], 'readwrite');
      tx.objectStore(STORE_WORLDS).delete(id);
      const epStore = tx.objectStore(STORE_WORLD_EPISODES);
      const cursorReq = epStore.index('worldId').openCursor(IDBKeyRange.only(id));
      cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) { cursor.delete(); cursor.continue(); }
      };
      return new Promise((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = tx.onabort = () => reject(tx.error || Error('世界删除失败'));
      });
  },

  getWorldEpisodes: async (worldId: string, limit: number = 30): Promise<WorldEpisode[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_WORLD_EPISODES)) throw Error('家园纪事存储不可用');
      return new Promise((resolve, reject) => {
          const index = db.transaction(STORE_WORLD_EPISODES, 'readonly').objectStore(STORE_WORLD_EPISODES).index('worldId');
          const request = index.getAll(IDBKeyRange.only(worldId));
          request.onsuccess = () => {
              const all = orderWorldEpisodes(request.result || []);
              resolve(all.slice(0, limit));
          };
          request.onerror = () => reject(request.error);
      });
  },

  /**
   * 演绎进度与界面编辑共用的写回：同一事务里读最新的世界和这段纪事，交给 apply 原地修改世界并返回纪事。
   * 世界已删除或 apply 返回 null 时两边都不写，返回 null。
   */
  commitWorldEpisode: async (
      worldId: string, episodeId: string,
      apply: (world: WorldProfile, episode: WorldEpisode | undefined, siblings?: WorldEpisode[]) => WorldEpisode | null,
      includeSiblings = false,
  ): Promise<{ world: WorldProfile; episode: WorldEpisode } | null> => {
      const db = await openDB();
      const tx = db.transaction([STORE_WORLDS, STORE_WORLD_EPISODES], 'readwrite');
      const worlds = tx.objectStore(STORE_WORLDS);
      const episodes = tx.objectStore(STORE_WORLD_EPISODES);
      let committed: { world: WorldProfile; episode: WorldEpisode } | null = null;
      let failure: unknown;
      const worldRequest = worlds.get(worldId);
      const siblingRequest = includeSiblings ? episodes.index('worldId').getAll(IDBKeyRange.only(worldId)) : undefined;
      const episodeRequest = episodes.get(episodeId);
      episodeRequest.onsuccess = () => {
          if (!worldRequest.result) return;
          try {
              const world = normalizeWorldRelationships(worldRequest.result);
              const episode = apply(world, episodeRequest.result, siblingRequest?.result);
              if (!episode) return;
              const { observationNumber: _displayOnly, ...stored } = episode;
              worlds.put(world);
              episodes.put(stored);
              committed = { world, episode };
          } catch (error) {
              failure = error;
              tx.abort();
          }
      };
      await transactionDone(tx, 'commitWorldEpisode').catch(error => { throw failure ?? error; });
      return committed;
  },

  /** 重演的正文与副作用同事务提交；请求期间的世界编辑不被旧快照覆盖。 */
  replaceWorldBeat: async (
      world: WorldProfile, episode: WorldEpisode, charId: string,
      card: { content: string; metadata: Message['metadata']; insertIfMissing: boolean },
      expectedWorld: WorldProfile, expectedEpisode: WorldEpisode,
      consumedDirectiveId?: string,
  ): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction([STORE_WORLDS, STORE_WORLD_EPISODES, STORE_MESSAGES, STORE_CHARACTERS, STORE_ASSETS], 'readwrite');
          const worlds = tx.objectStore(STORE_WORLDS);
          const episodes = tx.objectStore(STORE_WORLD_EPISODES);
          const messages = tx.objectStore(STORE_MESSAGES);
          let failure: Error | undefined;
          const actorRequest=tx.objectStore(STORE_CHARACTERS).get(charId);
          const deliveryId=`world-card:${episode.id}:${charId}`;
          const abort = () => { failure = new Error('重演期间家园记录已变化，请重新重演'); tx.abort(); };
          const request = worlds.get(world.id);
          request.onsuccess = () => {
              const current = request.result as WorldProfile | undefined;
              const fields = ['storyClock', 'threads', 'seeds', 'relationships', 'feedReactions','timeMode','simSummarizedClock','memberIds','injectToChat'] as const;
              if (!current || !current.memberIds.includes(charId) || !actorRequest.result || fields.some(key => JSON.stringify(current[key]) !== JSON.stringify(expectedWorld[key]))) { abort(); return; }
              worlds.put({ ...current, threads: world.threads, seeds: world.seeds, relationships: world.relationships, feedReactions: world.feedReactions,
                  ...(consumedDirectiveId ? { directives: (current.directives || []).filter(d => d.id !== consumedDirectiveId) } : {}), updatedAt: Date.now() });
          };
          const siblingRequest=episodes.index('worldId').getAll(IDBKeyRange.only(world.id));
          const epRequest = episodes.get(episode.id);
          epRequest.onsuccess = () => {
              if (!epRequest.result || epRequest.result.worldId!==world.id || epRequest.result.round!==expectedEpisode.round ||
                  epRequest.result.storyTime!==expectedEpisode.storyTime ||
                  (siblingRequest.result as WorldEpisode[]).some(ep=>ep.id!==episode.id&&ep.round===episode.round&&ep.beats.some(b=>b.charId===charId))||
                  JSON.stringify(epRequest.result.beats) !== JSON.stringify(expectedEpisode.beats)) { abort(); return; }
              const { observationNumber: _display, ...stored } = episode;
              episodes.put(stored);
          };
          let found = false;
          const cursorRequest = messages.index('charId').openCursor(IDBKeyRange.only(charId));
          cursorRequest.onsuccess = () => {
              const cursor = cursorRequest.result;
              if (cursor) {
                  const message = cursor.value as Message;
                  const meta = message.metadata as any;
                  const oldBeat=expectedEpisode.beats.find(b=>b.charId===charId);
                  const legacyMatch=!meta?.deliveryId && !!oldBeat && meta?.worldId===world.id && meta.round===episode.round && meta.storyTime===episode.storyTime && meta.narrative===oldBeat.narrative;
                  if (message.type === 'world_card' && (meta?.deliveryId===deliveryId||legacyMatch)) {
                      found = true;
                      cursor.update({ ...message, content: card.content, metadata: {...message.metadata,...card.metadata,deliveryId} });
                      clearStaleMemoryMirror(tx,charId,message.id!);
                  }
                  cursor.continue();
              } else if (!found && card.insertIfMissing) {
                  const added=messages.add({ charId, role: 'assistant', type: 'world_card', content: card.content, metadata: {...card.metadata,deliveryId}, timestamp: Date.now() });
                  added.onsuccess=()=>clearStaleMemoryMirror(tx,charId,added.result as number);
              }
          };
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(failure || tx.error);
          tx.onabort = () => reject(failure || tx.error || new Error('重演保存失败'));
      });
  },

  saveWorldEpisode: async (episode: WorldEpisode): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_WORLD_EPISODES, 'readwrite');
      const { observationNumber: _displayOnly, ...stored } = episode;
      tx.objectStore(STORE_WORLD_EPISODES).put(stored);
      return new Promise((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
      });
  },

  // --- 彼方独立 API + 调用记录（vr_settings 单例 store）---
  getVRApiConfig: async (): Promise<any | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_VR_SETTINGS, 'readonly');
          const req = tx.objectStore(STORE_VR_SETTINGS).get('api');
          req.onsuccess = () => resolve(req.result?.config ?? null);
          req.onerror = () => reject(req.error);
      });
  },

  saveVRApiConfig: async (config: any | null): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_SETTINGS, 'readwrite');
      tx.objectStore(STORE_VR_SETTINGS).put({ id: 'api', config: config ?? null });
      return transactionDone(tx, 'saveVRApiConfig');
  },

  getVRApiLog: async (): Promise<any[]> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_VR_SETTINGS, 'readonly');
          const req = tx.objectStore(STORE_VR_SETTINGS).get('apilog');
          req.onsuccess = () => resolve(req.result?.entries ?? []);
          req.onerror = () => reject(req.error);
      });
  },

  setVRApiLog: async (entries: any[]): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_SETTINGS, 'readwrite');
      tx.objectStore(STORE_VR_SETTINGS).put({ id: 'apilog', entries: (entries || []).slice(0, 120) });
      return transactionDone(tx, 'setVRApiLog');
  },

  appendVRApiLog: async (entry: any): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_SETTINGS, 'readwrite');
      const store = tx.objectStore(STORE_VR_SETTINGS);
      const req = store.get('apilog');
      req.onsuccess = () => store.put({ id: 'apilog', entries: [entry, ...(req.result?.entries ?? [])].slice(0, 120) });
      return transactionDone(tx, 'appendVRApiLog');
  },

  clearVRApiLog: async (): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_VR_SETTINGS, 'readwrite');
      tx.objectStore(STORE_VR_SETTINGS).put({ id: 'apilog', entries: [] });
      return transactionDone(tx, 'clearVRApiLog');
  },

  // --- 全局 API 调用记录（api_call_log：一次调用一行，主键 = 调用 id）---
  // 写一次调用只读写这一行；过期和超量在同一个写入事务里按 usageDigest 索引剪掉。
  /** 近 5 天的记录，新的在前；offset / limit 用于分页，只读这一页的行。 */
  getApiCallLog: async (offset = 0, limit = API_CALL_LOG_MAX_ENTRIES): Promise<any[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_API_CALL_LOG)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_API_CALL_LOG, 'readonly');
          const store = tx.objectStore(STORE_API_CALL_LOG);
          const rows: any[] = [];
          const keys = store.index(API_CALL_DIGEST_INDEX).openKeyCursor(IDBKeyRange.lowerBound([Date.now() - API_CALL_LOG_MAX_AGE_MS]), 'prev');
          let skipped = offset <= 0;
          let requested = 0;
          keys.onsuccess = () => {
              const cursor = keys.result;
              if (cursor && !skipped) { skipped = true; cursor.advance(offset); return; }
              if (!cursor || requested++ >= limit) return;
              // 同一事务里的请求按发出顺序完成，结果顺序就是游标顺序
              store.get(cursor.primaryKey).onsuccess = (event) => { const row = (event.target as IDBRequest).result; if (row) rows.push(row); };
              cursor.continue();
          };
          tx.oncomplete = () => resolve(rows);
          tx.onerror = () => reject(tx.error || new Error('getApiCallLog failed'));
          tx.onabort = () => reject(tx.error || new Error('getApiCallLog aborted'));
      });
  },

  /** 近 5 天全部记录的条数与 Token 合计，只读索引键。 */
  getApiCallLogSummary: async (): Promise<{ count: number; totalTokens: number; promptTokens: number; completionTokens: number; modelMismatch: boolean }> => {
      const summary = { count: 0, totalTokens: 0, promptTokens: 0, completionTokens: 0, modelMismatch: false };
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_API_CALL_LOG)) return summary;
      return new Promise((resolve, reject) => {
          const request = db.transaction(STORE_API_CALL_LOG, 'readonly').objectStore(STORE_API_CALL_LOG)
              .index(API_CALL_DIGEST_INDEX).openKeyCursor(IDBKeyRange.lowerBound([Date.now() - API_CALL_LOG_MAX_AGE_MS]));
          request.onsuccess = () => {
              const cursor = request.result;
              if (!cursor) { resolve(summary); return; }
              const [, , , , total, prompt, completion, mismatch] = cursor.key as ApiCallUsageDigest;
              summary.count += 1;
              summary.totalTokens += total;
              summary.promptTokens += prompt;
              summary.completionTokens += completion;
              summary.modelMismatch ||= mismatch === 1;
              cursor.continue();
          };
          request.onerror = () => reject(request.error);
      });
  },

  /** Atomic mutation also lets cloud round logs replace their pending aggregate in one write. */
  updateApiCallLog: async (update: (entries: any[]) => any[]): Promise<void> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_API_CALL_LOG)) return;
      // 必须在同一个 readwrite 事务里完成“读 → 合并/去重 → 写”。
      // 旧实现先 readonly、再另开 readwrite；两条 API 同时返回时会读到同一旧数组，
      // 后写入者把前一条整笔覆盖，表现为供应商有调用而本地日志随机缺行。
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_API_CALL_LOG, 'readwrite');
          const store = tx.objectStore(STORE_API_CALL_LOG);
          const req = store.get('log');
          req.onsuccess = () => {
              let cur: any[];
              try { cur = update(req.result?.entries ?? []); }
              catch { tx.abort(); return; }
              const cutoff = Date.now() - API_CALL_LOG_MAX_AGE_MS;
              const pruned = cur
                  .filter((e) => (e?.timestamp ?? 0) > cutoff)
                  .sort((a, b) => (b?.timestamp ?? 0) - (a?.timestamp ?? 0))
                  .slice(0, API_CALL_LOG_MAX_ENTRIES);
              const kept = new Set(pruned.map(row => row.id));
              for (const row of cur) if (!kept.has(row.id)) store.delete(`diagnostic:${row.id}`);
              store.put({ id: 'log', entries: pruned, clearedAt: req.result?.clearedAt ?? 0 });
          };
      });
  },

  clearApiCallLog: async (clearedAt = Date.now()): Promise<void> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_API_CALL_LOG)) return;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_API_CALL_LOG, 'readwrite');
          const store = tx.objectStore(STORE_API_CALL_LOG);
          const req = store.get('log');
          req.onsuccess = () => {
              store.put({ id: 'log', entries: [], clearedAt: Math.max(clearedAt, req.result?.clearedAt ?? 0) });
              store.delete(IDBKeyRange.bound('diagnostic:', 'diagnostic;', false, true));
          };
          tx.oncomplete = () => {
              invalidateApiDiagnostics(clearedAt);
              resolve();
          };
          tx.onerror = () => reject(tx.error || new Error('clearApiCallLog transaction failed'));
          tx.onabort = () => reject(tx.error || new Error('clearApiCallLog transaction aborted'));
      });
  },

  /** 云端一轮回来后用实际的逐次请求整行替换挂起记录：同一事务里读母行、逐行写。 */
  replaceApiCallRows: async (parentId: string, build: (parent: any | undefined) => any[]): Promise<void> => {
      return writeApiCallLog('replaceApiCallRows', store => {
          const request = store.get(parentId);
          request.onsuccess = () => { for (const row of build(request.result)) putApiCallRow(store, row); };
      });
  },


  listApiDiagnostics: () => transactApiDiagnostics<ApiDiagnosticIndexRow[]>((_store, rows, _log, done) => done(rows)),

  settleApiCallBusinessResult: (id: string, startedAt: number, outcome: 'success' | 'failure' | 'cancelled') =>
      transactApiDiagnostics<void>((store, _rows, log, done) => {
          const entry = log.entries.find(row => row.id === id);
          if (entry && startedAt > (log.clearedAt ?? 0)) {
              Object.assign(entry, { diagnosticState: outcome === 'cancelled' ? 'cancelled' : 'settled' },
                  outcome === 'failure' ? { ok: false, diagnosticFailure: true } : {});
              store.put({ ...log, id: 'log' });
          }
          done(undefined);
      }),

  getApiDiagnostic: (id: string) => transactApiDiagnostics<ApiDiagnostic | undefined>((store, rows, _log, done) => {
      if (!rows.some(row => row.id === id)) { done(undefined); return; }
      const request = store.get(`diagnostic:${id}`);
      request.onsuccess = () => done(request.result?.snapshot);
  }),

  saveApiDiagnostic: (snapshot: ApiDiagnostic) => transactApiDiagnostics<boolean>((store, rows, log, done) => {
      const entry = log.entries.find(row => row.id === snapshot.id);
      if (!entry || entry.timestamp <= Date.now() - API_CALL_LOG_MAX_AGE_MS || entry.diagnosticDisabled
          || snapshot.startedAt <= (log.clearedAt ?? 0) || snapshot.completedAt <= Date.now() - DIAGNOSTIC_MAX_AGE) {
          done(false);
          return;
      }
      if (rows.some(row => row.id === snapshot.id)) { done(true); return; }
      const bytes = apiDiagnosticBytes(snapshot);
      rows.push({ id: snapshot.id, completedAt: snapshot.completedAt, bytes, retained: snapshot.retained });
      rows.sort((a, b) => b.completedAt - a.completedAt);
      let totalBytes = rows.reduce((sum, row) => sum + row.bytes, 0);
      while (rows.length > DIAGNOSTIC_MAX_SAVED || totalBytes > DIAGNOSTIC_SAVED_BYTES) {
          const removed = rows.pop()!;
          totalBytes -= removed.bytes;
          store.delete(`diagnostic:${removed.id}`);
      }
      const kept = rows.some(row => row.id === snapshot.id);
      if (kept) store.put({ id: `diagnostic:${snapshot.id}`, snapshot });
      done(kept);
  }),

  deleteApiDiagnostic: async (id: string) => {
      await transactApiDiagnostics<void>((store, rows, log, done) => {
          const index = rows.findIndex(row => row.id === id);
          if (index >= 0) rows.splice(index, 1);
          store.delete(`diagnostic:${id}`);
          const entry = log.entries.find(row => row.id === id);
          if (entry) {
              entry.diagnosticDisabled = true;
              store.put({ ...log, id: 'log' });
          }
          done(undefined);
      });
      invalidateApiDiagnostics(Date.now(), id);
  },

  // --- 下一次 LLM 请求完整抓包（同 store 独立单例，永远只保留一份）---
  getApiRequestCapture: async (): Promise<any | null> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_API_CALL_LOG)) return null;
      return new Promise((resolve) => {
          const tx = db.transaction(STORE_API_CALL_LOG, 'readonly');
          const req = tx.objectStore(STORE_API_CALL_LOG).get('one-shot-capture');
          req.onsuccess = () => resolve(req.result?.capture ?? null);
          req.onerror = () => resolve(null);
      });
  },

  saveApiRequestCapture: async (capture: any): Promise<void> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_API_CALL_LOG)) return;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_API_CALL_LOG, 'readwrite');
          tx.objectStore(STORE_API_CALL_LOG).put({ id: 'one-shot-capture', capture });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('saveApiRequestCapture transaction failed'));
          tx.onabort = () => reject(tx.error || new Error('saveApiRequestCapture transaction aborted'));
      });
  },

  patchApiRequestCapture: async (captureId: string, patch: Record<string, unknown>): Promise<boolean> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_API_CALL_LOG)) return false;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_API_CALL_LOG, 'readwrite');
          const store = tx.objectStore(STORE_API_CALL_LOG);
          const req = store.get('one-shot-capture');
          let updated = false;
          req.onsuccess = () => {
              const current = req.result?.capture;
              if (!current || current.id !== captureId) return;
              store.put({ id: 'one-shot-capture', capture: { ...current, ...patch } });
              updated = true;
          };
          req.onerror = () => reject(req.error || new Error('patchApiRequestCapture read failed'));
          tx.oncomplete = () => resolve(updated);
          tx.onerror = () => reject(tx.error || new Error('patchApiRequestCapture transaction failed'));
          tx.onabort = () => reject(tx.error || new Error('patchApiRequestCapture transaction aborted'));
      });
  },

  clearApiRequestCapture: async (): Promise<void> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_API_CALL_LOG)) return;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_API_CALL_LOG, 'readwrite');
          tx.objectStore(STORE_API_CALL_LOG).delete('one-shot-capture');
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('clearApiRequestCapture transaction failed'));
          tx.onabort = () => reject(tx.error || new Error('clearApiRequestCapture transaction aborted'));
      });
  },

  // 导入备份用：直接写回一条 vr_settings 原始记录（{id, ...}）。
  saveVRSettingRecord: async (record: any): Promise<void> => {
      if (!record || !record.id) return;
      if (record.id === MARKET_RECORD_ID) {
          await updateMarketRaw(() => record.raw);
          return;
      }
      const db = await openDB();
      const tx = db.transaction(STORE_VR_SETTINGS, 'readwrite');
      tx.objectStore(STORE_VR_SETTINGS).put(record);
      return transactionDone(tx, 'saveVRSettingRecord');
  },

  getHeartSyncRecords: async (): Promise<HeartSyncRecord[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_HEART_SYNC)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_HEART_SYNC, 'readonly');
          const request = tx.objectStore(STORE_HEART_SYNC).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  saveHeartSyncRecord: async (record: HeartSyncRecord): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_HEART_SYNC, 'readwrite');
          tx.objectStore(STORE_HEART_SYNC).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  getHeartSyncPsychQuestions: async (): Promise<HeartSyncPsychQuestion[]> =>
      (await DB.getHeartSyncRecords()).filter((record): record is HeartSyncPsychQuestion => record.kind === 'psych_question'),

  getHeartSyncPsychSessions: async (): Promise<HeartSyncPsychSession[]> =>
      (await DB.getHeartSyncRecords()).filter((record): record is HeartSyncPsychSession => record.kind === 'psych_session'),

  getHeartSyncQuestionnaires: async (): Promise<HeartSyncQuestionnaire[]> =>
      (await DB.getHeartSyncRecords()).filter((record): record is HeartSyncQuestionnaire => record.kind === 'questionnaire'),

  getHeartSyncQuestionnaireSessions: async (): Promise<HeartSyncQuestionnaireSession[]> =>
      (await DB.getHeartSyncRecords()).filter((record): record is HeartSyncQuestionnaireSession => record.kind === 'questionnaire_session'),

  deleteHeartSyncRecord: async (id: string): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_HEART_SYNC, 'readwrite');
          tx.objectStore(STORE_HEART_SYNC).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  getDebateSessions: async (): Promise<DebateSession[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_DEBATE)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_DEBATE, 'readonly');
          const request = tx.objectStore(STORE_DEBATE).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  getDebateSession: async (id: string): Promise<DebateSession | undefined> => {
      const db = await openDB();
      return idbRequest(db.transaction(STORE_DEBATE).objectStore(STORE_DEBATE).get(id));
  },

  saveDebateSession: async (session: DebateSession, expectedUpdatedAt?: number): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_DEBATE, 'readwrite');
          const store = tx.objectStore(STORE_DEBATE);
          if (expectedUpdatedAt === undefined) store.put(session);
          else {
              const current = store.get(session.id);
              current.onsuccess = () => {
                  if (current.result?.updatedAt === expectedUpdatedAt) store.put(session);
                  else {
                      reject(new Error('这场辩论已在另一页面更改，请重新打开后继续。'));
                      tx.abort();
                  }
              };
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  deleteDebateSession: async (id: string): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_DEBATE, 'readwrite');
          tx.objectStore(STORE_DEBATE).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  getBoardGameSessions: async (): Promise<BoardGameSession[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_BOARD_GAME_SESSIONS)) return [];
      const rows = await idbRequest(db.transaction(STORE_BOARD_GAME_SESSIONS, 'readonly').objectStore(STORE_BOARD_GAME_SESSIONS).getAll()) as BoardGameSession[];
      return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  getBoardGameSession: async (id: string): Promise<BoardGameSession | undefined> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_BOARD_GAME_SESSIONS)) return undefined;
      return idbRequest(db.transaction(STORE_BOARD_GAME_SESSIONS, 'readonly').objectStore(STORE_BOARD_GAME_SESSIONS).get(id));
  },

  saveBoardGameSession: async (session: BoardGameSession): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_BOARD_GAME_SESSIONS, 'readwrite');
      tx.objectStore(STORE_BOARD_GAME_SESSIONS).put(session);
      await idbTransaction(tx);
  },

  deleteBoardGameSession: async (id: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_BOARD_GAME_SESSIONS, 'readwrite');
      tx.objectStore(STORE_BOARD_GAME_SESSIONS).delete(id);
      await idbTransaction(tx);
  },

  // Compare and write in one transaction: a late response cannot overwrite a newer turn.
  saveBoardGameSessionIfCurrent: async (
      session: BoardGameSession,
      expected: { revision: number; actorId: string },
      isActive: () => boolean = () => true,
  ): Promise<boolean> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_BOARD_GAME_SESSIONS, 'readwrite');
          const store = tx.objectStore(STORE_BOARD_GAME_SESSIONS);
          let saved = false;
          const request = store.get(session.id);
          request.onsuccess = () => {
              const latest = request.result as BoardGameSession | undefined;
              if (!isActive() || !latest || latest.status !== 'in_progress'
                  || latest.revision !== expected.revision
                  || latest.round.currentActorId !== expected.actorId
                  || session.revision <= latest.revision) return;
              store.put(session);
              saved = true;
          };
          tx.oncomplete = () => resolve(saved);
          tx.onabort = () => reject(tx.error || new Error('桌游存档事务已中止'));
          tx.onerror = () => reject(tx.error || new Error('桌游存档失败'));
      });
  },

  getLifeReplayRecords: async (): Promise<LifeReplayRecord[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_LIFE_REPLAY)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_REPLAY, 'readonly');
          const request = tx.objectStore(STORE_LIFE_REPLAY).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  saveLifeReplayRecord: async (record: LifeReplayRecord): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_REPLAY, 'readwrite');
          tx.objectStore(STORE_LIFE_REPLAY).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  deleteLifeReplayRecord: async (id: string): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_LIFE_REPLAY, 'readwrite');
          tx.objectStore(STORE_LIFE_REPLAY).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  getCommunityCommitteeSessions: async (): Promise<CommunityCommitteeSession[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_COMMUNITY_COMMITTEE)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_COMMUNITY_COMMITTEE, 'readonly');
          const request = tx.objectStore(STORE_COMMUNITY_COMMITTEE).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  saveCommunityCommitteeSession: async (session: CommunityCommitteeSession): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_COMMUNITY_COMMITTEE, 'readwrite');
          tx.objectStore(STORE_COMMUNITY_COMMITTEE).put(session);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  deleteCommunityCommitteeSession: async (id: string): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_COMMUNITY_COMMITTEE, 'readwrite');
          tx.objectStore(STORE_COMMUNITY_COMMITTEE).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  getTaskWorkshopRecords: async (): Promise<TaskWorkshopRecord[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_TASK_WORKSHOP)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TASK_WORKSHOP, 'readonly');
          const request = tx.objectStore(STORE_TASK_WORKSHOP).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  getTaskWorkshopSettings: async (): Promise<TaskWorkshopSettings> => {
      const fallback: TaskWorkshopSettings = {
          id: 'settings', kind: 'settings', enabled: false, visitorCharIds: [], intervalMinutes: 60, nextVisitorIndex: 0,
      };
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_TASK_WORKSHOP)) return fallback;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TASK_WORKSHOP, 'readonly');
          const request = tx.objectStore(STORE_TASK_WORKSHOP).get('settings');
          request.onsuccess = () => resolve({ ...fallback, ...(request.result || {}) });
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  getTaskWorkshopRecord: async (id: string): Promise<TaskWorkshopRecord | null> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_TASK_WORKSHOP)) return null;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TASK_WORKSHOP, 'readonly');
          const request = tx.objectStore(STORE_TASK_WORKSHOP).get(id);
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  updateTaskWorkshopTool: async (id: string, update: (tool: TaskWorkshopTool) => TaskWorkshopTool): Promise<TaskWorkshopTool | null> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_TASK_WORKSHOP)) return null;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TASK_WORKSHOP, 'readwrite');
          const store = tx.objectStore(STORE_TASK_WORKSHOP);
          const request = store.get(id);
          let result: TaskWorkshopTool | null = null;
          request.onsuccess = () => {
              const current = request.result as TaskWorkshopRecord | undefined;
              if (current?.kind !== 'tool') return;
              result = update(current);
              if (result !== current) store.put(result);
          };
          tx.oncomplete = () => resolve(result);
          tx.onabort = () => reject(tx.error);
      });
  },

  saveTaskWorkshopRecord: async (record: TaskWorkshopRecord): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TASK_WORKSHOP, 'readwrite');
          tx.objectStore(STORE_TASK_WORKSHOP).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  deleteTaskWorkshopRecord: async (id: string): Promise<void> => {
      if (id === 'settings') return;
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TASK_WORKSHOP, 'readwrite');
          tx.objectStore(STORE_TASK_WORKSHOP).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  getTimeCapsuleRecords: async (): Promise<TimeCapsuleRecord[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_TIME_CAPSULE)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TIME_CAPSULE, 'readonly');
          const request = tx.objectStore(STORE_TIME_CAPSULE).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  openTimeCapsule: async (id: string): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_TIME_CAPSULE, 'readwrite');
      const store = tx.objectStore(STORE_TIME_CAPSULE);
      const saved: TimeCapsuleRecord | undefined = await idbRequest(store.get(id));
      if (saved?.kind !== 'capsule') throw new Error('胶囊已不存在');
      if (!saved.openedAt) {
          const now = Date.now();
          if (!(saved.unlockAt <= now)) throw new Error('还没到开启时间');
          store.put({ ...saved, openedAt: now });
      }
      await idbTransaction(tx);
  },

  getTimeCapsuleSettings: async (): Promise<TimeCapsuleSettings> => {
      const fallback: TimeCapsuleSettings = {
          id: 'settings', kind: 'settings', enabled: false, visitorCharIds: [], intervalMinutes: 1440, nextVisitorIndex: 0,
      };
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_TIME_CAPSULE)) return fallback;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TIME_CAPSULE, 'readonly');
          const request = tx.objectStore(STORE_TIME_CAPSULE).get('settings');
          request.onsuccess = () => resolve({ ...fallback, ...(request.result || {}) });
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  saveTimeCapsuleRecord: async (record: TimeCapsuleRecord): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TIME_CAPSULE, 'readwrite');
          tx.objectStore(STORE_TIME_CAPSULE).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  changeTimeCapsuleInvite: async (change: { start: TimeCapsuleInviteBatch } | { discard: string }): Promise<void> => {
      const db = await openDB();
      const tx = db.transaction(STORE_TIME_CAPSULE, 'readwrite');
      const store = tx.objectStore(STORE_TIME_CAPSULE);
      const rows: TimeCapsuleRecord[] = await idbRequest(store.getAll());
      const current = currentTimeCapsuleInvite(rows);
      if ('start' in change) {
          if (current) throw new Error('已有一批邀请，请先处理或丢弃当前进度');
          store.add(change.start);
      } else {
          if (current && current.id !== change.discard) throw new Error('当前邀请已更换，请重新查看');
          if (current?.items.some(item => item.status === 'running' && (item.leaseUntil ?? 0) > Date.now())) {
              throw new Error('这批邀请仍在执行，请先停止本轮');
          }
          for (const row of rows) if (row.kind === 'invite_batch') store.delete(row.id);
      }
      await idbTransaction(tx);
  },

  recoverTimeCapsuleInviteBatches: async (executorId?:string, now=Date.now()):Promise<void> => {
      const db=await openDB();
      return new Promise((resolve,reject)=>{
          const tx=db.transaction(STORE_TIME_CAPSULE,'readwrite'),store=tx.objectStore(STORE_TIME_CAPSULE),read=store.getAll();
          read.onsuccess=()=>{
              const rows = read.result as TimeCapsuleRecord[];
              const current = currentTimeCapsuleInvite(rows, now);
              const capsuleIds=new Set(rows.filter((row):row is TimeCapsuleEntry=>row.kind==='capsule').map(row=>row.id));
              for(const row of rows){
                  if(row.kind!=='invite_batch')continue;
                  if(row.id !== current?.id || row.items.every(item => item.status === 'saved')) {
                      store.delete(row.id);
                      continue;
                  }
                  let changed=false;
                  const items=row.items.map(item=>{
                      if(item.status!=='running'||item.executorId!==executorId&&Number(item.leaseUntil||0)>now)return item;
                      changed=true;
                      if(item.capsuleId&&capsuleIds.has(item.capsuleId))return {...item,status:'saved' as const,error:undefined,updatedAt:now,finishedAt:now,executorId:undefined,leaseUntil:undefined};
                      return {...item,status:'interrupted' as const,error:'上次邀请已中断，可继续',updatedAt:now,finishedAt:now,executorId:undefined,leaseUntil:undefined};
                  });
                  if(changed)store.put({...row,items,updatedAt:now,revision:row.revision+1});
              }
          };
          tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(tx.error||new Error('邀请进度恢复失败'));
      });
  },

  claimTimeCapsuleInviteItem: async (batchId:string,executorId:string,itemId?:string,now=Date.now(),expectedStatus?:TimeCapsuleInviteStatus):Promise<{batch:TimeCapsuleInviteBatch;item:TimeCapsuleInviteItem}> => {
      const db=await openDB();
      return new Promise((resolve,reject)=>{
          const tx=db.transaction(STORE_TIME_CAPSULE,'readwrite'),store=tx.objectStore(STORE_TIME_CAPSULE),all=store.getAll();
          let result:{batch:TimeCapsuleInviteBatch;item:TimeCapsuleInviteItem}|undefined,failure:unknown;
          all.onsuccess=()=>{
              const rows=all.result as TimeCapsuleRecord[];
              const active=rows.flatMap(row=>row.kind==='invite_batch'?row.items:[]).find(item=>item.status==='running'&&Number(item.leaseUntil||0)>now);
              if(active){failure=new Error(active.executorId===executorId?'上次生成尚未安全结束，请先刷新恢复进度':'另一标签页正在执行邀请，请稍后刷新进度');tx.abort();return;}
              const batch=rows.find((row):row is TimeCapsuleInviteBatch=>row.kind==='invite_batch'&&row.id===batchId);
              if(!batch){failure=new Error('这批邀请已不存在');tx.abort();return;}
              const index=itemId?batch.items.findIndex(item=>item.id===itemId):batch.items.findIndex(item=>item.status==='waiting'||item.status==='interrupted');
              const old=index>=0?batch.items[index]:undefined;
              const eligible=old&&(expectedStatus
                ? old.status===expectedStatus
                : itemId?['failed','interrupted','waiting'].includes(old.status):['interrupted','waiting'].includes(old.status));
              if(!old||!eligible){failure=new Error('没有可继续的邀请');tx.abort();return;}
              const item={...old,status:'running' as const,error:undefined,startedAt:now,finishedAt:undefined,updatedAt:now,attempt:old.attempt+1,executorId,leaseUntil:now+30*60_000};
              const items=[...batch.items];items[index]=item;
              const next={...batch,items,updatedAt:now,revision:batch.revision+1};
              store.put(next);result={batch:next,item};
          };
          tx.oncomplete=()=>result?resolve(result):reject(failure||new Error('邀请领取失败'));
          tx.onerror=tx.onabort=()=>reject(failure||tx.error||new Error('邀请领取失败'));
      });
  },

  finishTimeCapsuleInviteItem: async (input:{batchId:string;itemId:string;attempt:number;executorId:string;capsule:TimeCapsuleEntry;character:CharacterProfile;signal:AbortSignal;now?:number}):Promise<void> => {
      const now=input.now??Date.now(),db=await openDB();input.signal.throwIfAborted();
      return new Promise((resolve,reject)=>{
          const tx=db.transaction([STORE_TIME_CAPSULE,STORE_CHARACTERS],'readwrite'),store=tx.objectStore(STORE_TIME_CAPSULE),chars=tx.objectStore(STORE_CHARACTERS);
          let failure:unknown,didCommit=false;const abort=()=>{failure=input.signal.reason||new DOMException('本轮已取消','AbortError');try{tx.abort();}catch{/* committed */}};
          input.signal.addEventListener('abort',abort,{once:true});const cleanup=()=>input.signal.removeEventListener('abort',abort);
          const batchRead=store.get(input.batchId),charRead=chars.get(input.character.id);
          const commit=()=>{
              if(didCommit||batchRead.readyState!=='done'||charRead.readyState!=='done')return;
              didCommit=true;
              if(input.signal.aborted){abort();return;}
              const batch=batchRead.result as TimeCapsuleInviteBatch|undefined,item=batch?.items.find(entry=>entry.id===input.itemId);
              if(!batch||batch.kind!=='invite_batch'||!item||item.status!=='running'||item.attempt!==input.attempt||item.executorId!==input.executorId){failure=new Error('邀请进度已变化，未保存迟到结果');tx.abort();return;}
              if(!charRead.result||item.charId!==input.character.id||item.characterSignature!==timeCapsuleCharacterSignatureHash(input.character)||timeCapsuleCharacterSignature(charRead.result)!==timeCapsuleCharacterSignature(input.character)){failure=new Error('邀请角色已变更或删除，未保存结果');tx.abort();return;}
              if(input.capsule.source!=='invited'||input.capsule.charId!==item.charId){failure=new Error('胶囊与邀请角色不一致');tx.abort();return;}
              const items=batch.items.map(entry=>entry.id===item.id?{...entry,status:'saved' as const,capsuleId:input.capsule.id,error:undefined,updatedAt:now,finishedAt:now,executorId:undefined,leaseUntil:undefined}:entry);
              store.add(input.capsule);store.put({...batch,items,updatedAt:now,revision:batch.revision+1});
          };
          batchRead.onsuccess=commit;charRead.onsuccess=commit;
          tx.oncomplete=()=>{cleanup();resolve();};tx.onerror=tx.onabort=()=>{cleanup();reject(failure||tx.error||new Error('胶囊与邀请进度保存失败'));};
      });
  },

  settleTimeCapsuleInviteItem: async (input:{batchId:string;itemId:string;attempt:number;executorId:string;status:'failed'|'interrupted';error:string;now?:number}):Promise<void> => {
      const now=input.now??Date.now(),db=await openDB();
      return new Promise((resolve,reject)=>{
          const tx=db.transaction(STORE_TIME_CAPSULE,'readwrite'),store=tx.objectStore(STORE_TIME_CAPSULE),read=store.get(input.batchId);let failure:unknown;
          read.onsuccess=()=>{
              const batch=read.result as TimeCapsuleInviteBatch|undefined,item=batch?.items.find(entry=>entry.id===input.itemId);
              if(!batch||batch.kind!=='invite_batch'||!item||item.status!=='running'||item.attempt!==input.attempt||item.executorId!==input.executorId){failure=new Error('邀请进度已变化');tx.abort();return;}
              const items=batch.items.map(entry=>entry.id===item.id?{...entry,status:input.status,error:input.error.slice(0,180),updatedAt:now,finishedAt:now,executorId:undefined,leaseUntil:undefined}:entry);
              store.put({...batch,items,updatedAt:now,revision:batch.revision+1});
          };
          tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(failure||tx.error||new Error('邀请进度保存失败'));
      });
  },

  deleteTimeCapsuleRecord: async (id: string): Promise<void> => {
      if (id === 'settings') return;
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_TIME_CAPSULE, 'readwrite');
          tx.objectStore(STORE_TIME_CAPSULE).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  getMyScheduleRecords: async (): Promise<MyScheduleRecord[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_MY_SCHEDULE)) return [];
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_MY_SCHEDULE, 'readonly');
          const request = tx.objectStore(STORE_MY_SCHEDULE).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  getMyScheduleSettings: async (): Promise<MyScheduleSettings> => {
      const fallback: MyScheduleSettings = { id: 'settings', kind: 'settings', selectedCharIds: [] };
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_MY_SCHEDULE)) return fallback;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_MY_SCHEDULE, 'readonly');
          const request = tx.objectStore(STORE_MY_SCHEDULE).get('settings');
          request.onsuccess = () => resolve({ ...fallback, ...(request.result || {}) });
          request.onerror = () => reject(request.error || tx.error);
      });
  },

  saveMyScheduleRecord: async (record: MyScheduleRecord): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_MY_SCHEDULE, 'readwrite');
          const store = tx.objectStore(STORE_MY_SCHEDULE);
          if (record.kind !== 'settings') store.put(record);
          else {
              const request = store.get('settings');
              request.onsuccess = () => store.put({ ...request.result, ...record,
                  customTags: customTagDefinitions([...customTagDefinitions(request.result?.customTags), ...customTagDefinitions(record.customTags)]) });
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },
  /** Atomic add only: concurrent settings changes cannot discard existing tag definitions. */
  addMyScheduleCustomTag: async (name: string): Promise<import('../types').MyScheduleEntryTag> => {
      const label = scheduleTagName(name);
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_MY_SCHEDULE, 'readwrite');
          const store = tx.objectStore(STORE_MY_SCHEDULE);
          const request = store.get('settings');
          let id: import('../types').MyScheduleEntryTag;
          request.onsuccess = () => {
              const settings: MyScheduleSettings = { id: 'settings', kind: 'settings', selectedCharIds: [], ...request.result };
              const tags = customTagDefinitions(settings.customTags);
              const same = (value: string) => value.toLowerCase() === label.toLowerCase();
              const builtin = MY_SCHEDULE_TAG_OPTIONS.find(tag => same(tag.label));
              const duplicate = tags.find(tag => same(tag.label));
              if (builtin || duplicate) { id = builtin?.value || duplicate!.id; return; }
              const colors = Object.keys(MY_SCHEDULE_COLOR_PALETTE) as Array<import('../types').MyScheduleCustomTag['color']>;
              id = `custom:${crypto.randomUUID()}`;
              store.put({ ...settings, customTags: [...tags, { id, label, color: colors[tags.length % colors.length] }] });
          };
          tx.oncomplete = () => resolve(id);
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error || new Error('标签未保存，请重试'));
      });
  },

  saveMyScheduleRecordsAtomically: async (records: MyScheduleRecord[]): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_MY_SCHEDULE, 'readwrite');
          const store = tx.objectStore(STORE_MY_SCHEDULE);
          for (const record of records) store.put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  deleteMyScheduleEntry: async (id: string): Promise<void> => {
      if (id === 'settings') return;
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_MY_SCHEDULE, 'readwrite');
          tx.objectStore(STORE_MY_SCHEDULE).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
      });
  },

  // --- BANK / PET APP LOGIC ---
  getBankState: async (): Promise<BankFullState | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          if (!db.objectStoreNames.contains(STORE_BANK_DATA)) { resolve(null); return; }
          const transaction = db.transaction(STORE_BANK_DATA, 'readonly');
          const store = transaction.objectStore(STORE_BANK_DATA);
          const req = store.get('main_state');
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
      });
  },

  saveBankState: async (state: BankFullState): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_BANK_DATA, 'readwrite');
      // Strip dollhouse from the main state save (dollhouse is saved separately)
      const { dollhouse: _dh, ...shopWithoutDollhouse } = (state.shop || {}) as any;
      const cleanState = { ...state, shop: shopWithoutDollhouse };
      transaction.objectStore(STORE_BANK_DATA).put({ ...cleanState, id: 'main_state' });
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
      });
  },

  // Dollhouse state saved separately (same pattern as RoomApp's per-character roomConfig)
  getBankDollhouse: async (): Promise<DollhouseState | null> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          if (!db.objectStoreNames.contains(STORE_BANK_DATA)) { resolve(null); return; }
          const transaction = db.transaction(STORE_BANK_DATA, 'readonly');
          const store = transaction.objectStore(STORE_BANK_DATA);
          const req = store.get('dollhouse_state');
          req.onsuccess = () => resolve(req.result?.data || null);
          req.onerror = () => reject(req.error);
      });
  },

  saveBankDollhouse: async (state: DollhouseState): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_BANK_DATA, 'readwrite');
      transaction.objectStore(STORE_BANK_DATA).put({ id: 'dollhouse_state', data: state });
      return new Promise((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
      });
  },

  getAllTransactions: async (): Promise<BankTransaction[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_BANK_TX)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_BANK_TX, 'readonly');
          const store = transaction.objectStore(STORE_BANK_TX);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveTransaction: async (txData: BankTransaction): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_BANK_TX, 'readwrite');
      transaction.objectStore(STORE_BANK_TX).put(txData);
      return transactionDone(transaction, 'saveTransaction');
  },

  deleteTransaction: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_BANK_TX, 'readwrite');
      transaction.objectStore(STORE_BANK_TX).delete(id);
      return transactionDone(transaction, 'deleteTransaction');
  },

  // --- Songs (Songwriting App) ---
  getAllSongs: async (): Promise<SongSheet[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_SONGS)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_SONGS, 'readonly');
          const store = transaction.objectStore(STORE_SONGS);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveSong: async (song: SongSheet): Promise<void> => {
      const db = await openDB();
      // 同 saveAsset：等事务落盘并把失败抛出去，配额不足时不再静默丢歌。
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_SONGS, 'readwrite');
          transaction.objectStore(STORE_SONGS).put(song);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error || new Error('saveSong transaction aborted'));
      });
  },

  /** 在同一个事务里读最新值再合并；歌曲已删除时不写回，返回 undefined。 */
  updateSong: async (id: string, updates: Partial<SongSheet> | ((prev: SongSheet) => Partial<SongSheet>)): Promise<SongSheet | undefined> => {
      const db = await openDB();
      const tx = db.transaction(STORE_SONGS, 'readwrite');
      const store = tx.objectStore(STORE_SONGS);
      const request = store.get(id);
      let updated: SongSheet | undefined;
      request.onsuccess = () => {
          const current: SongSheet | undefined = request.result;
          if (!current) return;
          updated = { ...current, ...(typeof updates === 'function' ? updates(current) : updates), id, lastActiveAt: Date.now() };
          store.put(updated);
      };
      await transactionDone(tx, 'updateSong');
      return updated;
  },

  // 确认录制时先落盘风格，完成时在同一事务里替换录音和歌曲引用。
  // 按 id 读最新歌词，不用生成前的整份旧对象覆盖中途修改，也不复活已删除的作品。
  commitSongRecording: async (id: string, updates: Partial<SongSheet>, blob?: Blob): Promise<SongSheet> => {
      const audio = updates.audio;
      if (blob && !audio?.assetKey) throw new Error('缺少录音编号');
      const db = await openDB();
      const tx = db.transaction(blob ? [STORE_SONGS, STORE_ASSETS] : [STORE_SONGS], 'readwrite');
      const done = transactionDone(tx, 'commitSongRecording');
      const songs = tx.objectStore(STORE_SONGS);
      const read = songs.get(id);
      let saved: SongSheet | undefined;
      read.onsuccess = () => {
          if (!read.result) return;
          const now = Date.now();
          saved = { ...read.result, ...updates, id, lastActiveAt: now };
          songs.put(saved);
          if (blob && audio) tx.objectStore(STORE_ASSETS).put({
              id: audio.assetKey, data: { blob, mimeType: audio.mimeType, createdAt: now, lastUsedAt: now },
          });
      };
      await done;
      if (!saved) throw new Error('作品不存在');
      return saved;
  },

  deleteSong: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_SONGS, 'readwrite');
      transaction.objectStore(STORE_SONGS).delete(id);
  },

  // --- Guidebook (攻略本) ---
  getAllGuidebookSessions: async (): Promise<GuidebookSession[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_GUIDEBOOK)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_GUIDEBOOK, 'readonly');
          const store = transaction.objectStore(STORE_GUIDEBOOK);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  saveGuidebookSession: async (session: GuidebookSession): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_GUIDEBOOK, 'readwrite');
      transaction.objectStore(STORE_GUIDEBOOK).put(session);
      return transactionDone(transaction, 'saveGuidebookSession');
  },

  updateGuidebookSession: (id: string, update: (current: GuidebookSession) => GuidebookSession | null): Promise<GuidebookSession | null> =>
      updateStoredRow<GuidebookSession>(STORE_GUIDEBOOK, id, update, 'updateGuidebookSession'),

  deleteGuidebookSession: async (id: string): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_GUIDEBOOK, 'readwrite');
      transaction.objectStore(STORE_GUIDEBOOK).delete(id);
      return transactionDone(transaction, 'deleteGuidebookSession');
  },

  // ── LifeSim (模拟人生) ────────────────────────────────────
  getLifeSimState: async (): Promise<LifeSimState | null> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(STORE_LIFE_SIM)) return null;
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_LIFE_SIM, 'readonly');
          const request = transaction.objectStore(STORE_LIFE_SIM).get('main');
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => reject(request.error);
      });
  },

  saveLifeSimState: async (state: LifeSimState): Promise<void> => {
      const db = await openDB();
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_LIFE_SIM, 'readwrite');
          transaction.objectStore(STORE_LIFE_SIM).put({ ...state, id: 'main' });
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
      });
  },

  updateLifeSimState: (update: (current: LifeSimState) => LifeSimState | null): Promise<LifeSimState | null> =>
      updateStoredRow<LifeSimState>(STORE_LIFE_SIM, 'main', update, 'updateLifeSimState'),

  clearLifeSimState: async (): Promise<void> => {
      const db = await openDB();
      const transaction = db.transaction(STORE_LIFE_SIM, 'readwrite');
      transaction.objectStore(STORE_LIFE_SIM).clear();
      return transactionDone(transaction, 'clearLifeSimState');
  },

  getRawStoreData: async (storeName: string): Promise<any[]> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(storeName)) return [];
      return new Promise((resolve, reject) => {
          const transaction = db.transaction(storeName, 'readonly');
          const store = transaction.objectStore(storeName);
          const request = store.getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
      });
  },

  /**
   * 在单个 readonly 事务里用游标逐条同步消费整表。onItem 不能返回 Promise；每次 cursor
   * success 都只持有当前记录，适合边剥图边写备份分片，同时保留 getAll 的单事务快照语义。
   */
  streamRawStoreData: async (
      storeName: string,
      onItem: (item: any) => void,
  ): Promise<void> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(storeName)) return;
      return new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, 'readonly');
          const req = tx.objectStore(storeName).openCursor();
          let callbackError: unknown;

          req.onsuccess = () => {
              const cursor = req.result;
              if (!cursor || callbackError) return;
              try {
                  onItem(cursor.value);
                  cursor.continue();
              } catch (error) {
                  callbackError = error;
                  try { tx.abort(); } catch { /* transaction may already be closing */ }
              }
          };
          req.onerror = () => reject(req.error || tx.error || new Error('streamRawStoreData cursor failed'));
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(callbackError || tx.error || new Error('streamRawStoreData tx failed'));
          tx.onabort = () => reject(callbackError || tx.error || new Error('streamRawStoreData tx aborted'));
      });
  },

  /**
   * 游标分批读整表：每攒够 batchSize 条回调一次 onBatch(batch)，回调内消费完即释放，
   * 绝不像 getRawStoreData 那样把整表一次性 getAll 进内存。导出大 store 时用它，把读取
   * 峰值从「整个 store」降到「一个 batch」。
   *
   * 实现要点——每批一个独立 readonly 事务，按主键升序续读（顺序与 getAll 完全一致）：
   * IDB 事务在控制权回到事件循环、且没有挂起请求时会自动提交关闭。onBatch 可能是 async
   * （要 await 写分片 / 让出主线程），await 必然跨过这个提交点把事务关掉，之后再 cursor
   * .continue() 就会抛 TransactionInactiveError。所以这里先在一个事务内用游标攒满一批、
   * 让事务自然关闭，await onBatch 消费完，再用 lowerBound(lastKey, true) 开下一个事务从
   * 断点续读。这是 memoryPalace/db.ts 的 scanAndMigrateLegacy 同款分批事务做法。
   *
   * ⚠ 一致性语义（接进导出前必读）：分批跨多个事务 ≠ getAll 的单事务快照。store 静止时
   * 两者结果一致；但若批次之间有并发写入，key 大于断点的新记录会被带进来、已扫过 key 上的
   * 增删改会漏掉或读到陈旧值——拼出来的可能是内部不一致的 store。getRawStoreData 的单次
   * getAll 至少是「每个 store 自带一致快照」。所以把本函数接进备份导出时，必须先保证导出
   * 期间 store 静止（暂停写入 / 加导出锁），否则要接受「活动中导出 = 尽力而为快照」并补一条
   * 批间改动的回归测试。当前备份导出仍走 getRawStoreData，未用本函数，此约束留给后续接入时兑现。
   */
  getStoreDataChunked: async (
      storeName: string,
      onBatch: (batch: any[]) => void | Promise<void>,
      batchSize = 200,
  ): Promise<void> => {
      const db = await openDB();
      if (!db.objectStoreNames.contains(storeName)) return;

      let lastKey: IDBValidKey | null = null;
      for (;;) {
          const { batch, newLastKey, done } = await new Promise<{
              batch: any[]; newLastKey: IDBValidKey | null; done: boolean;
          }>((resolve, reject) => {
              const tx = db.transaction(storeName, 'readonly');
              const store = tx.objectStore(storeName);
              const range = lastKey !== null ? IDBKeyRange.lowerBound(lastKey, true) : undefined;
              const req = store.openCursor(range);
              const collected: any[] = [];
              let bLast: IDBValidKey | null = lastKey;
              let bDone = false;
              req.onsuccess = () => {
                  const cursor = req.result;
                  if (!cursor) { bDone = true; return; } // 走到末尾
                  if (collected.length >= batchSize) return; // 攒够这批，停 continue 等事务关闭
                  collected.push(cursor.value);
                  bLast = cursor.primaryKey;
                  cursor.continue();
              };
              req.onerror = () => reject(req.error);
              tx.oncomplete = () => resolve({ batch: collected, newLastKey: bLast, done: bDone });
              tx.onerror = () => reject(tx.error || new Error('getStoreDataChunked tx failed'));
              tx.onabort = () => reject(tx.error || new Error('getStoreDataChunked tx aborted'));
          });

          if (batch.length > 0) await onBatch(batch);
          lastKey = newLastKey;
          if (done) break;
      }
  },

  exportFullData: async (
      options: { includeBackendConnection?: boolean } = {},
  ): Promise<Partial<FullBackupData>> => {
      await migrateLegacyWhiteboxPresets(DB);
      const db = await openDB();
      await ensureStoryTimelineRepair(db);
      
      const getAllFromStore = (storeName: string): Promise<any[]> => {
          if (!db.objectStoreNames.contains(storeName)) {
              return Promise.resolve([]);
          }
          return new Promise((resolve) => {
              const tx = db.transaction(storeName, 'readonly');
              const store = tx.objectStore(storeName);
              const req = store.getAll();
              req.onsuccess = () => resolve(req.result || []);
              req.onerror = () => resolve([]); 
          });
      };

      const [characters, characterGroups, messages, themes, emojis, emojiCategories, assets, galleryImages, userProfiles, diaries, tasks, anniversaries, roomTodos, roomNotes, groups, journalStickers, socialPosts, courses, characterStudySessions, games, worldbooks, storyTheaters, storyTheaterPresets, storyTheaterMasks, novels, bankTx, bankData, xhsActivities, xhsOwnedPosts, xhsStockImages, songs, quizzes, guidebookSessions, scheduledMessages, lifeSimStates, handbooks, trackers, trackerEntries, hotNewsSnapshots, vrNovels, vrAnnotations, customCreatorParts, vrMusic, vrGuestbook, vrScripts, vrStagedPlays, vrPresets, vrLetters, vrSettings, heartSyncRecords, debateSessions, boardGameSessions, murderMysteryScripts, murderMysterySessions, murderMysteryEvents, lifeReplayRecords, communityCommitteeSessions, taskWorkshopRecords, podcastRecords, characterCardWorkbenches, newYearCourtyardSessions, timeCapsuleRecords, myScheduleRecords, worlds, worldEpisodes, lifeRecords, medPlans, lifeRecordSettings] = await Promise.all([
          getAllFromStore(STORE_CHARACTERS),
          getAllFromStore(STORE_CHAR_GROUPS),
          getAllFromStore(STORE_MESSAGES),
          getAllFromStore(STORE_THEMES),
          getAllFromStore(STORE_EMOJIS),
          getAllFromStore(STORE_EMOJI_CATEGORIES),
          getAllFromStore(STORE_ASSETS),
          getAllFromStore(STORE_GALLERY),
          getAllFromStore(STORE_USER),
          getAllFromStore(STORE_DIARIES),
          getAllFromStore(STORE_TASKS),
          getAllFromStore(STORE_ANNIVERSARIES),
          getAllFromStore(STORE_ROOM_TODOS),
          getAllFromStore(STORE_ROOM_NOTES),
          getAllFromStore(STORE_GROUPS),
          getAllFromStore(STORE_JOURNAL_STICKERS),
          getAllFromStore(STORE_SOCIAL_POSTS),
          getAllFromStore(STORE_COURSES),
          getAllFromStore(STORE_CHARACTER_STUDY),
          getAllFromStore(STORE_GAMES),
          getAllFromStore(STORE_WORLDBOOKS),
          getAllFromStore(STORE_STORY_THEATERS),
          getAllFromStore(STORE_STORY_THEATER_PRESETS),
          getAllFromStore(STORE_STORY_THEATER_MASKS),
          getAllFromStore(STORE_NOVELS),
          getAllFromStore(STORE_BANK_TX),
          getAllFromStore(STORE_BANK_DATA),
          getAllFromStore(STORE_XHS_ACTIVITIES),
          getAllFromStore(STORE_XHS_OWNED_POSTS),
          getAllFromStore(STORE_XHS_STOCK),
          getAllFromStore(STORE_SONGS),
          getAllFromStore(STORE_QUIZZES),
          getAllFromStore(STORE_GUIDEBOOK),
          getAllFromStore(STORE_SCHEDULED),
          getAllFromStore(STORE_LIFE_SIM),
          getAllFromStore(STORE_HANDBOOK),
          getAllFromStore(STORE_TRACKERS),
          getAllFromStore(STORE_TRACKER_ENTRIES),
          getAllFromStore(STORE_HOTNEWS),
          getAllFromStore(STORE_VR_NOVELS),
          getAllFromStore(STORE_VR_ANNOTATIONS),
          getAllFromStore(STORE_CC_PARTS),
          getAllFromStore(STORE_VR_MUSIC),
          getAllFromStore(STORE_VR_GUESTBOOK),
          getAllFromStore(STORE_VR_SCRIPTS),
          getAllFromStore(STORE_VR_PLAYS),
          getAllFromStore(STORE_VR_PRESETS),
          getAllFromStore(STORE_VR_LETTERS),
          getAllFromStore(STORE_VR_SETTINGS),
          getAllFromStore(STORE_HEART_SYNC),
          getAllFromStore(STORE_DEBATE),
          getAllFromStore(STORE_BOARD_GAME_SESSIONS),
          getAllFromStore(STORE_MURDER_MYSTERY_SCRIPTS),
          getAllFromStore(STORE_MURDER_MYSTERY_SESSIONS),
          getAllFromStore(STORE_MURDER_MYSTERY_EVENTS),
          getAllFromStore(STORE_LIFE_REPLAY),
          getAllFromStore(STORE_COMMUNITY_COMMITTEE),
          getAllFromStore(STORE_TASK_WORKSHOP),
          getAllFromStore(STORE_PODCAST),
          getAllFromStore(STORE_CHARACTER_CARD_WORKBENCH),
          getAllFromStore(STORE_NEW_YEAR_COURTYARD),
          getAllFromStore(STORE_TIME_CAPSULE),
          getAllFromStore(STORE_MY_SCHEDULE),
          getAllFromStore(STORE_WORLDS),
          getAllFromStore(STORE_WORLD_EPISODES),
          getAllFromStore(STORE_LIFE_RECORDS),
          getAllFromStore(STORE_MED_PLANS),
          getAllFromStore(STORE_LIFE_SETTINGS),
      ]);
      const [healingSessions, healingMessages, healingMemoryNodes, healingMemoryVectorRows] = await Promise.all([
          getAllFromStore(STORE_HEALING_SESSIONS),
          getAllFromStore(STORE_HEALING_MESSAGES),
          getAllFromStore(STORE_HEALING_MEMORY_NODES),
          getAllFromStore(STORE_HEALING_MEMORY_VECTORS),
      ]);
      const [oneChangeChanges, oneChangeRecords, oneChangeStandardVersions, oneChangeStateEvents, oneChangeSettings] = await Promise.all([
          getAllFromStore(STORE_ONE_CHANGE_CHANGES),
          getAllFromStore(STORE_ONE_CHANGE_RECORDS),
          getAllFromStore(STORE_ONE_CHANGE_STANDARD_VERSIONS),
          getAllFromStore(STORE_ONE_CHANGE_STATE_EVENTS),
          getAllFromStore(STORE_ONE_CHANGE_SETTINGS),
      ]);
      // exportFullData 仍可能被直接 JSON.stringify；把紧凑字节恢复成浮点数组，避免
      // Uint8Array 被 JSON 序列化成带数字键的普通对象。OSContext v2 备份另走二进制旁路。
      const healingMemoryVectors = (healingMemoryVectorRows as HealingMemoryVector[]).map(row => {
          const vector = row.vector instanceof Uint8Array
              ? new Float32Array(row.vector.buffer.slice(row.vector.byteOffset, row.vector.byteOffset + row.vector.byteLength))
              : row.vector instanceof Float32Array ? row.vector : new Float32Array(row.vector);
          return { ...row, dimensions: vector.length, vector: Array.from(vector) };
      });
      const characterLifeStates = await getAllFromStore(STORE_CHARACTER_LIFE) as LifeState[];
      const dailySchedules = await getAllFromStore(STORE_DAILY_SCHEDULE) as DailySchedule[];

      // 单例资料新增字段也必须随旧式完整/文字备份走；只剥 IndexedDB 主键，不能白名单截断
      // （上游 3D 家园的 chibiStudio / home3D 槽位同理，分享卡的隐私过滤不适用于本机设备备份）。
      const userProfile = userProfiles.length > 0 ? (() => {
          const { id: _id, ...profile } = userProfiles[0];
          return profile as UserProfile;
      })() : undefined;

      const mainState = bankData.find((d: any) => d.id === 'main_state');
      const dollhouseRecord = bankData.find((d: any) => d.id === 'dollhouse_state');

      return {
          characters, characterGroups, messages, customThemes: themes, savedEmojis: emojis, emojiCategories, assets, galleryImages, userProfile, diaries, tasks, anniversaries, roomTodos, roomNotes, groups, savedJournalStickers: journalStickers, socialPosts, courses, characterStudySessions, games, boardGameSessions, murderMysteryScripts, murderMysterySessions, murderMysteryEvents, healingSessions, healingMessages, healingMemoryNodes, healingMemoryVectors, oneChangeChanges, oneChangeRecords, oneChangeStandardVersions, oneChangeStateEvents, oneChangeSettings, worldbooks, storyTheaters, storyTheaterPresets, storyTheaterMasks, novels,
          bankState: mainState ? { ...mainState, id: undefined } : undefined,
          bankDollhouse: dollhouseRecord?.data || undefined,
          bankTransactions: bankTx,
          xhsActivities,
          xhsOwnedPosts,
          xhsStockImages,
          songs,
          quizSessions: quizzes,
          guidebookSessions,
          scheduledMessages,
          lifeSimState: lifeSimStates[0] || null,
          characterLifeStates,
          dailySchedules,
          handbooks,
          trackers,
          trackerEntries,
          lifeRecords,
          medPlans,
          lifeRecordSettings,
          hotNewsSnapshots,
          vrNovels,
          vrAnnotations,
          customCreatorParts,
          vrMusicRoom: vrMusic && vrMusic.length ? vrMusic[0] : undefined,
          vrGuestbook: vrGuestbook && vrGuestbook.length ? vrGuestbook[0] : undefined,
          vrScripts,
          vrStagedPlays,
          vrPresets,
          vrLetters,
          vrSettings,
          heartSyncRecords: (heartSyncRecords || []).filter((record: HeartSyncRecord) => !isRetiredHeartSyncRecord(record)),
          debateSessions,
          lifeReplayRecords,
          communityCommitteeSessions,
          taskWorkshopRecords,
          podcastRecords,
          characterCardWorkbenches,
          newYearCourtyardSessions,
          mindStationRecords: (await getAllFromStore('mind_station_records')).map(row => restoreStationLocalParts(row)),
          wishVaultRecords: await getAllFromStore('wish_vault_records'),
          readingRoomRecords: await getAllFromStore('reading_room'),
          goodsWorks: await getAllFromStore('goods_works'),
          timeCapsuleRecords,
          personalSpaceRecords: await getAllFromStore(PERSONAL_SPACE_STORE),
          myScheduleRecords,
          vrPostOffice: exportPostOfficeLocal(), // 邮局本机配置（身份/后端地址，存 localStorage）
          vrSignal: exportSignalLocal(),         // 信号坠落处本机记录（句子归属「你·角色」+ 反复用清单，存 localStorage）
          worlds,
          worldEpisodes,
          worldHomeLocal: exportWorldHomeLocal(), // 家园本机配置：全局 API + 文风收藏（存 localStorage）
          luckinLocal: exportLuckinLocal(),       // 瑞幸 token + 启用状态（存 localStorage）
          mcdLocal: exportMcdLocal(),             // 麦当劳 token + 启用状态（存 localStorage）
          home3DLocal: exportHome3DLocal(),
          mcpLocal: exportMcpLocal(),             // 通用 MCP 服务器配置（存 localStorage）
          stickerVisionLocal: exportStickerVisionLocal(), // 表情包视觉理解全局开关（存 localStorage）
          memeLibrary: (await import('./memeChat')).loadMemeLibrary(),
          chatActionOrders: loadChatActionOrders(), // 私聊/群聊「＋」功能格的两套本机顺序
          recentConversationPins: readConversationPins().pins,
          amsg2GlobalConfig: await exportAmsg2GlobalConfig(options), // 主动消息 2.0 全局配置（存独立的 ActiveMsg 库；后端连接默认不带走）
          userLocationSettings: exportUserLocationSettings(),
          chatSubtitleByChar: exportSubtitleSettings(),
          beautyAuthorLocal: exportBeautyAuthorBackup(),
          beautyPreferences: exportBeautyPreferences(),
          desktopSkinLocal: await exportDesktopSkinLocal(), // 桌面皮肤：界面配色 + 看板 banner（看板图令牌解析为 data URL）
      };
  },

  importFullData: async (
      data: FullBackupData,
      options: {
          onMarketRestored?: () => void;
          /** 要求更新版本应用的自定义 App 没有恢复，参数是它们的名字。 */
          onOutdatedCustomApps?: (names: string[]) => void;
          /** 媒体包里带着图片、本机却没有对应记录的角色数。 */
          onUnmatchedMedia?: (unmatched: UnmatchedMedia) => void;
          /** 图片补丁没填上的数量。传了就由调用方连同本地设置的一起写日志。 */
          patchReport?: PatchReport;
          /** 包里已损坏的 assets 行。整表替换时本机有的留着。 */
          damagedAssets?: ReadonlySet<string>;
          beforeWrite?: (root: any, label: string) => Promise<void>;
          beforeWriteOnlyForLegacyPictures?: boolean;
          backupAssetSize?: (path: string) => number | undefined;
          onProgress?: (progress: {
              label: string;
              stage: 'start' | 'items' | 'done';
              sectionDone: number;
              sectionTotal: number;
              itemDone?: number;
              itemTotal?: number;
          }) => void;
          /**
           * 让备份里带的 Worker 地址 / 密钥 / 用户 id 落地。默认不落：导入者未必知道
           * 这份文件是谁的，静默连上去的话，ta 的 API 凭据和聊天上下文会写进别人那台 D1。
           */
          allowBackendConnection?: boolean;
          /** 不含密钥的备份：写库前抄下的本机密钥，写每一批之前填进去。 */
          keptSecrets?: SecretSnapshot;
      } = {}
  ): Promise<void> => {
      const pinRestore = beginConversationPinsRestore();
      try {
      const db = await openDB();
      invalidateStoryTimelineRepair(db);
      
      const availableStores = [
          STORE_CHARACTERS, STORE_CHAR_GROUPS, STORE_MESSAGES, STORE_THEMES, STORE_EMOJIS, STORE_EMOJI_CATEGORIES,
          STORE_ASSETS, STORE_GALLERY, STORE_USER, STORE_DIARIES,
          STORE_TASKS, STORE_ANNIVERSARIES, STORE_ROOM_TODOS, STORE_ROOM_NOTES,
          STORE_GROUPS, STORE_JOURNAL_STICKERS, STORE_SOCIAL_POSTS, STORE_COURSES, STORE_CHARACTER_STUDY, STORE_GAMES, STORE_BOARD_GAME_SESSIONS, STORE_MURDER_MYSTERY_SCRIPTS, STORE_MURDER_MYSTERY_SESSIONS, STORE_MURDER_MYSTERY_EVENTS, STORE_HEALING_SESSIONS, STORE_HEALING_MESSAGES, STORE_HEALING_MEMORY_NODES, STORE_HEALING_MEMORY_VECTORS, STORE_ONE_CHANGE_CHANGES, STORE_ONE_CHANGE_RECORDS, STORE_ONE_CHANGE_STANDARD_VERSIONS, STORE_ONE_CHANGE_STATE_EVENTS, STORE_ONE_CHANGE_SETTINGS, STORE_WORLDBOOKS, STORE_STORY_THEATERS, STORE_STORY_THEATER_PRESETS, STORE_STORY_THEATER_MASKS, STORE_NOVELS, STORE_SONGS,
          STORE_BANK_TX, STORE_BANK_DATA,
          STORE_XHS_ACTIVITIES, STORE_XHS_OWNED_POSTS, STORE_XHS_STOCK,
          STORE_QUIZZES,
          STORE_GUIDEBOOK,
          STORE_SCHEDULED,
          STORE_LIFE_SIM,
          STORE_DAILY_SCHEDULE,
          STORE_CHARACTER_LIFE,
          STORE_HANDBOOK,
          STORE_TRACKERS,
          STORE_TRACKER_ENTRIES,
          STORE_LIFE_RECORDS,
          STORE_MED_PLANS,
          STORE_LIFE_SETTINGS,
          STORE_WORKOUT_ROUTINES,
          STORE_HOTNEWS,
          STORE_VR_NOVELS, STORE_VR_ANNOTATIONS, STORE_CC_PARTS, STORE_VR_MUSIC, STORE_VR_GUESTBOOK, STORE_VR_SCRIPTS, STORE_VR_PLAYS, STORE_VR_PRESETS, STORE_VR_LETTERS, STORE_VR_SETTINGS, STORE_HEART_SYNC, STORE_DEBATE, STORE_BOARD_GAME_SESSIONS, STORE_MURDER_MYSTERY_SCRIPTS, STORE_MURDER_MYSTERY_SESSIONS, STORE_MURDER_MYSTERY_EVENTS, STORE_LIFE_REPLAY, STORE_COMMUNITY_COMMITTEE, STORE_TASK_WORKSHOP, STORE_PODCAST, STORE_CHARACTER_CARD_WORKBENCH, STORE_NEW_YEAR_COURTYARD, 'mind_station_records', 'wish_vault_records', 'reading_room', 'goods_works', STORE_TIME_CAPSULE, STORE_MY_SCHEDULE, STORE_XIAOHONGSHU,
          STORE_WORLDS, STORE_WORLD_EPISODES,
          PERSONAL_SPACE_STORE,
          'memory_nodes', 'memory_vectors', 'memory_links', 'topic_boxes', 'anticipations', 'event_boxes',
          'room_plates', 'digest_reports',
          'memory_batches', 'pixel_home_assets', 'pixel_home_layouts',
          STORE_CUSTOM_APPS, STORE_CUSTOM_APP_DATA, STORE_CUSTOM_APP_WRITES,
      ].filter(name => db.objectStoreNames.contains(name));

      const hasStore = (storeName: string) => availableStores.includes(storeName);

      const waitForTransaction = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
          tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
      });

      const withStore = async (storeName: string, writer: (store: IDBObjectStore) => void): Promise<void> => {
          if (!hasStore(storeName)) return;
          const tx = db.transaction(storeName, 'readwrite');
          try {
              writer(tx.objectStore(storeName));
          } catch (err) {
              try { tx.abort(); } catch { /* ignore */ }
              throw err;
          }
          await waitForTransaction(tx);
      };

      const getAllFromStore = async <T,>(storeName: string): Promise<T[]> => {
          if (!hasStore(storeName)) return [];
          return new Promise((resolve, reject) => {
              const tx = db.transaction(storeName, 'readonly');
              const request = tx.objectStore(storeName).getAll();
              request.onsuccess = () => resolve(request.result as T[]);
              request.onerror = () => reject(request.error || tx.error);
              tx.onerror = () => reject(tx.error || new Error('IndexedDB read failed'));
              tx.onabort = () => reject(tx.error || new Error('IndexedDB read aborted'));
          });
      };

      const mediaOnly = isMediaOnlyBackup(data);
      const patched = mediaOnly && data.imagePatches !== undefined;
      const textOnly = data.collaborationBackupMode === 'text_only';
      const textTables = new Map<string, TextTableRestore>();
      const replacedTextTables = new Set<TextTableRestore>();
      const textTable = (storeName: string): TextTableRestore | undefined => {
          if (!textOnly || !keepsLocalMedia(storeName) || !hasStore(storeName)) return undefined;
          if (!textTables.has(storeName)) textTables.set(storeName, new TextTableRestore(db, storeName, storeName));
          return textTables.get(storeName);
      };
      const writeTextRows = async (storeName: string, rows: any[]): Promise<boolean> => {
          const table = textTable(storeName);
          await table?.write(rows);
          return Boolean(table);
      };
      const replacesTextTable = (storeName: string): boolean => {
          const table = textTable(storeName);
          if (table) replacedTextTables.add(table);
          return Boolean(table);
      };
      const patchReport = options.patchReport ?? createPatchReport();
      if (!mediaOnly && data.personalSpaceRecords !== undefined) {
          const { validatePersonalSpaceBackup } = await import('./personalSpaceBackup');
          await validatePersonalSpaceBackup(data.personalSpaceRecords);
      }
      if (mediaOnly) data.bankState = undefined;
      // Reject a broken privacy circle before writing any restored data; never silently drop protection.
      const userLocationSettings = !mediaOnly && data.userLocationSettings !== undefined
          ? validateUserLocationConfig(data.userLocationSettings) : undefined;
      // Older media archives included entire text records from assets. Recover
      // their pictures only; never roll a user's current history back with them.
      if (mediaOnly && !patched && !data.friendFeedMedia) {
          const legacy = data.friendFeed ?? (await readBackupField(data.assets))?.find(a => a.id === 'friend_feed_v1')?.data;
          if (legacy) {
              const { parseFriendFeed } = await import('./friendFeed');
              data.friendFeedMedia = collectFriendFeedMedia(parseFriendFeed(typeof legacy === 'string' ? legacy : JSON.stringify(legacy)));
          }
      }
      const plannedSections = [
          userLocationSettings !== undefined,
          !mediaOnly && data.chatSubtitleByChar !== undefined,
          data.characters !== undefined || data.mediaAssets !== undefined,
          data.characterGroups !== undefined,
          data.messages !== undefined,
          data.customThemes !== undefined,
          data.savedEmojis !== undefined,
          !mediaOnly && data.emojiCategories !== undefined,
          data.assets !== undefined,
          data.friendFeed !== undefined && !mediaOnly,
          data.activityTextAssets !== undefined && !mediaOnly,
          data.helpDeskHistory !== undefined && !mediaOnly,
          data.friendFeedMedia !== undefined,
          data.savedJournalStickers !== undefined,
          data.galleryImages !== undefined,
          data.diaries !== undefined,
          data.tasks !== undefined,
          data.anniversaries !== undefined,
          data.roomTodos !== undefined,
          data.roomNotes !== undefined,
          data.groups !== undefined,
          data.socialPosts !== undefined,
          data.courses !== undefined,
          data.characterStudySessions !== undefined,
          data.games !== undefined,
          data.healingSessions !== undefined,
          data.healingMessages !== undefined,
          data.healingMemoryNodes !== undefined,
          data.healingMemoryVectors !== undefined,
          data.oneChangeChanges !== undefined,
          data.oneChangeRecords !== undefined,
          data.oneChangeStandardVersions !== undefined,
          data.oneChangeStateEvents !== undefined,
          data.oneChangeSettings !== undefined,
          data.worldbooks !== undefined,
          data.storyTheaters !== undefined,
          data.storyTheaterPresets !== undefined,
          data.storyTheaterMasks !== undefined,
          data.novels !== undefined,
          data.songs !== undefined,
          data.quizSessions !== undefined,
          data.guidebookSessions !== undefined,
          data.scheduledMessages !== undefined,
          data.lifeSimState !== undefined,
          data.bankTransactions !== undefined,
          data.xhsActivities !== undefined,
          data.xhsOwnedPosts !== undefined,
          data.xhsStockImages !== undefined,
          data.memoryNodes !== undefined,
          data.memoryVectors !== undefined,
          data.memoryLinks !== undefined,
          data.topicBoxes !== undefined,
          data.anticipations !== undefined,
          data.eventBoxes !== undefined,
          data.roomPlates !== undefined,
          data.digestReports !== undefined,
          data.memoryBatches !== undefined,
          data.dailySchedules !== undefined,
          data.characterLifeStates !== undefined,
          data.handbooks !== undefined,
          data.trackers !== undefined,
          data.trackerEntries !== undefined,
          data.lifeRecords !== undefined,
          data.medPlans !== undefined,
          data.lifeRecordSettings !== undefined,
          data.hotNewsSnapshots !== undefined,
          data.vrNovels !== undefined,
          data.vrAnnotations !== undefined,
          data.customCreatorParts !== undefined,
          data.vrMusicRoom !== undefined,
          data.vrGuestbook !== undefined,
          data.vrScripts !== undefined,
          data.vrStagedPlays !== undefined,
          data.vrPresets !== undefined,
          data.vrLetters !== undefined,
          data.heartSyncRecords !== undefined,
          data.debateSessions !== undefined,
          data.lifeReplayRecords !== undefined,
          data.communityCommitteeSessions !== undefined,
          data.taskWorkshopRecords !== undefined,
          data.podcastRecords !== undefined,
          data.recentConversationPins !== undefined,
          data.characterCardWorkbenches !== undefined,
          data.newYearCourtyardSessions !== undefined,
          !mediaOnly && data.mindStationRecords !== undefined,
          !mediaOnly && data.wishVaultRecords !== undefined,
          data.readingRoomRecords !== undefined,
          data.goodsWorks !== undefined,
          data.timeCapsuleRecords !== undefined,
          !mediaOnly && data.personalSpaceRecords !== undefined,
          data.myScheduleRecords !== undefined,
          (data as any).vrPostOffice !== undefined,
          data.worlds !== undefined,
          data.worldEpisodes !== undefined,
          (data as any).worldHomeLocal !== undefined,
          data.home3DLocal !== undefined,
          (data as any).luckinLocal !== undefined,
          (data as any).mcdLocal !== undefined,
          data.pixelHomeAssets !== undefined,
          data.pixelHomeLayouts !== undefined,
          data.userProfile !== undefined,
          data.bankState !== undefined || data.bankDollhouse !== undefined,
      ];
      const sectionTotal = Math.max(1, plannedSections.filter(Boolean).length);
      let sectionDone = 0;
      const report = (
          label: string,
          stage: 'start' | 'items' | 'done',
          itemDone?: number,
          itemTotal?: number
      ) => {
          options.onProgress?.({
              label,
              stage,
              sectionDone,
              sectionTotal: Math.max(1, sections.length),
              itemDone,
              itemTotal,
          });
      };

      // 先登记全部要写的项再逐项执行，进度的总数就是登记到的项数，不用另列一份清单。
      const sections: Array<{ label: string; fields: Array<keyof FullBackupData>; work: () => Promise<void>; itemTotal?: number }> = [];
      const section = (
          label: string,
          /** 这一项用到的备份字段，一个都没有就跳过；false 表示这种备份不恢复这一项。 */
          fields: false | Array<keyof FullBackupData>,
          work: () => Promise<void>,
          itemTotal?: number
      ) => {
          if (!fields || !fields.some(field => data[field] !== undefined)) return;
          // 带补丁的媒体包只走补丁和补丁带不了的几项，旧媒体字段留给旧版本应用读（docs/backup-pipeline.md「媒体包按值带图」）。
          if (patched && !fields.some(field => PATCHED_MEDIA_FIELDS.has(field))) return;
          sections.push({ label, fields, work, itemTotal });
      };
      const runSections = async () => {
          for (const { label, fields, work, itemTotal } of sections) {
              report(label, 'start', 0, itemTotal);
              // 分片字段先是占位，轮到这一项才读进来。能逐页读的（聊天、相册、记忆、补丁）由各项自己翻页。
              for (const field of fields) if (!pendingBackupField(data[field])?.pages) await loaded(data[field]);
              await work();
              sectionDone += 1;
              report(label, 'done', itemTotal, itemTotal);
          }
      };

      const beforeWrite = async (root: any, label: string, restoreAssets: boolean) => {
          if (!restoreAssets || root === undefined || root === null) return;
          if (!options.beforeWrite) return;
          await options.beforeWrite(root, label);
      };

      const clearStore = async (storeName: string) => {
          await withStore(storeName, store => {
              store.clear();
          });
      };

      // 分片包里的字段先是占位，轮到这一段才读进 data，处理完照旧置空，同一时刻只有一个字段在内存里。
      const loaded = async <T,>(value: T): Promise<T> => {
          const pending = pendingBackupField(value);
          return pending ? ((data as any)[pending.field] = await pending.read()) as T : value;
      };

      /** 整张表只有一两条记录：清掉原来的，换成包里的。 */
      const replaceSingles = async (storeName: string, rows: any[]) => {
          if (await writeTextRows(storeName, rows)) { replacesTextTable(storeName); return; }
          await withStore(storeName, store => { store.clear(); for (const row of rows) store.put(row); });
      };
      /** 逐条写入的小表：文字包整批写并留住本机的图。 */
      const saveRows = async (storeName: string, rows: any[], save: (row: any) => Promise<void>) => {
          if (!await writeTextRows(storeName, rows)) for (const row of rows) await save(row);
      };
      /** 逐条写库的小表用：读入后先把 assets/ 路径展开回内嵌图片。 */
      const hydrated = async <T,>(value: T[], label: string): Promise<T[]> => {
          const rows = await loaded(value);
          await beforeWrite(rows, label, true);
          return rows;
      };

      /** 整表替换中的表里还留着的本机记录，全部写完后删掉备份里没有的。 */
      const replacedSecrets = new Map<string, PendingSecretRows>();
      const putItems = async (
          storeName: string,
          items: any[] | undefined | null,
          label: string,
          restoreAssets = true,
          previous = 0,
          reportTotal = items?.length ?? 0,
          replace = false,
          keep: readonly string[] = [],
      ) => {
          if (!hasStore(storeName) || !items) return;
          items = await loaded(items);
          let clearOnCommit = replace;

          // Large media can expand into data URLs. Plain tables need fewer disk commits.
          // 文字包合并后的角色带着本机的图，旧图可能有几 MB，逐个写。
          const CHUNK_SIZE = storeName === STORE_CHARACTERS && textOnly ? 1 : restoreAssets ? 50 : 512;
          const total = items.length;
          for (let next = 0; next < total;) {
              const i = next;
              let end = Math.min(i + CHUNK_SIZE, total);
              // 内嵌图片在包里是 assets/ 路径，写库前要展开回 data URL。按值认，不靠调用方声明这张表有没有图。
              let hydrate = restoreAssets;
              let bytes = 0;
              for (let pos = i; pos < end; pos++) {
                  // Count the expanded UTF-16 payload before opening any image.
                  const pictures = legacyPictureBytes(items[pos], path => options.backupAssetSize?.(path));
                  const size = 2 * approxRecordBytes(items[pos]) + pictures;
                  if (pos > i && bytes + size > PAGE_BYTE_BUDGET) { end = pos; break; }
                  bytes += size;
                  if (pictures) hydrate = true;
              }
              next = end;
              const chunk = items.slice(i, end).filter(Boolean);
              if (chunk.length === 0) {
                  report(label, 'items', previous + end, reportTotal);
                  continue;
              }
              await beforeWrite(chunk, label, hydrate);
              const filled = fillStoreRows(storeName, chunk, options.keptSecrets);
              let written: any[] = filled;
              if (mediaOnly && (storeName === 'reading_room' || storeName === 'goods_works')) {
                  await withStore(storeName, store => {
                      for (const item of filled) {
                          const read = store.get(item.id);
                          read.onsuccess = () => { if (read.result) store.put(mergeStudioMedia(storeName, read.result, item)); };
                      }
                  });
              } else if (mediaOnly && storeName === STORE_MESSAGES) {
                  await withStore(storeName, store => {
                      for (const item of filled) {
                          if (item.type === 'emoji') {
                              const read = store.get(item.id);
                              read.onsuccess = () => {
                                  const patched = patchSentSticker(read.result, item);
                                  if (patched) store.put(patched);
                              };
                          } else store.put(item);
                      }
                  });
              } else {
                  const text = textTable(storeName);
                  if (text) {
                      written = [];
                      await text.write(filled, row => written.push(row));
                  } else {
                      if (clearOnCommit) replacedSecrets.set(storeName, new PendingSecretRows(storeName, options.keptSecrets));
                      const pending = replacedSecrets.get(storeName);
                      await writeBackupPage(
                          db,
                          storeName,
                          storeName === 'memory_links' ? filled.map(compactMemoryLink) : filled,
                          clearOnCommit,
                          undefined,
                          [...keep, ...pending?.keys ?? []],
                      );
                      pending?.written(filled);
                  }
              }
              clearOnCommit = false;
              for (let j = i; j < end; j++) {
                  (items as any[])[j] = undefined;
              }
              report(label, 'items', previous + end, reportTotal);
          }
          if (clearOnCommit && !textTable(storeName)) await clearStore(storeName);
      };

      const clearAndAdd = async (
          storeName: string,
          items: any[] | undefined | null,
          label: string,
          restoreAssets = true
      ) => {
          if (!hasStore(storeName) || items === undefined || items === null) return;
          // 媒体包不是完整存档，按编号合并，本机后来新增的记录要留着。
          if (mediaOnly) return mergeStore(storeName, items, label, restoreAssets);
          const pending = pendingBackupField(items);
          const pages = pending?.pages;
          if (storeName === 'memory_nodes' || storeName === 'memory_links' || (storeName === 'memory_vectors' && pages)) {
              // A v1 JSON file is already in memory. Never put it through the generic
              // 50-row/media loop; retain its original order and duplicate-key semantics.
              const records = pages ? items : await loaded(items);
              async function* arrayPages() {
                  for (let i = 0; i < records.length; i += 1024) yield records.slice(i, i + 1024);
              }
              await restoreBackupTablePages(db, storeName, pages ? pages() : arrayPages(), pending?.orderedRows === true,
                  done => report(label, 'items', done, records.length));
              return;
          }
          if (pages) {
              const total = items.length;
              let first = true;
              let written = 0;
              const text = textTable(storeName);
              for await (const page of pages()) {
                  if (text) await text.write(page);
                  else await writeBackupPage(db, storeName, page, first, done => report(label, 'items', written + done, total));
                  first = false;
                  written += page.length;
                  report(label, 'items', written, total);
              }
              if (!replacesTextTable(storeName) && first) await clearStore(storeName);
              return;
          }
          items = await loaded(items); // 先读到手再清表，读失败时旧数据还在
          await putItems(storeName, items, label, restoreAssets, 0, items.length, true);
          replacesTextTable(storeName);
      };

      /** 带补丁的媒体包恢复素材表：缺的整行补上，已有的只填空位。按展开后的图片体积分批。 */
      const restoreMaterialRows = async (storeName: string, rows: any[], label: string) => {
          if (storeName === STORE_EMOJIS) stickers ??= await localStickers(db);
          absent ??= data.mediaAssets ? await absentCharacters(db, (await readBackupField(data.mediaAssets)).map(media => media.charId)) : [];
          for await (const batch of prepareMessageBatches((async function* () { yield rows; })(), items => beforeWrite(items, label, true), true, options.backupAssetSize)) {
              await restoreMaterials(db, storeName, storeName, batch, { theme: readThemeSetting(localStorage), absent, stickers, report: patchReport });
          }
      };
      let absent: string[] | undefined, stickers: Set<string> | undefined;

      const mergeStore = async (
          storeName: string,
          items: any[] | undefined | null,
          label: string,
          restoreAssets = true
      ) => {
          if (!hasStore(storeName) || !items || items.length === 0) return;
          if (patched && MATERIAL_STORES.has(storeName)) return restoreMaterialRows(storeName, await loaded(items), label);
          await putItems(storeName, items, label, restoreAssets);
      };

      const applyMediaToChar = (c: CharacterProfile, media: NonNullable<FullBackupData['mediaAssets']>[number]): CharacterProfile => {
          return {
              ...c,
              ...(c.chibiStudio?.vectorPet && {chibiStudio:{...c.chibiStudio,vectorPet:restorePetMedia(c.chibiStudio.vectorPet,media.vectorPet)}}),
              avatar: media.avatar || c.avatar,
              companionAvatar: media.companionAvatar || c.companionAvatar,
              companionTouchSettings: media.companionTouchSettings || c.companionTouchSettings,
              videoAvatar: c.videoAvatar ?? media.videoAvatar,
              videoAvatarWardrobe: c.videoAvatarWardrobe ?? media.videoAvatarWardrobe,
              sprites: media.sprites || c.sprites,
              dateSkinSets: media.dateSkinSets || c.dateSkinSets,
              activeSkinSetId: media.activeSkinSetId || c.activeSkinSetId,
              customDateSprites: media.customDateSprites || c.customDateSprites,
              spriteConfig: media.spriteConfig || c.spriteConfig,
              chatBackground: media.backgrounds?.chat || c.chatBackground,
              dateBackground: media.backgrounds?.date || c.dateBackground,
              dateEntryBackground: media.backgrounds?.dateEntry ?? c.dateEntryBackground,
              roomConfig: c.roomConfig ? {
                  ...c.roomConfig,
                  wallImage: media.backgrounds?.roomWall || c.roomConfig.wallImage,
                  floorImage: media.backgrounds?.roomFloor || c.roomConfig.floorImage,
                  items: c.roomConfig.items.map(item => {
                      const img = media.roomItems?.[item.id];
                      return img ? { ...item, image: img } : item;
                  })
              } : c.roomConfig,
              ...restoreDecorationMedia(media.decoration),
          } as CharacterProfile;
      };

      const restoreMediaRows = async (storeName: MediaPatchStore, rows: any[], label: string) => {
          for (let start = 0; start < rows.length; start += 50) {
              const patches = rows.slice(start, start + 50).filter(row => row?.id != null).map(row => mediaPatchRow(storeName, row));
              await beforeWrite(patches, label, true);
              await withStore(storeName, store => {
                  for (const patch of patches) {
                      const read = store.get(patch.id);
                      read.onsuccess = () => {
                          const merged = mergeMediaPatch(storeName, read.result, patch);
                          if (merged) store.put(merged);
                      };
                  }
              });
              report(label, 'items', Math.min(rows.length, start + 50), rows.length);
          }
      };
      const restoreMediaCollection = mediaOnly ? mergeStore : clearAndAdd;

      const hasCharacterBackup = !mediaOnly && Array.isArray(data.characters);

      section('角色资料', ['characters', 'mediaAssets'], async () => {
          if (hasCharacterBackup && data.characters) {
              if (data.mediaAssets) {
                  await beforeWrite(data.mediaAssets, '角色媒体', true);
                  const mediaAssets = data.mediaAssets;
                  data.characters = data.characters.map(c => {
                      const media = mediaAssets.find(m => m.charId === c.id);
                      return media ? applyMediaToChar(c, media) : c;
                  });
              }
              const restoredIds = new Set<string>(data.characters.filter(Boolean).map(char => char.id));
              await clearAndAdd(STORE_CHARACTERS, data.characters, '角色资料', true);
              await deleteSpaceSafetySnapshots(SESSION_SPACE_ID, restoredIds);
          } else if (data.mediaAssets && hasStore(STORE_CHARACTERS)) {
              await beforeWrite(data.mediaAssets, '角色媒体', true);
              const mediaAssets = data.mediaAssets;
              const existingChars = await getAllFromStore<CharacterProfile>(STORE_CHARACTERS);
              const existingIds = new Set(existingChars.map(c => c.id));
              const unmatched = mediaAssets.filter(media => !existingIds.has(media.charId) && pickImages(media) !== undefined).length;
              if (unmatched) options.onUnmatchedMedia?.({ characters: unmatched, users: 0 });
              if (existingChars.length > 0) {
                  const updatedChars = existingChars.map(c => {
                      const media = mediaAssets.find(m => m.charId === c.id);
                      return media ? applyMediaToChar(c, media) : c;
                  });
                  await putItems(STORE_CHARACTERS, updatedChars, '角色资料', false);
              }
          }
          data.characters = undefined;
          data.mediaAssets = undefined;
      }, data.characters?.length || data.mediaAssets?.length || 0);

      section('角色分组', ['characterGroups'], async () => {
          await mergeStore(STORE_CHAR_GROUPS, data.characterGroups, '角色分组', false);
          data.characterGroups = undefined;
      }, data.characterGroups?.length || 0);

      section('聊天记录', ['messages'], async () => {
          if (!hasStore(STORE_MESSAGES)) return;
          try {
              if (mediaOnly) {
                  await restoreMediaRows('messages', (await loaded(data.messages)) || [], '聊天记录');
              } else {
                  if (hasCharacterBackup) await clearStore(STORE_MESSAGES);
                  await putItems(STORE_MESSAGES, data.messages || [], '聊天记录', true);
              }
              data.messages = undefined as any;
          } finally {
              // 分批导入中途失败也可能已覆盖旧记录；中途读取建立的缓存必须作废。
              invalidateStoryTimelineRepair(db);
          }
      }, data.messages?.length || 0);

      section('聊天主题', ['customThemes'], async () => {
          await mergeStore(STORE_THEMES, data.customThemes, '聊天主题', true);
          data.customThemes = undefined;
      }, data.customThemes?.length || 0);
      section('表情包', ['savedEmojis'], async () => {
          if (mediaOnly && !patched) {
              const rows = (await loaded(data.savedEmojis)) || [];
              await beforeWrite(rows, '表情包', true);
              await withStore(STORE_EMOJIS, store => {
                  for (const row of rows) {
                      const read = store.get(row.name);
                      read.onsuccess = () => { const next = patchEmojiOriginal(read.result,row); if (next) store.put(next); };
                  }
              });
          } else await mergeStore(STORE_EMOJIS, data.savedEmojis, '表情包', true);
          data.savedEmojis = undefined;
      }, data.savedEmojis?.length || 0);
      section('表情分类', (!mediaOnly || patched) && ['emojiCategories'], async () => {
          await mergeStore(STORE_EMOJI_CATEGORIES, data.emojiCategories, '表情分类', false);
          data.emojiCategories = undefined;
      }, data.emojiCategories?.length || 0);
      section('系统资源', ['assets'], async () => {
          const source = data.assets!, total = source.length;
          // 逐页写，歌曲和录音不同时留在内存里。整合备份的清表和首批写入在同一个事务里。
          const pages = pendingBackupField(source)?.pages ?? (async function* () { yield source as any[]; });
          const readLocalAssets = (range: IDBKeyRange) => idbRequest<any[]>(db.transaction(STORE_ASSETS).objectStore(STORE_ASSETS).getAll(range));
          const keepLocal = !mediaOnly ? await readLocalAssets(stationPartRange()) : [];
          if (!mediaOnly) {
              if (data.mindStationRecords === undefined || data.collaborationBackupMode === 'text_only') keepLocal.push(...await readLocalAssets(stationAudioRange()));
              if (data.wishVaultRecords === undefined || data.collaborationBackupMode === 'text_only')
                  keepLocal.push(...await readLocalAssets(IDBKeyRange.bound('wishvault_', 'wishvault_\uffff')));
              if (data.personalSpaceRecords === undefined || data.collaborationBackupMode === 'text_only')
                  keepLocal.push(...await readLocalAssets(IDBKeyRange.bound('personal_space_media_', 'personal_space_media_\uffff')));
          }
          let done = 0, replace = !mediaOnly;
          for await (const page of pages()) {
              const count = page.length;
              filterBackupMirror(page.find(row => row?.id === 'ls_mirror_v1'));
              if (patched) {
                  const rows = page
                      .filter(row => row?.id !== 'ls_mirror_v1' && !isStationPartId(row.id) && row.id !== 'vision-cache:epoch' && row.id !== OBSIDIAN_DIARY_EPOCH)
                      .map(restoreDiaryAsset);
                  await restoreMaterialRows(STORE_ASSETS, rows, '系统资源');
              } else if (mediaOnly) {
                  const owned = page.filter(row => isWishMediaId(row.id) || isStationAudioId(row.id));
                  const spaceMedia = page.filter(row => isSpaceMediaId(row.id));
                  if (spaceMedia.length && hasStore(PERSONAL_SPACE_STORE)) {
                      const tx = db.transaction([STORE_ASSETS, PERSONAL_SPACE_STORE], 'readwrite');
                      for (const row of spaceMedia) patchSpaceMedia(tx.objectStore(STORE_ASSETS), row);
                      await idbTransaction(tx);
                  }
                  if (owned.length) {
                      const tx = db.transaction([STORE_ASSETS, 'mind_station_records', 'wish_vault_records'], 'readwrite');
                      const table = tx.objectStore(STORE_ASSETS);
                      for (const row of owned) {
                          if (isWishMediaId(row.id)) patchWishMedia(table, row); else patchStationAudio(table, row);
                      }
                      await idbTransaction(tx);
                  }
                  const rows = page
                      .filter(a => a?.id !== 'ls_mirror_v1' && !isStationPartId(a.id) && !isWishMediaId(a.id) && !isStationAudioId(a.id) && !isSpaceMediaId(a.id) && !isActivityTextAsset(a.id) && a.id !== 'vision-cache:epoch' && a.id !== OBSIDIAN_DIARY_EPOCH)
                      .map(restoreDiaryAsset);
                  if (rows.length) await mergeStore(STORE_ASSETS, rows, '系统资源', true);
              } else {
                  const imported = page
                      .filter(a => a?.id !== 'ls_mirror_v1' && !isStationPartId(a.id) && a.id !== 'vision-cache:epoch' && a.id !== OBSIDIAN_DIARY_EPOCH)
                      .map(a => withoutPetObservation(restoreDiaryAsset(a)));
                  const batch = replace ? [...keepLocal, ...imported] : imported;
                  if (batch.length) {
                      await putItems(STORE_ASSETS, batch, '系统资源', true, done, total, replace, [...options.damagedAssets ?? []]);
                      replace = false;
                  }
              }
              report('系统资源', 'items', done += count, total);
          }
          if (replace) {
              if (keepLocal.length) await putItems(STORE_ASSETS, keepLocal, '系统资源', true, 0, keepLocal.length, true, [...options.damagedAssets ?? []]);
              else await writeBackupPage(db, STORE_ASSETS, [], true, undefined, [...options.damagedAssets ?? []]);
          }
          data.assets = undefined;
      }, data.assets?.length || 0);
      section('客服咨询记录', !mediaOnly && ['helpDeskHistory'], async () => {
          const history = { id: HELP_HISTORY_KEY, data: helpTextHistory(data.helpDeskHistory!) };
          if (!await writeTextRows(STORE_ASSETS, [history])) await DB.saveAssetRaw(history.id, history.data);
      });
      section('应用记录', !mediaOnly && ['textAssets'], async () => {
          await mergeStore(STORE_ASSETS, data.textAssets?.filter(isTextAsset), '应用记录', false);
          data.textAssets = undefined;
      });
      section('活动文字记录', !mediaOnly && ['activityTextAssets'], async () => {
          const records = (await loaded(data.activityTextAssets))!;
          // 旧版纯文字备份把字体库也放在这一节，照样收下；字体不算这一节的子集，不会因此删掉本机已有的字体。
          if (!Array.isArray(records) || records.some(a => !a || typeof a.id !== 'string'
              || !(isActivityTextAsset(a.id) || isFontLibraryAsset(a.id)) || a.id === 'friend_feed_v1' || typeof a.data !== 'string')) {
              throw new Error('活动文字备份格式不正确');
          }
          // A present section replaces its own subset, including an empty one.
          // Other assets (pictures, themes, and the separately restored feed) survive.
          await withStore(STORE_ASSETS, store => {
              const keys = store.getAllKeys();
              keys.onsuccess = () => {
                  const saved = new Set<unknown>(textOnly ? records.map(item => item.id) : []);
                  for (const key of keys.result) if (typeof key === 'string' && key !== 'friend_feed_v1' && isActivityTextAsset(key) && !saved.has(key)) store.delete(key);
                  for (const item of fillStoreRows(STORE_ASSETS, records, options.keptSecrets).map(withoutPetObservation)) {
                      if (!textOnly) { store.put(item); continue; }
                      const read = store.get(item.id);
                      read.onsuccess = () => store.put(withLocalMedia(STORE_ASSETS, read.result, item));
                  }
              };
          });
          data.activityTextAssets = undefined;
      });
      section('好友圈', !mediaOnly && ['friendFeed'], async () => {
          const {FRIEND_FEED_KEY, parseFriendFeed} = await import('./friendFeed');
          const feed = { id: FRIEND_FEED_KEY, data: JSON.stringify(parseFriendFeed(JSON.stringify(data.friendFeed))) };
          if (!await writeTextRows(STORE_ASSETS, [feed])) await DB.saveAsset(feed.id, feed.data);
      });
      section('哔哔图片', ['friendFeedMedia'], async () => {
          const { FRIEND_FEED_KEY, parseFriendFeed } = await import('./friendFeed');
          const current = parseFriendFeed(await DB.getAsset(FRIEND_FEED_KEY));
          const state = applyFriendFeedMedia(current, data.friendFeedMedia!);
          await DB.saveAsset(FRIEND_FEED_KEY, JSON.stringify(state));
          data.friendFeedMedia = undefined;
      });
      section('聊天收藏', ['contentFavoritesIndex'], async () => {
          if (data.contentFavoritesIndex == null || await writeTextRows(STORE_ASSETS, [{ id: 'content_favorites_index_v1', data: data.contentFavoritesIndex }])) return;
          await DB.saveAssetRaw('content_favorites_index_v1', data.contentFavoritesIndex);
      });
      section('日记贴纸', ['savedJournalStickers'], async () => {
          await mergeStore(STORE_JOURNAL_STICKERS, data.savedJournalStickers, '日记贴纸', true);
          data.savedJournalStickers = undefined;
      }, data.savedJournalStickers?.length || 0);

      section('相册图片', ['galleryImages'], async () => {
          const pages = pendingBackupField(data.galleryImages)?.pages;
          if (pages && hasStore(STORE_GALLERY)) {
              let replace = !mediaOnly;
              let done = 0;
              for await (const page of pages()) {
                  if (!page.length) continue;
                  await putItems(STORE_GALLERY, page, '相册图片', true, done, data.galleryImages!.length, replace);
                  replace = false;
                  done += page.length;
              }
              if (!replacesTextTable(STORE_GALLERY) && replace) await clearStore(STORE_GALLERY);
          } else if (mediaOnly) await mergeStore(STORE_GALLERY, data.galleryImages, '相册图片');
          else await clearAndAdd(STORE_GALLERY, data.galleryImages, '相册图片');
          data.galleryImages = undefined;
      }, data.galleryImages?.length || 0);
      section('日记', ['diaries'], async () => {
          await clearAndAdd(STORE_DIARIES, data.diaries, '日记', true);
          data.diaries = undefined;
      }, data.diaries?.length || 0);
      section('任务', ['tasks'], async () => {
          await clearAndAdd(STORE_TASKS, data.tasks, '任务', false);
          data.tasks = undefined;
      }, data.tasks?.length || 0);
      section('纪念日', ['anniversaries'], async () => {
          await clearAndAdd(STORE_ANNIVERSARIES, data.anniversaries, '纪念日', false);
          data.anniversaries = undefined;
      }, data.anniversaries?.length || 0);
      section('房间待办', ['roomTodos'], async () => {
          await clearAndAdd(STORE_ROOM_TODOS, data.roomTodos, '房间待办', false);
          data.roomTodos = undefined;
      }, data.roomTodos?.length || 0);
      section('房间便签', ['roomNotes'], async () => {
          await clearAndAdd(STORE_ROOM_NOTES, data.roomNotes, '房间便签', false);
          data.roomNotes = undefined;
      }, data.roomNotes?.length || 0);
      section('群聊资料', ['groups'], async () => {
          await clearAndAdd(STORE_GROUPS, data.groups, '群聊资料', true);
          data.groups = undefined;
      }, data.groups?.length || 0);
      section('动态帖子', ['socialPosts'], async () => {
          await clearAndAdd(STORE_SOCIAL_POSTS, data.socialPosts, '动态帖子', true);
          data.socialPosts = undefined;
      }, data.socialPosts?.length || 0);
      section('学习课程', ['courses'], async () => {
          await clearAndAdd(STORE_COURSES, data.courses, '学习课程', false);
          data.courses = undefined;
      }, data.courses?.length || 0);
      section('角色自习室', ['characterStudySessions'], async () => {
          await clearAndAdd(STORE_CHARACTER_STUDY, data.characterStudySessions, '角色自习室', false);
          data.characterStudySessions = undefined as any;
      }, data.characterStudySessions?.length || 0);
      section('游戏记录', ['games'], async () => {
          await clearAndAdd(STORE_GAMES, data.games, '游戏记录', false);
          data.games = undefined;
      }, data.games?.length || 0);
      section('聊愈会话', ['healingSessions'], async () => {
          await clearAndAdd(STORE_HEALING_SESSIONS, data.healingSessions, '聊愈会话', false);
          data.healingSessions = undefined as any;
      }, data.healingSessions?.length || 0);
      section('聊愈原始记录', ['healingMessages'], async () => {
          await clearAndAdd(STORE_HEALING_MESSAGES, data.healingMessages, '聊愈原始记录', true);
          data.healingMessages = undefined as any;
      }, data.healingMessages?.length || 0);
      section('聊愈共享记忆', ['healingMemoryNodes'], async () => {
          await clearAndAdd(STORE_HEALING_MEMORY_NODES, data.healingMemoryNodes, '聊愈共享记忆', false);
          data.healingMemoryNodes = undefined as any;
      }, data.healingMemoryNodes?.length || 0);
      section('聊愈记忆向量', ['healingMemoryVectors'], async () => {
          await clearAndAdd(STORE_HEALING_MEMORY_VECTORS, data.healingMemoryVectors, '聊愈记忆向量', false);
          data.healingMemoryVectors = undefined as any;
      }, data.healingMemoryVectors?.length || 0);
      section('只做一个改变 · 改变', ['oneChangeChanges'], async () => {
          await clearAndAdd(STORE_ONE_CHANGE_CHANGES, data.oneChangeChanges, '只做一个改变 · 改变', false);
          data.oneChangeChanges = undefined as any;
      }, data.oneChangeChanges?.length || 0);
      section('只做一个改变 · 记录', ['oneChangeRecords'], async () => {
          await clearAndAdd(STORE_ONE_CHANGE_RECORDS, data.oneChangeRecords, '只做一个改变 · 记录', false);
          data.oneChangeRecords = undefined as any;
      }, data.oneChangeRecords?.length || 0);
      section('只做一个改变 · 标准版本', ['oneChangeStandardVersions'], async () => {
          await clearAndAdd(STORE_ONE_CHANGE_STANDARD_VERSIONS, data.oneChangeStandardVersions, '只做一个改变 · 标准版本', false);
          data.oneChangeStandardVersions = undefined as any;
      }, data.oneChangeStandardVersions?.length || 0);
      section('只做一个改变 · 状态事件', ['oneChangeStateEvents'], async () => {
          await clearAndAdd(STORE_ONE_CHANGE_STATE_EVENTS, data.oneChangeStateEvents, '只做一个改变 · 状态事件', false);
          data.oneChangeStateEvents = undefined as any;
      }, data.oneChangeStateEvents?.length || 0);
      section('只做一个改变 · 设置', ['oneChangeSettings'], async () => {
          await clearAndAdd(STORE_ONE_CHANGE_SETTINGS, data.oneChangeSettings, '只做一个改变 · 设置', false);
          data.oneChangeSettings = undefined as any;
      }, data.oneChangeSettings?.length || 0);
      section('世界书', ['worldbooks'], async () => {
          await clearAndAdd(STORE_WORLDBOOKS, data.worldbooks, '世界书', false);
          data.worldbooks = undefined;
      }, data.worldbooks?.length || 0);
      section('热梗条目', !mediaOnly && ['memeLibrary'], async () => {
          (await import('./memeChat')).saveMemeLibrary(data.memeLibrary!);
          data.memeLibrary = undefined;
      }, 1);
      section('剧情剧场', ['storyTheaters'], async () => {
          await clearAndAdd(STORE_STORY_THEATERS, data.storyTheaters, '剧情剧场', false);
          data.storyTheaters = undefined;
      }, data.storyTheaters?.length || 0);
      section('剧情预设', ['storyTheaterPresets'], async () => {
          await clearAndAdd(STORE_STORY_THEATER_PRESETS, data.storyTheaterPresets, '剧情预设', false);
          data.storyTheaterPresets = undefined;
      }, data.storyTheaterPresets?.length || 0);
      section('剧场面具箱', ['storyTheaterMasks'], async () => {
          await clearAndAdd(STORE_STORY_THEATER_MASKS, data.storyTheaterMasks, '剧场面具箱', true);
          data.storyTheaterMasks = undefined;
      }, data.storyTheaterMasks?.length || 0);
      section('小说', ['novels'], async () => {
          await clearAndAdd(STORE_NOVELS, data.novels, '小说', false);
          data.novels = undefined;
      }, data.novels?.length || 0);
      section('彼方小说库', ['vrNovels'], async () => {
          await clearAndAdd(STORE_VR_NOVELS, data.vrNovels, '彼方小说库', false);
          data.vrNovels = undefined;
      }, data.vrNovels?.length || 0);
      section('彼方批注', ['vrAnnotations'], async () => {
          await clearAndAdd(STORE_VR_ANNOTATIONS, data.vrAnnotations, '彼方批注', false);
          data.vrAnnotations = undefined;
      }, data.vrAnnotations?.length || 0);
      section('捏脸自定义部件', ['customCreatorParts'], async () => {
          // restoreAssets=true：部件 src/shadowSrc 是 data:image，media/full 导出时被抽进 zip，
          // 导入必须经 beforeWrite 把 assets/*.png 路径还原回 base64，否则部件图裂成死链。
          await restoreMediaCollection(STORE_CC_PARTS, data.customCreatorParts, '捏脸自定义部件', true);
          data.customCreatorParts = undefined as any;
      }, data.customCreatorParts?.length || 0);
      section('听歌房', ['vrMusicRoom'], async () => {
          await beforeWrite(data.vrMusicRoom, '听歌房', true);
          if (hasStore(STORE_VR_MUSIC) && data.vrMusicRoom && !await writeTextRows(STORE_VR_MUSIC, [{ ...data.vrMusicRoom, id: 'state' }])) await DB.saveVRMusicRoom(data.vrMusicRoom);
          data.vrMusicRoom = undefined;
      }, 1);
      section('留言簿', ['vrGuestbook'], async () => {
          await beforeWrite(data.vrGuestbook, '留言簿', true);
          if (hasStore(STORE_VR_GUESTBOOK) && data.vrGuestbook && !await writeTextRows(STORE_VR_GUESTBOOK, [{ ...data.vrGuestbook, id: 'board', messages: data.vrGuestbook.messages || [] }])) await DB.saveVRGuestbook(data.vrGuestbook);
          data.vrGuestbook = undefined;
      }, 1);
      section('剧院剧本', ['vrScripts'], async () => {
          if (hasStore(STORE_VR_SCRIPTS) && Array.isArray(data.vrScripts)) await saveRows(STORE_VR_SCRIPTS, await hydrated<any>(data.vrScripts, '剧院剧本'), s => DB.saveVRScript(s));
          data.vrScripts = undefined;
      }, data.vrScripts?.length || 0);
      section('历史舞台剧', ['vrStagedPlays'], async () => {
          if (hasStore(STORE_VR_PLAYS) && Array.isArray(data.vrStagedPlays)) await saveRows(STORE_VR_PLAYS, await hydrated<any>(data.vrStagedPlays, '历史舞台剧'), p => DB.saveVRStagedPlay(p));
          data.vrStagedPlays = undefined;
      }, data.vrStagedPlays?.length || 0);
      section('剧院预设', ['vrPresets'], async () => {
          if (hasStore(STORE_VR_PRESETS) && Array.isArray(data.vrPresets)) await saveRows(STORE_VR_PRESETS, await hydrated<any>(data.vrPresets, '剧院预设'), p => DB.saveVRPreset(p));
          data.vrPresets = undefined;
      }, data.vrPresets?.length || 0);
      section('邮局信件', ['vrLetters'], async () => {
          await clearAndAdd(STORE_VR_LETTERS, data.vrLetters, '邮局信件', false);
          data.vrLetters = undefined;
      }, data.vrLetters?.length || 0);
      section('彼方设置', ['vrSettings'], async () => {
          if (hasStore(STORE_VR_SETTINGS) && Array.isArray(data.vrSettings)) {
              for (const rec of fillStoreRows(STORE_VR_SETTINGS, await hydrated(data.vrSettings, '彼方设置'), options.keptSecrets)) {
                  if (rec?.id === MARKET_RECORD_ID && mediaOnly) continue;
                  if (!rec?.id || rec.id === MARKET_RECORD_ID || !await writeTextRows(STORE_VR_SETTINGS, [rec])) await DB.saveVRSettingRecord(rec);
                  if (rec?.id === MARKET_RECORD_ID) options.onMarketRestored?.();
              }
          }
          data.vrSettings = undefined;
      }, data.vrSettings?.length || 0);
      section('心心相印', ['heartSyncRecords'], async () => {
          const heartSyncRecords = (data.heartSyncRecords || []).filter((record: HeartSyncRecord) => !isRetiredHeartSyncRecord(record));
          await clearAndAdd(STORE_HEART_SYNC, heartSyncRecords, '心心相印', false);
          data.heartSyncRecords = undefined as any;
      }, data.heartSyncRecords?.length || 0);
      section('辩论赛', ['debateSessions'], async () => {
          await clearAndAdd(STORE_DEBATE, data.debateSessions, '辩论赛', false);
          data.debateSessions = undefined as any;
      }, data.debateSessions?.length || 0);
      section('剧本杀模板', ['murderMysteryScripts'], async () => {
          await clearAndAdd(STORE_MURDER_MYSTERY_SCRIPTS, data.murderMysteryScripts, '剧本杀模板', false);
          data.murderMysteryScripts = undefined as any;
      }, data.murderMysteryScripts?.length || 0);
      section('剧本杀对局', ['murderMysterySessions'], async () => {
          await clearAndAdd(STORE_MURDER_MYSTERY_SESSIONS, data.murderMysterySessions, '剧本杀对局', false);
          data.murderMysterySessions = undefined as any;
      }, data.murderMysterySessions?.length || 0);
      section('剧本杀事件', ['murderMysteryEvents'], async () => {
          await clearAndAdd(STORE_MURDER_MYSTERY_EVENTS, data.murderMysteryEvents, '剧本杀事件', false);
          data.murderMysteryEvents = undefined as any;
      }, data.murderMysteryEvents?.length || 0);
      section('桌游', ['boardGameSessions'], async () => {
          await clearAndAdd(STORE_BOARD_GAME_SESSIONS, data.boardGameSessions, '桌游', false);
          data.boardGameSessions = undefined as any;
      }, data.boardGameSessions?.length || 0);
      section('人生重映', ['lifeReplayRecords'], async () => {
          await clearAndAdd(STORE_LIFE_REPLAY, data.lifeReplayRecords, '人生重映', false);
          data.lifeReplayRecords = undefined as any;
      }, data.lifeReplayRecords?.length || 0);
      section('居委会', ['communityCommitteeSessions'], async () => {
          await clearAndAdd(STORE_COMMUNITY_COMMITTEE, data.communityCommitteeSessions, '居委会', false);
          data.communityCommitteeSessions = undefined as any;
      }, data.communityCommitteeSessions?.length || 0);
      section('小宇宙', ['podcastRecords'], async () => {
          await clearAndAdd(STORE_PODCAST, data.podcastRecords, '小宇宙', false);
          await import('./podcast/platform').then(module => module.invalidatePodcastStorage());
          data.podcastRecords = undefined;
      }, data.podcastRecords?.length || 0);
      section('任务工坊', ['taskWorkshopRecords'], async () => {
          await clearAndAdd(STORE_TASK_WORKSHOP, data.taskWorkshopRecords, '任务工坊', false);
          data.taskWorkshopRecords = undefined as any;
      }, data.taskWorkshopRecords?.length || 0);
      section('角色卡工坊', ['characterCardWorkbenches'], async () => {
          await clearAndAdd(STORE_CHARACTER_CARD_WORKBENCH, await loaded(data.characterCardWorkbenches), '角色卡工坊', false);
      }, data.characterCardWorkbenches?.length || 0);
      section('新年饺子小院', ['newYearCourtyardSessions'], async () => {
          await clearAndAdd(STORE_NEW_YEAR_COURTYARD, await loaded(data.newYearCourtyardSessions), '新年饺子小院', false);
      }, data.newYearCourtyardSessions?.length || 0);
      section('回神小站', !mediaOnly && ['mindStationRecords'], async () => {
          const drafts = await readStationLocalDrafts(db);
          const rows = await loaded(data.mindStationRecords);
          await clearAndAdd('mind_station_records', rows?.map(row => restoreStationLocalParts(row, drafts)), '回神小站', false);
          data.mindStationRecords = undefined;
      }, data.mindStationRecords?.length || 0);
      section('愿望寄存处', !mediaOnly && ['wishVaultRecords'], async () => {
          await clearAndAdd('wish_vault_records', data.wishVaultRecords, '愿望寄存处', false);
          data.wishVaultRecords = undefined;
      }, data.wishVaultRecords?.length || 0);
      section('阅读室', ['readingRoomRecords'], async () => {
          await (mediaOnly ? mergeStore : clearAndAdd)('reading_room', data.readingRoomRecords, '阅读室', true);
          if (!mediaOnly) await withStore('reading_room', store => {
              store.put({ id: 'readingRoom:meta', kind: 'reading_meta', epoch: crypto.randomUUID() });
          });
          data.readingRoomRecords = undefined;
      }, data.readingRoomRecords?.length || 0);
      section('周边工坊', ['goodsWorks'], async () => {
          await (mediaOnly ? mergeStore : clearAndAdd)('goods_works', data.goodsWorks, '周边工坊', true);
          data.goodsWorks = undefined;
      }, data.goodsWorks?.length || 0);
      section('时间胶囊', ['timeCapsuleRecords'], async () => {
          await clearAndAdd(STORE_TIME_CAPSULE, data.timeCapsuleRecords, '时间胶囊', false);
          data.timeCapsuleRecords = undefined as any;
          if (hasStore(STORE_TIME_CAPSULE)) await DB.recoverTimeCapsuleInviteBatches();
      }, data.timeCapsuleRecords?.length || 0);
      section('个人空间', !mediaOnly && ['personalSpaceRecords'], async () => {
          const { restorePersonalSpaceBackup } = await import('./personalSpaceBackup');
          await restorePersonalSpaceBackup(db, data.personalSpaceRecords!);
          data.personalSpaceRecords = undefined;
      }, data.personalSpaceRecords?.length || 0);
      section('我的日程', ['myScheduleRecords'], async () => {
          await clearAndAdd(STORE_MY_SCHEDULE, data.myScheduleRecords, '我的日程', false);
          data.myScheduleRecords = undefined as any;
      }, data.myScheduleRecords?.length || 0);
      section('邮局身份', ['vrPostOffice'], async () => {
          importPostOfficeLocal((data as any).vrPostOffice);
          (data as any).vrPostOffice = undefined;
      }, 1);
      section('信号坠落处', ['vrSignal'], async () => {
          importSignalLocal(data.vrSignal);
          data.vrSignal = undefined;
      }, 1);
      section('家园世界', ['worlds'], async () => {
          await clearAndAdd(STORE_WORLDS, data.worlds, '家园世界', false);
          data.worlds = undefined;
      }, data.worlds?.length || 0);
      section('家园演绎历史', ['worldEpisodes'], async () => {
          await clearAndAdd(STORE_WORLD_EPISODES, data.worldEpisodes, '家园演绎历史', false);
          data.worldEpisodes = undefined;
      }, data.worldEpisodes?.length || 0);
      section('家园本机配置', ['worldHomeLocal'], async () => {
          importWorldHomeLocal(data.worldHomeLocal); // 全局 API + 文风收藏
          data.worldHomeLocal = undefined;
      }, 1);
      section('瑞幸配置', ['luckinLocal'], async () => {
          importLuckinLocal(data.luckinLocal); // token + 启用状态
          data.luckinLocal = undefined;
      }, 1);
      section('麦当劳配置', ['mcdLocal'], async () => {
          importMcdLocal(data.mcdLocal); // token + 启用状态
          data.mcdLocal = undefined;
      }, 1);
      section('3D 家园本机偏好', ['home3DLocal'], async () => {
          importHome3DLocal(data.home3DLocal);
          // Imported assets may contain an older localStorage mirror. Do not let
          // the next startup resurrect preferences explicitly reset by this backup.
          const mirror = await DB.getAssetRaw('ls_mirror_v1');
          if (mirror?.data && typeof mirror.data === 'object' && !Array.isArray(mirror.data)) {
              const values = {...mirror.data};
              for (const key of HOME3D_LOCAL_KEYS) delete values[key];
              await DB.saveAssetRaw('ls_mirror_v1', {...mirror, data: {...values, ...exportHome3DLocal()}});
          }
          data.home3DLocal = undefined;
      });

      section('MCP 服务器配置', ['mcpLocal'], async () => {
          importMcpLocal(data.mcpLocal); // 用户自配的 MCP 服务器列表
          data.mcpLocal = undefined;
      }, 1);
      section('表情包视觉理解开关', ['stickerVisionLocal'], async () => {
          importStickerVisionLocal((data as any).stickerVisionLocal); // 全局开关（存 localStorage）
          (data as any).stickerVisionLocal = undefined;
      }, 1);
      section('聊天功能顺序', ['chatActionOrders'], async () => {
          saveChatActionOrders(data.chatActionOrders);
          data.chatActionOrders = undefined;
      }, 1);
      section('最近会话置顶', ['recentConversationPins'], async () => {
          await restoreConversationPins(data.recentConversationPins, pinRestore.epoch);
          data.recentConversationPins = undefined;
      }, 1);
      section('主动消息配置', ['amsg2GlobalConfig'], async () => {
          // 必须在 OSContext 那段「导入后跟云端对一次账」之前落地：那段的第一道门是
          // 「本机有没有 Worker 地址」，地址还没写回去的话它会整段跳过，旧档角色留在
          // 云端的无主任务就没人取消，等用户手填回地址时照样到点推送。
          await importAmsg2GlobalConfig(
              data.amsg2GlobalConfig,
              { allowBackendConnection: options.allowBackendConnection },
          );
          data.amsg2GlobalConfig = undefined;
      }, 1);
      section('真实定位设置', !mediaOnly && ['userLocationSettings'], async () => {
          await importUserLocationSettings(userLocationSettings);
          data.userLocationSettings = undefined;
      }, 1);
      section('外挂字幕设置', !mediaOnly && ['chatSubtitleByChar'], async () => {
          importSubtitleSettings(data.chatSubtitleByChar);
          data.chatSubtitleByChar = undefined;
      }, 1);
      // 换成另一位作者时会先清掉原来那位的默认署名，所以排在美化偏好前面
      section('美化作者身份', ['beautyAuthorLocal'], async () => {
          importBeautyAuthorBackup(data.beautyAuthorLocal);data.beautyAuthorLocal=undefined;
      });
      section('美化偏好', ['beautyPreferences'], async () => {
          importBeautyPreferences(data.beautyPreferences);data.beautyPreferences=undefined;
      });
      section('桌面皮肤偏好', ['desktopSkinLocal'], async () => {
          await importDesktopSkinLocal(data.desktopSkinLocal); // 界面配色 + 看板 banner（data URL→本机 blob）
          data.desktopSkinLocal = undefined;
      }, 1);
      section('歌曲', !mediaOnly && ['songs'], async () => {
          await clearAndAdd(STORE_SONGS, data.songs, '歌曲', false);
          data.songs = undefined;
      }, data.songs?.length || 0);
      section('练习本', ['quizSessions'], async () => {
          await clearAndAdd(STORE_QUIZZES, data.quizSessions, '练习本', false);
          data.quizSessions = undefined;
      }, data.quizSessions?.length || 0);
      section('攻略本', ['guidebookSessions'], async () => {
          await clearAndAdd(STORE_GUIDEBOOK, data.guidebookSessions, '攻略本', false);
          data.guidebookSessions = undefined;
      }, data.guidebookSessions?.length || 0);
      section('定时消息', ['scheduledMessages'], async () => {
          await clearAndAdd(STORE_SCHEDULED, data.scheduledMessages || [], '定时消息', false);
          data.scheduledMessages = undefined;
      }, data.scheduledMessages?.length || 0);
      section('人生模拟', ['lifeSimState'], async () => {
          if (!hasStore(STORE_LIFE_SIM)) return;
          await beforeWrite(data.lifeSimState, '人生模拟', true);
          await replaceSingles(STORE_LIFE_SIM, data.lifeSimState ? fillStoreRows(STORE_LIFE_SIM, [{ ...data.lifeSimState, id: 'main' }], options.keptSecrets) : []);
          data.lifeSimState = undefined;
      }, data.lifeSimState ? 1 : 0);
      section('银行流水', ['bankTransactions'], async () => {
          await clearAndAdd(STORE_BANK_TX, data.bankTransactions, '银行流水', false);
          data.bankTransactions = undefined;
      }, data.bankTransactions?.length || 0);
      section('小红书活动', ['xhsActivities'], async () => {
          await clearAndAdd(STORE_XHS_ACTIVITIES, data.xhsActivities, '小红书活动', false);
          data.xhsActivities = undefined;
      }, data.xhsActivities?.length || 0);
      section('角色小红书主页', ['xhsOwnedPosts'], async () => {
          await clearAndAdd(STORE_XHS_OWNED_POSTS, data.xhsOwnedPosts, '角色小红书主页', false);
          data.xhsOwnedPosts = undefined;
      }, data.xhsOwnedPosts?.length || 0);
      section('小红书图库', ['xhsStockImages'], async () => {
          await clearAndAdd(STORE_XHS_STOCK, data.xhsStockImages, '小红书图库', true);
          data.xhsStockImages = undefined;
      }, data.xhsStockImages?.length || 0);

      // Memory Palace (记忆宫殿)
      section('记忆节点', ['memoryNodes'], async () => {
          await clearAndAdd('memory_nodes', data.memoryNodes, '记忆节点', false);
          data.memoryNodes = undefined;
      }, data.memoryNodes?.length || 0);
      section('记忆向量', ['memoryVectors'], async () => {
          if (!data.memoryVectors || !hasStore('memory_vectors')) {
              data.memoryVectors = undefined;
              return;
          }
          if (pendingBackupField(data.memoryVectors)?.pages) {
              await clearAndAdd('memory_vectors', data.memoryVectors, '记忆向量', false);
              data.memoryVectors = undefined;
              return;
          }
          await clearStore('memory_vectors');
          const CHUNK_SIZE = 50;
          const total = data.memoryVectors.length;
          for (let i = 0; i < total; i += CHUNK_SIZE) {
              const end = Math.min(i + CHUNK_SIZE, total);
              const chunk = data.memoryVectors.slice(i, end).filter(Boolean).map((v: any) => {
                  if (!v || !v.vector || !Array.isArray(v.vector)) return v;
                  const f32 = new Float32Array(v.vector);
                  return { ...v, vector: new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength) };
              });
              await withStore('memory_vectors', store => {
                  chunk.forEach((item: any) => store.put(item));
              });
              for (let j = i; j < end; j++) {
                  (data.memoryVectors as any[])[j] = undefined;
              }
              report('记忆向量', 'items', end, total);
          }
          data.memoryVectors = undefined;
      }, data.memoryVectors?.length || 0);
      section('记忆关系', ['memoryLinks'], async () => {
          await clearAndAdd('memory_links', data.memoryLinks, '记忆关系', false);
          data.memoryLinks = undefined;
      }, data.memoryLinks?.length || 0);
      section('话题盒', ['topicBoxes'], async () => {
          await clearAndAdd('topic_boxes', data.topicBoxes, '话题盒', false);
          data.topicBoxes = undefined;
      }, data.topicBoxes?.length || 0);
      section('期待事项', ['anticipations'], async () => {
          await clearAndAdd('anticipations', data.anticipations, '期待事项', false);
          data.anticipations = undefined;
      }, data.anticipations?.length || 0);
      section('事件盒', ['eventBoxes'], async () => {
          await clearAndAdd('event_boxes', data.eventBoxes, '事件盒', false);
          data.eventBoxes = undefined;
      }, data.eventBoxes?.length || 0);
      section('房间门牌', ['roomPlates'], async () => {
          await clearAndAdd('room_plates', data.roomPlates, '房间门牌', false);
          data.roomPlates = undefined;
      }, data.roomPlates?.length || 0);
      section('消化日志', ['digestReports'], async () => {
          await clearAndAdd('digest_reports', data.digestReports, '消化日志', false);
          data.digestReports = undefined;
      }, data.digestReports?.length || 0);
      section('记忆批次', ['memoryBatches'], async () => {
          await clearAndAdd('memory_batches', data.memoryBatches, '记忆批次', false);
          data.memoryBatches = undefined;
      }, data.memoryBatches?.length || 0);

      // 角色日程表（每日日程 + 意识流）
      section('每日程', ['dailySchedules'], async () => {
          if (mediaOnly) await restoreMediaRows('daily_schedule', (await loaded(data.dailySchedules)) || [], '每日程');
          else await clearAndAdd(STORE_DAILY_SCHEDULE, data.dailySchedules, '每日程', true);
          data.dailySchedules = undefined as any;
      }, data.dailySchedules?.length || 0);
      section('角色生活状态', ['characterLifeStates'], async () => {
          await clearAndAdd(STORE_CHARACTER_LIFE, data.characterLifeStates, '角色生活状态', false);
          data.characterLifeStates = undefined as any;
      }, data.characterLifeStates?.length || 0);

      // 手账（跨角色聚合留痕本）
      section('手账', ['handbooks'], async () => {
          await clearAndAdd(STORE_HANDBOOK, data.handbooks, '手账', false);
          data.handbooks = undefined;
      }, data.handbooks?.length || 0);

      // 手账 Tracker（健康/生活打卡引擎）
      section('打卡项目', ['trackers'], async () => {
          await clearAndAdd(STORE_TRACKERS, data.trackers, '打卡项目', false);
          data.trackers = undefined;
      }, data.trackers?.length || 0);
      section('打卡记录', ['trackerEntries'], async () => {
          // 旧的打卡照片是 base64，导出时抽成了 assets/ 文件，要还原回来
          await clearAndAdd(STORE_TRACKER_ENTRIES, data.trackerEntries, '打卡记录', true);
          data.trackerEntries = undefined;
      }, data.trackerEntries?.length || 0);

      // 生活记录（档案 App：生理期/药盒/锻炼 + 药盒计划 + 设置）
      section('生活记录', ['lifeRecords'], async () => {
          await clearAndAdd(STORE_LIFE_RECORDS, data.lifeRecords, '生活记录', false);
          data.lifeRecords = undefined;
      }, data.lifeRecords?.length || 0);
      section('药盒计划', ['medPlans'], async () => {
          await clearAndAdd(STORE_MED_PLANS, data.medPlans, '药盒计划', false);
          data.medPlans = undefined;
      }, data.medPlans?.length || 0);
      section('生活记录设置', ['lifeRecordSettings'], async () => {
          await clearAndAdd(STORE_LIFE_SETTINGS, data.lifeRecordSettings, '生活记录设置', false);
          data.lifeRecordSettings = undefined;
      }, data.lifeRecordSettings?.length || 0);
      section('跟练动作本', ['workoutRoutines'], async () => {
          await clearAndAdd(STORE_WORKOUT_ROUTINES, data.workoutRoutines, '跟练动作本', false);
          data.workoutRoutines = undefined;
      }, data.workoutRoutines?.length || 0);

      // 热点快照（全角色共享缓存）
      section('热点快照', ['hotNewsSnapshots'], async () => {
          await clearAndAdd(STORE_HOTNEWS, data.hotNewsSnapshots, '热点快照', false);
          data.hotNewsSnapshots = undefined;
      }, data.hotNewsSnapshots?.length || 0);

      // Pixel Home（小屋像素界面）
      section('像素小屋素材', ['pixelHomeAssets'], async () => {
          await clearAndAdd('pixel_home_assets', data.pixelHomeAssets, '像素小屋素材', true);
          data.pixelHomeAssets = undefined;
      }, data.pixelHomeAssets?.length || 0);
      section('像素小屋布局', ['pixelHomeLayouts'], async () => {
          await clearAndAdd('pixel_home_layouts', data.pixelHomeLayouts, '像素小屋布局', false);
          data.pixelHomeLayouts = undefined;
      }, data.pixelHomeLayouts?.length || 0);

      // 自定义 App：包和数据随整合 / 文字包整表恢复。
      let droppedCustomAppIds = new Set<string>();
      section('自定义 App', !mediaOnly && ['customApps'], async () => {
          const rows = await loaded(data.customApps);
          if (Array.isArray(rows)) {
              const { apps, droppedIds, outdatedNames } = sanitizeRestoredCustomApps(rows);
              droppedCustomAppIds = droppedIds;
              if (outdatedNames.length) options.onOutdatedCustomApps?.(outdatedNames);
              await clearAndAdd(STORE_CUSTOM_APPS, apps, '自定义 App', true);
          }
          data.customApps = undefined;
      }, data.customApps?.length || 0);
      section('自定义 App 数据', !mediaOnly && ['customAppData'], async () => {
          const rows = await loaded(data.customAppData);
          await clearAndAdd(STORE_CUSTOM_APP_DATA, Array.isArray(rows) ? rows.filter(row => !droppedCustomAppIds.has(row?.appId)) : rows, '自定义 App 数据', false);
          data.customAppData = undefined;
      }, data.customAppData?.length || 0);
      section('自定义 App 写入记录', !mediaOnly && ['customAppWrites'], async () => {
          const rows = await loaded(data.customAppWrites);
          await clearAndAdd(STORE_CUSTOM_APP_WRITES, Array.isArray(rows) ? rows.filter(row => !droppedCustomAppIds.has(row?.appId)) : rows, '自定义 App 写入记录', false);
          data.customAppWrites = undefined;
      }, data.customAppWrites?.length || 0);
      section('自定义 App 图标', ['customAppIcons'], async () => {
          const icons = (await loaded(data.customAppIcons) || []).filter(item => typeof item?.id === 'string' && typeof item.icon === 'string');
          if (hasStore(STORE_CUSTOM_APPS) && icons.length) {
              await beforeWrite(icons, '自定义 App 图标', true);
              const iconById = new Map(icons.map(item => [item.id, item]));
              const patchedApps = (await getAllFromStore<InstalledCustomApp>(STORE_CUSTOM_APPS))
                  .filter(app => iconById.has(app.id))
                  .map(app => mergeRestoredCustomAppIcon(app, iconById.get(app.id)!));
              await putItems(STORE_CUSTOM_APPS, patchedApps, '自定义 App 图标', false);
          }
          data.customAppIcons = undefined;
      }, data.customAppIcons?.length || 0);

      for (const [field, storeName, label] of [
          ['trackerPhotos', STORE_TRACKER_ENTRIES, '打卡照片'],
          ['storyMaskAvatars', STORE_STORY_THEATER_MASKS, '剧场人物头像'],
      ] as const) {
          section(label, [field], async () => {
              const media: Array<{ id: string }> = await loaded(data[field]) || [];
              if (hasStore(storeName) && media.length) {
                  await beforeWrite(media, label, true);
                  const byId = new Map(media.map(row => [row?.id, row]));
                  const patchedRows = (await getAllFromStore<{ id: string }>(storeName)).filter(row => byId.has(row.id))
                      .map(row => fillPhotoMedia(row, byId.get(row.id)));
                  await putItems(storeName, patchedRows, label, false);
              }
              data[field] = undefined;
          }, data[field]?.length || 0);
      }

      const profile = mediaOnly ? data.userProfileMedia ?? data.userProfile : data.userProfile;
      section('用户资料', mediaOnly ? ['userProfileMedia', 'userProfile'] : ['userProfile'], async () => {
          if (!hasStore(STORE_USER)) return;
          await beforeWrite(profile, '用户资料', true);
          if (!mediaOnly) await replaceSingles(STORE_USER, data.userProfile ? [{ ...data.userProfile, id: 'me' }] : []);
          else await withStore(STORE_USER, store => {
              if (!profile) return;
              const request = store.get('me');
              request.onsuccess = () => {
                  if (request.result) store.put(restoreUserProfileMedia(request.result, profile));
              };
          });
          data.userProfile = undefined;
          data.userProfileMedia = undefined;
      }, profile ? 1 : 0);

      section('银行状态', ['bankState', 'bankDollhouse'], async () => {
          if (!hasStore(STORE_BANK_DATA)) return;
          await beforeWrite([data.bankState, data.bankDollhouse], '银行状态', true);
          await withStore(STORE_BANK_DATA, store => {
              if (!mediaOnly) store.clear();
              if (data.bankState) {
                  store.put({ ...data.bankState, id: 'main_state' });
              }
              if (data.bankDollhouse) {
                  store.put({ id: 'dollhouse_state', data: data.bankDollhouse });
              }
          });
          data.bankState = undefined as any;
          data.bankDollhouse = undefined as any;
      }, (data.bankState ? 1 : 0) + (data.bankDollhouse ? 1 : 0));
      // 上面的媒体字段写完再按值补一遍，此时仍空着的位置才会被填上。按展开后的图片体积分批，每批一个事务。
      section('图片补丁', mediaOnly && ['imagePatches'], async () => {
          const source = data.imagePatches!, total = source.length;
          const pages = pendingBackupField(source)?.pages ?? (async function* () { yield await loaded(source); });
          // 单独存的主题图片按本机主题判断哪些位置空着，见 backupMediaAssets.ts。
          const emptyRow = emptyThemeAsset(readThemeSetting(localStorage));
          let done = 0, collaboration: IDBDatabase | undefined;
          for await (const batch of prepareMessageBatches(pages(), rows => beforeWrite(rows, '图片补丁', true), true, options.backupAssetSize)) {
              for (let i = 0; i < batch.length;) {
                  const { store } = batch[i] as ImagePatch;
                  let end = i + 1;
                  while (end < batch.length && batch[end].store === store) end++;
                  const collab = store.startsWith('collab_');
                  if (collab) collaboration ??= await (await import('../features/collaboration/store')).openCollaborationSpace(SESSION_SPACE_ID);
                  await applyImagePatches(collab ? collaboration! : db, collab ? store.slice('collab_'.length) : store, batch.slice(i, end),
                      patchReport, store === 'assets' ? emptyRow : undefined);
                  i = end;
              }
              report('图片补丁', 'items', done += batch.length, total);
          }
          data.imagePatches = undefined;
          if (patchReport.missingCharacters.size) options.onUnmatchedMedia?.({ characters: patchReport.missingCharacters.size, users: 0 });
          if (!options.patchReport) logPatchReport(patchReport);
      }, data.imagePatches?.length || 0);
      await runSections();
      await finishTextTables([...replacedTextTables], db);
      for (const [storeName, pending] of replacedSecrets) await pending.removeRest(db, storeName);
      // 导入会覆盖相同 ID 的旧记录，不能复用导入前或中途建立的校正缓存。
      if (!mediaOnly && data.portableLocalSettings) restorePortableLocalSettings(localStorage, data.portableLocalSettings);
      invalidateStoryTimelineRepair(db);
      await ensureStoryTimelineRepair(db);
      } finally { pinRestore.finish(); }

  },

  /**
   * 只读 assets 表里某个前缀下的条目（按键排序）。这张表还存着语音、语音合成和歌曲缓存，
   * 整表读一次能有几百 MB，只要一类键时用这个。
   */
  getAssetsByPrefix: async (prefix: string): Promise<{id: string, data: string}[]> => {
    const db = await openDB();
    // 上界取「前缀末位字符加一」，正好圈住所有以该前缀开头的键。
    const upper = prefix.slice(0, -1) + String.fromCharCode(prefix.charCodeAt(prefix.length - 1) + 1);
    return new Promise((resolve, reject) => {
      const request = db.transaction(STORE_ASSETS, 'readonly').objectStore(STORE_ASSETS)
        .getAll(IDBKeyRange.bound(prefix, upper, false, true));
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }
};

