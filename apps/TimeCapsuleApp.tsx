import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JournalRichText from '../components/handbook/JournalRichText';
import {
  ArrowDown, ArrowUp, CaretLeft, ClockCountdown, EnvelopeSimpleOpen, HourglassMedium,
  Check, ChatCircleText, LockKey, PencilSimple, Plus, Stop, Trash, UserCirclePlus, UsersThree, WarningCircle,
} from '@phosphor-icons/react';
import { TIME_CAPSULE_UPDATED_EVENT } from '../components/timeCapsule/TimeCapsuleRuntime';
import { useOS } from '../context/OSContext';
import type { CharacterProfile, TimeCapsuleEntry, TimeCapsuleInviteBatch, TimeCapsuleRecord, TimeCapsuleSettings } from '../types';
import { AppID } from '../types';
import { shareOpenedTimeCapsule } from '../utils/timeCapsuleShare';
import { trackEvent } from '../utils/analytics';
import { DB } from '../utils/db';
import {
  createUserTimeCapsule, DEFAULT_TIME_CAPSULE_SETTINGS, formatTimeCapsuleDate, formatTimeCapsuleDistance,
  maxTimeCapsuleUnlockAt, toLocalDateTimeInput, createTimeCapsuleInviteBatch,
  currentTimeCapsuleInvite, safeTimeCapsuleInviteError, timeCapsuleCharacterSignatureHash,
} from '../utils/timeCapsule';
import {isManualRelayEnabled, subscribeManualRelay} from '../utils/manualModelRelay';
import { requestCharacterTimeCapsule } from '../utils/timeCapsuleService';
import { timeCapsuleBodyText } from '../utils/timeCapsuleBody';

type Tab = 'archive' | 'write' | 'invite' | 'visitors';
type InviteRunKind = 'continue' | 'single' | 'failed';
interface FailedRetryPlan { batchId: string; itemIds: string[]; index: number; }
interface InviteRetryProgress { current: number; total: number; charName: string; }

const Avatar: React.FC<{ char: Pick<CharacterProfile, 'name' | 'avatar'>; size?: string }> = ({ char, size = 'h-12 w-12' }) => (
  <div className={`${size} shrink-0 overflow-hidden rounded-full bg-[#efe4cc] ring-2 ring-white`}>
    {char.avatar
      ? <img src={char.avatar} alt={char.name} className="h-full w-full object-cover" />
      : <div className="flex h-full w-full items-center justify-center font-black text-[#7a433b]">{char.name.slice(0, 1)}</div>}
  </div>
);

const sourceLabel = (capsule: TimeCapsuleEntry) => {
  if (capsule.source === 'user') return '由你封存';
  if (capsule.source === 'auto') return `${capsule.charName || '角色'}来访时留下`;
  return `你邀请${capsule.charName || '角色'}留下`;
};

const inviteStatusLabel={waiting:'等待中',running:'正在写',saved:'已封存',failed:'未完成',interrupted:'已中断'} as const;
const executorId=()=>{
  const key='sully.timeCapsule.inviteExecutor.v1';
  try{const old=sessionStorage.getItem(key);if(old)return old;const next=`tab_${Date.now()}_${Math.random().toString(36).slice(2)}`;sessionStorage.setItem(key,next);return next;}catch{return `tab_${Date.now()}_${Math.random().toString(36).slice(2)}`;}
};

const TimeCapsuleApp: React.FC = () => {
  const {
    closeApp, openApp, setActiveCharacterId, clearChatLandingIntent, registerBackHandler, characters, userProfile, groups, apiConfig, realtimeConfig, addToast,
  } = useOS();
  const [tab, setTab] = useState<Tab>('archive');
  const [records, setRecords] = useState<TimeCapsuleRecord[]>([]);
  const [sharingId, setSharingId] = useState('');
  const shareRequest = useRef<AbortController | null>(null);
  const [now, setNow] = useState(Date.now());
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [unlockValue, setUnlockValue] = useState(() => toLocalDateTimeInput(Date.now() + 30 * 86_400_000));
  const [inviteCharIds, setInviteCharIds] = useState<string[]>([]);
  const [busyItemId, setBusyItemId] = useState('');
  const [runnerActive,setRunnerActive]=useState(false);
  const [dismissedBatchId,setDismissedBatchId]=useState('');
  const [pendingSave,setPendingSave]=useState<{op:{batchId:string;itemId:string;attempt:number;charId:string};capsule:TimeCapsuleEntry;character:CharacterProfile}|null>(null);
  const [failedRetryPlan,setFailedRetryPlanState]=useState<FailedRetryPlan|null>(null);
  const [retryProgress,setRetryProgress]=useState<InviteRetryProgress|null>(null);
  const executor = useRef(executorId());
  const failedRetryPlanRef=useRef<FailedRetryPlan|null>(null);
  const runner=useRef<{id:string;controller:AbortController;batchId:string;kind:InviteRunKind}|null>(null);
  const invitation = useRef<{controller:AbortController;batchId:string;itemId:string;attempt:number;charId:string}|null>(null);
  const setFailedRetryPlan=useCallback((plan:FailedRetryPlan|null)=>{failedRetryPlanRef.current=plan;setFailedRetryPlanState(plan);},[]);
  const cancelInvitation=useCallback(()=>{runner.current?.controller.abort();invitation.current?.controller.abort();},[]);
  useEffect(()=>{
    const reset=()=>{shareRequest.current?.abort();cancelInvitation();setPendingSave(null);setFailedRetryPlan(null);setRetryProgress(null);};
    window.addEventListener('time-capsule-reset',reset);
    return()=>{window.removeEventListener('time-capsule-reset',reset);shareRequest.current?.abort();cancelInvitation();};
  },[cancelInvitation,setFailedRetryPlan]);
  useEffect(()=>{
    if(invitation.current&&tab!=='invite')cancelInvitation();
  },[tab,cancelInvitation]);


  const capsules = useMemo(() => records
    .filter((item): item is TimeCapsuleEntry => item.kind === 'capsule')
    .sort((a, b) => b.createdAt - a.createdAt), [records]);
  const settings = useMemo(() => records.find((item): item is TimeCapsuleSettings => item.kind === 'settings') || DEFAULT_TIME_CAPSULE_SETTINGS, [records]);
  const shownInviteBatch = useMemo(() => currentTimeCapsuleInvite(records), [records]);
  const shownFailedCount=shownInviteBatch?.items.filter(item=>item.status==='failed').length||0;
  const shownFailedPlan=failedRetryPlan?.batchId===shownInviteBatch?.id?failedRetryPlan:null;
  const eligibleCharacters=characters;

  const load = useCallback(async () => setRecords(await DB.getTimeCapsuleRecords()), []);
  useEffect(() => {
    void DB.recoverTimeCapsuleInviteBatches(executor.current).then(load).catch(() => addToast('时间胶囊读取失败', 'error'));
    const onUpdate = () => void load();
    window.addEventListener(TIME_CAPSULE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(TIME_CAPSULE_UPDATED_EVENT, onUpdate);
  }, [addToast, load]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => setInviteCharIds(ids=>ids.filter(id=>eligibleCharacters.some(char=>char.id===id))), [eligibleCharacters]);

  const goBack = useCallback(() => {
    shareRequest.current?.abort();
    cancelInvitation();
    if (tab !== 'archive') { setTab('archive'); return true; }
    closeApp(); return true;
  }, [closeApp, tab, cancelInvitation]);
  useEffect(() => registerBackHandler(goBack), [goBack, registerBackHandler]);

  const saveSettings = async (patch: Partial<TimeCapsuleSettings>) => {
    await DB.saveTimeCapsuleRecord({ ...settings, ...patch, id: 'settings', kind: 'settings' });
    await load();
    window.dispatchEvent(new Event(TIME_CAPSULE_UPDATED_EVENT));
  };

  const sealOwn = async () => {
    try {
      const capsule = createUserTimeCapsule({ title, content, unlockAt: new Date(unlockValue).getTime() });
      await DB.saveTimeCapsuleRecord(capsule);
      setTitle(''); setContent('');
      setUnlockValue(toLocalDateTimeInput(Date.now() + 30 * 86_400_000));
      await load(); setTab('archive'); addToast('时间胶囊已封存', 'success');
    } catch (error) {
      addToast(error instanceof Error ? error.message : '封存失败', 'error');
    }
  };

  const runInvitationBatch = async (batchId:string,kind:InviteRunKind='continue',fixedItemIds:string[]=[],offset=0,total=fixedItemIds.length) => {
    if(runner.current||pendingSave)return;
    const relayAtStart=isManualRelayEnabled();
    if(!relayAtStart&&!(apiConfig.baseUrl?.trim()&&apiConfig.model?.trim())){addToast('请先配置时间胶囊文本来源','error');return;}
    const runId=crypto.randomUUID(),runController=new AbortController();
    runner.current={id:runId,controller:runController,batchId,kind};setRunnerActive(true);
    const frozenUser=structuredClone(userProfile),frozenGroups=structuredClone(groups),frozenApi=structuredClone(apiConfig),frozenRealtime=structuredClone(realtimeConfig);
    let fixedIndex=0,processed=0,paused=false;
    try{while(!runController.signal.aborted){
      let nextItemId:string|undefined;
      if(kind==='continue')nextItemId=undefined;
      else{
        if(fixedIndex>=fixedItemIds.length)break;
        nextItemId=fixedItemIds[fixedIndex++];processed=fixedIndex;
        let currentBatch:TimeCapsuleInviteBatch|undefined;
        try{currentBatch=(await DB.getTimeCapsuleRecords()).find((row):row is TimeCapsuleInviteBatch=>row.kind==='invite_batch'&&row.id===batchId);}
        catch(error){addToast(safeTimeCapsuleInviteError(error),'error');paused=true;break;}
        const currentItem=currentBatch?.items.find(item=>item.id===nextItemId);
        if(!currentItem||currentItem.status!=='failed')continue;
        if(kind==='failed')setRetryProgress({current:offset+processed,total,charName:currentItem.charName});
      }
      let claimed:Awaited<ReturnType<typeof DB.claimTimeCapsuleInviteItem>>;
      try{claimed=await DB.claimTimeCapsuleInviteItem(batchId,executor.current,nextItemId,Date.now(),nextItemId?'failed':undefined);}
      catch(error){
        if(error instanceof Error&&error.message==='没有可继续的邀请'){if(kind==='continue')break;continue;}
        addToast(safeTimeCapsuleInviteError(error),'error');paused=true;break;
      }
      const {item}=claimed,controller=new AbortController();
      const op={controller,batchId,itemId:item.id,attempt:item.attempt,charId:item.charId};
      invitation.current=op;setBusyItemId(item.id);await load();
      const abortCurrent=()=>controller.abort(runController.signal.reason);
      if(runController.signal.aborted)abortCurrent();else runController.signal.addEventListener('abort',abortCurrent,{once:true});
      const unsubscribe=subscribeManualRelay(()=>{if(relayAtStart&&!isManualRelayEnabled())controller.abort();});
      let continueQueue=!relayAtStart;
      let candidate:{capsule:TimeCapsuleEntry;character:CharacterProfile}|undefined;
      try{
        controller.signal.throwIfAborted();
        const latest=await DB.getCharacter(item.charId);
        if(!latest||timeCapsuleCharacterSignatureHash(latest)!==item.characterSignature){
          await DB.settleTimeCapsuleInviteItem({...op,executorId:executor.current,status:'failed',error:'角色已删除或身份已变化，请重新选择'});
        }else{
          const char=structuredClone(latest);
          const capsule=await requestCharacterTimeCapsule({char,userProfile:frozenUser,groups:frozenGroups,apiConfig:frozenApi,realtimeConfig:frozenRealtime,source:'invited',signal:controller.signal});
          candidate={capsule,character:char};
          controller.signal.throwIfAborted();
          await DB.finishTimeCapsuleInviteItem({...op,executorId:executor.current,capsule,character:char,signal:controller.signal});
          addToast(`${char.name}留下了一枚胶囊`,'success');
        }
      }catch(error){
        const aborted=controller.signal.aborted||error instanceof DOMException&&error.name==='AbortError';
        if(aborted){
          continueQueue=false;
          try{await DB.settleTimeCapsuleInviteItem({...op,executorId:executor.current,status:'interrupted',error:'本轮已停止，可继续'});}catch{/* reset/import may have removed it */}
        }else{
          const message=safeTimeCapsuleInviteError(error);
          const identityFailure=/角色已变更|角色不一致/.test(message);
          const saveFailure=/保存失败|进度已变化|IndexedDB|database/i.test(message)&&!identityFailure;
          if(saveFailure){continueQueue=false;paused=true;if(candidate)setPendingSave({op:{batchId:op.batchId,itemId:op.itemId,attempt:op.attempt,charId:op.charId},...candidate});addToast(candidate?'胶囊已生成但尚未保存；请重试保存，不会再次生成':'邀请进度保存失败，队列已暂停；请刷新后继续','error');}
          else try{await DB.settleTimeCapsuleInviteItem({...op,executorId:executor.current,status:'failed',error:message});}catch(settleError){continueQueue=false;paused=true;addToast(safeTimeCapsuleInviteError(settleError),'error');}
        }
      }finally{
        if(invitation.current===op)invitation.current=null;
        setBusyItemId('');await load();
      }
      if(!continueQueue)break;
      if(kind==='single')break;
    }}finally{
      const ownsRun=runner.current?.id===runId;
      if(ownsRun)runner.current=null;
      if(kind==='failed'){
        const plan=failedRetryPlanRef.current;
        if(plan&&plan.batchId===batchId){
          const nextIndex=Math.min(plan.itemIds.length,offset+processed);
          if(nextIndex>=plan.itemIds.length&&!paused&&!runController.signal.aborted){
            setFailedRetryPlan(null);setRetryProgress(null);
            try{
              const latest=(await DB.getTimeCapsuleRecords()).find((row):row is TimeCapsuleInviteBatch=>row.kind==='invite_batch'&&row.id===batchId);
              const statuses=plan.itemIds.map(id=>latest?.items.find(item=>item.id===id)?.status);
              const saved=statuses.filter(status=>status==='saved').length,failed=statuses.filter(status=>status==='failed').length;
              addToast(`本轮重试完成：成功 ${saved}，仍失败 ${failed}`,failed?'error':'success');
            }catch{/* progress is already stored; refresh can recover it */}
          }else setFailedRetryPlan({...plan,index:nextIndex});
        }
      }
      if(ownsRun){setRunnerActive(false);setBusyItemId('');setRetryProgress(null);}
    }
  };

  const retryAllFailed=async(batch:TimeCapsuleInviteBatch)=>{
    if(runner.current||pendingSave)return;
    const itemIds=batch.items.filter(item=>item.status==='failed').map(item=>item.id);
    if(!itemIds.length)return;
    const plan={batchId:batch.id,itemIds,index:0};setFailedRetryPlan(plan);
    const count=isManualRelayEnabled()?1:itemIds.length;
    await runInvitationBatch(batch.id,'failed',itemIds.slice(0,count),0,itemIds.length);
  };

  const continueFailedRetry=async()=>{
    const plan=failedRetryPlanRef.current;
    if(!plan||plan.index>=plan.itemIds.length)return;
    const count=isManualRelayEnabled()?1:plan.itemIds.length-plan.index;
    await runInvitationBatch(plan.batchId,'failed',plan.itemIds.slice(plan.index,plan.index+count),plan.index,plan.itemIds.length);
  };

  const startInvitationBatch=async()=>{
    const selected=inviteCharIds.map(id=>eligibleCharacters.find(char=>char.id===id)).filter((char):char is CharacterProfile=>!!char);
    if(runner.current||pendingSave)return;
    if(!selected.length){addToast('请至少选择一位角色','error');return;}
    try{const batch=createTimeCapsuleInviteBatch(selected.map(char=>structuredClone(char)));await DB.changeTimeCapsuleInvite({start:batch});await load();await runInvitationBatch(batch.id);}
    catch(error){addToast(safeTimeCapsuleInviteError(error),'error');}
  };

  const discardInviteBatch=async(id:string)=>{
    if(runner.current||pendingSave)return;
    try{await DB.changeTimeCapsuleInvite({discard:id});setFailedRetryPlan(null);setRetryProgress(null);setDismissedBatchId('');setInviteCharIds([]);await load();addToast('已放弃当前邀请进度','success');}
    catch(error){addToast(safeTimeCapsuleInviteError(error),'error');}
  };

  const retryPendingInviteSave=async()=>{
    if(!pendingSave||runner.current)return;
    const controller=new AbortController(),runId=crypto.randomUUID();runner.current={id:runId,controller,batchId:pendingSave.op.batchId,kind:'single'};setRunnerActive(true);setBusyItemId(pendingSave.op.itemId);
    try{await DB.finishTimeCapsuleInviteItem({...pendingSave.op,executorId:executor.current,capsule:pendingSave.capsule,character:pendingSave.character,signal:controller.signal});setPendingSave(null);await load();addToast(`${pendingSave.character.name}的胶囊已保存`,'success');}
    catch(error){addToast(safeTimeCapsuleInviteError(error),'error');}
    finally{if(runner.current?.id===runId){runner.current=null;setRunnerActive(false);}setBusyItemId('');}
  };

  const openCapsule = async (capsule: TimeCapsuleEntry) => {
    try {
      await DB.openTimeCapsule(capsule.id);
      await load();
    } catch (error) {
      addToast(error instanceof Error ? error.message : '开启失败，请重试', 'error');
    }
  };

  const deleteCapsule = async (capsule: TimeCapsuleEntry) => {
    if (!window.confirm(`删除“${capsule.title}”？这枚胶囊将无法恢复。`)) return;
    await DB.deleteTimeCapsuleRecord(capsule.id); await load(); addToast('胶囊已删除', 'success');
  };

  const shareCapsule = async (capsule: TimeCapsuleEntry, author: CharacterProfile) => {
    if (shareRequest.current) return;
    const request = new AbortController();
    shareRequest.current = request;
    setSharingId(capsule.id);
    try {
      await shareOpenedTimeCapsule(capsule, author, request.signal);
      if (request.signal.aborted) return;
      clearChatLandingIntent();
      setActiveCharacterId(author.id);
      openApp(AppID.Chat);
      trackEvent('时间胶囊进入私聊');
    } catch (error) {
      if (!request.signal.aborted) {
        trackEvent('时间胶囊分享失败');
        addToast(error instanceof Error ? error.message : '分享失败，请重试', 'error');
      }
    } finally {
      shareRequest.current = null;
      setSharingId('');
    }
  };

  const toggleVisitor = async (charId: string) => {
    const ids = settings.visitorCharIds.includes(charId)
      ? settings.visitorCharIds.filter(id => id !== charId)
      : [...settings.visitorCharIds, charId];
    await saveSettings({ visitorCharIds: ids, nextVisitorIndex: 0, enabled: ids.length ? settings.enabled : false });
  };
  const moveVisitor = async (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= settings.visitorCharIds.length) return;
    const ids = [...settings.visitorCharIds];
    [ids[index], ids[target]] = [ids[target], ids[index]];
    await saveSettings({ visitorCharIds: ids, nextVisitorIndex: 0 });
  };

  const renderArchive = () => (
    <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(var(--safe-bottom)+92px)] pt-3">
      <div className="flex items-end justify-between gap-4 border-b border-[#ddcdb3] pb-5">
        <h2 className="text-3xl font-black tracking-[-0.05em] text-[#272c3a]">写给以后的事</h2>
        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#d9c8aa] bg-[#f4ead6] text-[#8c5149]"><HourglassMedium size={27} weight="duotone" /></div>
      </div>
      <div className="mt-4 flex items-center justify-between text-xs text-[#7d7569]"><span>{capsules.length} 枚胶囊</span><span>{capsules.filter(item => !item.openedAt && item.unlockAt <= now).length} 枚等待开启</span></div>
      {capsules.length === 0 ? (
        <div className="py-24 text-center"><LockKey size={42} className="mx-auto text-[#cbb995]" /><p className="mt-4 text-sm font-bold text-[#665e54]">仓库还是空的</p><p className="mt-2 text-xs leading-5 text-[#9a9083]">写给未来的自己，或者请一位角色留下一段以后才会看到的话。</p></div>
      ) : <div className="mt-5 space-y-4">{capsules.map(capsule => {
        const due = capsule.unlockAt <= now;
        const opened = !!capsule.openedAt;
        const roleCapsule = capsule.source === 'auto' || capsule.source === 'invited';
        const author = opened && roleCapsule ? characters.find(char => char.id === capsule.charId) : undefined;
        const progress = Math.max(0, Math.min(100, ((now - capsule.createdAt) / Math.max(1, capsule.unlockAt - capsule.createdAt)) * 100));
        return <article key={capsule.id} className={`overflow-hidden rounded-[24px] border ${opened ? 'border-[#d8c8aa] bg-[#fffdf7]' : due ? 'border-[#bd6b60] bg-[#fff8ef]' : 'border-[#ded3c1] bg-[#f3ecdf]'}`}>
          <div className="p-5">
            <div className="flex items-start gap-3">
              {capsule.charName ? <Avatar char={{ name: capsule.charName, avatar: capsule.charAvatar || '' }} size="h-10 w-10" /> : <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#273044] text-white"><PencilSimple size={18} /></div>}
              <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className={`rounded-full px-2 py-1 text-[9px] font-black ${opened ? 'bg-[#e9dfc9] text-[#645b4d]' : due ? 'bg-[#a9534d] text-white' : 'bg-[#ddd0b8] text-[#655b4b]'}`}>{opened ? '已开启' : due ? '时间到了' : '封存中'}</span><span className="truncate text-[10px] text-[#94897a]">{sourceLabel(capsule)}</span></div><h3 className="mt-2 truncate text-base font-black text-[#2b3040]">{capsule.title}</h3></div>
              <button onClick={() => void deleteCapsule(capsule)} className="p-2 text-[#a3776e]" aria-label="删除胶囊"><Trash size={17} /></button>
            </div>
            {opened ? <div className="mt-5 border-t border-[#e6dac5] pt-4 break-words"><JournalRichText text={timeCapsuleBodyText(capsule)} fontSize={14} lineHeight="28px" opts={{ color: '#46443f', headColor: '#2b3040', muted: '#9a8f7f', accent: '#d9cbb5' }}/><p className="mt-5 text-[10px] text-[#9a8f7f]">封存于 {formatTimeCapsuleDate(capsule.createdAt)}</p>
              {author && <button type="button" disabled={!!sharingId} onClick={() => void shareCapsule(capsule, author)}
                className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#a9534d] px-3 text-xs font-black text-white disabled:opacity-50">
                <ChatCircleText size={18} className="shrink-0" /><span className="truncate">{sharingId === capsule.id ? '正在分享…' : `分享给${author.name}，一起聊聊`}</span>
              </button>}
              {roleCapsule && !author && <p className="mt-3 text-xs text-[#7d7569]">原作者已不在角色列表中</p>}
            </div>
              : due ? <div className="mt-5"><p className="text-xs leading-5 text-[#7e685e]">它已经在这里等你了。正文只会在你按下开启后出现。</p><button onClick={() => void openCapsule(capsule)} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#a9534d] text-xs font-black text-white"><EnvelopeSimpleOpen size={18} />开启这枚胶囊</button></div>
              : <div className="mt-5 border-t border-[#dfd2bd] pt-4"><div className="flex items-center justify-between"><span className="flex items-center gap-1.5 text-xs font-bold text-[#6d6356]"><LockKey size={15} />{formatTimeCapsuleDistance(capsule.unlockAt, now)}</span><span className="text-[10px] text-[#988c7b]">{formatTimeCapsuleDate(capsule.unlockAt)}</span></div><div className="mt-3 h-1 overflow-hidden rounded-full bg-[#ddd0bb]"><div className="h-full rounded-full bg-[#a9534d]" style={{ width: `${progress}%` }} /></div></div>}
          </div>
        </article>;
      })}</div>}
    </main>
  );

  const renderWrite = () => (
    <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(var(--safe-bottom)+92px)] pt-3">
      <h2 className="text-2xl font-black tracking-[-0.04em] text-[#272c3a]">埋下一枚</h2><p className="mt-2 text-sm leading-6 text-[#786f63]">封存后不能编辑。到达开启时间前，仓库不会展示正文。</p>
      <label className="mt-7 block"><span className="mb-2 block text-[10px] font-black tracking-[0.18em] text-[#8c5149]">封面题签</span><input value={title} onChange={event => setTitle(event.target.value)} maxLength={80} placeholder="给未来的我" className="h-12 w-full rounded-2xl border border-[#d9cbb5] bg-[#fffdf8] px-4 text-sm outline-none focus:border-[#a9534d]" /></label>
      <label className="mt-5 block"><span className="mb-2 block text-[10px] font-black tracking-[0.18em] text-[#8c5149]">胶囊正文</span><textarea value={content} onChange={event => setContent(event.target.value)} maxLength={12000} placeholder="现在想留下什么？" className="h-56 w-full resize-none rounded-2xl border border-[#d9cbb5] bg-[#fffdf8] p-4 text-sm leading-6 outline-none focus:border-[#a9534d]" /></label>
      <label className="mt-5 block"><span className="mb-2 block text-[10px] font-black tracking-[0.18em] text-[#8c5149]">开启时间 · 一年以内</span><input type="datetime-local" value={unlockValue} min={toLocalDateTimeInput(Date.now() + 60_000)} max={toLocalDateTimeInput(maxTimeCapsuleUnlockAt())} onChange={event => setUnlockValue(event.target.value)} className="h-12 w-full rounded-2xl border border-[#d9cbb5] bg-[#fffdf8] px-4 text-sm outline-none focus:border-[#a9534d]" /></label>
      <button onClick={() => void sealOwn()} className="mt-7 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#273044] py-4 text-sm font-black text-white"><LockKey size={19} />确认封存</button>
    </main>
  );

  const renderInvite = () => (
    <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(var(--safe-bottom)+92px)] pt-3">
      <h2 className="text-2xl font-black tracking-[-0.04em] text-[#272c3a]">请角色留一枚</h2><p className="mt-2 text-sm leading-6 text-[#786f63]">每位角色只读取自己的身份、语境与记忆，按选择顺序逐个写入。正文到期前保持密封。</p>
      {shownInviteBatch ? <section className="mt-7 space-y-3" aria-label="本批邀请进度">
        {shownInviteBatch.items.map(item=><article key={item.id} className="rounded-[20px] border border-[#ddd1bf] bg-[#fffdf8] p-4">
          <div className="flex items-center gap-3"><Avatar char={{name:item.charName,avatar:item.charAvatar||''}} size="h-10 w-10"/><div className="min-w-0 flex-1"><b className="block truncate text-sm text-[#343844]">{item.charName}</b><span className={`mt-1 inline-flex items-center gap-1 text-xs ${item.status==='failed'?'text-[#a14e45]':item.status==='saved'?'text-[#4d765c]':'text-[#887b6c]'}`}>{item.status==='saved'?<Check size={13}/>:item.status==='failed'?<WarningCircle size={13}/>:null}{inviteStatusLabel[item.status]}</span></div>
          {item.status==='failed'&&<button data-manual-relay-action disabled={runnerActive||!!pendingSave} onClick={()=>void runInvitationBatch(shownInviteBatch.id,'single',[item.id])} className="rounded-xl border border-[#cda99f] px-3 py-2 text-xs font-black text-[#8c5149] disabled:opacity-40">单独重试</button>}{pendingSave?.op.itemId===item.id&&<button disabled={runnerActive} onClick={()=>void retryPendingInviteSave()} className="rounded-xl border border-[#cda99f] px-3 py-2 text-xs font-black text-[#8c5149] disabled:opacity-40">重试保存</button>}</div>
          {item.error&&item.status!=='saved'&&<p className="mt-3 break-words text-xs leading-5 text-[#8b6f68]">{item.error}</p>}
        </article>)}
        {retryProgress&&<p className="pt-1 text-center text-xs font-bold text-[#7d675f]">重试 {retryProgress.current}/{retryProgress.total} · {retryProgress.charName}</p>}
        <div className="grid gap-2 pt-2">
          {runnerActive?(pendingSave?<button disabled className="h-12 rounded-2xl bg-[#ece1d4] text-sm font-black text-[#755f56]">正在保存…</button>:<button onClick={cancelInvitation} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#ece1d4] text-sm font-black text-[#755f56]"><Stop size={18}/>停止本轮</button>):pendingSave?<button onClick={()=>void retryPendingInviteSave()} className="h-12 rounded-2xl bg-[#a9534d] text-sm font-black text-white">重试保存生成结果</button>:<>
            {shownFailedPlan&&shownFailedPlan.index<shownFailedPlan.itemIds.length&&<button data-manual-relay-action onClick={()=>void continueFailedRetry()} className="h-12 rounded-2xl bg-[#a9534d] text-sm font-black text-white">继续重试下一位（{shownFailedPlan.index+1}/{shownFailedPlan.itemIds.length}）</button>}
            {!shownFailedPlan&&shownFailedCount>0&&<button data-manual-relay-action onClick={()=>void retryAllFailed(shownInviteBatch)} className="h-12 rounded-2xl border border-[#b76559] bg-[#fff8ef] text-sm font-black text-[#9c4d45]">重试全部失败（{shownFailedCount}）</button>}
            {shownInviteBatch.items.some(item=>item.status==='waiting'||item.status==='interrupted')&&<button data-manual-relay-action onClick={()=>void runInvitationBatch(shownInviteBatch.id)} className="h-12 rounded-2xl bg-[#a9534d] text-sm font-black text-white">{isManualRelayEnabled()?'继续下一位':'继续未完成邀请'}</button>}
            {!shownFailedPlan&&shownFailedCount===0&&!shownInviteBatch.items.some(item=>item.status==='waiting'||item.status==='interrupted')&&<button onClick={()=>void discardInviteBatch(shownInviteBatch.id)} className="h-12 rounded-2xl bg-[#273044] text-sm font-black text-white">新建一批邀请</button>}
            {(shownFailedCount>0||shownInviteBatch.items.some(item=>item.status==='waiting'||item.status==='interrupted'))&&<button onClick={()=>void discardInviteBatch(shownInviteBatch.id)} className="h-12 rounded-2xl border border-[#d6c6b1] bg-[#fffdf8] text-sm font-bold text-[#75665a]">放弃当前进度，新建邀请</button>}
          </>}
        </div>
      </section>:<>
        {eligibleCharacters.length === 0 ? <div className="py-20 text-center text-sm text-[#968b7d]">先去神经链接创建角色，才能发起邀请。</div> : <><div className="mt-6 flex items-center justify-between"><span className="text-xs font-bold text-[#776b5e]">已选 {inviteCharIds.length} 位</span><button onClick={()=>setInviteCharIds(inviteCharIds.length===eligibleCharacters.length?[]:eligibleCharacters.map(char=>char.id))} className="text-xs font-black text-[#8c5149]">{inviteCharIds.length===eligibleCharacters.length?'清空':'全选'}</button></div><div className="mt-3 grid grid-cols-3 gap-3">{eligibleCharacters.map(char => {
          const selected = inviteCharIds.includes(char.id);
          return <button key={char.id} aria-pressed={selected} onClick={() => setInviteCharIds(ids=>selected?ids.filter(id=>id!==char.id):[...ids,char.id])} className={`relative flex flex-col items-center gap-2 rounded-[20px] border py-4 ${selected ? 'border-[#a9534d] bg-[#f6e7dc]' : 'border-[#ddd1bf] bg-[#fffdf8]'}`}><Avatar char={char} />{selected&&<span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#a9534d] text-white"><Check size={12} weight="bold"/></span>}<span className="w-full truncate px-2 text-xs font-black text-[#3c3d43]">{char.name}</span></button>;
        })}</div></>}
        <div className="mt-8 rounded-2xl border border-dashed border-[#cdbb9e] p-4"><p className="text-xs font-black text-[#6d514b]">邀请与封存</p><p className="mt-2 text-xs leading-5 text-[#81776b]">写好的胶囊保存在仓库，开封后可以分享给作者。邀请不会写入长期记忆或调用 MCP。失败会跳过，已成功的角色不会重复生成。</p></div>
        <button data-manual-relay-action disabled={!inviteCharIds.length || runnerActive || !!pendingSave} onClick={() => void startInvitationBatch()} className="mt-6 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#a9534d] py-4 text-sm font-black text-white disabled:opacity-50"><UserCirclePlus size={19} />邀请 {inviteCharIds.length||0} 位角色</button>
      </>}
    </main>
  );

  const renderVisitors = () => (
    <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(var(--safe-bottom)+92px)] pt-3">
      <h2 className="text-2xl font-black tracking-[-0.04em] text-[#272c3a]">来访名单</h2><p className="mt-2 text-sm leading-6 text-[#786f63]">像任务工坊一样按名单轮流来访。第一版仅在 SullyOS 打开且页面可见时运行。</p>
      <section className="mt-7 border-y border-[#d9cbb5] py-5"><div className="flex items-center justify-between"><div><h3 className="text-sm font-black text-[#343844]">自动来访</h3><p className="mt-1 text-xs text-[#8b8174]">同一角色有未开启自动胶囊时不会继续堆积</p></div><button disabled={!settings.visitorCharIds.length} onClick={() => void saveSettings({ enabled: !settings.enabled, lastVisitAt: settings.enabled ? settings.lastVisitAt : Date.now() })} className={`relative h-7 w-12 rounded-full transition-colors disabled:opacity-40 ${settings.enabled ? 'bg-[#a9534d]' : 'bg-[#d7cbbb]'}`}><span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${settings.enabled ? 'translate-x-5' : ''}`} /></button></div>
        <label className="mt-5 block"><span className="mb-2 block text-[10px] font-black tracking-[0.15em] text-[#8c5149]">来访间隔</span><select value={settings.intervalMinutes} onChange={event => void saveSettings({ intervalMinutes: Number(event.target.value) })} className="h-11 w-full rounded-xl border border-[#d9cbb5] bg-[#fffdf8] px-3 text-sm"><option value={15}>15 分钟</option><option value={60}>1 小时</option><option value={360}>6 小时</option><option value={720}>12 小时</option><option value={1440}>24 小时</option><option value={4320}>3 天</option><option value={10080}>7 天</option></select></label></section>
      <div className="mt-6 grid grid-cols-4 gap-3">{characters.map(char => { const selected = settings.visitorCharIds.includes(char.id); return <button key={char.id} onClick={() => void toggleVisitor(char.id)} className={`flex flex-col items-center gap-1.5 rounded-2xl py-3 ${selected ? 'bg-[#f0ded2] text-[#71463f]' : 'bg-[#fffdf8] text-[#8c8174]'}`}><Avatar char={char} size="h-11 w-11" /><span className="w-full truncate px-1 text-[10px] font-bold">{char.name}</span></button>; })}</div>
      {settings.visitorCharIds.length > 0 && <div className="mt-7 divide-y divide-[#e2d7c7] border-t border-[#d9cbb5]">{settings.visitorCharIds.map((charId, index) => { const char = characters.find(item => item.id === charId); if (!char) return null; return <div key={charId} className="flex items-center gap-3 py-3"><span className="w-5 text-center text-xs font-black text-[#a69076]">{index + 1}</span><Avatar char={char} size="h-9 w-9" /><b className="min-w-0 flex-1 truncate text-xs text-[#3c3d43]">{char.name}</b><button disabled={index === 0} onClick={() => void moveVisitor(index, -1)} className="p-2 text-[#8c5149] disabled:opacity-20"><ArrowUp size={15} /></button><button disabled={index === settings.visitorCharIds.length - 1} onClick={() => void moveVisitor(index, 1)} className="p-2 text-[#8c5149] disabled:opacity-20"><ArrowDown size={15} /></button></div>; })}</div>}
    </main>
  );

  const nav = [
    ['archive', '仓库', HourglassMedium], ['write', '我来写', Plus], ['invite', '邀请', UserCirclePlus], ['visitors', '来访', UsersThree],
  ] as const;

  return <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#f8f3e9] text-slate-900">
    <header className="shrink-0 border-b border-[#dfd3c1] bg-[#fbf7ef]" style={{ paddingTop: 'var(--safe-top)' }}><div className="flex h-16 items-center justify-between px-4"><button onClick={goBack} className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-[#333846]" aria-label="返回"><CaretLeft size={27} /></button><h1 className="font-black tracking-[-0.02em] text-[#272c3a]">时间胶囊</h1><ClockCountdown size={23} className="mr-2 text-[#8c5149]" /></div></header>
    {tab === 'archive' ? renderArchive() : tab === 'write' ? renderWrite() : tab === 'invite' ? renderInvite() : renderVisitors()}
    <nav className="absolute inset-x-0 bottom-0 grid grid-cols-4 border-t border-[#dfd3c1] bg-[#fffaf1]/95 px-2 pb-[var(--safe-bottom)]"><div className="contents">{nav.map(([id, label, Icon]) => <button key={id} onClick={() => {if (id !== tab) { shareRequest.current?.abort(); cancelInvitation(); } setTab(id);}} className={`flex h-16 flex-col items-center justify-center gap-1 text-[10px] font-black ${tab === id ? 'text-[#a14f48]' : 'text-[#9a8e7f]'}`}><Icon size={21} weight={tab === id ? 'fill' : 'regular'} />{label}</button>)}</div></nav>
  </div>;
};

export default TimeCapsuleApp;
