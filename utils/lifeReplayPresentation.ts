import type { CharacterProfile, LifeReplaySession, LifeReplayTurn } from '../types';
import { replayBeats } from './lifeReplay';

export interface ReplayPassage {
  id: string;
  turnId: string;
  label: string;
  kind: 'scene' | 'user' | 'character' | 'private' | 'past' | 'npc';
  text: string;
  speakerId?: string;
}

/** A reading projection of saved turns. It never alters the transcript or creates new turns. */
export function lifeReplayPassages(session: LifeReplaySession, charName: string, userName: string): ReplayPassage[] {
  const passages: ReplayPassage[] = [];
  const add = (turn: LifeReplayTurn, kind: ReplayPassage['kind'], label: string, text?: string, speakerId?: string) => {
    if (text?.trim()) passages.push({ id: `${turn.id}-${passages.length}`, turnId: turn.id, kind, label, text: text.trim(), speakerId });
  };
  session.turns.forEach((turn, index) => {
    if (index === 0) add(turn, 'scene', '开场', session.blueprint.openingScene);
    if (turn.pastSelfMode && turn.pastSelfMode !== (session.turns[index - 1]?.pastSelfMode ?? 'then')) {
      add(turn, 'scene', '过去的我的认知', turn.pastSelfMode === 'later' ? '从这一幕起，也能知道后来发生的事。' : '从这一幕起，只知道当时及以前的事。');
    }
    if (turn.kind === 'interaction') add(turn, 'user', userName || '现在的我', turn.userAction);
    add(turn, 'scene', '旁白', turn.world.narrative);
    for (const beat of replayBeats(turn, { id: session.charId || '', name: charName })) {
      const { id, name } = beat.speaker;
      add(turn, 'character', name, beat.action, id);
      add(turn, 'character', `${name}说`, beat.speech && `“${beat.speech}”`, id);
      add(turn, 'private', `${name}的未说出口的感受`, beat.perception, id);
    }
    add(turn, 'past', session.blueprint.pastSelf.label, turn.world.pastSelfReaction);
    add(turn, 'past', `${session.blueprint.pastSelf.label}说`, turn.world.pastSelfSpeech && `“${turn.world.pastSelfSpeech}”`);
    turn.world.npcBeats.forEach(npc => {
      add(turn, 'npc', npc.name, npc.action);
      add(turn, 'npc', `${npc.name}说`, npc.speech && `“${npc.speech}”`);
    });
    add(turn, 'scene', '走向变化', turn.world.directionChange);
  });
  return passages;
}

const firstSprite = (sprites?: Record<string, string>): string | undefined => {
  if (!sprites) return undefined;
  for (const key of ['normal', 'default', 'happy', 'shy', 'sad', 'angry']) if (sprites[key]) return sprites[key];
  return Object.entries(sprites).find(([key, value]) => key !== 'chibi' && Boolean(value))?.[1];
};

/** Match DateSession's active skin preference, then its default sprite, then the profile avatar. */
export function lifeReplayPortrait(char: CharacterProfile): { value?: string; isAvatar: boolean } {
  const activeSkin = char.dateSkinSets?.find(skin => skin.id === char.activeSkinSetId);
  const sprite = firstSprite(activeSkin?.sprites) || firstSprite(char.sprites);
  return sprite ? { value: sprite, isAvatar: false } : { value: char.avatar || undefined, isAvatar: true };
}
