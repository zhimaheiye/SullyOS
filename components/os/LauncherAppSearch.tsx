import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CaretRight, MagnifyingGlass, X } from '@phosphor-icons/react';
import type { AppID, AppConfig } from '../../types';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import { APP_NAME_ALIASES, normalizeSearch, type LauncherSearchFeature } from '../../utils/launcherSearchFeatures';
import AppIcon from './AppIcon';
import TokenImg from './TokenImg';
import './LauncherAppSearch.css';

type SearchCharacter = { id: string; name: string; avatar?: string };

type Props = {
  apps: readonly AppConfig[];
  appearance: { isNook: boolean; isPaperDesktop: boolean; reducedBlur: boolean };
  openApp: (id: AppID) => void;
  active: boolean;
  staticPreview: boolean;
  readRecent: () => string[];
  findFeatures: (query: string) => LauncherSearchFeature[];
  openFeature: (feature: LauncherSearchFeature, characterId?: string) => void;
  characters: readonly SearchCharacter[];
  activeCharacterId: string;
};

function SearchCharacterAvatar({ character }: { character: SearchCharacter }) {
  const element = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const node = element.current;
    if (!character.avatar || !node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    // 只在角色行靠近滚动区时解析头像令牌，避免选人时读取整库图片。
    const observer = new IntersectionObserver(entries => {
      setNear(entries.some(entry => entry.isIntersecting));
    }, { root: node.closest('.launcher-app-search__panel'), rootMargin: '72px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [character.avatar]);

  return (
    <span ref={element} className="launcher-app-search__avatar" aria-hidden="true">
      {character.name.slice(0, 1)}
      {near && character.avatar && <TokenImg value={character.avatar} alt="" loading="lazy"
        onLoad={event => { event.currentTarget.style.visibility = 'visible'; }}
        onError={event => { event.currentTarget.style.visibility = 'hidden'; }} />}
    </span>
  );
}

export default function LauncherAppSearch({ apps, appearance, openApp, active, staticPreview, readRecent,
  findFeatures, openFeature, characters, activeCharacterId }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const composing = useRef(false);
  const searchId = useId();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [choosingCharacterFor, setChoosingCharacterFor] = useState<LauncherSearchFeature | null>(null);
  const [characterQuery, setCharacterQuery] = useState('');
  const enabled = active && !staticPreview;
  const visible = enabled && expanded;
  const search = normalizeSearch(query);
  const characterSearch = normalizeSearch(characterQuery);
  const fieldValue = choosingCharacterFor ? characterQuery : query;
  const fieldLabel = choosingCharacterFor ? '搜索角色名称' : '搜索应用或功能';
  const defaultCharacter = characters.find(character => character.id === activeCharacterId)
    ?? (characters.length === 1 ? characters[0] : undefined);

  const close = useCallback(() => {
    setExpanded(false);
    setQuery('');
    setRecentIds([]);
    setChoosingCharacterFor(null);
    setCharacterQuery('');
    composing.current = false;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && root.current?.contains(focused)) focused.blur();
  }, []);

  const back = useCallback(() => {
    if (!choosingCharacterFor) {
      close();
      return;
    }
    setChoosingCharacterFor(null);
    setCharacterQuery('');
    composing.current = false;
    panel.current?.focus({ preventScroll: true });
  }, [choosingCharacterFor, close]);

  useLayoutEffect(() => {
    if (!enabled) close();
  }, [enabled, close]);

  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [search, characterSearch, choosingCharacterFor]);

  useLocalBackHandler(() => {
    back();
    return true;
  }, 20, visible);

  useEffect(() => {
    if (!visible) return;
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close();
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || composing.current || event.keyCode === 229) return;
      event.preventDefault();
      event.stopPropagation();
      back();
    };
    // 捕获外部点按，面板内部点击时允许输入框失焦，保证图标按钮仍能正常收到 click。
    document.addEventListener('pointerdown', closeOutside, true);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [visible, close, back]);

  const recentRank = useMemo(() => new Map<string, number>([...new Set(recentIds)].map((id, index) => [id, index])), [recentIds]);
  const results = useMemo(() => {
    if (!visible) return [];
    const available = new Map<string, AppConfig>();
    for (const app of apps) available.set(app.id, app);
    if (!search) {
      const recent: AppConfig[] = [];
      for (const id of recentRank.keys()) {
        const app = available.get(id);
        if (app) recent.push(app);
        if (recent.length === 8) break;
      }
      return recent;
    }
    return [...available.values()]
      .filter(app => [app.name, ...(APP_NAME_ALIASES[app.id] ?? [])].some(name => normalizeSearch(name).includes(search)))
      .sort((a, b) => Number(normalizeSearch(b.name) === search) - Number(normalizeSearch(a.name) === search)
        || (recentRank.get(a.id) ?? recentRank.size) - (recentRank.get(b.id) ?? recentRank.size));
  }, [visible, apps, recentRank, search]);

  const featureResults = useMemo(() => {
    if (!visible || !search) return [];
    return findFeatures(search).sort((a, b) => Number(b.exact) - Number(a.exact)
      || (recentRank.get(a.appId) ?? recentRank.size) - (recentRank.get(b.appId) ?? recentRank.size));
  }, [visible, search, findFeatures, recentRank]);
  const featureFirst = !!featureResults[0]?.exact && (!results[0] || normalizeSearch(results[0].name) !== search);

  const characterResults = useMemo(() => {
    if (!choosingCharacterFor) return [];
    return characters.filter(character => normalizeSearch(character.name).includes(characterSearch))
      .sort((a, b) => Number(normalizeSearch(b.name) === characterSearch) - Number(normalizeSearch(a.name) === characterSearch)
        || Number(b.id === activeCharacterId) - Number(a.id === activeCharacterId));
  }, [characters, choosingCharacterFor, characterSearch, activeCharacterId]);

  const show = () => {
    if (!enabled || expanded) return;
    setRecentIds(readRecent());
    setExpanded(true);
  };

  const launch = (id: AppID) => {
    if (!enabled) return;
    close();
    openApp(id);
  };

  const launchFeature = (feature: LauncherSearchFeature, characterId?: string) => {
    if (!enabled) return;
    close();
    openFeature(feature, characterId);
  };

  const pickCharacter = (feature: LauncherSearchFeature) => {
    setChoosingCharacterFor(feature);
    setCharacterQuery('');
    composing.current = false;
    // 保留原应用/功能搜索词。选人层先聚焦列表，手机上不自动唤起键盘。
    panel.current?.focus({ preventScroll: true });
  };

  const chooseFeature = (feature: LauncherSearchFeature) => {
    if (!feature.needsCharacter) launchFeature(feature);
    else if (defaultCharacter || characters.length === 0) launchFeature(feature, defaultCharacter?.id);
    else pickCharacter(feature);
  };

  const skin = appearance.isNook ? 'nook' : appearance.isPaperDesktop ? 'paper' : 'glass';
  const iconColor = appearance.isNook ? '#725d42' : appearance.isPaperDesktop ? '#4b4136' : '#fffdf8';
  const panelLabel = choosingCharacterFor ? '选择角色' : search ? '搜索结果' : '最近使用';

  const appGroup = !choosingCharacterFor && results.length > 0 ? (
    <div className="launcher-app-search__group">
      <h2 className="launcher-app-search__heading">{search ? '应用' : '最近使用'}</h2>
      <div className="launcher-app-search__grid">
        {results.map(app => (
          <div className="launcher-app-search__result" key={app.id} title={app.name}>
            <AppIcon app={app} contentColorOverride={iconColor} onClick={() => launch(app.id)} />
          </div>
        ))}
      </div>
    </div>
  ) : null;

  const featureGroup = !choosingCharacterFor && featureResults.length > 0 ? (
    <div className="launcher-app-search__group">
      <h2 className="launcher-app-search__heading">功能</h2>
      <div className="launcher-app-search__list">
        {featureResults.map(feature => (
          <div className="launcher-app-search__row" key={`${feature.appId}:${feature.entryId}`}>
            <button type="button" className="launcher-app-search__row-button" onClick={() => chooseFeature(feature)}>
              <span className="launcher-app-search__row-copy">
                <strong>{feature.name}</strong>
                <small>{feature.appName}{feature.needsCharacter && ` · ${defaultCharacter?.name || (characters.length ? '选择角色' : '需要角色')}`}</small>
              </span>
              <CaretRight size={17} aria-hidden="true" />
            </button>
            {feature.needsCharacter && defaultCharacter && characters.length > 1 && (
              <button type="button" className="launcher-app-search__switch-character"
                aria-label={`${feature.name}换人`} onClick={() => pickCharacter(feature)}>换人</button>
            )}
          </div>
        ))}
      </div>
    </div>
  ) : null;

  return (
    <div ref={root} className="launcher-app-search" data-launcher-search data-launcher-control data-skin={skin}
      data-reduced-blur={appearance.reducedBlur} role="search" aria-label="桌面应用与功能搜索">
      <div className="launcher-app-search__field" onClick={event => {
        if (event.target === event.currentTarget) input.current?.focus();
      }}>
        {choosingCharacterFor ? (
          <button type="button" className="launcher-app-search__back" aria-label="返回搜索结果" onClick={back}>
            <ArrowLeft size={19} />
          </button>
        ) : (
          <label htmlFor={`${searchId}-input`} className="launcher-app-search__magnifier" aria-hidden="true">
            <MagnifyingGlass size={19} weight="regular" />
          </label>
        )}
        <input ref={input} id={`${searchId}-input`} type="search" placeholder={fieldLabel} aria-label={fieldLabel}
          className="launcher-app-search__input" autoComplete="off" spellCheck={false} enterKeyHint="search"
          aria-controls={visible ? `${searchId}-results` : undefined} disabled={!enabled} value={fieldValue}
          onFocus={show}
          onChange={event => (choosingCharacterFor ? setCharacterQuery : setQuery)(event.target.value)}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={() => { composing.current = false; }}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return;
            event.preventDefault();
            if (choosingCharacterFor) {
              if (characterResults[0]) launchFeature(choosingCharacterFor, characterResults[0].id);
            } else if (featureResults[0] && (featureFirst || !results[0])) chooseFeature(featureResults[0]);
            else if (results[0]) launch(results[0].id);
          }} />
        {visible && fieldValue && (
          <button type="button" className="launcher-app-search__clear" aria-label="清除搜索" onClick={() => {
            (choosingCharacterFor ? setCharacterQuery : setQuery)('');
            input.current?.focus({ preventScroll: true });
          }}><X size={17} /></button>
        )}
      </div>
      {visible && (
        <section ref={panel} tabIndex={-1} id={`${searchId}-results`} className="launcher-app-search__panel" aria-label={panelLabel}>
          {choosingCharacterFor ? (
            <>
              <h2 className="launcher-app-search__heading launcher-app-search__character-heading">选择角色</h2>
              <p className="launcher-app-search__character-target">{choosingCharacterFor.appName} · {choosingCharacterFor.name}</p>
              {characterResults.length > 0 ? (
                <div className="launcher-app-search__list">
                  {characterResults.map(character => (
                    <div className="launcher-app-search__row" key={character.id}>
                      <button type="button" className="launcher-app-search__row-button" onClick={() => launchFeature(choosingCharacterFor, character.id)}>
                        <SearchCharacterAvatar character={character} />
                        <span className="launcher-app-search__row-copy">
                          <strong>{character.name}</strong>
                          {character.id === activeCharacterId && <small>当前角色</small>}
                        </span>
                        <CaretRight size={17} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : <p className="launcher-app-search__empty" role="status">{characterSearch ? '没有找到匹配的角色' : '暂无可选角色'}</p>}
            </>
          ) : appGroup || featureGroup ? (
            featureFirst ? <>{featureGroup}{appGroup}</> : <>{appGroup}{featureGroup}</>
          ) : (
            <>
              <h2 className="launcher-app-search__heading">{panelLabel}</h2>
              <p className="launcher-app-search__empty" role="status">{search ? '没有找到匹配的应用或功能' : '暂无最近使用的应用'}</p>
            </>
          )}
        </section>
      )}
    </div>
  );
}
