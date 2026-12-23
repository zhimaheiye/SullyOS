import { ITEM_KINDS, ROOM_IMPRESSION_OBJECT_LIMIT, type Space } from './personalSpace/model';

export const PERSONAL_SPACE_STORE = 'personal_space';
export const QUESTION_PAGE_INDEX = 'question_page';
export const QUESTION_READ_INDEX = 'question_read';

export const questionBoxId = (charId: string) => `question_box:${charId}`;
export const QUESTION_LIMIT = 1200;
export const ANSWER_LIMIT = 6000;

export interface QuestionBoxModule {
    id: string;
    charId: string;
    kind: 'module';
    type: 'question_box';
    enabled: boolean;
    slot: number;
    revision: number;
    createdAt: number;
    updatedAt: number;
}

export interface BoxQuestion {
    id: string;
    charId: string;
    moduleId: string;
    kind: 'question';
    content: string;
    createdAt: number;
    revision: number;
    source: 'user_input' | 'visitor_generation';
    visibility: 'anonymous' | 'signed';
    askerDisplayName?: string;
    // Missing readAt alone cannot participate in an IndexedDB index.
    readState: 'unread' | 'read';
    readAt?: number;
    answerText?: string;
    answeredAt?: number;
}

type SpaceClock = {kind:'clock';id:'@space-clock';enabled:boolean};
export type PersonalSpaceRecord = QuestionBoxModule | BoxQuestion | Space | SpaceClock;
export type QuestionReceipt = Readonly<Pick<BoxQuestion, 'id' | 'revision'>>;
export type QuestionPageKey = [string, string, number, string];

export function visibleBoxQuestion(question: BoxQuestion) {
    return {
        author: question.visibility === 'signed' ? (question.askerDisplayName?.trim() || '访客') : '匿名访客',
        content: question.content,
    };
}

/** Legacy imported layouts may carry external place IDs; keep the local room design. */
export function portablePersonalSpaceRecord(row: PersonalSpaceRecord): PersonalSpaceRecord {
    if (row.kind !== 'space') return row;
    const { mapId: _map, placeId: _place, ...space } = row as Space & { mapId?: unknown; placeId?: unknown };
    return { ...space, rooms: row.rooms.map(room => {
        const { sceneId: _scene, ...localRoom } = room as typeof room & { sceneId?: unknown };
        return localRoom;
    }) };
}

export function remapPersonalSpaceRecord(row: PersonalSpaceRecord, charId: string, ids?:ReadonlyMap<string,string>): PersonalSpaceRecord {
    if(row.kind==='clock') return row;
    if(row.kind==='space'){
        const ref=(key:string)=>ids?.get(key)??key;
        const keys=<T>(map:Record<string,T>)=>Object.fromEntries(Object.entries(map).map(([key,v])=>[ref(key),v]));
        return portablePersonalSpaceRecord({...row,ownerId:ref(row.ownerId),access:keys(row.access),presence:keys(row.presence),
            rooms:row.rooms.map(r=>({...r,allowed:r.allowed?.map(ref),items:r.items.map(i=>({...i,ownerId:i.ownerId?ref(i.ownerId):undefined}))})),
            events:row.events.map(e=>({...e,actorId:ref(e.actorId),knownBy:e.knownBy.map(ref)})),
            roomImpressions:row.roomImpressions?.map(view=>({...view,charId:ref(view.charId)})),
            life:row.life&&{...row.life,intervals:keys(row.life.intervals),nextAt:keys(row.life.nextAt),
                failures:row.life.failures&&keys(row.life.failures)}});
    }
    return row.kind === 'module'
        ? { ...row, charId, id: questionBoxId(charId) }
        : { ...row, charId, moduleId: questionBoxId(charId) };
}

export function assertPersonalSpaceRecord(value: unknown): asserts value is PersonalSpaceRecord {
    const row = value as Partial<PersonalSpaceRecord> | null;
    const timestamp = (time: unknown): time is number => typeof time === 'number' && Number.isSafeInteger(time) && time >= 0;
    if(row?.kind==='clock' && row.id==='@space-clock' && typeof row.enabled==='boolean') return;
    if(row?.kind==='space'){
        const dict=(v:unknown)=>!!v&&typeof v==='object'&&!Array.isArray(v);
        const names=(v:unknown)=>Array.isArray(v)&&v.every(name=>typeof name==='string');
        if(!row.id?.startsWith('space:') || !timestamp(row.createdAt)||!timestamp(row.updatedAt)||!timestamp(row.revision)
            || typeof row.ownerId!=='string'||typeof row.name!=='string'||!dict(row.access)||!dict(row.lights)||!dict(row.presence)
            || !Array.isArray(row.rooms)||!row.rooms.length||row.rooms.length>12
            || !row.rooms.every(r=>r&&typeof r.id==='string'&&typeof r.name==='string'&&Number.isFinite(r.width)&&Number.isFinite(r.depth)
                &&(!r.allowed||names(r.allowed))&&Array.isArray(r.items)&&r.items.length<=240
                &&r.items.every(i=>i&&typeof i.id==='string'&&typeof i.name==='string'&&ITEM_KINDS.includes(i.kind)
                    &&[i.x,i.y,i.z,i.rotation,i.scale].every(Number.isFinite)&&(!i.pages||names(i.pages))
                    &&[i.font,i.image].every(v=>v===undefined||typeof v==='string'&&/^personal_space_media_[a-f0-9-]{36}$/.test(v))))
            || !Array.isArray(row.events)||!row.events.every(e=>e&&typeof e.id==='string'&&typeof e.actorId==='string'&&timestamp(e.at)
                &&typeof e.text==='string'&&names(e.knownBy))
            || row.roomImpressions!==undefined&&(!Array.isArray(row.roomImpressions)||!row.roomImpressions.every(view=>
                view&&typeof view.charId==='string'&&typeof view.roomId==='string'&&timestamp(view.at)
                &&typeof view.roomName==='string'&&view.roomName.length<=120
                &&[view.width,view.depth].every(size=>Number.isFinite(size)&&size>0)
                &&['home','office','ancient','fantasy'].includes(view.theme)
                &&(view.scheduleKey===undefined||typeof view.scheduleKey==='string'&&view.scheduleKey.length<=32)
                &&Array.isArray(view.objects)&&view.objects.length<=ROOM_IMPRESSION_OBJECT_LIMIT&&view.objects.every(piece=>
                    piece&&typeof piece.itemId==='string'&&typeof piece.label==='string'&&piece.label.length<=30
                    &&['左侧','前方','右侧'].includes(piece.side))))
            || row.life&&(!['off','random','individual'].includes(row.life.mode)||!dict(row.life.intervals)||!dict(row.life.nextAt)))
            throw new Error('个人空间布局或现场记录无效');
        return;
    }
    if(row?.kind==='clock'||row?.id?.startsWith('space:')||row?.id==='@space-clock') throw new Error('个人空间记录编号无效');
    if (!row || typeof row.id !== 'string' || !row.id || typeof row.charId !== 'string' || !row.charId
        || !timestamp(row.createdAt) || !timestamp(row.revision)) throw new Error('个人空间备份记录无效');
    const moduleId = questionBoxId(row.charId);
    if (row.kind === 'module' && row.id === moduleId && row.type === 'question_box'
        && typeof row.enabled === 'boolean' && timestamp(row.slot) && timestamp(row.updatedAt)) return;
    if (row.kind === 'question' && !('type' in row) && row.moduleId === moduleId && !row.id.startsWith('question_box:')
        && typeof row.content === 'string' && !!row.content.trim()
        && (row.source === 'user_input' || row.source === 'visitor_generation')
        && (row.visibility === 'anonymous' && row.askerDisplayName === undefined
            || row.visibility === 'signed' && typeof row.askerDisplayName === 'string' && !!row.askerDisplayName.trim())
        && (row.readState === 'unread' && row.readAt === undefined || row.readState === 'read' && timestamp(row.readAt))
        && (row.answerText === undefined && row.answeredAt === undefined
            || typeof row.answerText === 'string' && timestamp(row.answeredAt) && row.readState === 'read')) return;
    throw new Error('个人空间备份记录无效');
}
