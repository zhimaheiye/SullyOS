import { BookOpenUser, Plant, Sticker } from '@phosphor-icons/react';
import wishVaultIcon from './apps/wishVault/icon.svg';
import React from 'react';
import personalSpaceIcon from './apps/personalSpace.svg';
import BibiIcon from './components/os/BibiIcon';
import SpaceManagerIcon from './components/os/SpaceManagerIcon';
import { AppConfig, AppID } from './types';
import { packageHas, type PackageFeature } from './utils/iosPackage';
import {
  PawPrint,
  UserCircle,
  IdentificationCard,
  ChatTeardrop,
  UsersThree,
  GearSix,
  Images,
  PaintBrush,
  Palette,
  Heart,
  BookOpenText,
  SealCheck,
  House,
  DeviceMobileCamera,
  Fire,
  Books,
  Question,
  GameController,
  CardsThree,
  Globe,
  PenNib,
  FileCode,
  PiggyBank,
  Compass,
  Camera,
  Sparkle,
  GlobeSimple,
  MusicNotes,
  PhoneCall,
  Crosshair,
  Smiley,
  Brain,
  Notebook,
  Plugs,
  Newspaper,
  Planet,
  Wrench,
  HouseLine,
  HeartStraight,
  Gavel,
  ClockCounterClockwise,
  Briefcase,
  Buildings,
  Eye,
  HourglassMedium,
  MapTrifold,
  CalendarDots,
  Handshake,
  Tree,
  Target,
  FilmSlate,
  SquaresFour,
  Leaf,
  Storefront,
} from '@phosphor-icons/react';

// SVG 图标库 - Phosphor Icons
export const Icons: Record<string, React.FC<{ className?: string }>> = {
  Character: ({ className }) => <UserCircle className={className} weight="regular" />,
  User: ({ className }) => <IdentificationCard className={className} weight="regular" />,
  Chat: ({ className }) => <ChatTeardrop className={className} weight="regular" />,
  GroupChat: ({ className }) => <UsersThree className={className} weight="regular" />,
  Settings: ({ className }) => <GearSix className={className} weight="regular" />,
  Gallery: ({ className }) => <Images className={className} weight="regular" />,
  SpaceManager: SpaceManagerIcon,
  ThemeMaker: ({ className }) => <PaintBrush className={className} weight="regular" />,
  Appearance: ({ className }) => <Palette className={className} weight="regular" />,
  Date: ({ className }) => <Heart className={className} weight="regular" />,
  Journal: ({ className }) => <BookOpenText className={className} weight="regular" />,
  Schedule: ({ className }) => <SealCheck className={className} weight="regular" />,
  Room: ({ className }) => <House className={className} weight="regular" />,
  CheckPhone: ({ className }) => <DeviceMobileCamera className={className} weight="regular" />,
  DesktopPet: ({ className }) => <PawPrint className={className} weight="regular" />,
  FriendFeed: ({ className }) => <BibiIcon variant="line" className={className} />,
  Social: ({ className }) => <Fire className={className} weight="regular" />,
  Study: ({ className }) => <Books className={className} weight="regular" />,
  FAQ: ({ className }) => <Question className={className} weight="regular" />,
  Game: ({ className }) => <GameController className={className} weight="regular" />,
  BoardGame: ({ className }) => <CardsThree className={className} weight="regular" />,
  MurderMystery: ({ className }) => <Books className={className} weight="regular" />,
  Worldbook: ({ className }) => <Globe className={className} weight="regular" />,
  Novel: ({ className }) => <PenNib className={className} weight="regular" />,
  Bank: ({ className }) => <PiggyBank className={className} weight="regular" />,
  XhsFreeRoam: ({ className }) => <Compass className={className} weight="regular" />,
  XhsStock: ({ className }) => <Camera className={className} weight="regular" />,
  SpecialMoments: ({ className }) => <Sparkle className={className} weight="regular" />,
  Browser: ({ className }) => <GlobeSimple className={className} weight="regular" />,
  Songwriting: ({ className }) => <MusicNotes className={className} weight="regular" />,
  Music: ({ className }) => <MusicNotes className={className} weight="regular" />,
  Call: ({ className }) => <PhoneCall className={className} weight="regular" />,
  Companion: ({ className }) => <Compass className={className} weight="regular" />,
  Guidebook: ({ className }) => <Crosshair className={className} weight="regular" />,
  LifeSim: ({ className }) => <Smiley className={className} weight="regular" />,
  MemoryPalace: ({ className }) => <Brain className={className} weight="regular" />,
  Handbook: ({ className }) => <Notebook className={className} weight="regular" />,
  QQBridge: ({ className }) => <Plugs className={className} weight="regular" />,
  HotNews: ({ className }) => <Newspaper className={className} weight="regular" />,
  VRWorld: ({ className }) => <Planet className={className} weight="regular" />,
  CharCreatorDev: ({ className }) => <Wrench className={className} weight="regular" />,
  WorldHome: ({ className }) => <HouseLine className={className} weight="regular" />,
  HeartSync: ({ className }) => <HeartStraight className={className} weight="regular" />,
  Debate: ({ className }) => <Gavel className={className} weight="regular" />,
  LifeReplay: ({ className }) => <ClockCounterClockwise className={className} weight="regular" />,
  TaskWorkshop: ({ className }) => <Briefcase className={className} weight="regular" />,
  ReadingRoom: ({ className }) => <BookOpenUser className={className} />,
  MindStation: ({ className }) => <Plant className={className} />,
  WishVault: ({ className }) => <img src={wishVaultIcon} className={className} alt="" />,
  GoodsStudio: ({ className }) => <Sticker className={className} weight="duotone" />,
  Teahouse: ({ className }) => <span className={className} aria-hidden>♨</span>,
  CharacterCardWorkbench: ({ className }) => <span className={className} aria-hidden>✎</span>,
  TimeCapsule: ({ className }) => <HourglassMedium className={className} weight="regular" />,
  PersonalSpace: ({ className }) => <img src={personalSpaceIcon} className={className} alt="" />,
  Xiaoyuzhou: ({ className }) => <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="12" r="5"/><ellipse cx="12" cy="12" rx="10" ry="3.5" transform="rotate(-28 12 12)"/></svg>,
  SideStoryBatch: ({ className }) => <PenNib className={className} weight="regular" />,
  HtmlCreationBatch: ({ className }) => <FileCode className={className} weight="regular" />,
  MySchedule: ({ className }) => <CalendarDots className={className} weight="regular" />,
  CommunityCommittee: ({ className }) => <Handshake className={className} weight="regular" />,
  Healing: ({ className }) => <Tree className={className} weight="regular" />,
  OneChange: ({ className }) => <Target className={className} weight="regular" />,
  MetaClues: ({ className }) => <Planet className={className} weight="duotone" />,
  AppManager: ({ className }) => <SquaresFour className={className} weight="regular" />,
  AppMarket: ({ className }) => <Storefront className={className} weight="regular" />,
  LifeRecord: ({ className }) => <Leaf className={className} weight="regular" />,
};

/**
 * 只有部分构建带的 App 和它所属的功能，新增这类 App 只登记在这里：桌面清单、能不能打开、
 * 分享来的模板组件怎么处理、世界书场景（utils/worldbookSceneEditing.ts）都由它推出（docs/ios-package.md）。
 */
const APP_FEATURES: Partial<Record<AppID, PackageFeature>> = {
  [AppID.XhsFreeRoam]: 'xiaohongshu',
  [AppID.XhsStock]: 'xiaohongshu',
  [AppID.AppMarket]: 'customApps',
  [AppID.CustomApp]: 'customApps',
};

/** 这份构建能不能进这个 App。不带的 App 不只是桌面上没图标：快捷导航、旧数据或别处直接打开也不进去，OSContext 的 openApp 用它拦。 */
export const isAppInPackage = (appId: AppID): boolean => {
  const feature = APP_FEATURES[appId];
  return !feature || packageHas(feature);
};

/** 所有构建的内置 App。 */

const ALL_APPS: AppConfig[] = [
{ id: AppID.Xiaoyuzhou, name: '小宇宙', icon: 'Xiaoyuzhou', color: 'blue' },
  { id: AppID.SideStoryBatch, name: '番外创作', icon: 'SideStoryBatch', color: 'violet' },
  { id: AppID.HtmlCreationBatch, name: 'HTML 创作', icon: 'HtmlCreationBatch', color: 'indigo' },

  { id: AppID.Character, name: '神经链接', icon: 'Character', color: 'indigo' },
  { id: AppID.MemoryPalace, name: '记忆宫殿', icon: 'MemoryPalace', color: 'violet' },
  { id: AppID.Healing, name: '聊愈', icon: 'Healing', color: 'emerald' },
  { id: AppID.OneChange, name: '只做一个改变', icon: 'OneChange', color: 'emerald' },
  { id: AppID.MetaClues, name: 'Meta（开发中）', icon: 'MetaClues', color: 'violet' },
  { id: AppID.Chat, name: 'Message', icon: 'Chat', color: 'green' },
  { id: AppID.Call, name: '电话', icon: 'Call', color: 'emerald' },
  { id: AppID.Companion, name: '同行', icon: 'Companion', color: 'emerald' },
  { id: AppID.GroupChat, name: '群聊', icon: 'GroupChat', color: 'violet' },
  { id: AppID.Room, name: '小小窝', icon: 'Room', color: 'rose' },
  { id: AppID.PERSONAL_SPACE, name: '个人空间', icon: 'PersonalSpace', color: 'emerald' },
  // 家园不再做独立桌面图标，改从「小小窝 · 像素家园」里进入（openApp(AppID.WorldHome) 仍可渲染）
  // { id: AppID.WorldHome, name: '家园', icon: 'WorldHome', color: 'emerald' },
  { id: AppID.CheckPhone, name: '查手机', icon: 'CheckPhone', color: 'slate' },
  { id: AppID.DesktopPet, name: '随行桌宠', icon: 'DesktopPet', color: 'amber' },
  { id: AppID.FriendFeed, name: '哔哔', icon: 'FriendFeed', color: 'emerald' },
  // { id: AppID.Browser, name: '浏览器', icon: 'Browser', color: 'blue' }, // Hidden
  { id: AppID.Date, name: '见面', icon: 'Date', color: 'pink' },
  { id: AppID.HeartSync, name: '心心相印', icon: 'HeartSync', color: 'rose' },
  { id: AppID.Debate, name: '辩论赛', icon: 'Debate', color: 'amber' },
  { id: AppID.LifeReplay, name: '人生重映', icon: 'LifeReplay', color: 'indigo' },
  { id: AppID.CommunityCommittee, name: '居委会', icon: 'CommunityCommittee', color: 'emerald' },
  { id: AppID.TaskWorkshop, name: '任务工坊', icon: 'TaskWorkshop', color: 'emerald' },
  { id: AppID.ReadingRoom, name: '阅读室', icon: 'ReadingRoom', color: 'emerald' },
  // 愿望寄存处和回神小站仍在开发，暂时隐藏公开版桌面入口。
  // { id: AppID.MindStation, name: '回神小站', icon: 'MindStation', color: 'emerald' },
  // { id: AppID.WishVault, name: '愿望寄存处', icon: 'WishVault', color: 'emerald' },
  { id: AppID.WebBrowser, name: '浏览器', icon: 'Browser', color: 'sky' },
  { id: AppID.GOODS_STUDIO, name: '周边工坊', icon: 'GoodsStudio', color: 'indigo' },
  { id: AppID.Teahouse, name: '听雨茶舍', icon: 'Teahouse', color: 'amber' },
  { id: AppID.CharacterCardWorkbench, name: '角色卡工坊', icon: 'CharacterCardWorkbench', color: 'indigo' },
  { id: AppID.TimeCapsule, name: '时间胶囊', icon: 'TimeCapsule', color: 'amber' },
  { id: AppID.MySchedule, name: '我的日程', icon: 'MySchedule', color: 'blue' },
  { id: AppID.User, name: '档案', icon: 'User', color: 'blue' },
  { id: AppID.LifeRecord, name: '生活记录', icon: 'LifeRecord', color: 'emerald' },
  { id: AppID.Bank, name: '存钱罐', icon: 'Bank', color: 'lime' }, // Hidden
  { id: AppID.Journal, name: '交换日记', icon: 'Journal', color: 'amber' },
  // { id: AppID.Handbook, name: '手账', icon: 'Handbook', color: 'fuchsia' }, // Hidden temporarily, pending update
  { id: AppID.Social, name: 'Spark', icon: 'Social', color: 'red' },
  { id: AppID.Study, name: '自习室', icon: 'Study', color: 'emerald' },
  { id: AppID.Game, name: 'TRPG', icon: 'Game', color: 'orange' },
  { id: AppID.BoardGame, name: '桌游', icon: 'BoardGame', color: 'rose' },
  { id: AppID.MurderMystery, name: '剧本杀', icon: 'MurderMystery', color: 'amber' },
  { id: AppID.Novel, name: '笔友会', icon: 'Novel', color: 'amber' },
  { id: AppID.Songwriting, name: '写歌', icon: 'Songwriting', color: 'fuchsia' },
  { id: AppID.VRWorld, name: '彼方', icon: 'VRWorld', color: 'indigo' },
  { id: AppID.Schedule, name: '时光契约', icon: 'Schedule', color: 'cyan' },
  { id: AppID.Worldbook, name: '世界书', icon: 'Worldbook', color: 'indigo' },
  { id: AppID.HotNews, name: '热点', icon: 'HotNews', color: 'red' },
  { id: AppID.FAQ, name: '更新日志', icon: 'FAQ', color: 'indigo' },
  { id: AppID.Gallery, name: '相册', icon: 'Gallery', color: 'orange' },
  { id: AppID.XhsFreeRoam, name: '自由活动', icon: 'XhsFreeRoam', color: 'rose' },
  { id: AppID.XhsStock, name: '小红书图库', icon: 'XhsStock', color: 'red' },
  { id: AppID.Appearance, name: '外观', icon: 'Appearance', color: 'slate' },
  { id: AppID.Settings, name: '设置', icon: 'Settings', color: 'slate' },
  { id: AppID.Guidebook, name: '攻略本', icon: 'Guidebook', color: 'slate' },
  { id: AppID.LifeSim, name: '都市人生', icon: 'LifeSim', color: 'purple' },
  { id: AppID.SpecialMoments, name: '特别时光', icon: 'SpecialMoments', color: 'pink' },
  { id: AppID.Music, name: '音乐', icon: 'Music', color: 'rose' },
  // 新 App 接在末尾：没整理过、也没存过图标顺序的桌面按这份顺序排，插在中间会让后面的图标全挪一格
  { id: AppID.AppManager, name: '应用管理', icon: 'AppManager', color: 'slate' },
  { id: AppID.CharCreatorDev, name: '捏脸·开发', icon: 'CharCreatorDev', color: 'amber' }, // 仅开发模式显示（Launcher 过滤）
  { id: AppID.SpaceManager, name: '空间管家', icon: 'SpaceManager', color: 'violet' },
  { id: AppID.AppMarket, name: '应用市场', icon: 'AppMarket', color: 'blue' },
  // { id: AppID.QQBridge, name: 'QQ 桥', icon: 'QQBridge', color: 'sky' }, // Hidden temporarily
];

/** 这份构建带的内置 App。 */
export const INSTALLED_APPS: AppConfig[] = ALL_APPS.filter(app => isAppInPackage(app.id));

/** 只在开发模式显示的 App：桌面（apps/Launcher.tsx）在开发模式外隐藏它们。 */
export const DEV_ONLY_APP_IDS: ReadonlySet<string> = new Set([AppID.CharCreatorDev]);

/**
 * 桌面模板组件的 open 能填的 App：已安装、且不是开发用的。组件库导入、协同安装、制作提示词和渲染时的点击都用这一份。
 * 开发用的 App 不放进来，因为模板会随外观预设分享给别人，那边多半没开开发模式，桌面上也看不到这个 App。
 */
export const LAUNCHER_WIDGET_ALLOWED_APPS: readonly string[] = INSTALLED_APPS
  .filter(app => !DEV_ONLY_APP_IDS.has(app.id))
  .map(app => app.id);

/**
 * 别的构建有、这份构建不带的 App。模板可能是从那边分享来的：open 填了它们时照常收下、原样保留，在这份构建里点击不起作用，
 * 不因为一项 open 让整份模板装不上。
 */
export const LAUNCHER_WIDGET_OMITTED_APPS: readonly string[] = ALL_APPS
  .filter(app => !isAppInPackage(app.id))
  .map(app => app.id);

// 桌面上没有图标、但仍能从别处进去的 App。使用统计要靠这份补上中文名——
// 只查 INSTALLED_APPS 的话这些 App 会被静默漏掉（比如「家园」是从小小窝进的）。
export const HIDDEN_APP_NAMES: Partial<Record<AppID, string>> = {
  [AppID.WorldHome]: '家园',
  [AppID.CustomApp]: '自定义 App',
};

export const DOCK_APPS = [AppID.Chat, AppID.GroupChat, AppID.Social, AppID.Settings];
