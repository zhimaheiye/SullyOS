import type { CharacterProfile, ScheduleSlot } from '../../types';
import { spaceOwnerBlocks } from './lifePerception';
import { canEnter, canSeeRoom, type Space } from './model';

/** A stored plan reference. Presence is resolved separately against the current room and permissions. */
export interface PersonalSpaceScheduleLink {
  spaceId: string;
  roomId: string;
  roomName: string;
}

interface IndoorCandidate extends PersonalSpaceScheduleLink {
  homeRoomId?: string;
}

function indoorScheduleCandidates(char: CharacterProfile, spaces: readonly Space[], characters: readonly CharacterProfile[]): IndoorCandidate[] {
  if (char.scheduleStyle === 'mindful') return [];
  return spaces.filter(space => !space.archived && canEnter(space, char.id) && !spaceOwnerBlocks(space, char, characters)).flatMap(space => {
    return space.rooms.flatMap(room => {
      if (!canSeeRoom(space, room, char.id)) return [];
      const homeRoomId = space.ownerId === char.id && room.homeRoomId && char.home3D?.rooms.some(item => item.id === room.homeRoomId) ? room.homeRoomId : undefined;
      return [{ spaceId: space.id, roomId: room.id, roomName: room.name.slice(0, 90), homeRoomId }];
    });
  });
}

/** Match an existing schedule locally. The model never receives room candidates. */
export function resolveIndoorScheduleLocation(
  char: CharacterProfile, slot: ScheduleSlot, spaces: readonly Space[], characters: readonly CharacterProfile[],
): PersonalSpaceScheduleLink | undefined {
  if (slot.realPlace || slot.lifePlaceId) return;
  const name = slot.location?.trim();
  const homePosition = slot.homePosition;
  const matches = indoorScheduleCandidates(char, spaces, characters).filter(candidate => {
    if (homePosition?.kind === 'home') return candidate.homeRoomId === homePosition.roomId;
    return !!name && candidate.roomName.trim() === name;
  });
  const candidate = slot.personalSpace
    ? matches.find(item => item.spaceId === slot.personalSpace?.spaceId && item.roomId === slot.personalSpace?.roomId)
    : matches.length === 1 ? matches[0] : undefined;
  if (!candidate) return;
  return { spaceId: candidate.spaceId, roomId: candidate.roomId, roomName: candidate.roomName };
}
