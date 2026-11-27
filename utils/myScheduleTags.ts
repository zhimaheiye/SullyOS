import type { MyScheduleCustomTag, MyScheduleEntry, MyScheduleEntryTag, MyScheduleTag } from '../types';

export const MY_SCHEDULE_COLOR_PALETTE = {
  sky: { surface: '#DDEBFA', accent: '#6E9FD8', ink: '#264E78' },
  rose: { surface: '#F9DFE8', accent: '#E3789B', ink: '#713247' },
  lavender: { surface: '#E9E4F7', accent: '#A18FD3', ink: '#4D416F' },
  mint: { surface: '#DDF3ED', accent: '#64C5B0', ink: '#285F55' },
  amber: { surface: '#F8E8CA', accent: '#DBA653', ink: '#6F4D24' },
} as const;
export const MY_SCHEDULE_TAG_META = {
  study: { label: '学习', ...MY_SCHEDULE_COLOR_PALETTE.sky },
  entertainment: { label: '娱乐', ...MY_SCHEDULE_COLOR_PALETTE.rose },
  rest: { label: '休息', ...MY_SCHEDULE_COLOR_PALETTE.mint },
  sleep: { label: '睡眠', ...MY_SCHEDULE_COLOR_PALETTE.lavender },
} satisfies Record<MyScheduleTag, { label: string; surface: string; accent: string; ink: string }>;
export const MY_SCHEDULE_TAG_OPTIONS = (Object.keys(MY_SCHEDULE_TAG_META) as MyScheduleTag[])
  .map(value => ({ value, ...MY_SCHEDULE_TAG_META[value] }));
export const normalizeMyScheduleTag = (value: unknown): MyScheduleTag | undefined =>
  value === 'study' || value === 'entertainment' || value === 'rest' || value === 'sleep' ? value : undefined;
export const validCustomTagId = (value: unknown): value is MyScheduleCustomTag['id'] =>
  typeof value === 'string' && /^custom:[a-zA-Z0-9_-]{1,80}$/.test(value);
export function customTagDefinitions(value: unknown): MyScheduleCustomTag[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.filter((tag): tag is MyScheduleCustomTag => !!tag && validCustomTagId(tag.id)
    && typeof tag.label === 'string' && !!tag.label.trim() && tag.label.length <= 24
    && Object.prototype.hasOwnProperty.call(MY_SCHEDULE_COLOR_PALETTE, tag.color) && !seen.has(tag.id) && !!seen.add(tag.id))
    .map(tag => ({ id: tag.id, label: tag.label.trim(), color: tag.color }));
}
export function scheduleTagName(value: string): string {
  const label = value.trim();
  if (!label) throw new Error('请输入标签名称');
  if (label.length > 24) throw new Error('标签名称最多 24 个字符');
  if (/[\u0000-\u001f\u007f]/.test(label)) throw new Error('标签名称不能含控制字符');
  return label;
}
export function resolveMyScheduleTag(tag: unknown, snapshot?: unknown, definitions: unknown = []) {
  const builtin = normalizeMyScheduleTag(tag);
  if (builtin) return { value: builtin as MyScheduleEntryTag, ...MY_SCHEDULE_TAG_META[builtin] };
  if (!tag || typeof tag !== 'string') return undefined;
  const custom = [...customTagDefinitions([snapshot]), ...customTagDefinitions(definitions)].find(item => item.id === tag);
  return { value: tag as MyScheduleEntryTag, label: custom?.label || '其他标签',
    ...MY_SCHEDULE_COLOR_PALETTE[custom?.color || 'amber'] };
}
export function disabledScheduleTagIds(value: unknown): MyScheduleEntryTag[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is MyScheduleEntryTag => !!normalizeMyScheduleTag(id) || validCustomTagId(id)))] : [];
}
/** entries are display-only historical exceptions; new-choice callers must not pass all history. */
export function scheduleTagOptions(definitions: unknown, entries: MyScheduleEntry[] = [], disabled: unknown = []) {
  const removed = new Set(disabledScheduleTagIds(disabled));
  const options = new Map<MyScheduleEntryTag, ReturnType<typeof resolveMyScheduleTag>>();
  for (const tag of MY_SCHEDULE_TAG_OPTIONS) if (!removed.has(tag.value)) options.set(tag.value, tag);
  for (const tag of customTagDefinitions(definitions)) if (!removed.has(tag.id)) options.set(tag.id, resolveMyScheduleTag(tag.id, tag));
  for (const entry of entries) if (entry.tag && !options.has(entry.tag)) options.set(entry.tag, resolveMyScheduleTag(entry.tag, entry.tagSnapshot, definitions));
  return [...options.values()].filter((tag): tag is NonNullable<typeof tag> => !!tag);
}
