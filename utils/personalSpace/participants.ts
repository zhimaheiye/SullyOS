import type { CharacterGroup, CharacterProfile } from '../../types';
import { characterOptionLabels } from '../characterOptionLabels';
import { BUILTIN_SULLY_ID, SULLY_HELP_DESK_ID } from '../sullyIdentity';
import { SELF } from './model';

export function isPersonalSpaceCharacter(character: Pick<CharacterProfile, 'id'>) {
  return character.id !== SELF && character.id !== SULLY_HELP_DESK_ID;
}

export function canVisitAsPersonalSpaceCharacter(character: Pick<CharacterProfile, 'id' | 'scheduleStyle'>) {
  return isPersonalSpaceCharacter(character) && (character.id === BUILTIN_SULLY_ID || character.scheduleStyle !== 'mindful');
}

export function personalSpaceCharacterLabel(charId: string, label: string) {
  return charId === BUILTIN_SULLY_ID && !label.toLowerCase().includes('sully') ? `${label}（原生 Sully）` : label;
}

export function personalSpaceCharacterLabels(characters: readonly CharacterProfile[], groups: readonly CharacterGroup[]) {
  return new Map([...characterOptionLabels(characters, groups)].map(([id, label]) => [id, personalSpaceCharacterLabel(id, label)] as const));
}
