import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, X, SpinnerGap, Question, Trash, ArrowDown, ChatCircleDots } from '@phosphor-icons/react';
import { useOS } from '../context/OSContext';
import TokenImg from '../components/os/TokenImg';
import { isImageValue } from '../utils/blobRef';
import { cardCreationErrorMessage } from '../utils/cardCreation';
import { withCreationRunLock } from '../utils/creationRunLock';
import { isManualRelayEnabled, subscribeManualRelay } from '../utils/manualModelRelay';
import { CHAPTERS, LINES, RESOURCES, resourceValue, ENERGY_CAP, ENERGY_MS, STORAGE_CAP, chapter, dayKey, pieceName, isGenerator, canMerge, productionTarget, batchProductionTargets, planMergeRound, recoverEnergy, demandIndices, type TeaAction, type TeaEntry, type Family } from '../utils/teahouse/core';
import { readTea, createTea, playTea, makeEntry, addEntry, saveTeaText, changeOrderGuest, TEA_CHANGED_EVENT, type TeaSnapshot } from '../utils/teahouse/store';
import { requestTeaText } from '../utils/teahouse/service';
import Board from './teahouse/Board';
import Catalog from './teahouse/Catalog';
import GuestPicker from './teahouse/GuestPicker';
import BoardFullNotice from './teahouse/BoardFullNotice';
import { BOARD_FULL_MESSAGE } from '../utils/teahouse/core';
import type { ProductionFlight } from './teahouse/ProductionFlight';
import { ItemArt, TeaScene, GameIcon } from './teahouse/Artwork';
import './teahouse/Teahouse.css';

type Candidate = Parameters<typeof saveTeaText>[0];
type Panel = 'storage' | 'shop' | 'help' | 'catalog' | 'house' | 'talk' | 'order' | null;
const PANEL_TITLES = { storage: '茶舍藏物柜', shop: '歇一歇，听段新鲜事', help: '掌柜小册', catalog: '物品图鉴', house: '听雨茶舍', talk: '檐下茶话', order: '这位客人的心愿' };

export default function TeahouseApp() {
  const { closeApp, registerBackHandler, characters, userProfile, apiConfig } = useOS();
  const [snapshot, setSnapshot] = useState<TeaSnapshot>();
  const snapshotRef = useRef<TeaSnapshot>();
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const sheet = useRef<HTMLElement>(null), boardSpace = useRef<HTMLDivElement>(null);
  const queueButton = useRef<HTMLButtonElement>(null);
  const [boardWidth, setBoardWidth] = useState(280);
  const [selected, setSelected] = useState<number | null>(null);
  const [guests, setGuests] = useState<string[]>([]);
  const [speaker, setSpeaker] = useState('');
  const [writing, setWriting] = useState(false);
  const writingRef = useRef(false);
  const [busyId, setBusyId] = useState('');
  const operation = useRef<AbortController>();
  const [candidate, setCandidate] = useState<Candidate>();
  const [draft, setDraft] = useState(''), [direction, setDirection] = useState('');
  const [focusEntry, setFocusEntry] = useState(''), [replyToast, setReplyToast] = useState('');
  const [orderFocus, setOrderFocus] = useState<number>();
  const [catalogFamily, setCatalogFamily] = useState<Family>('tea');
  const [catalogLevel, setCatalogLevel] = useState(1);
  const [catalogOrder, setCatalogOrder] = useState<number>();
  const [trackedOrder, setTrackedOrder] = useState<number>();
  const [storageFocus, setStorageFocus] = useState<{ family: Family; level: number }>();
  const [confirmSale, setConfirmSale] = useState(false);
  const [flash, setFlash] = useState<{ index: number; id: number; indices?: number[] }>();
  const [fillMode, setFillMode] = useState(false);
  const [flights, setFlights] = useState<ProductionFlight[]>([]);
  const flightSequence = useRef(0);
  const finishFlight = useCallback((id: number) => setFlights(current => current.filter(f => f.id !== id)), []);
  const [reward, setReward] = useState('');
  const [fullNotices, setFullNotices] = useState<number[]>([]);
  const noticeSequence = useRef(0);
  const showBoardFull = useCallback(() => {
    const id = ++noticeSequence.current;
    setFullNotices(current => [...current.slice(-5), id]);
  }, []);
  const finishNotice = useCallback((id: number) => setFullNotices(current => current.filter(item => item !== id)), []);
  const [now, setNow] = useState(Date.now());
  const alive = useRef(true), readSequence = useRef(0);
  const reload = useCallback(async () => {
    const seq = ++readSequence.current, next = await readTea();
    if (!alive.current || seq !== readSequence.current) return next;
    const old = snapshotRef.current;
    if (old && (old.sessionId !== next.sessionId)) {
      setCatalogOrder(undefined); setTrackedOrder(undefined); setStorageFocus(undefined);
      setFlights([]);
      setFullNotices([]);
      setFillMode(false);
      operation.current?.abort(); setCandidate(undefined); setSelected(null); setFocusEntry(''); setReplyToast(''); setDraft(''); setDirection(''); setPanel(null); setReward(''); setFlash(undefined);
    }
    snapshotRef.current = next; setSnapshot(next); return next;
  }, []);
  useEffect(() => {
    alive.current = true;
    const refresh = () => { void reload().catch(e => { if (alive.current) setError(cardCreationErrorMessage(e)); }); };
    refresh(); window.addEventListener(TEA_CHANGED_EVENT, refresh); window.addEventListener('focus', refresh);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { alive.current = false; ++readSequence.current; operation.current?.abort(); clearInterval(timer); window.removeEventListener(TEA_CHANGED_EVENT, refresh); window.removeEventListener('focus', refresh); };
  }, [reload]);
  const game = snapshot?.game;
  const mergePairs = game ? planMergeRound(game.board) : [];
  useEffect(() => { if (panel) setFillMode(false); }, [panel]);
  useEffect(() => {
    const node = boardSpace.current; if (!node) return;
    const observer = new ResizeObserver(() => setBoardWidth(Math.max(70, Math.floor(Math.min(node.clientWidth - 12, (node.clientHeight - 6) * 7 / 9)))));
    observer.observe(node); return () => observer.disconnect();
  }, [!!game]);
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(undefined), 700); return () => clearTimeout(timer);
  }, [flash]);
  useEffect(() => {
    if (!reward) return;
    const timer = setTimeout(() => setReward(''), 2400); return () => clearTimeout(timer);
  }, [reward]);
  const dismiss = useCallback(() => { setPanel(null); setConfirmSale(false); }, []);
  useEffect(() => registerBackHandler(() => { if (!panel) return false; dismiss(); return true; }), [registerBackHandler, panel, dismiss]);
  useEffect(() => {
    if (!panel) return;
    const previous = document.activeElement as HTMLElement | null;
    sheet.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, [panel]);

  const visibleGame = game ? { ...game } : undefined;
  if (visibleGame) recoverEnergy(visibleGame, now);
  const selectedPiece = selected === null ? null : game?.board[selected];
  const available = characters;
  const activeGuests = available.map(c => ({ id: c.id, name: c.name }));
  const guest = activeGuests.find(g => g.id === speaker) || game?.guests.find(g => g.id === speaker) || activeGuests.find(g => g.id === game?.guests[0]?.id) || activeGuests[0] || game?.guests[0];
  const guestAvailable = !!guest && available.some(c => c.id === guest.id);
  const entries = game?.entries.filter(e => e.charId === guest?.id).slice().reverse() || [];
  const focused = game?.entries.find(e => e.id === focusEntry);
  const reply = game?.entries.find(e => e.id === replyToast);
  const order = game?.orders.find(o => o.id === orderFocus);
  const tracked = game?.orders.find(o => o.id === trackedOrder);
  const chapterIndex = game ? chapter(game) : 0;
  const modelBusy = !!busyId || !!candidate;
  const avatar = (id: string, name: string) => { const c = characters.find(c => c.id === id); return <span className="tea-avatar">{isImageValue(c?.avatar) ? <TokenImg value={c?.avatar} alt={name}/> : c?.avatar || name.slice(0, 1)}</span>; };
  const showCatalog = (family: Family, level = 1, orderId?: number) => { setCatalogFamily(family); setCatalogLevel(level); setCatalogOrder(orderId); if (orderId !== undefined) setTrackedOrder(orderId); setPanel('catalog'); };
  const openTalk = (id?: string) => { if (id) { const e = game?.entries.find(e => e.id === id); if (e) { setFocusEntry(e.id); setSpeaker(e.charId); } } setReplyToast(''); setPanel('talk'); };
  const selectGuest = (id: string) => { setSpeaker(id); setFocusEntry(''); setDirection(''); };

  async function mutate(work: (s: TeaSnapshot) => Promise<unknown>): Promise<TeaSnapshot | undefined> {
    if (writingRef.current || !snapshotRef.current) return;
    writingRef.current = true; setWriting(true); setError('');
    try { await work(snapshotRef.current); return await reload(); }
    catch (e) {
      if (alive.current) {
        if (e instanceof Error && e.message === BOARD_FULL_MESSAGE) showBoardFull();
        else setError(cardCreationErrorMessage(e));
      }
      await reload().catch(() => {});
    }
    finally { writingRef.current = false; if (alive.current) setWriting(false); }
  }
  function play(action: TeaAction) {
    setConfirmSale(false);
    const before = snapshotRef.current?.game;
    if (writingRef.current || !before) return;
    const producer = action.type === 'produce' || action.type === 'produceBatch' ? before.board[action.index] : null;
    const needsSpace = action.type === 'claimQueue' ? before.queue.length > 0 : action.type === 'retrieve' ? !!before.storage[action.index] : producer?.lock === 'open' && isGenerator(producer);
    // A known full board needs only feedback, not a failing write and disabled-button flash.
    if (needsSpace && !before.board.includes(null)) { showBoardFull(); return; }
    const effectCell = action.type === 'produce' ? productionTarget(before.board, action.index) : action.type === 'claimQueue' ? before.board.indexOf(null) : action.type === 'move' && canMerge(before.board[action.from], before.board[action.to]) ? action.to : -1;
    const launches: ProductionFlight[] = [];
    if (action.type === 'produce' && effectCell >= 0) launches.push({ id: ++flightSequence.current, from: action.index, to: effectCell });
    if (action.type === 'produceBatch') {
      // Arm every empty target; the transaction determines the actual affordable
      // count after natural recovery, and unfilled candidates are discarded.
      batchProductionTargets({ ...before, energy: before.board.length }, action.index).forEach((to, i) => launches.push({ id: ++flightSequence.current, from: action.index, to, delay: Math.min(i * 35, 700) }));
    }
    if (action.type === 'claimQueue' && before.queue.length && effectCell >= 0) {
      const source = queueButton.current?.getBoundingClientRect(), board = boardSpace.current?.querySelector('.tea-board')?.getBoundingClientRect();
      if (source && board?.width && board.height) {
        const origin = { x: (source.left + source.width / 2 - board.left) / board.width * 100, y: (source.top + source.height / 2 - board.top) / board.height * 100 };
        before.board.map((p, i) => p ? -1 : i).filter(i => i >= 0).slice(0, before.queue.length).forEach((to, i) => {
          launches.push({ id: ++flightSequence.current, from: -1, to, origin, delay: Math.min(i * 35, 700) });
        });
      }
    }
    // Arm before the write: database update events can refresh the target tile
    // before mutate resolves. Keep it hidden until the confirmed item can fly.
    if (launches.length) setFlights(current => [...current, ...launches]);
    else if (action.type !== 'produce') setFlights([]);
    void mutate(s => playTea(s, action)).then(next => {
      if (launches.length && alive.current) {
        const ids = new Set(launches.map(f => f.id));
        setFlights(current => current.flatMap(f => {
          if (!ids.has(f.id)) return [f];
          const piece = next?.game?.board[f.to];
          return piece ? [{ ...f, piece: { ...piece } }] : [];
        }));
      }
      if (!next || !alive.current) return;
      if (action.type !== 'produce') setSelected(action.type === 'move' ? action.to : action.type === 'produceBatch' ? action.index : null);
      if (effectCell >= 0 && !launches.length) setFlash({ index: effectCell, id: Date.now() });
      if (action.type === 'mergeRound') setFlash({ index: -1, indices: planMergeRound(before.board).map(p => p.to), id: Date.now() });
      if (['dailyGift', 'energy', 'claimAd', 'decorate', 'claimQueue', 'collect', 'produceBatch', 'mergeRound'].includes(action.type)) setReward(next.game?.notice || '');
    });
  }
  function selectCell(i: number) {
    if (!game || writingRef.current) return;
    const p = game.board[i]; setConfirmSale(false);
    if (fillMode) {
      setSelected(i);
      if (p?.lock === 'open' && isGenerator(p)) { setFillMode(false); play({ type: 'produceBatch', index: i }); }
      return;
    }
    if (selected !== null && selected !== i && game.board[selected]?.lock === 'open' && (!p || canMerge(game.board[selected], p))) { play({ type: 'move', from: selected, to: i }); return; }
    if (selected === i && p?.lock === 'open' && isGenerator(p)) play({ type: 'produce', index: i });
    else if (selected === i && p?.lock === 'open' && RESOURCES[p.family]) play({ type: 'collect', index: i });
    else setSelected(i);
  }
  async function generate(entry: TeaEntry, source?: TeaSnapshot, stayOnBoard = false) {
    if (operation.current || candidate) return;
    const frozen = source || snapshotRef.current; if (!frozen?.game) return;
    const controller = new AbortController(); operation.current = controller; setBusyId(entry.id); setError('');
    if (!stayOnBoard) { setFocusEntry(entry.id); setSpeaker(entry.charId); setPanel('talk'); }
    const relay = isManualRelayEnabled();
    const unsubscribe = subscribeManualRelay(state => { if (relay && state.status === 'off') controller.abort(); });
    const timer = setTimeout(() => controller.abort(), relay ? 35 * 60_000 : 180_000);
    try {
      await withCreationRunLock('role:' + entry.charId, controller.signal, async () => {
        const result = await requestTeaText({ snapshot: frozen, entry, direction: stayOnBoard ? '' : direction, api: apiConfig, user: userProfile, signal: controller.signal });
        controller.signal.throwIfAborted();
        const pending: Candidate = { sessionId: frozen.sessionId, entry, ...result };
        if (alive.current) setCandidate(pending);
        await saveTeaText(pending, controller.signal);
        if (alive.current) { setCandidate(undefined); setDirection(''); if (stayOnBoard) setReplyToast(entry.id); }
      });
    } catch (e) {
      if (alive.current) setError(controller.signal.aborted ? '已停止等待，原记录和已结算奖励保留。' : cardCreationErrorMessage(e));
    } finally {
      clearTimeout(timer); unsubscribe(); if (operation.current === controller) { operation.current = undefined; if (alive.current) setBusyId(''); }
      if (alive.current) await reload().catch(e => setError(cardCreationErrorMessage(e)));
    }
  }
  async function startScene(kind: TeaEntry['kind'], orderId?: number) {
    if (!game || !guest || operation.current || candidate || writingRef.current) return;
    const owner = kind === 'order' ? game.orders.find(o => o.id === orderId)?.guest || guest : guest;
    if (!available.some(c => c.id === owner.id)) return;
    try {
      const entry = makeEntry(game, kind, owner, kind === 'chat' ? draft.trim() : '', orderId);
      if (kind === 'chat' && !entry.user) return;
      if (entry.text) { setFocusEntry(entry.id); setSpeaker(entry.charId); setPanel('talk'); return; }
      const next = await mutate(s => addEntry(s, entry));
      if (next) { if (kind === 'chat') setDraft(''); await generate(entry, next); }
    } catch (e) { setError(cardCreationErrorMessage(e)); }
  }
  async function deliver(id: number) {
    setFlights([]);
    const next = await mutate(s => playTea(s, { type: 'deliver', id, now: Date.now() }));
    if (!next?.game || !alive.current) return;
    setSelected(null); setReward(next.game.notice.split('，')[0]); if (panel === 'order') dismiss();
    setTrackedOrder(current => current === id ? undefined : current);
    const entry = next.game.entries.find(e => e.id === `delivery:${id}`);
    if (entry) setReplyToast(entry.id);
    if (entry && available.some(c => c.id === entry.charId) && !operation.current && !candidate) await generate(entry, next, true);
  }
  async function inviteOrderGuest(orderId: number, charId: string) {
    const index = game?.orders.findIndex(o => o.id === orderId) ?? -1;
    if (index < 0) return;
    const next = await mutate(s => changeOrderGuest(s, orderId, charId));
    const updated = next?.game?.orders[index];
    if (!updated) return;
    setOrderFocus(updated.id); setSpeaker(updated.guest.id);
    setTrackedOrder(current => current === orderId ? updated.id : current);
    setCatalogOrder(current => current === orderId ? updated.id : current);
  }
  function locateProducer() {
    if (!game) return;
    const producer = (Object.keys(LINES) as Family[]).find(f => LINES[f].product === catalogFamily) || catalogFamily;
    const index = game.board.findIndex(p => p?.family === producer && p.lock === 'open' && isGenerator(p));
    if (index < 0) {
      const stored = game.storage.find(p => p.family === producer && isGenerator(p));
      if (stored) { setStorageFocus(stored); setPanel('storage'); return; }
      setError('尚无可用器具，可收集合成奖励或封板里的零件，合成到三级。'); return;
    }
    setSelected(index); dismiss(); setFlash({ index, id: Date.now() });
  }
  function locatePiece(piece: { family: Family; level: number }, storage: boolean) {
    if (!game) return;
    if (storage) { setStorageFocus(piece); setPanel('storage'); return; }
    const index = game.board.findIndex(p => p?.lock === 'open' && p.family === piece.family && p.level === piece.level);
    if (index < 0) { setError('物品已不在棋盘上，请重新选择。'); return; }
    setSelected(index); dismiss(); setFlash({ index, id: Date.now() });
  }
  const feedback = error && <div className="tea-error" role="alert"><span>{error}</span><button aria-label="关闭提示" onClick={() => setError('')}><X size={16}/></button></div>;
  const guestButtons = (all = false) => <GuestPicker guests={all ? [...activeGuests, ...(game?.guests || []).filter(g => !activeGuests.some(a => a.id === g.id))] : activeGuests} selected={guest} select={selectGuest} avatar={avatar}/>;

  return <div className="teahouse-app" style={{ '--tea-background': `url(${import.meta.env.BASE_URL}assets/teahouse/courtyard.png)` } as React.CSSProperties}>
    <header className="tea-hud">
      <button className="tea-round tea-exit" aria-label="退出茶舍" onClick={closeApp}><ArrowLeft size={19}/></button>
      {game ? <>
        <button className="tea-chapter-medal" aria-label={`第${chapterIndex + 1}章，打开茶馆`} onClick={() => setPanel('house')}><span>{chapterIndex + 1}</span><small>听雨</small></button>
        <button className="tea-resource energy" onClick={() => setPanel('shop')} aria-label={`体力 ${visibleGame!.energy}，打开补给`}><GameIcon name="high_voltage"/><b>{visibleGame!.energy}</b><i>+</i>{visibleGame!.energy < ENERGY_CAP && <small>{Math.ceil((ENERGY_MS - Math.max(0, now - visibleGame!.energyAt)) / 1000)}秒</small>}</button>
        <button className="tea-resource coins" onClick={() => setPanel('house')} aria-label={`铜钱 ${game.coins}，修缮茶馆`}><GameIcon name="coin"/><b>{game.coins}</b></button>
        <button className="tea-resource gems" onClick={() => setPanel('shop')} aria-label={`宝石 ${game.gems}，打开兑换`}><GameIcon name="gem_stone"/><b>{game.gems}</b><i>+</i></button>
      </> : <h1>听雨茶舍</h1>}
      <button className="tea-round tea-help-button" onClick={() => setPanel('help')} aria-label="玩法说明"><Question size={21}/></button>
    </header>
    {!snapshot ? <div className="tea-loading"><SpinnerGap className="tea-spin" size={28}/><p>正在取出茶舍存档…</p>{feedback}{error && <button onClick={() => void reload().catch(e => setError(cardCreationErrorMessage(e)))}>重新读取</button>}</div>
      : !game ? <main className="tea-welcome tea-scroll"><TeaScene decor={0}/><section className="tea-welcome-copy"><h2>巷尾的茶舍，今天开张</h2><p>合一盏茶，做一碟点心。邀熟悉的人坐下，让故事从檐下慢慢长出来。</p><h3>邀请熟客，不限人数</h3><div className="tea-actions"><button onClick={() => setGuests(available.map(c => c.id))}>全选</button><button onClick={() => setGuests([])}>清空选择</button></div><div className="tea-guest-grid">{available.map(c => <button key={c.id} className={guests.includes(c.id) ? 'chosen' : ''} aria-pressed={guests.includes(c.id)} onClick={() => setGuests(ids => ids.includes(c.id) ? ids.filter(id => id !== c.id) : [...ids, c.id])}>{avatar(c.id, c.name)}<span>{c.name}</span></button>)}</div>{!available.length && <p>先在神经链接中添加一位角色，再来开张。</p>}
        <button className="tea-primary tea-wide" disabled={writing || !guests.some(id => available.some(c => c.id === id))} onClick={() => void mutate(s => createTea(available.filter(c => guests.includes(c.id)).map(c => ({ id: c.id, name: c.name })), s))}>开门迎客</button><p className="tea-note">开张不调用模型，茶舍独立保存，不自动写入主聊天或记忆。</p></section></main>
      : <>
        <section className="tea-counter" aria-label="柜台上的客人订单">
          <div className="tea-feature-rail"><button onClick={() => setPanel('house')} aria-label="今日故事与修缮"><GameIcon name="red_paper_lantern"/><span>茶馆</span></button><button onClick={() => setPanel('shop')} aria-label="角色广告和茶歇补给"><GameIcon name="wrapped_gift"/><span>茶歇</span>{game.dailyGift !== dayKey(now) && <i/>}</button></div>
          <div className="tea-orders">{game.orders.map(o => {
            const indices = demandIndices(game, o), ready = indices.every(i => i >= 0);
            return <article className={`tea-order ${ready ? 'ready' : ''}`} key={o.id}>
              <button className="tea-customer" onClick={() => { setOrderFocus(o.id); setSpeaker(o.guest.id); setPanel('order'); }} aria-label={`${o.guest.name}的订单与茶话`}>{avatar(o.guest.id, o.guest.name)}<strong>{o.guest.name}</strong></button>
              <div className="tea-order-tray"><div className="tea-order-needs">{o.needs.map((p, i) => <button key={i} title={pieceName(p)} aria-label={`${pieceName(p)}，${indices[i] >= 0 ? '已备齐' : '查看合成路线'}`} onClick={() => showCatalog(p.family, p.level, o.id)}><ItemArt piece={p}/>{indices[i] >= 0 && <b>✓</b>}</button>)}</div>
                {ready ? <button className="tea-deliver" disabled={writing} data-manual-relay-action="true" onClick={() => void deliver(o.id)}>交付 <GameIcon name="coin"/>{o.coins}{o.gems > 0 && <><GameIcon name="gem_stone"/>{o.gems}</>}</button> : <button className="tea-order-reward" onClick={() => { setOrderFocus(o.id); setPanel('order'); }} aria-label={`订单奖励 ${o.coins} 铜钱${o.gems ? `和${o.gems}宝石` : ''}`}><GameIcon name="coin"/>{o.coins}{o.gems > 0 && <><GameIcon name="gem_stone"/>{o.gems}</>}</button>}
              </div>
            </article>;
          })}</div>
        </section>
        <div className="tea-board-tools"><button className={fillMode ? 'chosen' : ''} disabled={writing} aria-pressed={fillMode} aria-label="批量生成：开启后点击一个器具，制作到棋盘满或体力不足" onClick={() => setFillMode(value => !value)}><GameIcon name="high_voltage"/>{fillMode ? '取消填满' : '批量生成'}</button><button disabled={writing || !mergePairs.length} title={`合并当前可配对的 ${mergePairs.length} 组；新产物本轮不再合成`} onClick={() => { setFillMode(false); play({ type: 'mergeRound' }); }}><GameIcon name="sparkles"/>合成一轮</button>{tracked && <><button className="tea-tools-order" aria-label={`正在准备${tracked.guest.name}的订单`} onClick={() => { setOrderFocus(tracked.id); setPanel('order'); }}>{avatar(tracked.guest.id, tracked.guest.name)}<small>{demandIndices(game, tracked).filter(i => i >= 0).length}/{tracked.needs.length}</small></button><button className="tea-tools-close" onClick={() => setTrackedOrder(undefined)} aria-label="取消订单追踪"><X size={14}/></button></>}</div>
        <div className="tea-board-space" ref={boardSpace}><div className="tea-board-wrap" style={{ width: boardWidth }}><Board game={game} fillMode={fillMode} flights={flights} finishFlight={finishFlight} tracked={tracked} selected={selected} disabled={writing} flash={flash} select={selectCell} move={(from, to) => play({ type: 'move', from, to })} store={index => play({ type: 'store', index })}/></div>
          {reward && <div className="tea-reward-pop" role="status" key={reward}><GameIcon name="sparkles"/>{reward}</div>}
        </div>
        <footer className="tea-workbench">
          <button className="tea-cabinet-button" data-tea-storage-drop="true" onClick={() => { setStorageFocus(undefined); setPanel('storage'); }} aria-label={`藏物柜 ${game.storage.length}/${STORAGE_CAP}，也可拖入物品`}><GameIcon name="basket"/><span>{game.storage.length}/{STORAGE_CAP}</span></button>
          <section className="tea-item-inspector" aria-label="当前物品操作">
            {selectedPiece ? <>
              <button className="tea-item-title" disabled={selectedPiece.lock === 'sealed'} onClick={() => showCatalog(selectedPiece.family, selectedPiece.level)}><strong>{selectedPiece.lock === 'sealed' ? '封住的旧物' : pieceName(selectedPiece)}</strong>{selectedPiece.lock !== 'sealed' && <><small>{selectedPiece.level}级</small><GameIcon name="magnifying_glass_tilted_left"/></>}</button>
              <p>{selectedPiece.lock === 'sealed' ? '在周围合成，揭开封板' : selectedPiece.lock === 'web' ? '用同种同级物品合成解锁' : RESOURCES[selectedPiece.family] ? `再次点物品，提取 ${resourceValue(selectedPiece)} ${RESOURCES[selectedPiece.family]!.label}${selectedPiece.level < LINES[selectedPiece.family].names.length ? '；继续合成收益更高' : ' · 已满级'}` : isGenerator(selectedPiece) ? '再次点器具，消耗 1 体力制作' : selectedPiece.level === LINES[selectedPiece.family].names.length ? '已达到最高等级' : LINES[selectedPiece.family].product ? '合成到三级可开始生产' : '拖动相同物品，合成更高一级'}</p>
              {selectedPiece.lock === 'open' && <div className="tea-context-actions"><button disabled={writing} onClick={() => play({ type: 'store', index: selected! })} title="收入藏物柜"><ArrowDown size={13}/>收起</button>{!LINES[selectedPiece.family].product && !RESOURCES[selectedPiece.family] && <button disabled={writing} onClick={() => confirmSale ? play({ type: 'sell', index: selected! }) : setConfirmSale(true)}><Trash size={13}/>{confirmSale ? '确认售出' : `售出 +${2 ** (selectedPiece.level - 1)}`}</button>}{RESOURCES[selectedPiece.family] && <button className="tea-produce-button" disabled={writing} onClick={() => play({ type: 'collect', index: selected! })}>提取 +{resourceValue(selectedPiece)} {RESOURCES[selectedPiece.family]!.label}</button>}{isGenerator(selectedPiece) && <button className="tea-produce-button" disabled={writing} onClick={() => play({ type: 'produce', index: selected! })}>制作 <GameIcon name="high_voltage"/>1</button>}</div>}
            </> : <><strong>来合一盏好茶</strong><p>点器具制作，拖动同级物品合成</p><button className="tea-link" onClick={() => showCatalog('tea')}>看看物品图鉴</button></>}
          </section>
          <div className="tea-bench-right">{game.queue.length > 0 && <button ref={queueButton} className="tea-queue-button" disabled={writing} onClick={() => play({ type: 'claimQueue' })} title="一键放入，棋盘满时保留剩余物品" aria-label={`一键放入待领取物品，剩余${game.queue.length}件，放到棋盘满为止`}><GameIcon name="wrapped_gift"/><b>{game.queue.length}</b></button>}<button className="tea-talk-button" onClick={() => openTalk()} aria-label="茶话手札"><GameIcon name="open_book"/>{game.entries.some(e => !e.text) && <i/>}</button></div>
        </footer>
        {reply && !panel && <div className="tea-reply-bubble"><button onClick={() => openTalk(reply.id)}>{avatar(reply.charId, reply.name)}<span><b>{reply.name}</b><small>{reply.text || (busyId === reply.id ? '正在回应，合成可以继续…' : '心意已送到，点开听听回应')}</small></span></button><button className="tea-bubble-close" aria-label="稍后阅读" onClick={() => setReplyToast('')}><X size={14}/></button></div>}
        {busyId && <div className="tea-generating" role="status"><SpinnerGap className="tea-spin" size={13}/><button onClick={() => openTalk(busyId)}>台词酝酿中</button><button onClick={() => operation.current?.abort()} aria-label="停止生成"><X size={13}/></button></div>}
        {candidate && !panel && <button className="tea-unsaved" onClick={() => openTalk(candidate.entry.id)}>正文待保存，打开茶话</button>}
      </>}
    {!panel && snapshot && <div className="tea-feedback-layer">{feedback}</div>}
    {panel && <div className="tea-overlay" onClick={dismiss}><section ref={sheet} role="dialog" aria-modal="true" aria-label={PANEL_TITLES[panel]} className={`tea-sheet tea-sheet-${panel}`} onClick={e => e.stopPropagation()} onKeyDown={e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dismiss(); }
      if (e.key !== 'Tab') return;
      const nodes = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), input:not(:disabled), summary, [tabindex="0"]')).filter(node => node.getClientRects().length > 0);
      if (e.shiftKey && document.activeElement === nodes[0]) { e.preventDefault(); nodes[nodes.length - 1]?.focus(); }
      else if (!e.shiftKey && document.activeElement === nodes[nodes.length - 1]) { e.preventDefault(); nodes[0]?.focus(); }
    }}><header><h2>{PANEL_TITLES[panel]}</h2><button className="tea-close" aria-label="返回棋盘" onClick={dismiss}><X size={24} weight="bold"/></button></header><div className="tea-sheet-body">{feedback}
      {panel === 'help' && <div className="tea-help"><p>点选器具，再点一次制作。拖动同种同级物品合成，或依次点击两件；不同物品可以拖动换位。</p><p>客人面前摆着所需物品，备齐后出现交付按钮。点击订单物品会追踪这一单，棋盘金边标出相关材料与器具；图鉴可逐级查看数量、定位现有物品或打开藏物柜。点击头像听客人点单。交付先结算，回应在气泡与茶话里阅读，不打断下一次合成。</p><p>周围八格的合成会揭开封板，露出的物品需要同种同级配对解锁。茶炉、蒸笼与竹篓从三级开始生产，自身也能升级。</p><p>把物品拖向左下角藏物柜即可收纳；也可选中后点“收起”。柜中物品点一下取出，订单只使用棋盘已解锁物品。右下角奖励按钮会按顺序一键放入待领取物品，放到棋盘满为止，剩余物品继续保留。</p><p>「批量生成」开启后，点一个器具，按每件1体力制作到棋盘满或体力不足；再点按钮可取消选择。「合成一轮」只合并当前已有物品，新合成、掉落或刚揭板的物品不递归参与。生成器图鉴列出1—4级产物概率。</p><p>合成会概率掉落铜钱、宝石或体力物品；同种同级可继续合成至十级。选中后再点一次，或用底栏「提取」，消耗物品获得资源。图鉴显示各级提取量，继续合成比单独提取更划算。</p><p>每日故事、茶话、广告和订单客人都可从当前小手机的全部角色中选择。</p><p>自然体力每分钟 +1，上限100；每日免费 +60，5宝石换50体力。角色广告自愿观看，无倒计时，每日最多三份 +30体力谢礼；生成使用现有模型额度。</p><p>茶舍使用本机独立存档，随系统备份。角色茶话只保存在茶舍。</p><p>灵感来自市面常见的二合游戏。我没有追溯这种玩法最早由谁提出，因为自己想玩，就做了这个能和角色互动的版本。</p><p>物品图标来自 Microsoft Fluent Emoji（MIT）。合成订单玩法参考 Orca、Merge2 Core SDK 与 Fisixus 的 merge-game，茶舍规则、角色茶话与关卡为二改原创。</p></div>}
      {panel === 'storage' && game && <><div className="tea-storage-heading"><GameIcon name="basket"/><span>已收好 {game.storage.length} / {STORAGE_CAP} 件</span></div><div className="tea-storage">{Array.from({ length: STORAGE_CAP }, (_, i) => { const p = game.storage[i]; return <button key={i} className={p && p.family === storageFocus?.family && p.level === storageFocus?.level ? 'tea-storage-focus' : ''} disabled={!p || writing} onClick={() => play({ type: 'retrieve', index: i })} aria-label={p ? `取出${pieceName(p)}` : '空格'}>{p ? <><ItemArt piece={p}/><span>{pieceName(p)}</span><small>{p.level}级</small></> : <span className="tea-empty-slot">·</span>}</button>; })}</div><p className="tea-note">点物品放回棋盘；从棋盘拖向左下角柜子，也能直接收纳。</p></>}
      {panel === 'catalog' && <Catalog game={game} family={catalogFamily} level={catalogLevel} choose={(family, level) => { setCatalogFamily(family); setCatalogLevel(level); }} locate={locatePiece} locateProducer={locateProducer} back={game?.orders.some(o => o.id === catalogOrder) ? () => { setOrderFocus(catalogOrder); setPanel('order'); } : undefined}/>}
      {panel === 'order' && game && order && <section className="tea-order-detail"><GuestPicker guests={activeGuests} selected={order.guest} avatar={avatar} disabled={writing} label="更换客人" select={id => void inviteOrderGuest(order.id, id)}/><div className="tea-detail-person">{avatar(order.guest.id, order.guest.name)}<h3>{order.guest.name}</h3></div><p>{order.line || '桌上的茶点与手作，是这位熟客今天的小心愿。'}</p><div className="tea-detail-needs">{order.needs.map((p, i) => <button key={i} onClick={() => showCatalog(p.family, p.level, order.id)}><ItemArt piece={p}/><span>{pieceName(p)}</span><small>{demandIndices(game, order)[i] >= 0 ? '已备齐 ✓' : '查看合成路线'}</small></button>)}</div><p className="tea-detail-reward">交付可得 {order.coins} 铜钱{order.gems ? `、${order.gems} 宝石` : ''}</p><button className="tea-wide" onClick={() => { setTrackedOrder(order.id); dismiss(); }}>回棋盘准备这一单</button>{demandIndices(game, order).every(i => i >= 0) && <button className="tea-primary tea-wide" disabled={writing} data-manual-relay-action="true" onClick={() => void deliver(order.id)}>送到客人手上</button>}<div className="tea-actions"><button disabled={modelBusy || writing || !available.some(c => c.id === order.guest.id)} data-manual-relay-action="true" onClick={() => void startScene('order', order.id)}>听 ta 点单</button><button onClick={() => { setSpeaker(order.guest.id); setFocusEntry(''); setPanel('talk'); }}>聊两句</button></div></section>}
      {panel === 'house' && game && <><TeaScene decor={game.decor}/><section className="tea-house-copy"><span className="tea-chapter">第 {chapterIndex + 1} 章</span><h2>{CHAPTERS[chapterIndex].title}</h2><p>{CHAPTERS[chapterIndex].story}</p><div className="tea-progress"><span style={{ width: `${chapterIndex === 3 ? 100 : game.served % 5 * 20}%` }}/></div><small>{chapterIndex === 3 ? `已经招待 ${game.served} 份订单` : `再招待 ${5 - game.served % 5} 份订单，开启下一章`}</small><div className="tea-house-furnish">{CHAPTERS.map((c, i) => <div key={c.title}><GameIcon name={(['cherry_blossom', 'teapot', 'red_paper_lantern', 'folding_hand_fan'] as const)[i]}/><span>{c.furnishing}</span>{i < game.decor ? <b>✓</b> : i === game.decor ? <button disabled={writing || game.coins < c.cost} onClick={() => play({ type: 'decorate' })}>修缮 ◎{c.cost}</button> : <small>待修缮</small>}</div>)}</div><h3>今天，谁坐在窗边</h3>{guestButtons()}<button className="tea-primary tea-wide" disabled={!guestAvailable || modelBusy || writing} data-manual-relay-action="true" onClick={() => void startScene('day')}>展开今日故事</button><p className="tea-note">沿角色的合法相处背景与茶舍经历演绎，同日打开读取已保存故事。</p></section></>}
      {panel === 'talk' && game && <section className="tea-talk">{guestButtons(true)}{!guestAvailable && <p className="tea-note">这位熟客当前不可用，旧茶话仍可阅读。</p>}
        {candidate && <article className="tea-entry tea-candidate"><h3>正文已生成，尚未保存</h3><p>{candidate.text}</p><div className="tea-actions"><button disabled={writing} onClick={() => void mutate(async () => { await saveTeaText(candidate); setCandidate(undefined); })}>重试保存，不重新生成</button><button onClick={() => setCandidate(undefined)}>放弃此候选</button></div></article>}
        {focused?.charId === guest?.id && <article className="tea-entry tea-focused"><div className="tea-entry-heading"><b>{focused.kind === 'ad' ? '熟客广告小剧场' : focused.kind === 'day' ? '今日故事' : focused.kind === 'delivery' ? '收下这份心意' : focused.kind === 'order' ? '来客点单' : '檐下茶话'}</b><small>{focused.name}</small></div>{focused.user && <blockquote>{focused.user}</blockquote>}<p>{focused.text || (busyId === focused.id ? '正在写下这一段…' : '这一段尚待生成，交付物品与奖励已经结算，不会重复扣物或发奖。')}</p>{focused.kind === 'ad' && focused.text && <button className="tea-primary" disabled={writing || focused.claimed || (game.adsDay === dayKey(now) && game.adsClaimed >= 3)} onClick={() => play({ type: 'claimAd', id: focused.id })}>{focused.claimed ? '谢礼已领取' : '读完领取 · 体力 +30'}</button>}<label className="tea-label">调整这一段<textarea maxLength={1000} value={direction} onChange={e => setDirection(e.target.value)} placeholder="例如：别太正经，来一段夸张的叫卖" rows={2}/></label><button disabled={!guestAvailable || modelBusy || writing} data-manual-relay-action="true" onClick={() => void generate(focused)}>{focused.text ? '按想法重写' : '生成这一段'}</button>{!!focused.versions?.length && <details><summary>旧版本 {focused.versions.length}</summary>{focused.versions.map((text, i) => <p key={i}>{text}</p>)}</details>}</article>}
        <div className="tea-talk-input"><label className="tea-label">和{guest?.name || '熟客'}说句话<textarea maxLength={2000} value={draft} onChange={e => setDraft(e.target.value)} placeholder="接着茶点、故事或刚才的广告聊下去…" rows={3}/></label><button className="tea-primary" disabled={!guestAvailable || !draft.trim() || modelBusy || writing} data-manual-relay-action="true" onClick={() => void startScene('chat')}><ChatCircleDots/>说给 ta 听</button></div><h3>茶话手札</h3>{!entries.length && <p className="tea-note">交付后的回应、每日故事与广告会留在这里。</p>}{entries.map(e => <button key={e.id} className={`tea-history ${focusEntry === e.id ? 'chosen' : ''}`} onClick={() => { setFocusEntry(e.id); setDirection(''); }}><span>{e.kind === 'ad' ? '小剧场' : e.kind === 'day' ? '今日故事' : e.kind === 'delivery' ? '交付后' : e.kind === 'order' ? '点单' : '茶话'}<small>{new Date(e.at).toLocaleDateString()}</small></span><p>{e.text || e.user || '待生成，点击继续'}</p></button>)}</section>}
      {panel === 'shop' && game && <>
        <section className="tea-supply"><GameIcon name="wrapped_gift"/><div><h3>掌柜的每日茶歇</h3><p>一碟点心，体力 +60</p></div><button className="tea-primary" disabled={writing || game.dailyGift === dayKey(now)} onClick={() => play({ type: 'dailyGift' })}>{game.dailyGift === dayKey(now) ? '今日已领' : '免费领取'}</button></section>
        <section className="tea-ad-card"><GameIcon name="megaphone"/><h3>假如 ta 来打广告</h3><p>古风叫卖、一本正经的胡说、意想不到的小商品。让熟客来演，读完收一份谢礼。</p>{guestButtons()}<button className="tea-primary" disabled={!guestAvailable || modelBusy || writing || (game.adsDay === dayKey(now) && game.adsClaimed >= 3)} data-manual-relay-action="true" onClick={() => void startScene('ad')}>请 ta 演一段 · 谢礼 +30ϟ</button><small>今日已领 {game.adsDay === dayKey(now) ? game.adsClaimed : 0}/3 · 使用现有模型额度</small></section>
        <section className="tea-supply"><GameIcon name="high_voltage"/><div><h3>添一壶热茶</h3><p>5 宝石换 50 体力</p></div><button disabled={writing || game.gems < 5} onClick={() => play({ type: 'energy' })}>兑换 50ϟ</button></section>
      </>}
    </div></section></div>}
    <div className="tea-board-notices" role="status" aria-live="polite" aria-relevant="additions" aria-atomic="false">{fullNotices.map(id => <BoardFullNotice key={id} id={id} finish={finishNotice}/>)}</div>
  </div>;
}
