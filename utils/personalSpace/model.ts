import type { SpaceItemVariant } from './itemVariants';

export const SELF = '@me';
export const SPACE_PRESENCE_DURATION = 20 * 60_000;
export type Access = 'resident' | 'visit' | 'invite' | 'deny';
export const ITEM_KINDS = ['desk','chair','sofa','shelf','book','scroll','lamp','cup','plant','bed','table',
    'laptop','monitor','phone','mirror','board','picture','window','rug','stove','fridge','cabinet','custom'] as const;
export type ItemKind = typeof ITEM_KINDS[number];
// Metres. Door centred on the front wall (+z). From the door x grows right, -z towards the far wall.
// y is height above the floor. All positions are absolute. Rotation is in degrees about Y.
export interface SpaceItem {
    id:string; kind:ItemKind; name:string; x:number; z:number; y:number; rotation:number; scale:number;
    variant?:SpaceItemVariant; // optional shape for the corresponding kind
    parentId?:string; // move with this piece of furniture
    color?:string; image?:string; font?:string; // safe inline data URLs
    description?:string; pages?:string[]; html?:string; css?:string;
    app?:'box'|'feed'|'both'|'none'; ownerId?:string; // character or SELF
    private?:boolean; // only accessible to ownerId or space owner
    camera?:{height:number; distance:number; angle:number; via?:{x:number;z:number}[]};
}
export interface SpaceRoom {
    id:string; name:string; width:number; depth:number; items:SpaceItem[];
    wall?:string; floor?:string; light?:'day'|'sunset'|'night'; allowed?:string[];
    homeRoomId?:string;
    purpose?:string; doorOffset?:number; doorSwing?:'left'|'right'; doorWidth?:number; height?:number;
}
export interface SpaceDesign {
    name:string; ownerId:string; shared:boolean; access:Record<string,Access>; rooms:SpaceRoom[];
    theme:'home'|'office'|'ancient'|'fantasy'; door:'wood'|'glass'|'paper';
    description?:string; zone?:string;
}
export interface SpaceEvent {
    id:string; at:number; actorId:string; roomId:string; itemId?:string; page?:number; parentId?:string;
    kind:'enter'|'leave'|'say'|'narrate'|'note'|'reply'|'post'|'move'|'light'|'read'|'vision'|'knock'|'doorSay'|'lock'|'unlock'|'interact'|'activity';
    text:string; knownBy:string[]; anonymous?:boolean; grantEntry?:true; manual?:true;
    interaction?:{action:string;result:string;state:string;itemKind:ItemKind;variant?:string};
}

export function matchesItemInteraction(event: SpaceEvent, roomId: string, item: SpaceItem): event is SpaceEvent & { interaction: NonNullable<SpaceEvent['interaction']> } {
    return event.kind === 'interact' && event.roomId === roomId && event.itemId === item.id &&
        !!event.interaction && event.interaction.itemKind === item.kind && event.interaction.variant === item.variant &&
        typeof event.interaction.action === 'string' && typeof event.interaction.result === 'string' && typeof event.interaction.state === 'string';
}
export interface SpacePresence {roomId:string; itemId?:string; until:number; invited?:true; manual?:'here'|'away'; departed?:true}
export const ROOM_IMPRESSION_OBJECT_LIMIT = 6;
export interface RoomImpression {
    charId:string; roomId:string; at:number;
    scheduleKey?:string;
    roomName:string; width:number; depth:number; theme:SpaceDesign['theme'];
    objects:{itemId:string; label:string; side:'左侧'|'前方'|'右侧'}[];
}
export interface SpaceLife {
    mode:'off'|'individual'|'random'; minMinutes:number; maxMinutes:number;
    intervals:Record<string,number>; nextAt:Record<string,number>; failures?:Record<string,number>;
}
export interface Space extends SpaceDesign {
    kind:'space'; id:string; revision:number; createdAt:number; updatedAt:number;
    events:SpaceEvent[]; presence:Record<string,SpacePresence>; life?:SpaceLife;
    lights:Record<string,boolean>; archived?:boolean; order?:number; doorLocked?:boolean;
    positions?:Record<string,{x:number;y:number;z:number;parentId?:string}>;
    roomImpressions?:RoomImpression[];
}
export type Viewpoint = 'door'|'room'|string; // or item ID
export interface SceneProps {
    room:SpaceRoom; theme:SpaceDesign['theme']; door:SpaceDesign['door']; focus:Viewpoint;
    onSelect:(id:string)=>void; // 'room' when opening door, otherwise item ID
    onArrive?:(id:string)=>void; lights?:Record<string,boolean>; editing?:boolean; selected?:string;
    onMove?:(id:string,x:number,z:number)=>void; onBlocked?:(message:string, arrivedAt?:string)=>void;
    onMotion?:(moving:boolean)=>void;
    readingPage?:number; readingNote?:boolean; canSelect?:(item:SpaceItem)=>boolean;
    locked?:boolean; onProjection?:(xs:Record<string,number>)=>void;
}
export interface CreatorProps {
    initial?:Space; ownerId:string; start:'new'|'import'|'ai'|'edit'|'sample';
    onSave:(design:SpaceDesign)=>Promise<void>; onClose:()=>void;
}
export function isPersonalSpaceDoorLocked(space: Pick<Space, 'ownerId' | 'doorLocked'>) {
    return space.ownerId !== SELF && space.doorLocked === true;
}
export function isPersonalSpaceDoorRequest(event: Pick<SpaceEvent, 'kind'>) {
    return event.kind === 'knock' || event.kind === 'doorSay';
}
export function personalSpaceDoorChange(space: Space, actorId: string, action: unknown): boolean | undefined {
    if (actorId === SELF || actorId !== space.ownerId || (action !== 'lock' && action !== 'unlock')) return;
    const locked = action === 'lock';
    if (locked !== isPersonalSpaceDoorLocked(space)) return locked;
}
export function canEnter(space:SpaceDesign,id:string) {
    return id===space.ownerId || space.access[id]==='resident' || space.access[id]==='visit';
}
export function canSeeRoom(space:SpaceDesign,room:SpaceRoom,id:string) {
    return id===space.ownerId || !room.allowed?.length || room.allowed.includes(id);
}
export function canUseItem(space:Pick<SpaceDesign,'ownerId'>,item:SpaceItem,id:string) {
    return !item.private || (item.ownerId||space.ownerId)===id;
}
