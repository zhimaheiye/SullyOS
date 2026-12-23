import { idbRequest, idbTransaction, openDB } from '../db';
import type { CharacterProfile } from '../../types';
import { PERSONAL_SPACE_CHANGED } from '../personalSpaceStore';
import { PERSONAL_SPACE_STORE } from '../personalSpaceTypes';
import { createLocalId } from '../localId';
import { SELF, type Space, type SpaceDesign, type SpaceEvent } from './model';
import { isPersonalSpaceCharacter } from './participants';
import { scenePoint, sceneSurfaceHeight } from '../../apps/personalSpace/sceneLayout';

const range = () => IDBKeyRange.bound('space:', 'space;', false,true);
const clockId = '@space-clock';
export function announceSpaceChange() {
    window.dispatchEvent(new Event(PERSONAL_SPACE_CHANGED));
}

export async function listSpaces(media = false, selectedId?:string, cached?:Space): Promise<Space[]> {
    const loader = media ? await import('./media') : null;
    const db = await openDB();
    const tx = db.transaction(media ? [PERSONAL_SPACE_STORE,'assets'] : [PERSONAL_SPACE_STORE]);
    const rows = await idbRequest<Space[]>(tx.objectStore(PERSONAL_SPACE_STORE).getAll(range()));
    const spaces = rows.filter(row => row.kind === 'space');
    if (!loader) return spaces;
    const selected = selectedId ? spaces.filter(space=>space.id===selectedId) : spaces;
    const hydrated = await loader.loadSpaceMedia(tx.objectStore('assets'),selected,cached);
    return selectedId ? spaces.map(space=>space.id===selectedId ? hydrated[0] : space) : hydrated;
}

export async function hasSpaceClock() {
    const db = await openDB();
    const store = db.transaction(PERSONAL_SPACE_STORE).objectStore(PERSONAL_SPACE_STORE);
    const row = await idbRequest<{enabled:boolean}|undefined>(store.get(clockId));
    if (row) return row.enabled;
    if (!await idbRequest(store.getKey(range()))) return false;
    return mutateSpaces(spaces => ({put:[],value:clockEnabled(spaces)}));
}

const clockEnabled = (spaces:Space[]) => spaces.some(space => !space.archived && space.life && space.life.mode !== 'off');
type Work<T> = (spaces:Space[], context:{characters:CharacterProfile[]}) => {put:Space[]; value:T};

export function mutateSpaces<T>(work:Work<T>,signal?:AbortSignal) {
    return writeSpaces(work,signal);
}

// Check ownership and commit the result in one per-user transaction. No model calls inside.
async function writeSpaces<T>(work:Work<T>, signal?:AbortSignal,
    saveMedia?:typeof import('./media').saveSpaceMedia):Promise<T> {
    const db = await openDB();
    signal?.throwIfAborted();
    const tx = db.transaction([PERSONAL_SPACE_STORE,'characters',...(saveMedia?['assets']:[])],'readwrite');
    const done = idbTransaction(tx);
    const abort = () => { try {tx.abort();} catch { /* settled */ } };
    signal?.addEventListener('abort',abort,{once:true});
    try {
        const store = tx.objectStore(PERSONAL_SPACE_STORE);
        const [rows,characters] = await Promise.all([idbRequest<Space[]>(store.getAll(range())),
            idbRequest<CharacterProfile[]>(tx.objectStore('characters').getAll())]);
        const spaces = rows.filter(row=>row.kind==='space');
        const {put,value} = work(spaces,{characters});
        for (const next of put) {
            const previous = spaces.find(s=>s.id===next.id);
            const design = saveMedia ? await saveMedia(tx.objectStore('assets'),next,next.id,previous) : undefined;
            await idbRequest(store.put({...next,...design,revision:(previous?.revision??0)+1,updatedAt:Date.now()}));
        }
        if (put.length || !(await idbRequest(store.getKey(clockId)))) {
            const active = [...spaces.filter(s=>!put.some(n=>n.id===s.id)),...put];
            await idbRequest(store.put({id:clockId,kind:'clock',enabled:clockEnabled(active)}));
        }
        await done;
        if (put.length) announceSpaceChange();
        return value;
    } catch (err) {
        abort(); await done.catch(()=>{}); throw err;
    } finally {signal?.removeEventListener('abort',abort);}
}

export function changeSpace(id:string, edit:(space:Space,characters:CharacterProfile[])=>Space, signal?:AbortSignal) {
    return mutateSpaces((spaces,{characters})=>{
        const current=spaces.find(s=>s.id===id);
        if (!current) throw new Error('找不到这处空间，请返回重新选择');
        const next=edit(current,characters);
        return {put:next===current?[]:[next],value:undefined};
    },signal);
}

export async function saveDesign(raw:SpaceDesign, initial?:Space) {
    const [{copySpaceDesign,validateSpaceDesign},{saveSpaceMedia,retainUnchangedSpaceMedia}] = await Promise.all([import('./design'),import('./media')]);
    const problems=validateSpaceDesign(raw);
    if(problems.length) throw new Error(problems[0]);
    const design=copySpaceDesign(raw);
    const id=initial?.id??'space:'+createLocalId();
    const baseline=initial && JSON.stringify(copySpaceDesign(retainUnchangedSpaceMedia(initial,initial)));
    return writeSpaces((spaces,{characters})=>{
        const previous=spaces.find(s=>s.id===id);
        // Clock ticks, visits and notes do not change the design. Merge those from the current row.
        if (previous?.archived || previous?.revision!==initial?.revision &&
            (!previous || !initial || JSON.stringify(copySpaceDesign(previous))!==baseline))
            throw new Error('布置期间空间有新变化。请先导出草稿，再重新打开。');
        const members = new Set([SELF,...characters.filter(isPersonalSpaceCharacter).map(c=>c.id)]);
        if (!members.has(design.ownerId)) throw new Error('请重新指定主人');
        const items=design.rooms.flatMap(room=>room.items);
        const positions:NonNullable<Space['positions']>={};
        for (const room of design.rooms) {
            const oldRoom=previous?.rooms.find(r=>r.id===room.id);
            if (!oldRoom || !previous?.positions) continue;
            const oldPositions=previous.positions;
            const keepPlacement=(key:string,visited=new Set<string>()):void=>{
                const pos=oldPositions[key];
                if (!pos?.parentId || positions[key] || visited.has(key)) return;
                visited.add(key);
                const old=oldRoom.items.find(item=>item.id===key);
                const piece=room.items.find(item=>item.id===key);
                const before=oldRoom.items.find(item=>item.id===pos.parentId);
                const after=room.items.find(item=>item.id===pos.parentId);
                if (!piece || !old || !before || !after || old.kind!==piece.kind || after.kind!==before.kind ||
                    old.parentId!==piece.parentId) return;
                keepPlacement(after.id,visited);
                const origin={...before,...oldPositions[before.id]};
                const surface={...after,...positions[after.id]};
                const delta=scenePoint({x:0,z:0},-origin.rotation,pos.x-origin.x,pos.z-origin.z);
                const ratio=surface.scale/origin.scale;
                const point=scenePoint(surface,surface.rotation,delta.x*ratio,delta.z*ratio);
                positions[key]={parentId:surface.id,...point,y:sceneSurfaceHeight(surface)+pos.y-sceneSurfaceHeight(origin)};
            };
            for (const item of room.items) keepPlacement(item.id);
        }
        const next:Space={...design,kind:'space',id,revision:0,createdAt:previous?.createdAt??Date.now(),
            updatedAt:Date.now(),positions,events:previous?.events??[],life:previous?.life,order:previous?.order,
            doorLocked:previous?.ownerId===design.ownerId ? previous?.doorLocked : undefined,
            roomImpressions:previous?.roomImpressions?.filter(view=>members.has(view.charId) && design.rooms.some(room=>room.id===view.roomId)),
            presence:Object.fromEntries(Object.entries(previous?.presence??{}).flatMap(([actor,p])=>{
                if (!members.has(actor)) return [];
                if (design.rooms.some(room=>room.id===p.roomId)) return [[actor,p] as const];
                return (p.manual==='away'||p.departed)&&p.until>Date.now() ? [[actor,{...p,roomId:design.rooms[0].id}] as const] : [];
            })),
            lights:Object.fromEntries(Object.entries(previous?.lights??{}).filter(([key])=>items.some(i=>i.id===key&&i.kind==='lamp')))};
        return {put:[next],value:id};
    },undefined,saveSpaceMedia);
}

export function localEvent(event:Omit<SpaceEvent,'id'|'actorId'|'at'|'knownBy'>, witnesses:string[]=[]):SpaceEvent {
    return {...event,id:createLocalId(),actorId:SELF,at:Date.now(),knownBy:[SELF,...witnesses.filter(id=>id!==SELF)]};
}
