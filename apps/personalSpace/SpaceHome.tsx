import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CaretLeft, Envelope, House, List, PencilSimple, Plus, Sparkle, UploadSimple, X } from '@phosphor-icons/react';
import { AppID, type CharacterProfile } from '../../types';
import { useOS } from '../../context/OSContext';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import TokenImg from '../../components/os/TokenImg';
import { listBoxOwners, PERSONAL_SPACE_CHANGED } from '../../utils/personalSpaceStore';
import { canEnter, canSeeRoom, SELF, type CreatorProps, type Space } from '../../utils/personalSpace/model';
import { isPersonalSpaceCharacter, personalSpaceCharacterLabels } from '../../utils/personalSpace/participants';
import { hasPendingSpacePackage, sampleDesign } from '../../utils/personalSpace/design';
import { takePersonalSpaceDoorLaunch, type PersonalSpaceDoorLaunch } from '../../utils/personalSpace/lifeLaunch';
import { changeSpace, listSpaces, mutateSpaces, saveDesign } from '../../utils/personalSpace/store';
import { personalSpaceChatShared, setPersonalSpaceChatShared } from '../../utils/personalSpace/chatAccess';
import Corridor, { DoorCard } from './Corridor';
import './home.css';

const Creator = lazy(() => import('./Creator'));
const Visit = lazy(() => import('./Visit'));
type Sheet = 'add' | 'list' | 'boxes';
type Editor = Pick<CreatorProps, 'initial' | 'ownerId' | 'start'>;
const sortDoors = (a:Space,b:Space) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.createdAt - b.createdAt || a.id.localeCompare(b.id);
const sample:Space = {...sampleDesign('home',SELF), name:'看看样板间', kind:'space', id:'sample',revision:0,
    createdAt:0,updatedAt:0,events:[],lights:{},presence:{}};

export default function SpaceHome({ Box }:{Box:React.ComponentType<{char:CharacterProfile;onClose:()=>void}>}) {
    const { characters: installedCharacters, characterGroups, userProfile, closeApp, activeApp } = useOS();
    const characters = useMemo(() => installedCharacters.filter(isPersonalSpaceCharacter), [installedCharacters]);
    const active = activeApp === AppID.PERSONAL_SPACE;
    const [byRole,setByRole] = useState(false);
    const [person,setPerson] = useState(SELF);
    const [zone,setZone] = useState('');
    const [query,setQuery] = useState('');
    const [spaces,setSpaces] = useState<Space[]>();
    const [sheet,setSheet] = useState<Sheet>();
    const [editor,setEditor] = useState<Editor>();
    const [door,setDoor] = useState<PersonalSpaceDoorLaunch>();
    const [boxes,setBoxes] = useState<string[]>([]);
    const [boxId,setBoxId] = useState('');
    const [error,setError] = useState('');
    const [location,setLocation] = useState<{charId:string;spaceId:string;roomId:string;source:string}>();
    const [loaded,setLoaded] = useState('');
    const [retry,setRetry] = useState(0);
    const [shareChange,setShareChange] = useState(0);
    const cache = useRef<Space>();
    const labels = useMemo(()=>personalSpaceCharacterLabels(characters,characterGroups),[characters,characterGroups]);
    const selected = byRole && labels.has(person) ? person : SELF;
    const chatShared = useMemo(() => selected !== SELF && personalSpaceChatShared(selected), [selected, shareChange]);
    const owners = characters.filter(char=>boxes.includes(char.id));
    const box = characters.find(char=>char.id===boxId);
    const openBox = (id:string) => {
        if (!characters.some(char=>char.id===id)) { setError('提问箱绑定的角色已不存在或不可用。'); return; }
        setBoxId(id);
    };
    useEffect(()=>{
        if (boxId && !box) { setBoxId(''); setError('提问箱绑定的角色已不存在或不可用。'); }
    },[boxId,box]);
    const all = useMemo(()=>spaces?.filter(space=>!space.archived).sort(sortDoors) ?? [],[spaces]);
    const archived = spaces?.filter(space=>space.archived) ?? [];
    const zones = Array.from(new Set(all.map(space=>space.zone).filter((name):name is string=>!!name)));
    const currentZone = zones.includes(zone) ? zone : '';
    const current = door && all.find(space=>space.id===door.spaceId);
    const mine = all.filter(space=>space.ownerId===selected && !space.shared);
    const knownLocation = location?.charId===selected ? location : undefined;
    const visiblyHere = (space:Space) => knownLocation?.spaceId===space.id && space.rooms.some(room=>
        room.id===knownLocation.roomId && canSeeRoom(space,room,SELF) && canSeeRoom(space,room,selected));
    const places = all.filter(space=>!mine.includes(space) && (visiblyHere(space) ||
        (canEnter(space,selected) || space.access[selected]==='invite') && space.rooms.some(room=>canSeeRoom(space,room,selected))));
    const hasVisibleSpaces = byRole ? mine.length > 0 || places.length > 0 : all.length > 0;
    const showAdd = spaces !== undefined && hasVisibleSpaces;
    const visibleSheet = sheet === 'add' && !showAdd ? undefined : sheet;
    const start = (mode:Editor['start'],initial?:Space) => {
        setSheet(undefined);
        setEditor({ownerId:initial?.ownerId ?? selected, start:mode, initial});
    };
    const visit = (space:Space) => { setSheet(undefined); setDoor({spaceId:space.id}); };
    const openSheet = (next:Sheet) => { setQuery(''); setSheet(next); };
    useEffect(()=>{
        if (sheet === 'add' && !showAdd) setSheet(undefined);
    },[sheet,showAdd]);
    useEffect(()=>{
        if (!active) return;
        const launch = takePersonalSpaceDoorLaunch();
        if (launch) setDoor(launch);
        else if (hasPendingSpacePackage()) setEditor({ownerId:SELF,start:'import'});
    },[active]);
    useEffect(()=>{
        if (!active) return;
        let sequence = 0;
        const refresh = async (event?:Event) => {
            const serial = ++sequence;
            try {
                const id = door?.spaceId;
                const [rows, ids] = await Promise.all([listSpaces(!!id,id,event?.type==='focus'?undefined:cache.current),listBoxOwners()]);
                if(serial!==sequence) return;
                let target = id ? rows.find(row=>row.id===id && !row.archived) : undefined;
                if (target && door?.roomId) {
                    const requested = target.rooms.find(room=>room.id===door.roomId);
                    if (!requested || !canSeeRoom(target,requested,SELF) || (!canEnter(target,SELF) && target.access[SELF]!=='invite')) target=undefined;
                }
                cache.current=target;
                setSpaces(rows);
                setBoxes(ids);
                setLoaded(target?.id ?? '');
                if(id && !target) {
                    setDoor(undefined);
                    setError('指定空间或房间已收起、移除或不可访问。');
                } else setError(previous=>id || previous==='空间暂时无法读取，请重试。' ? '' : previous);
            } catch {
                if(serial===sequence) setError('空间暂时无法读取，请重试。');
            }
        };
        void refresh();
        window.addEventListener(PERSONAL_SPACE_CHANGED,refresh);
        window.addEventListener('focus',refresh);
        return ()=>{sequence++;window.removeEventListener(PERSONAL_SPACE_CHANGED,refresh);window.removeEventListener('focus',refresh);};
    },[active,door?.spaceId,door?.roomId,retry]);
    useEffect(()=>{
        if (!active || !byRole || selected===SELF || door || editor || !all.length) {setLocation(undefined);return;}
        let serial = 0;
        let expiry:number|undefined;
        const update = async () => {
            const token=++serial;
            try {
                const {readLifeSituation,resolveLifeLocation}=await import('../../utils/personalSpace/lifeWhereabouts');
                const situation=await readLifeSituation();
                const here=situation.characters.some(char=>char.id===selected) && resolveLifeLocation(situation,selected);
                if(token!==serial) return;
                setLocation(here ? {...here,charId:selected} : undefined);
                window.clearTimeout(expiry);
                const until=here && here.source==='present' && situation.spaces.find(space=>space.id===here.spaceId)?.presence[selected]?.until;
                if(until && until>situation.now) expiry=window.setTimeout(update,Math.max(25,until-Date.now()+5));
            } catch {if(token===serial) setLocation(undefined);}
        };
        void update();
        const timer=window.setInterval(update,60000);
        return ()=>{serial++;window.clearInterval(timer);window.clearTimeout(expiry);};
    },[active,byRole,selected,door,editor,all]);
    const back = () => {
        if (box) setBoxId('');
        else if (visibleSheet) setSheet(undefined);
        else if (door) setDoor(undefined);
        else closeApp();
        return true;
    };
    useLocalBackHandler(back,10,active && !editor);
    const shift = async (space:Space,step:number) => {
        try {
            await mutateSpaces(rows=>{
                const ordered=rows.filter(s=>!s.archived).sort(sortDoors);
                const i=ordered.findIndex(s=>s.id===space.id);
                if(i<0 || !ordered[i+step]) return {put:[],value:undefined};
                [ordered[i],ordered[i+step]]=[ordered[i+step],ordered[i]];
                return {put:ordered.flatMap((row,order)=>row.order===order ? [] : [{...row,order}]),value:undefined};
            });
        } catch {setError('未能保存顺序。');}
    };
    const archive = async (space:Space) => {
        try {
            await changeSpace(space.id,s=>Boolean(s.archived)===!space.archived ? s : ({...s,archived:!space.archived,presence:{}}));
        } catch {setError('未能更改门的状态。');}
    };
    const cards = (list:Space[],heading:string) => list.length>0 && <section>
        <h2>{heading}</h2>{list.map(space=><div key={space.id} className="psh-card">
            <DoorCard space={space} onChoose={visit}/>
            {visiblyHere(space) ? <span>{knownLocation?.source==='schedule' ? '日程安排' : '在这里'}</span> : space.access[selected]==='invite' && <span>需邀请</span>}
        </div>)}
    </section>;
    const options = <>
        <button onClick={()=>start('ai')}><Sparkle size={21}/>让 AI 设计</button>
        <button onClick={()=>start('import')}><UploadSimple size={21}/>导入空间</button>
        <button onClick={()=>start('new')}><PencilSimple size={21}/>自己布置</button>
        <button onClick={()=>start('sample')}><House size={21}/>预览样板间</button>
    </>;
    const loading = <div className="psh-wait" role="status">正在准备空间…</div>;
    const lookup = (space:Space)=>[space.name,space.zone,labels.get(space.ownerId),...space.rooms.map(room=>room.name)]
        .some(label=>label?.toLowerCase().includes(query.trim().toLowerCase()));
    const catalog = all.filter(lookup);
    return <div className="psh-root">
        <Suspense fallback={loading}>
            {editor ? <Creator {...editor} onClose={()=>setEditor(undefined)} onSave={async design=>{
                const id=await saveDesign(design,editor.initial);
                setEditor(undefined);
                setDoor({spaceId:id});
                setRetry(n=>n+1);
            }}/> : door ? current && loaded===door.spaceId ?
                <Visit key={JSON.stringify([door.spaceId,door.roomId])} space={current} roomId={door.roomId} onClose={()=>setDoor(undefined)}
                    onEdit={()=>start('edit',current)} onBox={openBox}/> : loading :
                <div className="psh-home">
                    <header className="psh-top"><button aria-label="返回" onClick={back}><CaretLeft size={23}/></button>
                        <h1>个人空间</h1>{showAdd && <button aria-label="添加空间" onClick={()=>openSheet('add')}><Plus size={22}/></button>}
                    </header>
                    <nav className="psh-tabs" aria-label="查找空间">{['全部空间','按角色'].map((label,i)=>
                        <button key={label} aria-pressed={byRole===!!i} onClick={()=>setByRole(!!i)}>{label}</button>)}</nav>
                    {byRole && <div className="psh-people">{[{id:SELF,name:'我',avatar:userProfile.avatar},...characters].map(char=>
                        <button key={char.id} aria-pressed={selected===char.id} onClick={()=>setPerson(char.id)}>
                            {char.avatar ? <TokenImg src={char.avatar} alt=""/> : <i>{char.name.slice(0,1)}</i>}
                            <span>{labels.get(char.id) ?? char.name}</span></button>)}</div>}
                    {byRole && selected !== SELF && <label className="psh-share-chat">
                        <input type="checkbox" checked={chatShared} onChange={event => {
                            try {
                                setPersonalSpaceChatShared(selected, event.target.checked);
                                setShareChange(value => value + 1);
                            } catch { setError('未能保存聊天共享设置。'); }
                        }}/>
                        <span>私聊共享给{labels.get(selected)}<small>默认关闭。允许在普通私聊时把此角色可见的提问箱文字和亲历片段发给配置的角色或主模型，匿名留言仍匿名。使用这些资料的回复保留在聊天中，后续模型上下文隐藏正文，自动记忆跳过该回复。</small></span>
                    </label>}
                    {!spaces ? loading : !hasVisibleSpaces ?
                        <div className="psh-empty">
                            <DoorCard space={sample} onChoose={()=>start('sample')}/>
                            <h2>{selected===SELF ? '布置我的第一间房' : '给'+labels.get(selected)+'布置房间'}</h2>
                            <div className="psh-options">{options}</div>
                        </div> : byRole ? <div className="psh-roles">
                            {cards(mine,selected===SELF ? '我的住处' : labels.get(selected)+'的住处')}
                            {cards(places,'共同空间与可到访的地方')}
                        </div> : <>
                            {!!zones.length && <div className="psh-zones">{['',...zones].map(name=>
                                <button key={name} aria-pressed={currentZone===name} onClick={()=>setZone(name)}>{name||'全部'}</button>)}</div>}
                            <Corridor key={currentZone} spaces={all.filter(space=>!currentZone || space.zone===currentZone)} onChoose={visit}/>
                        </>}
                    <div className="psh-shortcuts">
                        {!!owners.length && <button className="psh-legacy" onClick={()=>openSheet('boxes')}><Envelope size={17}/>原有提问箱</button>}
                        {!!spaces?.length && <button className="psh-round" aria-label="空间列表与排序" onClick={()=>openSheet('list')}><List size={22}/></button>}
                    </div>
                    {visibleSheet && <div className="psh-shade" onClick={event=>{if(event.target===event.currentTarget) back();}}>
                        <section className="psh-sheet" role="dialog" aria-label="管理空间">
                            <header><h2>{{add:'添加空间',boxes:'原有提问箱',list:'空间列表'}[visibleSheet]}</h2>
                                <button aria-label="关闭" onClick={back}><X size={20}/></button></header>
                            {visibleSheet==='add' ? <div className="psh-options">{options}</div>
                            : visibleSheet==='boxes' ? owners.map(char=><button className="psh-row" key={char.id} onClick={()=>setBoxId(char.id)}>
                                <Envelope size={18}/>{labels.get(char.id)}</button>) : <>
                                <input placeholder="搜索空间、房间或主人" type="search" aria-label="搜索空间" value={query} onChange={e=>setQuery(e.target.value)}/>
                                {catalog.map(space=><div className="psh-row" key={space.id}>
                                    <button onClick={()=>visit(space)}>{space.name}{space.zone && <small>{space.zone}</small>}</button>
                                    {!query && <><button aria-label={'上移'+space.name} disabled={all[0]===space} onClick={()=>void shift(space,-1)}><ArrowUp/></button>
                                        <button aria-label={'下移'+space.name} disabled={all[all.length-1]===space} onClick={()=>void shift(space,1)}><ArrowDown/></button></>}
                                    <button onClick={()=>void archive(space)}>收起</button>
                                </div>)}
                                {!catalog.length && <p>没有匹配的门。</p>}
                                {!!archived.length && <details><summary>已收起的门 · {archived.length}</summary>
                                    {archived.filter(lookup).map(space=><div key={space.id} className="psh-row"><span>{space.name}</span>
                                        <button onClick={()=>void archive(space)}>恢复</button></div>)}</details>}
                            </>}
                        </section>
                    </div>}
                </div>}
        </Suspense>
        {box && <div className="psh-box"><Box key={box.id} char={box} onClose={()=>setBoxId('')}/></div>}
        {error && <div role="alert" className="psh-alert">{error}
            <button onClick={()=>{setError('');setRetry(n=>n+1);}}>重试</button>
            <button onClick={()=>{setError('');if(!current)setDoor(undefined);}}>关闭</button>
        </div>}
    </div>;
}
