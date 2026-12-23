import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowRight, ArrowsLeftRight, BookOpenText, CaretLeft, ChatCircleDots, CheckCircle,
  CircleNotch, FileText, MagnifyingGlass, Plus, ShieldCheck, Trash, UsersThree, WarningCircle, X,
} from '@phosphor-icons/react';
import TokenImg from '../components/os/TokenImg';
import { CommitteeDumplingArt, CommitteeTableArt } from '../components/communityCommittee/CommitteeSceneArt';
import { useConfirmDialog } from '../hooks/useConfirmDialog';
import { useCommunityCommittee } from '../hooks/useCommunityCommittee';
import { useOS } from '../context/OSContext';
import { characterOptionLabels } from '../utils/characterOptionLabels';
import {
  getActiveCommunityCommitteePractice, getCommunityCommitteeOpeningMaterial,
  getPendingCommitteeCharIds, getValidCommunityCommitteeNotes,
} from '../utils/communityCommittee';
import type { CharacterProfile, CommunityCommitteePractice, CommunityCommitteeSession, CommunityCommitteeTurn } from '../types';
import './CommunityCommitteeApp.css';

type View = 'home' | 'setup' | 'meeting' | 'notes' | 'summary';
type Action = 'start' | 'send' | 'retry' | 'endPractice' | 'notes' | 'finish' | 'share';

const practiceName = (kind: CommunityCommitteePractice['kind']) => kind === 'roleplay' ? '换位试说' : '换个假设';
const excerpt = (text: string) => {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length > 64 ? line.slice(0, 64) + '…' : line;
};
const meetingDate = (timestamp: number) => new Date(timestamp).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });

const Avatar: React.FC<{ name?: string; avatar?: string; size?: 'small' | 'large' }> = ({ name, avatar, size }) => (
  <span className={'cc-avatar' + (size ? ' cc-avatar-' + size : '')} aria-hidden="true">
    {avatar ? <TokenImg value={avatar} alt="" /> : name?.slice(0, 1) || '?'}
  </span>
);

const Header: React.FC<{ title: string; onBack: () => void; home?: boolean; busy?: boolean }> = ({ title, onBack, home, busy }) => (
  <header className="cc-nav">
    <div className="cc-nav-row">
      <button type="button" className="cc-icon-button" aria-label={home ? '关闭居委会' : '返回'} onClick={onBack} disabled={busy}>
        {home ? <X size={23} /> : <CaretLeft size={23} weight="bold" />}
      </button>
      <h1>{title}</h1><span aria-hidden="true" />
    </div>
  </header>
);

const BusyLabel: React.FC<{ label: string }> = ({ label }) => {
  const [startedAt] = useState(Date.now);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  return <span className="cc-busy" role="status"><CircleNotch size={18} className="cc-spinner" aria-hidden="true" /><span>{label}</span><span className="cc-busy-time" aria-hidden="true">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span></span>;
};

const ActionButton: React.FC<{
  label: string;
  icon?: React.ReactNode;
  active?: boolean;
  busyLabel?: string;
  disabled?: boolean;
  relay?: boolean;
  variant?: 'primary' | 'secondary' | 'gold-button';
  onClick: () => void;
}> = ({ label, icon, active, busyLabel, disabled, relay, variant = 'primary', onClick }) => (
  <button type="button" className={'cc-' + variant} onClick={onClick} disabled={disabled || active}
    aria-busy={active || undefined} data-manual-relay-action={relay && !active && !disabled ? true : undefined}>
    {active ? <BusyLabel label={busyLabel || '请稍候'} /> : <>{icon}{label}</>}
  </button>
);

const ErrorNotice: React.FC<{ error: string }> = ({ error }) => error ? (
  <div className="cc-notice cc-error" role="alert"><WarningCircle size={18} /><span>{error}</span></div>
) : null;

const PrivacyNote: React.FC = () => (
  <div className="cc-privacy"><ShieldCheck size={18} />
    <span>逐字讨论与试说记录留在本机，生成时相关内容会发给已配置的模型。散会后仅把小结写入参与角色的主聊天与记忆。</span>
  </div>
);

const LegacyMaterial: React.FC<{ session: CommunityCommitteeSession }> = ({ session }) => {
  if (session.openingText) {
    if (session.turns[0]?.speakerType === 'user' && session.turns[0].content.trim() === session.openingText.trim()) return null;
    return <section className="cc-card cc-legacy"><h3>开会时的原话</h3><p>{session.openingText}</p></section>;
  }
  const opening = getCommunityCommitteeOpeningMaterial(session);
  if (!opening.trim()) return null;
  return <details className="cc-card cc-legacy" open><summary>开会时留下的材料</summary><p>{opening}</p></details>;
};

const TurnCard: React.FC<{
  turn: CommunityCommitteeTurn;
  character?: CharacterProfile;
  userAvatar: string;
  practicePartner?: string;
  highlighted?: boolean;
  onInvitation?: () => void;
  invitationDisabled?: boolean;
}> = ({ turn, character, userAvatar, practicePartner, highlighted, onInvitation, invitationDisabled }) => (
  <article id={'cc-turn-' + turn.id} className={['cc-turn', turn.speakerType === 'user' ? 'cc-user' : '', turn.practice ? 'cc-rehearsal' : '', highlighted ? 'cc-highlight' : ''].join(' ')}>
    <div className="cc-turn-head">
      <Avatar name={turn.speakerName} avatar={turn.speakerType === 'user' ? userAvatar : character?.avatar} />
      <div className="cc-turn-who">
        <strong>{turn.speakerName || (turn.speakerType === 'user' ? '我' : '原参与者')}</strong>
        {turn.practice && <small>{practiceName(turn.practice.kind)}{turn.speakerType === 'user' && practicePartner ? ' · 和 ' + practicePartner + ' 一起' : ' · 练习中的回应'}</small>}
      </div>
    </div>
    {turn.practice && turn.speakerType === 'user' && <div className="cc-context-line">{turn.practice.scenario}</div>}
    <p className="cc-turn-text">{turn.content}</p>
    {turn.invitation && (onInvitation ? <button type="button" className="cc-invitation" onClick={onInvitation} disabled={invitationDisabled}>
      <ArrowsLeftRight size={18} /><span><strong>{practiceName(turn.invitation.kind)}</strong><small>{turn.invitation.scenario}</small></span><ArrowRight size={17} />
    </button> : <div className="cc-context-line">{practiceName(turn.invitation.kind)}邀请 · {turn.invitation.scenario}</div>)}
  </article>
);

const CommunityCommitteeApp: React.FC = () => {
  const { requestConfirm, confirmDialog } = useConfirmDialog();
  const { closeApp, registerBackHandler, addToast, characterGroups } = useOS();
  const {
    characters, userProfile, sessions, busy, busyLabel, error, setError,
    startSession, submitLayer, retryPending, endPractice, prepareNotes, completeSession, retryShare, remove,
  } = useCommunityCommittee();
  const [view, setView] = useState<View>('home');
  const [activeSessionId, setActiveSessionId] = useState('');
  const [openingText, setOpeningText] = useState('');
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([]);
  const [searchText, setSearchText] = useState('');
  const [draft, setDraft] = useState('');
  const [practice, setPractice] = useState<CommunityCommitteePractice | null>(null);
  const [practiceDraft, setPracticeDraft] = useState('');
  const [practiceSettingsOpen, setPracticeSettingsOpen] = useState(false);
  const [practiceSettingsDirty, setPracticeSettingsDirty] = useState(false);
  const [action, setAction] = useState<Action | null>(null);
  const actionRef = useRef<Action | null>(null);
  const leavingRef = useRef(false);
  const mainRef = useRef<HTMLElement>(null);
  const nearLatest = useRef(true);
  const lastMeetingId = useRef('');
  const requestedTurnId = useRef('');
  const [showLatest, setShowLatest] = useState(false);
  const [highlightedTurnId, setHighlightedTurnId] = useState('');

  const activeSession = sessions.find(session => session.id === activeSessionId) || null;
  const charById = useMemo(() => new Map(characters.map(char => [char.id, char])), [characters]);
  const labels = useMemo(() => characterOptionLabels(characters, characterGroups), [characters, characterGroups]);
  const participantIds = activeSession?.charIds || [];
  const presentIds = participantIds.filter(id => charById.has(id));
  const absentIds = participantIds.filter(id => !charById.has(id));
  const pendingIds = activeSession ? getPendingCommitteeCharIds(activeSession).filter(id => charById.has(id)) : [];
  const persistedPractice = activeSession ? getActiveCommunityCommitteePractice(activeSession) : undefined;
  const notes = activeSession ? getValidCommunityCommitteeNotes(activeSession) : undefined;
  const latestTurnId = activeSession?.turns[activeSession.turns.length - 1]?.id;
  const hasSpoken = Boolean(activeSession?.turns.some(turn => turn.speakerType === 'user' && !turn.practice));
  const locked = busy || action !== null;
  const hasDraft = Boolean(draft.trim() || practiceDraft.trim());
  const canFinish = !locked && hasSpoken && !pendingIds.length && !hasDraft && !practiceSettingsDirty;
  const searchableCharacters = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();
    return query ? characters.filter(char => (labels.get(char.id) || char.name).toLocaleLowerCase().includes(query)) : characters;
  }, [characters, labels, searchText]);

  const participantName = (session: CommunityCommitteeSession, id: string) => labels.get(id)
    || session.turns.find(turn => turn.charId === id)?.speakerName || '原参与者';

  const resetMeetingDrafts = () => {
    setDraft(''); setPractice(null); setPracticeDraft(''); setPracticeSettingsOpen(false); setPracticeSettingsDirty(false); setHighlightedTurnId('');
    requestedTurnId.current = '';
  };

  const goHome = useCallback(() => {
    setView('home'); setActiveSessionId(''); setError('');
    setOpeningText(''); setSelectedCharIds([]); setSearchText('');
    setDraft(''); setPractice(null); setPracticeDraft(''); setPracticeSettingsOpen(false); setPracticeSettingsDirty(false); setHighlightedTurnId('');
    requestedTurnId.current = '';
  }, [setError]);

  const goBack = useCallback(() => {
    if (busy || actionRef.current || leavingRef.current) return true;
    if (view === 'home') { closeApp(); return true; }
    if (view === 'notes') { setView('meeting'); return true; }
    const editedPractice = practice && (!persistedPractice || practice.kind !== persistedPractice.kind || practice.charId !== persistedPractice.charId || practice.scenario !== persistedPractice.scenario);
    const unsaved = view === 'setup' ? Boolean(openingText.trim() || selectedCharIds.length) : view === 'meeting' && Boolean(draft.trim() || practiceDraft.trim() || editedPractice);
    if (!unsaved) { goHome(); return true; }
    leavingRef.current = true;
    void requestConfirm({
      title: '还有未发送的内容',
      message: '离开后，本页尚未发送的文字或练习设置将被舍弃。',
      confirmText: '舍弃并返回', cancelText: '接着写', variant: 'warning',
    }).then(confirmed => { if (confirmed) goHome(); }).finally(() => { leavingRef.current = false; });
    return true;
  }, [busy, closeApp, draft, goHome, openingText, persistedPractice, practice, practiceDraft, requestConfirm, selectedCharIds.length, view]);

  useEffect(() => registerBackHandler(goBack), [goBack, registerBackHandler]);

  const onMeetingScroll = () => {
    const main = mainRef.current;
    if (!main) return;
    nearLatest.current = main.scrollHeight - main.scrollTop - main.clientHeight < 80;
    setShowLatest(!nearLatest.current);
  };

  const scrollToLatest = useCallback(() => {
    const main = mainRef.current;
    if (main) main.scrollTop = main.scrollHeight;
    nearLatest.current = true;
    setShowLatest(false);
  }, []);

  useLayoutEffect(() => {
    if (view !== 'meeting' || !activeSessionId) { lastMeetingId.current = ''; return; }
    const main = mainRef.current;
    if (requestedTurnId.current && main) {
      const target = document.getElementById('cc-turn-' + requestedTurnId.current);
      if (target && main.contains(target)) {
        main.scrollTop += target.getBoundingClientRect().top - main.getBoundingClientRect().top - 14;
        nearLatest.current = false; setShowLatest(true);
      }
      requestedTurnId.current = '';
      lastMeetingId.current = activeSessionId;
      return;
    }
    if (lastMeetingId.current !== activeSessionId || nearLatest.current) scrollToLatest();
    lastMeetingId.current = activeSessionId;
  }, [view, activeSessionId, latestTurnId, practice?.kind, practiceSettingsOpen, practiceSettingsDirty, hasDraft, pendingIds.length, action, error, scrollToLatest]);

  const withAction = async (operation: Action, work: () => Promise<void>) => {
    if (busy || actionRef.current) return;
    actionRef.current = operation; setAction(operation);
    try { await work(); }
    catch { /* hook 保留原始错误与已保存进度 */ }
    finally { actionRef.current = null; setAction(null); }
  };

  const actionProps = (operation: Action) => ({ active: action === operation, busyLabel, disabled: locked });

  const beginNew = () => {
    setOpeningText(''); setSelectedCharIds([]); setSearchText(''); setError('');
    setView('setup');
  };

  const toggleChar = (id: string) => setSelectedCharIds(current => current.includes(id)
    ? current.filter(item => item !== id) : current.length < 3 ? [...current, id] : current);

  const createSession = () => withAction('start', async () => {
    if (!openingText.trim() || !selectedCharIds.length) return;
    await startSession({ openingText, charIds: selectedCharIds, onCreated: session => {
      setActiveSessionId(session.id); setOpeningText(''); setSelectedCharIds([]); setSearchText('');
      resetMeetingDrafts(); setView('meeting');
    } });
  });

  const openSession = (session: CommunityCommitteeSession) => {
    resetMeetingDrafts(); setActiveSessionId(session.id); setError('');
    setPractice(getActiveCommunityCommitteePractice(session) || null);
    setView(session.stage === 'summary' ? 'summary' : 'meeting');
  };

  const startPractice = (kind: CommunityCommitteePractice['kind'], charId?: string, scenario = '') => {
    if (locked || pendingIds.length || !presentIds.length || practice) return;
    setPractice({ kind, charId: charId && presentIds.includes(charId) ? charId : presentIds[0], scenario });
    setPracticeDraft(''); setPracticeSettingsOpen(!scenario); setPracticeSettingsDirty(false); setError(''); scrollToLatest();
  };

  const exitPractice = async () => {
    if (!activeSession || locked || !practice) return;
    if ((practiceDraft.trim() || practiceSettingsDirty) && !await requestConfirm({
      title: '结束试说', message: '尚未发送的试说草稿与情境修改会舍弃，已发送的练习记录会保留。',
      confirmText: '回到议事', cancelText: '接着写', variant: 'warning',
    })) return;
    await withAction('endPractice', async () => {
      if (persistedPractice) await endPractice(activeSession);
      setPractice(null); setPracticeDraft(''); setPracticeSettingsOpen(false); setPracticeSettingsDirty(false); setError(''); scrollToLatest();
    });
  };

  const send = () => withAction('send', async () => {
    if (!activeSession || pendingIds.length) return;
    const value = practice ? practiceDraft : draft;
    if (!value.trim()) return;
    const nextPractice = practice ? { ...practice, scenario: practice.scenario.trim() } : undefined;
    if (nextPractice && (!nextPractice.scenario || !presentIds.includes(nextPractice.charId))) return;
    setHighlightedTurnId(''); scrollToLatest();
    await submitLayer(activeSession, value, nextPractice);
    if (nextPractice) { setPractice(nextPractice); setPracticeDraft(''); setPracticeSettingsOpen(false); setPracticeSettingsDirty(false); }
    else setDraft('');
  });

  const continuePending = () => withAction('retry', async () => {
    if (!activeSession) return;
    scrollToLatest(); await retryPending(activeSession);
  });

  const openNotes = () => withAction('notes', async () => {
    if (!activeSession) return;
    if (!notes) await prepareNotes(activeSession);
    setView('notes');
  });

  const returnFromNotes = (id?: string) => {
    if (id) { requestedTurnId.current = id; setHighlightedTurnId(id); }
    setView('meeting');
  };

  const finishSession = () => withAction('finish', async () => {
    if (!activeSession || !canFinish) return;
    const completed = await completeSession(activeSession);
    setActiveSessionId(completed.id); resetMeetingDrafts(); setView('summary');
  });

  const deleteSession = async (session: CommunityCommitteeSession) => {
    const message = session.stage === 'summary'
      ? '删除本地议事记录？已经写入聊天与记忆的小结会保留。'
      : '删除本地议事记录？这场调解会中的原话和回应无法恢复。';
    if (!await requestConfirm({ title: '删除记录', message, confirmText: '删除', variant: 'danger' })) return;
    try { await remove(session.id); addToast('居委会记录已删除', 'success'); }
    catch { addToast('删除失败，请重试', 'error'); /* hook 记录原始错误 */ }
  };

  const renderRecords = (title: string, records: CommunityCommitteeSession[]) => records.length > 0 && (
    <section className="cc-section">
      <div className="cc-section-head"><h2>{title}</h2><small>{records.length} 场</small></div>
      <div className="cc-records">{records.map(session => (
        <div className="cc-record" key={session.id}>
          <button type="button" className="cc-record-open" onClick={() => openSession(session)}>
            <span className="cc-archive-symbol" aria-hidden="true">{session.stage === 'summary' ? <BookOpenText size={23} /> : <ChatCircleDots size={23} />}</span>
            <span className="cc-record-info"><strong>{excerpt(getCommunityCommitteeOpeningMaterial(session) || session.turns.find(turn => turn.speakerType === 'user')?.content || '调解会')}</strong>
              <small>{meetingDate(session.updatedAt)} · {session.charIds.map(id => participantName(session, id)).join('、')}</small></span>
            <ArrowRight size={18} className="text-[#82958b]" aria-hidden="true" />
          </button>
          <button type="button" className="cc-icon-button cc-delete" onClick={() => void deleteSession(session)} aria-label={'删除 ' + meetingDate(session.createdAt) + ' 的调解会'}><Trash size={17} /></button>
        </div>
      ))}</div>
    </section>
  );

  const renderHome = () => (
    <main className="cc-scroll"><div className="cc-content">
      <section className="cc-hero">
        <div className="cc-hero-layout"><div className="cc-hero-copy"><h2>来坐一会儿</h2><p>请几位熟人一起商量困在心里的事，也可以试着换个位置说说看。</p></div><CommitteeTableArt /></div>
        <ActionButton label="开一场调解会" icon={<Plus size={19} weight="bold" />} onClick={beginNew} />
      </section>
      <PrivacyNote />
      {renderRecords('进行中的调解会', sessions.filter(item => item.stage !== 'summary'))}
      {renderRecords('往期档案', sessions.filter(item => item.stage === 'summary'))}
      {!sessions.length && <section className="cc-section"><div className="cc-section-head"><h2>调解会档案</h2></div><div className="cc-empty"><BookOpenText size={28} weight="duotone" /><span>还没有议事记录</span></div></section>}
    </div></main>
  );

  const renderSetup = () => (
    <main className="cc-scroll"><div className="cc-content">
      <section className="cc-card">
        <label className="cc-label">今天想商量什么？<textarea className="cc-input" value={openingText} onChange={event => setOpeningText(event.target.value)} rows={7}
          placeholder="把事情按自己的思路说出来，想到什么都可以先放在桌上。" disabled={locked} /></label>
      </section>
      <section className="cc-card">
        <div className="cc-section-head"><h2>邀请谁来议事</h2><small>{selectedCharIds.length}/3 位</small></div>
        {selectedCharIds.length > 0 && <div className="cc-chips" aria-label="已选参与者及发言顺序">{selectedCharIds.map((id, index) => {
          const char = charById.get(id); const name = labels.get(id) || '角色已不在';
          return <div key={id} className="cc-seat-chip"><Avatar name={name} avatar={char?.avatar} size="small" /><span>{index + 1}. {name}</span><button type="button" disabled={locked} onClick={() => toggleChar(id)} aria-label={'取消邀请 ' + name}><X size={15} /></button></div>;
        })}</div>}
        {characters.length > 0 ? <>
          <label className="cc-search"><MagnifyingGlass size={18} /><input type="search" className="cc-input-search" value={searchText} onChange={event => setSearchText(event.target.value)} placeholder="搜索熟人" aria-label="搜索熟人" disabled={locked} /></label>
          {searchableCharacters.length ? <div className="cc-cast-grid">{searchableCharacters.map(char => {
            const index = selectedCharIds.indexOf(char.id); const label = labels.get(char.id) || char.name;
            return <button type="button" key={char.id} onClick={() => toggleChar(char.id)} aria-pressed={index >= 0} disabled={locked || (index < 0 && selectedCharIds.length >= 3)}>
              {index >= 0 && <span className="cc-seat-number">{index + 1}</span>}
              <Avatar name={char.name} avatar={char.avatar} size="large" /><span>{label}</span>
            </button>;
          })}</div> : <p className="cc-meta">没有找到符合搜索的熟人。</p>}
        </> : <div className="cc-notice cc-warning"><UsersThree size={18} /><span>还没有可邀请的角色，请先在神经链接中创建。</span></div>}
        <p className="cc-meta">按选择顺序逐位回应。至少邀请一位，最多三位。</p>
        {selectedCharIds.some(id => !charById.has(id)) && <div className="cc-notice cc-warning"><WarningCircle size={18} /><span>名单中有角色已不在，请先取消对应邀请。</span></div>}
      </section>
      <PrivacyNote />
      <ErrorNotice error={error} />
      <ActionButton label="现在开会" icon={<UsersThree size={20} weight="bold" />} relay onClick={() => void createSession()} {...actionProps('start')}
        disabled={locked || !openingText.trim() || !selectedCharIds.length || selectedCharIds.some(id => !charById.has(id))} />
    </div></main>
  );

  const renderTranscript = (session: CommunityCommitteeSession, interactive: boolean) => (
    <>
      <LegacyMaterial session={session} />
      <div className="cc-transcript" aria-label="议事原话">{session.turns.map(turn => (
        <TurnCard key={turn.id} turn={turn} character={turn.charId ? charById.get(turn.charId) : undefined} userAvatar={userProfile.avatar}
          practicePartner={turn.practice ? participantName(session, turn.practice.charId) : undefined}
          highlighted={interactive && highlightedTurnId === turn.id}
          invitationDisabled={locked || Boolean(practice) || Boolean(pendingIds.length) || !turn.charId || !charById.has(turn.charId)}
          onInvitation={interactive && turn.invitation && turn.charId ? () => startPractice(turn.invitation!.kind, turn.charId, turn.invitation!.scenario) : undefined} />
      ))}</div>
      {!session.turns.length && <div className="cc-empty"><ChatCircleDots size={27} /><span>还没有发言，可以从此刻想说的话开始。</span></div>}
    </>
  );

  const renderPracticeComposer = () => practice && (
    <div className="cc-practice-panel">
      <div className="cc-composer-head"><span>{practiceName(practice.kind)}</span><button className="cc-text-button" type="button" onClick={() => void exitPractice()} disabled={locked}>{action === 'endPractice' ? '正在返回…' : '回到议事'}</button></div>
      <div className="cc-practice-context">
        <div><strong>{activeSession && participantName(activeSession, practice.charId)}</strong><span>{practice.scenario || '暂未设置情境'}</span></div>
        {!pendingIds.length && <button type="button" className="cc-text-button" disabled={locked} aria-expanded={practiceSettingsOpen} onClick={() => setPracticeSettingsOpen(current => !current)}>{practiceSettingsOpen ? '收起' : '调整情境'}</button>}
      </div>
      {!pendingIds.length && <>
        {practiceSettingsOpen && <>
          <label className="cc-label">一起试试的人<select value={practice.charId} onChange={event => { setPractice({ ...practice, charId: event.target.value }); setPracticeSettingsDirty(true); }} disabled={locked}>
            {!charById.has(practice.charId) && <option value={practice.charId}>原参与者（已不在）</option>}
            {presentIds.map(id => <option value={id} key={id}>{labels.get(id) || charById.get(id)?.name}</option>)}
          </select></label>
          <label className="cc-label">想试试的情境<textarea className="cc-input" rows={2} value={practice.scenario} onChange={event => { setPractice({ ...practice, scenario: event.target.value }); setPracticeSettingsDirty(true); }}
            placeholder={practice.kind === 'roleplay' ? '假如对方就坐在这里……' : '假如那个人突然改变了做法……'} disabled={locked} /></label>
        </>}
        <label className="cc-label">{practice.kind === 'roleplay' ? '你想怎么对 TA 说？' : '在这个假设下，你会怎么想？'}<textarea className="cc-input" rows={2} value={practiceDraft} onChange={event => setPracticeDraft(event.target.value)} disabled={locked} placeholder="可以接着上一句，也可以换个说法。" /></label>
        <ActionButton label="试着说出来" icon={<ChatCircleDots size={18} />} relay onClick={() => void send()} {...actionProps('send')}
          disabled={locked || !practiceDraft.trim() || !practice.scenario.trim() || !presentIds.includes(practice.charId)} />
      </>}
      {!presentIds.includes(practice.charId) && <div className="cc-notice cc-warning"><WarningCircle size={17} /><span>这位熟人已经不在会场，可以换一位在场者，或回到议事。</span></div>}
    </div>
  );

  const renderMeeting = () => activeSession && (
    <>
      <main ref={mainRef} onScroll={onMeetingScroll} className="cc-scroll cc-meeting-scroll"><div className="cc-content">
        <section className="cc-room">
          <div className="cc-room-inner"><h2>围桌议事</h2><small>{meetingDate(activeSession.createdAt)}</small></div>
          <div className="cc-room-cast" aria-label="参与者">{participantIds.map(id => {
            const char = charById.get(id); const name = participantName(activeSession, id);
            return <span key={id} className={char ? undefined : 'cc-absent'}><Avatar name={name} avatar={char?.avatar} size="small" />{name}{!char && '（已不在）'}</span>;
          })}</div>
        </section>
        <PrivacyNote />
        {renderTranscript(activeSession, true)}
        {absentIds.length > 0 && <div className="cc-notice cc-warning"><WarningCircle size={18} /><span>{absentIds.map(id => participantName(activeSession, id)).join('、')} 已无法参与，已有记录会保留。你可以继续和在场者商量，或散会。</span></div>}
      </div></main>
      <section className="cc-composer" aria-label="议事输入"><div className="cc-content">
        {showLatest && <button type="button" className="cc-latest" onClick={scrollToLatest}><ArrowDown size={16} />回到最新发言</button>}
        <ErrorNotice error={error} />
        {practice && renderPracticeComposer()}
        {pendingIds.length > 0 ? <ActionButton label={'请 ' + pendingIds.map(id => participantName(activeSession, id)).join('、') + ' 继续'} icon={<ChatCircleDots size={19} />} relay
          onClick={() => void continuePending()} {...actionProps(action === 'send' || action === 'start' ? action : 'retry')} /> : !practice && <>
          <div className="cc-composer-head"><span>接着议事</span><div className="flex gap-2"><button type="button" className="cc-text-button" disabled={locked || !presentIds.length} onClick={() => startPractice('roleplay')}>换位试说</button><button type="button" className="cc-text-button" disabled={locked || !presentIds.length} onClick={() => startPractice('whatIf')}>换个假设</button></div></div>
          <textarea className="cc-input" aria-label="议事发言" rows={2} value={draft} onChange={event => setDraft(event.target.value)} disabled={locked}
            placeholder="听完这些，你还想说什么？" />
          <ActionButton label="说给大家听" icon={<ChatCircleDots size={19} />} relay onClick={() => void send()} {...actionProps('send')} disabled={locked || !draft.trim()} />
        </>}
        {(hasDraft || practiceSettingsDirty) && !pendingIds.length && <p className="cc-meta">还有未发送的文字或情境修改，可以先发送或舍弃，再散会。</p>}
        <div className="cc-final-actions">
          <ActionButton variant="secondary" label="我想到这里了" icon={<FileText size={17} />} relay={!notes} onClick={() => void openNotes()} {...actionProps('notes')}
            disabled={locked || (!notes && !!pendingIds.length) || !hasSpoken} />
          <ActionButton variant="gold-button" label="散会并写回" icon={<CheckCircle size={17} />} relay={!notes} onClick={() => void finishSession()} {...actionProps('finish')} disabled={!canFinish} />
        </div>
        <p className="cc-meta">{notes ? '可直接回看当前小结。' : '阶段小结会按当前模型整理。'} 散会仅写回小结，原话与试说留在本机。</p>
      </div></section>
    </>
  );

  const renderNotes = () => activeSession && notes && (
    <main className="cc-scroll"><div className="cc-content">
      <section className="cc-card cc-notes-card">
        <h2>我想到这里了</h2><p className="cc-meta">这里整理你在议事时说的话。试说后有了新想法，可以回到议事再说给大家听。</p>
        <article className="cc-report-text">{notes.text}</article>
      </section>
      <section className="cc-section">
        <div className="cc-section-head"><h2>回到我说过的话</h2></div>
        <div className="cc-source-links">{activeSession.turns.filter(turn => turn.speakerType === 'user' && !turn.practice).map(turn => <button type="button" key={turn.id} onClick={() => returnFromNotes(turn.id)} disabled={locked}>
          <ChatCircleDots size={17} /><span>{excerpt(turn.content)}</span><ArrowRight size={16} />
        </button>)}</div>
      </section>
      {(hasDraft || practiceSettingsDirty) && <p className="cc-meta">还有未发送的文字或情境修改，可以回到议事继续编辑。</p>}
      <ErrorNotice error={error} />
      <div className="cc-final-actions">
        <ActionButton variant="secondary" label="继续议事" onClick={() => returnFromNotes()} icon={<CaretLeft size={18} />} disabled={locked} />
        <ActionButton variant="gold-button" label="散会并写回" icon={<CheckCircle size={17} />} onClick={() => void finishSession()} {...actionProps('finish')} disabled={!canFinish} />
      </div>
      <p className="cc-meta">散会仅写回这份小结，原话与试说留在本机。</p>
    </div></main>
  );

  const renderSummary = () => activeSession && (
    <main className="cc-scroll"><div className="cc-content">
      <section className="cc-card cc-notes-card">
        <div className="cc-summary-title"><div><h2>这次议事的小结</h2><p className="cc-meta">{meetingDate(activeSession.createdAt)}</p></div><CommitteeDumplingArt /></div>
        <article className="cc-report-text">{activeSession.report || '这场调解会没有保存小结。'}</article>
        {activeSession.report && <div className="cc-share-status" aria-label="写回状态">{participantIds.map(id => (
          <span key={id} className={activeSession.sharedMessageIds?.[id] ? undefined : charById.has(id) ? 'cc-awaiting' : 'cc-absent'}>
            {activeSession.sharedMessageIds?.[id] ? <CheckCircle size={14} /> : <WarningCircle size={14} />}{participantName(activeSession, id)} · {activeSession.sharedMessageIds?.[id] ? '已写回' : charById.has(id) ? '待写回' : '角色已不在'}
          </span>
        ))}</div>}
        {activeSession.report && presentIds.some(id => !activeSession.sharedMessageIds?.[id]) && <ActionButton variant="secondary" label="继续写回聊天与记忆" onClick={() => void withAction('share', async () => { await retryShare(activeSession); })} {...actionProps('share')} />}
        <p className="cc-meta">逐字讨论与试说记录仍保留在本机会话。</p>
        <ErrorNotice error={error} />
      </section>
      <section className="cc-section">
        <div className="cc-section-head"><h2>议事原话</h2></div>
        {renderTranscript(activeSession, false)}
      </section>
      <ActionButton label="回到调解会档案" onClick={goHome} disabled={locked} />
    </div></main>
  );

  const title = view === 'home' ? '居委会' : view === 'setup' ? '新建调解会' : view === 'meeting' ? '调解会' : view === 'notes' ? '阶段小结' : '散会记录';
  return <>{confirmDialog}<div className="committee-app">
    <Header title={title} onBack={goBack} home={view === 'home'} busy={locked} />
    {view === 'home' && renderHome()}
    {view === 'setup' && renderSetup()}
    {view === 'meeting' && renderMeeting()}
    {view === 'notes' && renderNotes()}
    {view === 'summary' && renderSummary()}
  </div></>;
};

export default CommunityCommitteeApp;
