import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CaretDown, CaretLeft, ChatCircle, DotsThree, PaperPlaneRight, Users, X } from '@phosphor-icons/react';
import { useOS } from '../../context/OSContext';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import { AppID } from '../../types';
import { SESSION_SPACE_ID } from '../../utils/userSpaces';
import { canSeeRoom, canUseItem, isPersonalSpaceDoorLocked, isPersonalSpaceDoorRequest, SELF, type Space, type SpaceEvent, type SpaceItem } from '../../utils/personalSpace/model';
import { hasPersonalSpaceInvitation, knockAtPersonalSpace, PersonalSpaceDialogueError,
    setPersonalSpacePlayerRoom, setPersonalSpacePresence, talkInPersonalSpace } from '../../utils/personalSpace/lifePresence';
import { canBeInRoom, personalSpaceNarration, visibleLifeEvent } from '../../utils/personalSpace/lifePerception';
import { occupants, readLifeSituation } from '../../utils/personalSpace/lifeWhereabouts';
import { PERSONAL_SPACE_CHANGED } from '../../utils/personalSpaceStore';
import { changeSpace, localEvent } from '../../utils/personalSpace/store';
import ItemPanel from './ItemPanel';
import LifeSettings from './LifeSettings';
import PresencePanel, { type PresenceChoice, type PresenceView } from './PresencePanel';
import Scene from './Scene';

type Overlay = 'menu'|'rooms'|'life'|'presence'|'history'|'compose'|'voice';
type Props = {space:Space;roomId?:string;onEdit:()=>void;onClose:()=>void;onBox:(id:string)=>void};
type DialogueKind = 'knock'|'talk'|'door_talk';
type Draft = {key:string;text:string};
const drafts = new Map<string,Draft>();
const presenceKey = (roomId:string,charId:string) => JSON.stringify([roomId,charId]);
const doorLockedMessage = '门锁着，推不开。';

function VoicePreview({ children, trigger, onRead }: { children: ReactNode; trigger: RefObject<HTMLButtonElement>; onRead: () => void }) {
    const frame = useRef<HTMLDivElement>(null);
    const content = useRef<HTMLDivElement>(null);
    const [overflow,setOverflow] = useState(false);
    useLayoutEffect(()=>{
        const area=frame.current;
        const body=content.current;
        if(!area || !body) return;
        const measure=()=>setOverflow(body.offsetHeight>area.clientHeight);
        measure();
        if(typeof ResizeObserver==='undefined') {
            window.addEventListener('resize',measure);
            return ()=>window.removeEventListener('resize',measure);
        }
        const observer=new ResizeObserver(measure);
        observer.observe(area);observer.observe(body);
        return ()=>observer.disconnect();
    },[children]);
    return <div ref={frame} className="psh-voice" data-overflow={overflow || undefined} aria-live="polite">
        <div ref={content} className="psh-voice-content">{children}</div>
        <button ref={trigger} type="button" className="psh-voice-read" aria-haspopup="dialog" onClick={onRead}>阅读全文</button>
    </div>;
}

export default function Visit({space,roomId,onClose,onEdit,onBox}:Props) {
    const {characters,apiConfig,userProfile,activeApp,addToast} = useOS();
    const active = activeApp===AppID.PERSONAL_SPACE;
    const available = space.rooms.filter(r=>canSeeRoom(space,r,SELF));
    const [targetRoom,setTargetRoom] = useState(roomId);
    const base = available.find(r=>r.id===targetRoom) ?? available[0] ?? space.rooms[0];
    const room = useMemo(()=>({...base,items:base.items.map(item=>{
        const pos=space.positions?.[item.id];
        const safe = canUseItem({ownerId:space.ownerId},item,SELF) ? item :
            {...item, image:undefined, font:undefined, html:undefined, css:undefined, pages:undefined, description:undefined, name:'私人物件'};
        // A book moved to a different surface no longer uses the route through the original desk.
        return pos ? {...safe,...pos,camera:safe.camera && {...safe.camera,via:undefined}} : safe;
    })}),[base,space.positions,space.ownerId]);
    const [focus,setFocus] = useState('door');
    const [settled,setSettled] = useState('door');
    const [sceneMoving,setSceneMoving] = useState(false);
    const [overlay,setOverlay] = useState<Overlay>();
    const [presence,setPresence] = useState<PresenceView>();
    const [presenceReadFailed,setPresenceReadFailed] = useState(false);
    const [presenceSaving,setPresenceSaving] = useState<string[]>([]);
    const [presenceErrors,setPresenceErrors] = useState<Record<string,string>>({});
    const [feedback,setFeedback] = useState('');
    const [rejectedLockRevision,setRejectedLockRevision] = useState<number>();
    const [page,setPage] = useState(0);
    const [pending,setPending] = useState(false);
    const [xs,setXs] = useState<Record<string,number>>({});
    const [since,setSince] = useState(Date.now);
    const job = useRef<AbortController>();
    const entry = useRef<AbortController>();
    const presenceJobs = useRef(new Map<string,AbortController>());
    const refreshPresence = useRef<(reuseLatest?:boolean) => Promise<void>>();
    const presenceButton = useRef<HTMLButtonElement>(null);
    const visit = useRef<HTMLElement>(null);
    const status = useRef<HTMLDivElement>(null);
    const readButton = useRef<HTMLButtonElement>(null);
    const reader = useRef<HTMLElement>(null);
    const afterExit = useRef<'close'|{roomId:string}>();
    const backTarget = useRef<string>();
    const exitObstructed = useRef(false);
    const accessLocked = !hasPersonalSpaceInvitation(space,SELF) || !canSeeRoom(space,room,SELF);
    const inside = !accessLocked && settled!=='door';
    const doorLocked = isPersonalSpaceDoorLocked(space) || rejectedLockRevision===space.revision;
    const locked = accessLocked || !inside && doorLocked;
    const showRooms = available.length>1 && !locked;
    const draftKey = JSON.stringify([SESSION_SPACE_ID,space.id,room.id,inside ? 'room' : 'door']);
    const [draftState,setDraft] = useState(()=>drafts.get(draftKey));
    const savedDraft = draftState?.key===draftKey ? draftState : drafts.get(draftKey);
    const draft = savedDraft?.text ?? '';
    const canManagePresence = active && inside && focus!=='door';
    const idle = focus===settled && !sceneMoving;
    const item = inside && idle ? room.items.find(i=>i.id===focus && canUseItem(space,i,SELF)) : undefined;
    const present = (presence?.people ?? []).filter(p=>p.roomId===room.id && canSeeRoom(space,room,p.character.id) &&
        (p.character.id===space.ownerId || space.access[p.character.id]!=='deny'));
    const activity = present.flatMap(p=>{
        if (!p.itemId || p.source!=='present') return [];
        const target=room.items.find(i=>i.id===p.itemId && canUseItem(space,i,SELF));
        if (!target) return [];
        return [p.character.name+'在'+target.name+'旁。'];
    }).join('');
    const atDoor = !inside && idle;
    const canSpeakAtDoor = space.access[SELF]!=='deny' || space.ownerId===SELF;
    const hasStatus = canManagePresence || pending || Boolean(feedback);
    const here = (id:string) => present.find(p=>p.character.id===id);
    const say = (event:SpaceEvent)=> !event.anonymous && event.actorId!==SELF ? characters.find(c=>c.id===event.actorId)?.name : undefined;
    const doorMessages = useMemo(()=>new Map(space.events.filter(e=>e.actorId===SELF && isPersonalSpaceDoorRequest(e))
        .map(e=>[e.id,e.roomId])),[space.events]);
    const audible = space.events.filter(event=>event.at>=since && event.knownBy.includes(SELF) && event.actorId!==SELF &&
        (inside ? event.roomId===room.id && !doorMessages.has(event.parentId ?? '') : doorMessages.get(event.parentId ?? '')===room.id));
    const latestDeparture = useMemo(()=>{
        const timestamps=new Map<string,number>();
        for(const event of space.events) if(event.kind==='leave' && event.roomId===room.id && event.knownBy.includes(SELF)) {
            timestamps.set(event.actorId,Math.max(event.at,timestamps.get(event.actorId) ?? 0));
        }
        return timestamps;
    },[space.events,room.id]);
    const speech = audible.filter(event=>event.kind==='say' && (!inside || here(event.actorId) &&
        event.at>Math.max(latestDeparture.get(event.actorId) ?? 0,presence?.leftAt.get(presenceKey(room.id,event.actorId)) ?? 0))).at(-1);
    const narrative = audible.filter(event=>['narrate','activity','enter','leave','move','light'].includes(event.kind)
        && (!inside || (event.kind!=='enter' || here(event.actorId) && event.at>=(latestDeparture.get(event.actorId) ?? 0)) &&
            (event.kind!=='leave' || !here(event.actorId)))
        && (!event.itemId || room.items.some(i=>i.id===event.itemId && canUseItem(space,i,SELF)))).at(-1);
    const observation = narrative ? narrative.kind==='narrate' ? personalSpaceNarration(narrative.text)
        : (inside ? say(narrative) ?? '' : '')+narrative.text
        : inside && settled==='room' ? activity : '';
    const doorSound = audible.filter(event=>(event.kind==='lock' || event.kind==='unlock') && event.at>=(narrative?.at ?? since)).at(-1);
    const caption = [observation,doorSound?.text].filter(Boolean).join('\n');
    const x = speech && inside ? xs[here(speech.actorId)?.itemId ?? ''] ?? .5 : .5;
    const itemId = item?.id;
    useLayoutEffect(()=>{
        const scene=visit.current;
        const tray=itemId && scene?.querySelector<HTMLElement>('.ps-object-tray');
        if(!scene || !tray) return;
        const measure=()=>scene.style.setProperty('--psh-voice-bottom',`${scene.clientHeight-tray.offsetTop+8}px`);
        measure();
        if(typeof ResizeObserver==='undefined') {
            window.addEventListener('resize',measure);
            return ()=>{window.removeEventListener('resize',measure);scene.style.removeProperty('--psh-voice-bottom');};
        }
        const observer=new ResizeObserver(measure);
        observer.observe(scene);observer.observe(tray);
        return ()=>{observer.disconnect();scene.style.removeProperty('--psh-voice-bottom');};
    },[itemId]);
    useLayoutEffect(()=>{
        if(reader.current) reader.current.scrollTop=0;
    },[overlay,speech?.id,narrative?.id,doorSound?.id]);
    useLayoutEffect(()=>{
        const scene=visit.current;
        const stack=status.current;
        if(!scene || !stack) return;
        const measure=()=>scene.style.setProperty('--psh-voice-top',`${stack.offsetTop+stack.offsetHeight+8}px`);
        measure();
        if(typeof ResizeObserver==='undefined') {
            window.addEventListener('resize',measure);
            return ()=>{window.removeEventListener('resize',measure);scene.style.removeProperty('--psh-voice-top');};
        }
        const observer=new ResizeObserver(measure);
        observer.observe(scene);observer.observe(stack);
        return ()=>{observer.disconnect();scene.style.removeProperty('--psh-voice-top');};
    },[hasStatus,pending,feedback,itemId]);
    const backItem = () => {
        const parent=item && room.items.find(i=>i.id!==item.id && i.id===item.parentId && canUseItem(space,i,SELF));
        select(parent?.id ?? 'room',!!parent);
    };
    useEffect(()=>{
        if(!feedback) return;
        const timer=window.setTimeout(()=>setFeedback(''),4800);
        return ()=>window.clearTimeout(timer);
    },[feedback]);
    useEffect(()=>{
        if(!active) return;
        let seq=0;
        let expiry:number|undefined;
        let latest:Promise<void>|undefined;
        const load = async ()=>{
            const token=++seq;
            try {
                const situation=await readLifeSituation();
                if(token!==seq) return;
                const stored=situation.spaces.find(candidate=>candidate.id===space.id)?.presence ?? {};
                const records=Object.entries(stored).filter(([, record])=>record.until>situation.now);
                const manual=Object.fromEntries(records.filter(([, record])=>record.manual));
                const people=occupants(situation,space.id);
                setPresence(previous=>{
                    const leftAt=new Map(previous?.leftAt);
                    const locations=new Map(people.map(person=>[person.character.id,person.roomId]));
                    for(const person of previous?.people ?? []) if(locations.get(person.character.id)!==person.roomId) {
                        leftAt.set(presenceKey(person.roomId,person.character.id),situation.now);
                    }
                    return {people,manual,situation,leftAt};
                });
                setPresenceReadFailed(false);
                window.clearTimeout(expiry);
                const next=Math.min(...records.map(([, record])=>record.until));
                if(Number.isFinite(next)) expiry=window.setTimeout(sync,Math.max(25,next-Date.now()+5));
            } catch {
                if(token!==seq) return;
                setPresence(undefined);setPresenceReadFailed(true);
            }
        };
        const sync = ()=>{latest=load();return latest;};
        refreshPresence.current=reuseLatest=>reuseLatest && latest ? latest : sync();
        void sync();
        const timer=window.setInterval(sync,30000);
        window.addEventListener(PERSONAL_SPACE_CHANGED,sync);
        window.addEventListener('focus',sync);
        return ()=>{
            seq++;refreshPresence.current=undefined;window.clearTimeout(expiry);window.clearInterval(timer);
            window.removeEventListener(PERSONAL_SPACE_CHANGED,sync);window.removeEventListener('focus',sync);
        };
    },[active,space.id]);
    useEffect(()=>{
        setPresenceSaving([]);setPresenceErrors({});
        const jobs=presenceJobs.current;
        return ()=>{for(const controller of jobs.values())controller.abort();jobs.clear();};
    },[canManagePresence,room.id,space.id]);
    useEffect(()=>{
        const update=()=>active && inside && !document.hidden ? setPersonalSpacePlayerRoom(space.id,room.id) : setPersonalSpacePlayerRoom();
        update();
        document.addEventListener('visibilitychange',update);
        return ()=>{document.removeEventListener('visibilitychange',update);setPersonalSpacePlayerRoom();};
    },[active,space.id,room.id,inside]);
    useEffect(()=>{
        setPending(false);
        return ()=>{job.current?.abort();job.current=undefined;};
    },[active,draftKey]);
    useEffect(()=>()=>{entry.current?.abort();entry.current=undefined;},[active,space.id,room.id]);
    useEffect(()=>{
        if(locked && (focus!=='door'||settled!=='door')) {
            entry.current?.abort();
            setFocus('door');setSettled('door');setOverlay(undefined);
            setFeedback(doorLocked && !inside ? doorLockedMessage : '目前没有进入权限。');
        } else if(!locked && focus!=='door' && focus!=='room' && !room.items.some(i=>i.id===focus && canUseItem(space,i,SELF))) {
            setFocus('room');
        }
    },[locked,doorLocked,inside,focus,settled,room,space]);

    function select(id:string, fromObjectClose=false) {
        if(id!=='door' && locked) {
            if (doorLocked && !inside) {
                setFeedback(doorLockedMessage);
            } else setFeedback(space.access[SELF]==='invite' ? '需要主人邀请，可以先敲门。' : '现在无法进入这间房。');
            return;
        }
        if(!inside && id!=='door' && id!=='room') return;
        if(id!=='door' && id!=='room' && !room.items.some(i=>i.id===id && canUseItem(space,i,SELF))) return;
        if(id===focus) return;
        backTarget.current=fromObjectClose ? id : undefined;
        setOverlay(undefined);
        setFeedback('');
        if(id!=='door') {afterExit.current=undefined;exitObstructed.current=false;}
        else entry.current?.abort();
        setFocus(id);
    }
    function mark(kind:'enter'|'leave',signal?:AbortSignal) {
        const audience=new Set(present.map(p=>p.character.id));
        return changeSpace(space.id,(current,chars)=>{
            const updated=current.rooms.find(r=>r.id===room.id);
            if(kind==='enter' && isPersonalSpaceDoorLocked(current)) throw new Error(doorLockedMessage);
            if(!updated || current.archived || !hasPersonalSpaceInvitation(current,SELF) || !canSeeRoom(current,updated,SELF))
                throw new Error('空间权限已经变化');
            const recipients=chars.filter(c=>audience.has(c.id) && canBeInRoom(current,updated,c.id)).map(c=>c.id);
            const event=localEvent({kind,roomId:room.id,text:(kind==='enter'?'走进了':'离开了')+updated.name+'。'},recipients);
            return {...current,events:[...current.events,event]};
        },signal);
    }
    function arrived(id:string) {
        if(locked && id!=='door') return;
        backTarget.current=undefined;
        exitObstructed.current=false;
        if(settled==='door' && id!=='door') {
            if(entry.current && !entry.current.signal.aborted) return;
            const controller=new AbortController();
            entry.current=controller;
            void mark('enter',controller.signal).then(()=>{
                if(controller.signal.aborted) return;
                setSince(Date.now());setSettled(id);setPage(0);
            }).catch(error=>{
                if(controller.signal.aborted) return;
                const jammed=error instanceof Error && error.message===doorLockedMessage;
                if(jammed)setRejectedLockRevision(space.revision);
                setFocus('door');
                setFeedback(jammed ? doorLockedMessage : '这次来访没有保存。');
            }).finally(()=>{if(entry.current===controller)entry.current=undefined;});
            return;
        }
        if(settled!=='door' && id==='door') {
            void mark('leave').catch(()=>addToast('已离开，但这次离开记录未保存。','error'));
            setSince(Date.now());
        }
        setSettled(id);
        setPage(0);
        if(id!=='door') return;
        const next=afterExit.current;
        afterExit.current=undefined;
        if(next==='close') onClose();
        else if(next) setTargetRoom(next.roomId);
    }
    function leave(next:'close'|{roomId:string}) {
        setOverlay(undefined);
        job.current?.abort();
        entry.current?.abort();
        setPending(false);
        if(!inside) {
            if(next==='close') onClose();
            else if(!locked) {setTargetRoom(next.roomId);setFocus('door');setSince(Date.now());}
        } else if(next==='close' && exitObstructed.current) {
            void mark('leave').catch(()=>addToast('已离开，但这次离开记录未保存。','error'));
            onClose();
        } else {afterExit.current=next;select('door');}
    }
    function closeOverlay() {
        setOverlay(undefined);
        if(overlay==='presence') presenceButton.current?.focus({preventScroll:true});
        if(overlay==='voice') readButton.current?.focus({preventScroll:true});
    }
    function back() {
        if(overlay) closeOverlay();
        else if(!idle) {afterExit.current=undefined;backTarget.current=undefined;entry.current?.abort();setFocus(settled);}
        else if(item) backItem();
        else leave('close');
        return true;
    }
    useLocalBackHandler(back,overlay ? 42 : 20,active);
    const changeDraft = (text:string)=>{
        const next=text ? {key:draftKey,text} : undefined;
        if(next) drafts.set(draftKey,next); else drafts.delete(draftKey);
        setDraft(next);
    };
    const canSpeak = idle && (inside || atDoor && canSpeakAtDoor);
    const openDialogue = () => {
        if(canSpeak && !job.current) setOverlay('compose');
    };
    const dialogue = async (task:DialogueKind)=>{
        const knock=task==='knock';
        const outside=task!=='talk';
        if(job.current || !canSpeak || outside!==atDoor || (!knock && !draft.trim())) return;
        const controller=new AbortController();
        job.current=controller;
        setPending(true); setFeedback(''); setOverlay(undefined);setSince(Date.now());
        const request={spaceId:space.id,roomId:room.id,user:userProfile,api:apiConfig,signal:controller.signal};
        const clearSentDraft=()=>{
            if(knock || !savedDraft || drafts.get(draftKey)!==savedDraft) return;
            drafts.delete(draftKey);
            setDraft(current=>current===savedDraft ? undefined : current);
        };
        try {
            const result=knock ? await knockAtPersonalSpace(request) : await talkInPersonalSpace({...request,text:draft,atDoor:outside});
            clearSentDraft();
            if(controller.signal.aborted) return;
            if(!result.some(e=>e.actorId!==SELF)) setFeedback(outside ? '门内没有回应。' : '房间里静了一会儿。');
            else if(result.some(e=>e.grantEntry)) setFeedback('主人请你进去。');
        } catch(error) {
            if(error instanceof PersonalSpaceDialogueError) clearSentDraft();
            if(controller.signal.aborted || error instanceof PersonalSpaceDialogueError && error.cancelled) return;
            setFeedback(error instanceof Error ? error.message : '暂时没有收到回复。');
        } finally {
            if(job.current===controller) {job.current=undefined;setPending(false);}
        }
    };
    const updatePresence = async (charId:string,state:PresenceChoice,destination:string)=>{
        const jobs=presenceJobs.current;
        if(!canManagePresence || jobs.has(charId) || !available.some(candidate=>candidate.id===destination)) return;
        const controller=new AbortController();
        jobs.set(charId,controller);
        setPresenceSaving([...jobs.keys()]);
        setPresenceErrors(errors=>({...errors,[charId]:''}));
        try {
            await setPersonalSpacePresence(space.id,destination,charId,state,controller.signal);
            if(controller.signal.aborted) return;
            // The successful write already started a refresh through PERSONAL_SPACE_CHANGED.
            await refreshPresence.current?.(true);
        } catch(error) {
            if(controller.signal.aborted) return;
            setPresenceErrors(errors=>({...errors,[charId]:error instanceof Error ? error.message : '未能保存在场状态'}));
        } finally {
            if(jobs.get(charId)===controller) {jobs.delete(charId);setPresenceSaving([...jobs.keys()]);}
        }
    };
    const talkButton = inside && <button type="button" className="psh-talk" onClick={openDialogue} disabled={pending || !canSpeak}><ChatCircle size={19}/>说话</button>;
    const doorActions = atDoor && canSpeakAtDoor && <>
        <button type="button" className="psh-door-say" onClick={openDialogue} disabled={pending}><ChatCircle size={18}/>说话</button>
        <button type="button" onClick={()=>void dialogue('knock')} disabled={pending}>敲门</button>
    </>;
    const voice = (speech || caption) && <>
        {speech && <button type="button" className="psh-speech" style={{alignSelf:x<.4?'flex-start':x>.6?'flex-end':'center'}}
            onClick={openDialogue} disabled={pending || !canSpeak}>
            <b>{inside ? say(speech) || '有人' : '门内'}</b>{speech.text}
        </button>}
        {caption && <p className="psh-narration">{caption}</p>}
    </>;
    return <section ref={visit} className="psh-visit" data-near={!!item} data-dialogue-pending={pending || undefined} aria-label={space.name}>
        <Scene key={room.id} room={room} theme={space.theme} door={space.door} focus={focus} locked={locked} doorActions={doorActions}
            onProjection={setXs} onArrive={arrived} onSelect={select} onMotion={setSceneMoving} lights={space.lights}
            canSelect={(i:SpaceItem)=>canUseItem(space,i,SELF)}
            readingPage={page} readingNote={!!item && space.events.some(e=>e.roomId===room.id && e.itemId===item.id &&
                e.page===page && e.knownBy.includes(SELF) && (e.kind==='note'||e.kind==='reply'))}
            onBlocked={(message,arrivedAt)=>{
                const at=inside ? arrivedAt ?? settled : settled;
                const returnToRoom=backTarget.current===focus && at!=='room';
                const blockedExit=inside && focus==='door' && afterExit.current==='close';
                backTarget.current=undefined;
                afterExit.current=undefined;
                exitObstructed.current=blockedExit;
                setFeedback(blockedExit ? message+' 再点「离开」可关闭拜访。' : message);
                setSettled(at);
                if(at!==settled) setPage(0);
                setFocus(returnToRoom ? 'room' : at);
            }}/>
        <header className="psh-top psh-visit-top">
            <button aria-label="返回" onClick={back}><CaretLeft size={21}/></button>
            <button className="psh-title" onClick={()=>setOverlay(showRooms ? 'rooms':'menu')}>
                <span>{inside ? room.name : space.name}</span>{showRooms && <CaretDown/>}
            </button>
            <button aria-label="空间菜单" onClick={()=>setOverlay('menu')}><DotsThree size={26} weight="bold"/></button>
        </header>
        {hasStatus && <div ref={status} className="psh-status-stack">
            {canManagePresence && <button ref={presenceButton} type="button" className="psh-here" aria-haspopup="dialog"
                aria-expanded={overlay==='presence'} onClick={()=>setOverlay('presence')}>
                <Users size={16} aria-hidden="true"/><strong>在场角色</strong>
                {presence && <span title={present.map(p=>p.character.name).join('、')}>
                    {present.length ? present.map(p=>p.character.name).join('、') : '当前房间无人'}</span>}
            </button>}
            {(pending||feedback) && <div className="psh-alert">
                <span role="status">{pending ? '等待回应…' : feedback}</span>
                {pending && <button type="button" onClick={()=>job.current?.abort()}>取消</button>}
            </div>}
        </div>}
        {idle && voice && <VoicePreview trigger={readButton} onRead={()=>setOverlay('voice')}>{voice}</VoicePreview>}
        {talkButton}
        {item && <ItemPanel key={item.id} room={room} item={item} space={space} page={page} onPage={setPage}
            onClose={backItem} onBox={onBox} onFocus={select}/>}
        {overlay && (overlay!=='presence' || canManagePresence) && <div className="psh-shade" onClick={e=>{if(e.currentTarget===e.target)closeOverlay();}}>
            {overlay==='presence' ? <PresencePanel space={space} room={room} view={presence} readFailed={presenceReadFailed}
                saving={presenceSaving} errors={presenceErrors} onClose={closeOverlay} onChange={(charId,state,destination)=>void updatePresence(charId,state,destination)}
                onRetry={()=>{setPresenceReadFailed(false);void refreshPresence.current?.();}}/> :
            overlay==='life' ? <LifeSettings space={space} roomId={room.id} outside={!inside} onClose={()=>setOverlay(undefined)}/> :
            overlay==='voice' ? <section ref={reader} className="psh-sheet psh-voice-sheet" role="dialog" aria-modal="true" aria-label="现场全文"
                onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();closeOverlay();}}}>
                <header><h2>现场全文</h2><button type="button" autoFocus aria-label="关闭全文" onClick={closeOverlay}><X size={20}/></button></header>
                <div className="psh-voice-content">{voice}</div>
            </section> :
            <section className="psh-sheet" role="dialog" aria-label="拜访">
                <header><h2>{{rooms:'房间',history:'来往记录',compose:inside ? '说话' : '在门外说话',menu:space.name}[overlay]}</h2>
                    <button aria-label="关闭" onClick={back}><X size={20}/></button></header>
                {overlay==='menu' ? <div className="psh-options">
                    {canManagePresence && <button onClick={()=>setOverlay('presence')}><Users size={18}/>在场角色</button>}
                    <button onClick={onEdit}>布置</button><button onClick={()=>setOverlay('life')}>来往与自由活动</button>
                    <button onClick={()=>setOverlay('history')}>来往记录</button>
                    {showRooms && <button onClick={()=>setOverlay('rooms')}>前往其他房间</button>}
                    <button onClick={()=>leave('close')}>离开</button></div>
                : overlay==='rooms' ? showRooms ? available.map(r=><button key={r.id} className="psh-row" onClick={()=>{
                    if(r.id===room.id) setOverlay(undefined);else leave({roomId:r.id});
                }}>{r.name}{r.id===room.id && ' · 当前'}</button>) : <p>{doorLocked ? doorLockedMessage : '现在无法进入这间房。'}</p>
                : overlay==='compose' ? <form className="psh-compose" onSubmit={e=>{e.preventDefault();void dialogue(inside ? 'talk' : 'door_talk');}}>
                    <textarea aria-label={inside ? '对房间里的人说' : '在门外说话'} autoFocus
                        placeholder={inside ? '对房间里的人说…' : '在门外说些什么…'} value={draft}
                        maxLength={1000} rows={3} onChange={e=>changeDraft(e.target.value)}/>
                    <button disabled={pending || !canSpeak || !draft.trim()}><PaperPlaneRight size={18}/>说出来</button></form>
                : <div className="psh-history">
                    {space.events.slice().reverse().map(event=>{
                        const threshold=['say','narrate','lock','unlock'].includes(event.kind) && doorMessages.get(event.parentId ?? '');
                        const entry=visibleLifeEvent(space,threshold ? {...event,roomId:threshold} : event,SELF,characters);
                        if(!entry) return null;
                        const from=threshold ? '门内' : event.kind==='doorSay' && event.actorId===SELF ? '你在门外' : entry.from;
                        const place=threshold || event.kind==='doorSay' ? '门前' : entry.item || entry.room || '门前';
                        return <article key={event.id}><small>{entry.time} · {place}</small>
                            <p><b>{from}</b>{event.kind==='narrate' ? personalSpaceNarration(event.text) : event.text}</p></article>;
                    })}
                </div>}
            </section>}
        </div>}
    </section>;
}
