import type { CharacterProfile, ScheduleSlot } from '../../types';
import { DB } from '../db';
import { isScheduleFeatureOn } from '../scheduleFeature';
import { getCurrentScheduleSlotIndex, getScheduleDateKey } from '../scheduleTime';
import { canBeInRoom, spaceOwnerBlocks } from './lifePerception';
import { canEnter, canSeeRoom, type Space } from './model';
import { canVisitAsPersonalSpaceCharacter } from './participants';
import { rememberRoomEntrance } from './roomImpression';
import { resolveIndoorScheduleLocation } from './lifeSchedule';
import { listSpaces, mutateSpaces } from './store';

interface ActualPosition {
  spaceId: string;
  roomId: string;
  itemId?: string;
  source: 'present' | 'schedule';
  manual?: 'here';
  scheduleKey?: string;
}

export function activeManualPresence(space: Space, charId: string, now: number) {
  const presence = space.presence[charId];
  return presence?.manual && presence.until > now ? presence : undefined;
}

export function isAwayFromSpace(space: Space, charId: string, now: number) {
  const presence = space.presence[charId];
  return !!presence && presence.until > now && (presence.manual === 'away' || presence.departed === true);
}

export function clearOtherPositions(spaces: Space[], spaceId: string, charId: string, now: number) {
  return spaces.filter(other => other.id !== spaceId && other.presence[charId] && !isAwayFromSpace(other, charId, now))
    .map(other => {
      const presence = { ...other.presence };
      delete presence[charId];
      return { ...other, presence };
    });
}

export function resolveLifeLocation(situation: LifeSituation, charId: string, spaces = situation.spaces): ActualPosition | undefined {
  const character = situation.allCharacters.find(char => char.id === charId);
  if (!character || !canVisitAsPersonalSpaceCharacter(character)) return;
  const actual = spaces.flatMap(space => {
    const presence = space.presence[charId];
    const room = presence && space.rooms.find(room => room.id === presence.roomId);
    return presence && !isAwayFromSpace(space, charId, situation.now) && presence.until > situation.now && room &&
      canBeInRoom(space, room, charId, situation.now) && !spaceOwnerBlocks(space, character, situation.allCharacters) ? [{ space, presence }] : [];
  }).sort((a, b) => Number(b.presence.manual === 'here') - Number(a.presence.manual === 'here') || b.presence.until - a.presence.until)[0];
  if (actual) return { spaceId: actual.space.id, roomId: actual.presence.roomId, itemId: actual.presence.itemId, source: 'present',
    ...(actual.presence.manual === 'here' ? { manual: 'here' as const } : {}) };
  if (character.scheduleStyle === 'mindful') return;
  const slot = situation.plans.get(charId);
  const link = slot?.personalSpace;
  if (!slot || !link) return;
  const space = spaces.find(space => space.id === link.spaceId);
  const room = space?.rooms.find(room => room.id === link.roomId);
  if (!space || space.archived || !room || isAwayFromSpace(space, charId, situation.now) ||
      !canEnter(space, charId) || !canSeeRoom(space, room, charId) || spaceOwnerBlocks(space, character, situation.allCharacters)) return;
  if (slot.homePosition?.kind === 'home') {
    if (slot.homePosition.roomId !== room.homeRoomId) return;
  } else if (slot.realPlace || slot.lifePlaceId) return;
  return { spaceId: space.id, roomId: room.id, source: 'schedule', scheduleKey: situation.scheduleKeys?.get(charId) };
}

const scheduleBusy = /睡觉|睡眠|已睡|入睡|上课|开会|会议|考试|手术|值班|驾驶|航班/;

export interface LifeSituation {
  spaces: Space[];
  characters: CharacterProfile[];
  allCharacters: CharacterProfile[];
  plans: Map<string, ScheduleSlot>;
  scheduleKeys?: Map<string, string>;
  blocked: Set<string>;
  now: number;
}

export async function readLifeSituation(at = new Date(), additionalCharacters: readonly string[] = [],
    observation?: { spaces: Space[]; charId?: string }): Promise<LifeSituation> {
  const [spaces, all] = await Promise.all([observation?.spaces ?? listSpaces(), DB.getAllCharacters()]);
  const characters = all.filter(char => (!observation?.charId || observation.charId === char.id) &&
    canVisitAsPersonalSpaceCharacter(char) && (additionalCharacters.includes(char.id) ||
    spaces.some(space => space.rooms.some(room => canBeInRoom(space, room, char.id, at.getTime())))));
  const plans = new Map<string, ScheduleSlot>(), blocked = new Set<string>(), scheduleKeys = new Map<string, string>();
  await Promise.all(characters.map(async char => {
    const date = getScheduleDateKey(char, at);
    const schedule = isScheduleFeatureOn(char) ? await DB.getDailySchedule(char.id, date) : null;
    const slots = schedule && getScheduleDateKey(char, new Date(schedule.generatedAt)) === date ? schedule.slots : [];
    const currentIndex = getCurrentScheduleSlotIndex(slots, char, at);
    const rawSlot = slots[currentIndex];
    const slot = rawSlot && { ...rawSlot, personalSpace: resolveIndoorScheduleLocation(char, rawSlot, spaces, all) };
    if (slot) {
      plans.set(char.id, slot);
      const link = slot.personalSpace;
      if (link) {
        let arrival = currentIndex;
        while (arrival > 0) {
            const previous = resolveIndoorScheduleLocation(char, slots[arrival - 1], spaces, all);
            if (previous?.spaceId !== link.spaceId || previous.roomId !== link.roomId) break;
            arrival--;
        }
        scheduleKeys.set(char.id, `${date}/${slots[arrival].startTime}`);
      }
    }
    if (!observation && slot && scheduleBusy.test(slot.activity)) blocked.add(char.id);
  }));
  return { spaces, characters, allCharacters: all, plans, scheduleKeys, blocked, now: at.getTime() };
}

/** Observe only a currently resolved position. Ended schedule slots and old visit events are historical. */
export async function captureCurrentRoomImpressions(situation: LifeSituation, signal?: AbortSignal, onlySpaceId?: string) {
  const observed = situation.characters.flatMap(character => {
    const position = resolveLifeLocation(situation, character.id);
    if (!position || onlySpaceId && position.spaceId !== onlySpaceId) return [];
    const space = situation.spaces.find(entry => entry.id === position.spaceId);
    const prior = space?.roomImpressions?.find(view => view.charId === character.id && view.roomId === position.roomId);
    if (position.source === 'schedule' ? !position.scheduleKey || prior?.scheduleKey === position.scheduleKey : !!prior) return [];
    return [{ charId: character.id, position }];
  });
  if (!observed.length) return situation;
  const spaces = await mutateSpaces((rows, { characters }) => {
    const now = Date.now();
    const fresh = { ...situation, spaces: rows, allCharacters: characters, now };
    const put = new Map<string, Space>();
    for (const { charId, position } of observed) {
      const actual = resolveLifeLocation(fresh, charId);
      if (!actual || actual.spaceId !== position.spaceId || actual.roomId !== position.roomId ||
          actual.source !== position.source || actual.source === 'schedule' && Math.floor(now / 60_000) !== Math.floor(situation.now / 60_000)) continue;
      const site = put.get(actual.spaceId) ?? rows.find(row => row.id === actual.spaceId);
      const room = site?.rooms.find(entry => entry.id === actual.roomId);
      if (!site || !room || actual.source === 'present' &&
          site.roomImpressions?.some(view => view.charId === charId && view.roomId === room.id)) continue;
      const result = rememberRoomEntrance(site, room, charId, now, actual.scheduleKey);
      if (result !== site) put.set(site.id, result);
    }
    return { put: [...put.values()], value: rows.map(row => {
      const next = put.get(row.id);
      return next ? { ...next, revision: row.revision + 1 } : row;
    }) };
  }, signal);
  return { ...situation, spaces };
}

export function occupants(situation: LifeSituation, spaceId: string, spaces = situation.spaces, roomId?: string) {
  const site = spaces.find(space => space.id === spaceId);
  if (!site || site.archived) return [];
  return situation.allCharacters.flatMap(character => {
    if (!site.presence[character.id] && situation.plans.get(character.id)?.personalSpace?.spaceId !== spaceId) return [];
    const position = resolveLifeLocation(situation, character.id, spaces);
    if (!position || position.spaceId !== spaceId || (roomId && position.roomId !== roomId)) return [];
    return [{ character, roomId: position.roomId, itemId: position.itemId, source: position.source }];
  });
}

export async function readLifePresence(spaceId: string, now = new Date()) {
  return occupants(await readLifeSituation(now), spaceId);
}
