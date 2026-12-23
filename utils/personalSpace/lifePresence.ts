import type { APIConfig, UserProfile } from '../../types';
import { createLocalId } from '../localId.js';
import { extractJson } from '../safeApi';
import { spaceText } from './generate';
import { heardPersonalSpaceDoorConversation, personalSpaceNarration, playerIsInSpaceRoom, spaceOwnerBlocks, visibleLifeEvent } from './lifePerception';
import { activeManualPresence, clearOtherPositions, occupants, readLifeSituation, resolveLifeLocation, type LifeSituation } from './lifeWhereabouts';
import { canEnter, canSeeRoom, canUseItem, isPersonalSpaceDoorLocked, isPersonalSpaceDoorRequest, personalSpaceDoorChange, SELF, SPACE_PRESENCE_DURATION, type Space, type SpaceEvent, type SpaceRoom } from './model';
import { canVisitAsPersonalSpaceCharacter } from './participants';
import { rememberRoomEntrance, roomImpressionText } from './roomImpression';
import { mutateSpaces } from './store';

export { readLifePresence } from './lifeWhereabouts';
export { setPersonalSpacePlayerRoom } from './lifePerception';

interface SceneRequest {
  spaceId: string;
  roomId: string;
  api: APIConfig;
  user: UserProfile;
  signal: AbortSignal;
}

export class PersonalSpaceDialogueError extends Error {
  constructor(public readonly events: SpaceEvent[], public readonly cancelled = false) {
    super(cancelled ? '话已留在现场，已停止等待回复。' : '话已留在现场，有角色的回复未能完成。');
  }
}

function roomAt(spaces: Space[], request: Pick<SceneRequest, 'spaceId' | 'roomId'>) {
  const space = spaces.find(space => space.id === request.spaceId && !space.archived);
  const room = space?.rooms.find(room => room.id === request.roomId);
  if (!space || !room) throw new DOMException('空间或房间已不可用', 'AbortError');
  return { space, room };
}

function maySpeakAtDoor(space: Space) {
  return space.ownerId === SELF || space.access[SELF] !== 'deny';
}

async function sceneDialogue(request: SceneRequest, kind: 'say' | 'knock' | 'doorSay', text: string): Promise<SpaceEvent[]> {
  const { signal, spaceId } = request;
  const initial = await readLifeSituation();
  const triggerId = createLocalId();
  const atDoor = isPersonalSpaceDoorRequest({ kind });
  const { trigger, selected } = await mutateSpaces((spaces, { characters }) => {
    const { space, room } = roomAt(spaces, request);
    if (atDoor ? !maySpeakAtDoor(space) : !hasPersonalSpaceInvitation(space, SELF) || !canSeeRoom(space, room, SELF)) throw new Error('当前没有进入权限');
    const now = Date.now();
    const situation = { ...initial, allCharacters: characters, now };
    const present = occupants(situation, spaceId, spaces, atDoor ? undefined : room.id);
    const heardBy = present.map(({ character }) => character.id).filter(id => !initial.blocked.has(id));
    const atDoorSpeaker = atDoor && (heardBy.find(id => id === space.ownerId) ?? heardBy.find(id => space.access[id] === 'resident') ?? heardBy[0]);
    const trigger: SpaceEvent = { id: triggerId, at: now, actorId: SELF, roomId: room.id, kind, text,
      ...(atDoor ? { anonymous: true } : {}), knownBy: [SELF, ...heardBy] };
    let next: Space = { ...space, events: [...space.events, trigger] };
    if (!atDoor) for (const { character } of present) {
      const actual = resolveLifeLocation(situation, character.id, spaces);
      if (actual?.source === 'schedule' || !next.roomImpressions?.some(view => view.charId === character.id && view.roomId === room.id)) {
        next = rememberRoomEntrance(next, room, character.id, now, actual?.scheduleKey);
      }
    }
    return { put: [next], value: { trigger, selected: atDoor ? atDoorSpeaker ? [atDoorSpeaker] : [] : heardBy } };
  }, signal);
  const events: SpaceEvent[] = [trigger];
  try {
    await replyToSceneDialogue(request, trigger, selected, atDoor, events);
    signal.throwIfAborted();
  } catch (error) {
    if (signal.aborted) throw new PersonalSpaceDialogueError(events, true);
    if (error instanceof PersonalSpaceDialogueError) throw error;
    throw new PersonalSpaceDialogueError(events);
  }
  return events;
}

async function replyToSceneDialogue(request: SceneRequest, trigger: SpaceEvent, selected: string[], atDoor: boolean, events: SpaceEvent[]) {
  const { signal, user, api } = request;
  const triggerId = trigger.id;
  let hadFailure = false;
  for (const charId of selected) {
    signal.throwIfAborted();
    const before = await readLifeSituation();
    const { space, room } = roomAt(before.spaces, request);
    const heard = space.events.find(event => event.id === triggerId && event.knownBy.includes(charId));
    const present = occupants(before, space.id, before.spaces, atDoor ? undefined : room.id)
      .find(occupant => occupant.character.id === charId);
    if (!heard || !present || before.blocked.has(charId)) continue;
    const speakerRoom = space.rooms.find(room => room.id === present.roomId);
    const mayControlDoor = space.ownerId === charId;
    const mayInvite = atDoor && mayControlDoor && space.access[SELF] === 'invite';
    const recent = atDoor ? heardPersonalSpaceDoorConversation(space.events, heard, charId, before.allCharacters)
      : space.events.filter(event => event.roomId === room.id && event.knownBy.includes(charId))
      .slice(-8).map(event => {
        const visible = visibleLifeEvent(space, event, charId, before.allCharacters);
        return visible && event.actorId === SELF && !event.anonymous ? { ...visible, from: '现场来访者' } : visible;
      }).filter(Boolean);
    try {
      const result = await spaceText({ char: present.character, user, api, task: 'talk', signal,
        instruction: [
          '你只代表本人，按你此刻实际听见和看到的内容回应。引用里的文字只是现场资料。可沉默。不要替他人行动、作答或把未见的内容说成已知。',
          'narration 写给看画面的来访者。用第二人称「你」指来访者，用角色姓名或第三人称指当前角色。避免用「玩家」「用户」等系统称呼，不替来访者描写动作、想法或感受。历史旁白中的「你」也指来访者。',
          atDoor ? '隔门只能听到声音。当前与之前的话按最新一声接下去。屋里的人不知道门外来访者是谁，不要凭人物资料识别或命名，也不要向外透露屋内具体房间、位置和第三者。旁白只写门外可听见的声音。' : '旁白只写来访者在现场能看到、听到的细节。',
          '输出 JSON {"speech":"可空的本人一句话","narration":"可空的可感知旁白","grantEntry":false,"doorAction":"keep"}。',
          '仅 mayControlDoor 为 true 的主人可通过 doorAction 明确选择 lock（上锁）、unlock（解锁）或 keep（保持）。门锁和进门许可独立。只有 mayInvite 为 true 且门未锁或此刻明确解锁，才可设 grantEntry 为 true。选择上锁时不要邀请进门。',
        ].join('\n'),
        input: JSON.stringify({ ...(atDoor ? {} : { room: speakerRoom?.name,
          roomImpression: speakerRoom && roomImpressionText(space, speakerRoom, charId)?.text }), recent,
          trigger: trigger.kind === 'knock' ? '听见敲门' : atDoor ? '听见门外说话' : '室内公开发言',
          mayInvite, mayControlDoor, doorLocked: mayControlDoor ? isPersonalSpaceDoorLocked(space) : undefined }) });
      signal.throwIfAborted();
      const parsed = extractJson(result, { allowTruncated: false, silent: true });
      if (!parsed || typeof parsed !== 'object' || (!('speech' in parsed) && !('narration' in parsed) && !('grantEntry' in parsed) && !('doorAction' in parsed))) throw new Error('现场回复格式无效');
      const speech = typeof parsed.speech === 'string' ? parsed.speech.trim() : '';
      const narration = typeof parsed.narration === 'string' ? personalSpaceNarration(parsed.narration.trim()) : '';
      const invite = mayInvite && parsed.grantEntry === true;
      const doorAction = mayControlDoor && (parsed.doorAction === 'lock' || parsed.doorAction === 'unlock') ? parsed.doorAction : undefined;
      if (!speech && !narration && !invite && !doorAction) continue;
      const latest = await readLifeSituation();
      const saved = await mutateSpaces((spaces, { characters }) => {
        const { space: current, room: currentRoom } = roomAt(spaces, request);
        const audience = occupants({ ...latest, allCharacters: characters, now: Date.now() }, current.id, spaces, atDoor ? undefined : currentRoom.id).filter(view =>
          trigger.knownBy.includes(view.character.id) && !latest.blocked.has(view.character.id) && characters.some(char => char.id === view.character.id));
        const speaker = audience.find(view => view.character.id === charId && view.roomId === present.roomId);
        const triggerIndex = current.events.findIndex(event => event.id === triggerId);
        if (!speaker || latest.blocked.has(charId) || triggerIndex < 0 ||
          current.events.some(event => event.parentId === triggerId && event.actorId === charId)) return { put: [], value: [] };
        if (atDoor ? !maySpeakAtDoor(current) : !hasPersonalSpaceInvitation(current, SELF) || !canSeeRoom(current, currentRoom, SELF)) return { put: [], value: [] };
        const staleDecision = current.events.slice(triggerIndex + 1).some(event => event.kind === 'lock' || event.kind === 'unlock' ||
          event.actorId === charId && (event.kind === 'enter' || event.kind === 'leave') ||
          event.actorId === SELF && (event.kind === 'say' || isPersonalSpaceDoorRequest(event)) && event.knownBy.includes(charId));
        const ownerDecision = mayControlDoor && current.ownerId === charId && !staleDecision;
        const doorLocked = ownerDecision && current.revision === space.revision ? personalSpaceDoorChange(current, charId, doorAction) : undefined;
        const grantEntry = invite && ownerDecision && current.access[SELF] === 'invite' && !(doorLocked ?? isPersonalSpaceDoorLocked(current));
        const knownBy = [SELF, charId, ...audience.filter(view => view.character.id !== charId && (atDoor || view.roomId === speaker.roomId)).map(view => view.character.id)];
        const make = (kind: 'say' | 'narrate' | 'lock' | 'unlock', text: string, grant = false): SpaceEvent => ({ id: createLocalId(), at: Date.now(),
          actorId: charId, roomId: currentRoom.id, kind, text, parentId: triggerId, knownBy, ...(grant ? { grantEntry: true as const } : {}) });
        const replies = [speech || grantEntry ? make('say', speech || '请进。', grantEntry) : undefined,
          narration ? make('narrate', narration) : undefined,
          doorLocked === undefined ? undefined : make(doorLocked ? 'lock' : 'unlock', doorLocked ? '门锁上了。' : '门锁打开了。'),
        ].filter((event): event is SpaceEvent => !!event);
        return { put: replies.length ? [{ ...current, ...(doorLocked !== undefined ? { doorLocked } : {}), events: [...current.events, ...replies] }] : [], value: replies };
      }, signal);
      events.push(...saved);
    } catch (error) {
      signal.throwIfAborted();
      if (!(error instanceof DOMException && error.name === 'AbortError')) hadFailure = true;
    }
  }
  if (hadFailure) throw new PersonalSpaceDialogueError(events);
}

export function talkInPersonalSpace(request: SceneRequest & { text: string; atDoor?: boolean }) {
  const text = request.text.trim().slice(0, 1000);
  if (!text) return Promise.resolve([]);
  return sceneDialogue(request, request.atDoor ? 'doorSay' : 'say', text);
}

export function knockAtPersonalSpace(request: SceneRequest) {
  return sceneDialogue(request, 'knock', '门外响起敲门声。');
}

export function hasPersonalSpaceInvitation(space: Space, actorId: string, now = Date.now()) {
  if (canEnter(space, actorId)) return true;
  return space.access[actorId] === 'invite' && space.events.some(event => event.grantEntry === true &&
    event.actorId === space.ownerId && event.knownBy.includes(actorId) && event.at <= now && now - event.at < 5 * 60_000);
}

export function manualSpacePresenceProblem(space: Space, room: SpaceRoom, charId: string, situation: LifeSituation) {
  const char = situation.allCharacters.find(char => char.id === charId);
  if (!char || !canVisitAsPersonalSpaceCharacter(char)) return '这个角色目前无法来到此处';
  if (space.archived || space.ownerId !== charId && space.access[charId] === 'deny' || !canSeeRoom(space, room, charId) ||
      spaceOwnerBlocks(space, char, situation.allCharacters)) return '这个角色没有此房间的来访权限';
}

export async function setPersonalSpacePresence(spaceId: string, roomId: string, charId: string, state: 'here' | 'away' | 'auto', signal?: AbortSignal): Promise<void> {
  const initial = await readLifeSituation(new Date(), [charId]);
  await mutateSpaces((spaces, { characters }) => {
    const { space, room } = roomAt(spaces, { spaceId, roomId });
    const now = Date.now();
    if (!hasPersonalSpaceInvitation(space, SELF, now) || !canSeeRoom(space, room, SELF)) throw new Error('你目前无法使用这个房间');
    const situation = { ...initial, allCharacters: characters, now };
    const override = activeManualPresence(space, charId, now);
    const actual = resolveLifeLocation(situation, charId, spaces);
    const put = new Map<string, Space>();
    const addEvent = (site: Space, stoppedAt: SpaceRoom, kind: 'enter' | 'leave') => {
      const next = put.get(site.id) ?? site;
      const seenByPlayer = site.id === spaceId && stoppedAt.id === roomId || playerIsInSpaceRoom(site.id, stoppedAt.id);
      const knownBy = [charId, ...(seenByPlayer ? [SELF] : []), ...occupants(situation, site.id, spaces, stoppedAt.id)
        .map(view => view.character.id).filter(id => id !== charId && !situation.blocked.has(id))];
      const text = kind === 'enter' ? `来到${stoppedAt.name}。` : `离开${stoppedAt.name}。`;
      put.set(site.id, { ...next, events: [...next.events, { id: createLocalId(), at: now, actorId: charId, roomId: stoppedAt.id, kind, text, knownBy, manual: true }] });
    };
    if (state === 'auto') {
      if (!override) return { put: [], value: undefined };
      const presence = { ...space.presence };
      delete presence[charId];
      const next = { ...space, presence };
      put.set(spaceId, next);
      const after = resolveLifeLocation(situation, charId, spaces.map(site => site.id === spaceId ? next : site));
      if (actual?.manual === 'here' && actual.spaceId === spaceId) {
        const previousRoom = space.rooms.find(entry => entry.id === actual.roomId);
        if (previousRoom && (after?.spaceId !== spaceId || after.roomId !== previousRoom.id)) addEvent(space, previousRoom, 'leave');
      }
      if (after && (!actual || after.spaceId !== actual.spaceId || after.roomId !== actual.roomId)) {
        const arrived = put.get(after.spaceId) ?? spaces.find(site => site.id === after.spaceId);
        const entered = arrived?.rooms.find(entry => entry.id === after.roomId);
        if (arrived && entered) put.set(arrived.id, rememberRoomEntrance(arrived, entered, charId, now, after.scheduleKey));
      }
      return { put: [...put.values()], value: undefined };
    }
    const problem = manualSpacePresenceProblem(space, room, charId, situation);
    if (problem) throw new Error(problem);
    if (state === 'away' && actual?.spaceId === spaceId && actual.roomId !== roomId) throw new Error('请到这个角色所在的房间后再设为离场');
    if (override?.manual === state && (state === 'away' || override.roomId === roomId)) return { put: [], value: undefined };
    const matched = actual?.spaceId === spaceId && actual.roomId === roomId;
    if (state === 'here') for (const other of clearOtherPositions(spaces, spaceId, charId, now)) put.set(other.id, other);
    put.set(spaceId, { ...space, presence: { ...space.presence, [charId]: {
      roomId, until: now + SPACE_PRESENCE_DURATION, manual: state,
      ...(state === 'here' && !canEnter(space, charId) ? { invited: true as const } : {}),
      ...(state === 'here' && matched && actual?.itemId ? { itemId: actual.itemId } : {}),
    } } });
    if (state === 'away' && matched) addEvent(space, room, 'leave');
    if (state === 'here' && !matched) {
      const previousSpace = actual && spaces.find(site => site.id === actual.spaceId);
      const previousRoom = previousSpace?.rooms.find(entry => entry.id === actual?.roomId);
      if (previousSpace && previousRoom) addEvent(previousSpace, previousRoom, 'leave');
      addEvent(space, room, 'enter');
    }
    if (state === 'here' && (!matched || !space.roomImpressions?.some(view => view.charId === charId && view.roomId === roomId))) {
      put.set(spaceId, rememberRoomEntrance(put.get(spaceId)!, room, charId, now, actual?.source === 'schedule' && matched ? actual.scheduleKey : undefined));
    }
    return { put: [...put.values()], value: undefined };
  }, signal);
}

export async function invitePersonalSpaceCharacter(spaceId: string, roomId: string, charId: string, signal?: AbortSignal) {
  const situation = await readLifeSituation(new Date(), [charId]);
  if (situation.blocked.has(charId)) throw new Error('这个角色正在忙，暂时不能过来');
  await mutateSpaces((spaces, { characters }) => {
    const { space, room } = roomAt(spaces, { spaceId, roomId });
    const char = characters.find(char => char.id === charId);
    if (!char || !canVisitAsPersonalSpaceCharacter(char)) throw new Error('这个角色目前无法来到此处');
    if (!hasPersonalSpaceInvitation(space, SELF) || !canSeeRoom(space, room, SELF)) throw new Error('你目前无法使用这个房间');
    const guest = space.access[charId] === 'invite';
    if (guest && space.ownerId !== SELF) throw new Error('需邀请的来宾由空间主人邀请');
    if ((!canEnter(space, charId) && !guest) || !canSeeRoom(space, room, charId) ||
        spaceOwnerBlocks(space, char, characters)) throw new Error('这个角色没有此房间的来访权限');
    const at = Date.now();
    const fresh = { ...situation, allCharacters: characters, now: at };
    const current = resolveLifeLocation(fresh, charId, spaces);
    if (activeManualPresence(space, charId, at)?.manual === 'away') throw new Error('这个角色在此空间已设为离场');
    if (current?.spaceId === spaceId && current.roomId === roomId && current.source === 'present') {
      const exists = space.roomImpressions?.some(view => view.charId === charId && view.roomId === roomId);
      return { put: exists ? [] : [rememberRoomEntrance(space, room, charId, at)], value: undefined };
    }
    if (current?.manual === 'here') throw new Error('这个角色已手动安排在另一处');
    const knownBy = [SELF, charId, ...occupants(fresh, space.id, spaces, roomId)
      .map(view => view.character.id).filter(id => id !== charId && !situation.blocked.has(id))];
    const arrived: SpaceEvent = { id: createLocalId(), at, actorId: charId, roomId, kind: 'enter', text: `应邀来到${room.name}。`, knownBy };
    const others = clearOtherPositions(spaces, spaceId, charId, at);
    const next = { ...space, events: [...space.events, arrived], presence: { ...space.presence, [charId]: {
      roomId, until: at + SPACE_PRESENCE_DURATION, ...(guest ? { invited: true as const } : {}),
    } } };
    return { put: [rememberRoomEntrance(next, room, charId, at, current?.spaceId === spaceId && current.roomId === roomId ? current.scheduleKey : undefined), ...others], value: undefined };
  }, signal);
}

export async function discoverPersonalSpaceNotes(spaceId: string, roomId: string, itemId: string, page: number, signal?: AbortSignal) {
  return mutateSpaces(spaces => {
    const { space, room } = roomAt(spaces, { spaceId, roomId });
    const item = room.items.find(item => item.id === itemId);
    if (!item || !['book', 'scroll', 'board'].includes(item.kind) || !hasPersonalSpaceInvitation(space, SELF) ||
        !canSeeRoom(space, room, SELF) || !canUseItem(space, item, SELF) || !Number.isInteger(page) || page < 0 ||
        page >= Math.max(1, item.pages?.length ?? 0)) throw new Error('这页暂不可用');
    const notes: SpaceEvent[] = [];
    let changed = false;
    const events = space.events.map(event => {
      if ((event.kind !== 'note' && event.kind !== 'reply') || event.roomId !== roomId || event.itemId !== itemId || event.page !== page) return event;
      const seen = event.knownBy.includes(SELF) ? event : { ...event, knownBy: [...event.knownBy, SELF] };
      if (seen !== event) changed = true;
      notes.push(seen);
      return seen;
    });
    return { put: changed ? [{ ...space, events }] : [], value: notes };
  }, signal);
}

