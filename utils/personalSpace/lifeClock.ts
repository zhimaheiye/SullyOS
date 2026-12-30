import type { SpaceLife, Space } from './model';
import { canEnter } from './model';
import { mutateSpaces } from './store';

export const DEFAULT_SPACE_LIFE: SpaceLife = { mode: 'off', minMinutes: 45, maxMinutes: 75, intervals: {}, nextAt: {} };
const RANDOM_CLOCK = '@random';

function randomDeadline(life: Pick<SpaceLife, 'minMinutes' | 'maxMinutes'>, now: number) {
  return now + Math.round((life.minMinutes + Math.random() * (life.maxMinutes - life.minMinutes)) * 60_000);
}

export function validActivityMinutes(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= 1440;
}

function lifeSettingsVersion(space: Pick<Space, 'access' | 'life'>) {
  const life = space.life ?? DEFAULT_SPACE_LIFE;
  return JSON.stringify([Object.entries(space.access).sort(), life.mode, life.minMinutes, life.maxMinutes, Object.entries(life.intervals).sort()]);
}

export async function savePersonalSpaceLife(spaceId: string, draft: SpaceLife, access: Space['access'], baseline: Pick<Space, 'access' | 'life'>, signal?: AbortSignal) {
  if (!validActivityMinutes(draft.minMinutes) || !validActivityMinutes(draft.maxMinutes) || draft.minMinutes > draft.maxMinutes ||
      Object.values(draft.intervals).some(value => !validActivityMinutes(value))) throw new Error('间隔应为 1 至 1440 分钟，最长须不少于最短');
  await mutateSpaces((spaces, { characters }) => {
    const space = spaces.find(space => space.id === spaceId && !space.archived);
    if (!space || lifeSettingsVersion(space) !== lifeSettingsVersion(baseline)) throw new Error('来往设置已有新变化，请重新打开设置');
    const mapped = Object.fromEntries(Object.entries(access).filter(([id]) => id === '@me' || characters.some(char => char.id === id)));
    const effective = { ...space, access: mapped };
    const intervals = Object.fromEntries(Object.entries(draft.intervals).filter(([id]) =>
      characters.some(char => char.id === id) && canEnter(effective, id)));
    const life: SpaceLife = { ...draft, intervals, nextAt: {}, failures: {} };
    const before = space.life ?? DEFAULT_SPACE_LIFE;
    const now = Date.now();
    if (life.mode === 'random' && Object.keys(intervals).length) {
      const unchanged = before.mode === life.mode && before.minMinutes === life.minMinutes && before.maxMinutes === life.maxMinutes;
      life.nextAt[RANDOM_CLOCK] = unchanged && before.nextAt[RANDOM_CLOCK] || randomDeadline(life, now);
    } else if (life.mode === 'individual') {
      for (const [id, minutes] of Object.entries(intervals)) {
        life.nextAt[id] = before.mode === life.mode && before.intervals[id] === minutes && before.nextAt[id] || now + minutes * 60_000;
      }
    }
    return { put: [{ ...effective, life }], value: undefined };
  }, signal);
}

export async function claimPersonalSpaceActivity(signal: AbortSignal) {
  return mutateSpaces((spaces, { characters }) => {
    const now = Date.now();
    const due: Array<{ spaceId: string; charId: string; dueAt: number }> = [];
    const put = spaces.flatMap(space => {
      const life = space.life;
      if (space.archived || !life || life.mode === 'off') return [];
      if (!validActivityMinutes(life.minMinutes) || !validActivityMinutes(life.maxMinutes) || life.minMinutes > life.maxMinutes) return [];
      const enabled = Object.keys(life.intervals).filter(id => validActivityMinutes(life.intervals[id]) &&
        canEnter(space, id) && (life.failures?.[id] ?? 0) < 3 && characters.some(char => char.id === id && char.scheduleStyle !== 'mindful'));
      if (!enabled.length) return [];
      const nextAt = { ...life.nextAt };
      if (life.mode === 'random') {
        const at = nextAt[RANDOM_CLOCK];
        if (!Number.isFinite(at) || at <= now) {
          if (at > 0) due.push({ spaceId: space.id, charId: enabled[Math.floor(Math.random() * enabled.length)], dueAt: at });
          nextAt[RANDOM_CLOCK] = randomDeadline(life, now);
        } else return [];
      } else {
        for (const id of enabled) {
          const at = nextAt[id];
          if (Number.isFinite(at) && at > now) continue;
          if (at > 0) due.push({ spaceId: space.id, charId: id, dueAt: at });
          nextAt[id] = now + life.intervals[id] * 60_000;
        }
        if (enabled.every(id => nextAt[id] === life.nextAt[id])) return [];
      }
      return [{ ...space, life: { ...life, nextAt } }];
    });
    // Coalesce missed rounds. Rotate equal deadlines so matching individual timers do not
    // always favour the first character. Leave recently due peers ready for the following tick.
    due.sort((a, b) => a.dueAt - b.dueAt);
    const tied = due.filter(entry=>entry.dueAt===due[0].dueAt);
    const first = tied[Math.floor(Math.random()*tied.length)];
    for (const pending of due) {
      if (pending===first || now-pending.dueAt>65_000) continue;
      const row = put.find(row=>row.id===pending.spaceId);
      if (!row?.life) continue;
      const key = row.life.mode==='random' ? RANDOM_CLOCK : pending.charId;
      row.life.nextAt[key] = now + 55_000;
    }
    return { put, value: first };
  }, signal);
}

export async function settlePersonalSpaceActivity(spaceId: string, charId: string, failed: boolean, signal: AbortSignal) {
  await mutateSpaces(spaces => {
    const space = spaces.find(space => space.id === spaceId && !space.archived);
    const life = space?.life;
    if (!space || !life || life.mode === 'off' || !life.intervals[charId]) return { put: [], value: undefined };
    const failures = (life.failures?.[charId] ?? 0);
    if (!failed && !failures) return { put: [], value: undefined };
    return { put: [{ ...space, life: { ...life, failures: { ...life.failures, [charId]: failed ? failures + 1 : 0 } } }], value: undefined };
  }, signal);
}
