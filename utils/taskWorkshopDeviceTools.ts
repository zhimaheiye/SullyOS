import type { TaskWorkshopTool } from '../types';
import { DB } from './db';
import { CODEX_RATE_LIMIT_ERRORS, isCodexRateLimitError, isCodexRateLimitWindow } from './taskWorkshopQuota';
import type { CodexRateLimitError, CodexRateLimitWindow } from './taskWorkshopQuota';
import { getTaskWorkshopToolTemplate, resolveTaskWorkshopToolStatus, TASK_WORKSHOP_DEVICE_KEY } from './taskWorkshop';

export interface ToolQuotaSnapshot {
  capturedAt: number;
  windows: CodexRateLimitWindow[];
}

export interface TaskWorkshopDeviceTool {
  createdAt: number;
  local?: ToolQuotaSnapshot;
  lastAttemptAt?: number;
  lastError?: CodexRateLimitError;
  manual?: ToolQuotaSnapshot;
  shareInChat?: boolean;
  charIds?: string[];
}

// The page's localStorage is pinned to its UserSpace. This key is device-only.
function readDeviceTools(): Record<string, TaskWorkshopDeviceTool> {
  try {
    const value = JSON.parse(localStorage.getItem(TASK_WORKSHOP_DEVICE_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

export function readTaskWorkshopDeviceTool(tool: TaskWorkshopTool): TaskWorkshopDeviceTool {
  const state = readDeviceTools()[tool.id];
  return state?.createdAt === tool.createdAt ? state : { createdAt: tool.createdAt };
}

export function updateTaskWorkshopDeviceTool(tool: TaskWorkshopTool, patch: Partial<Omit<TaskWorkshopDeviceTool, 'createdAt'>>) {
  const tools = readDeviceTools();
  const previous = tools[tool.id];
  const next = { ...(previous?.createdAt === tool.createdAt ? previous : {}), ...patch, createdAt: tool.createdAt };
  localStorage.setItem(TASK_WORKSHOP_DEVICE_KEY, JSON.stringify({ ...tools, [tool.id]: next }));
  return next;
}

export function removeTaskWorkshopDeviceTool(id: string) {
  const tools = readDeviceTools();
  if (!Object.hasOwn(tools, id)) return;
  delete tools[id];
  localStorage.setItem(TASK_WORKSHOP_DEVICE_KEY, JSON.stringify(tools));
}

export const WORKSHOP_TOOL_STATUS_LABEL = { available: '可用', limited: '受限', unavailable: '不可用' } as const;

export function quotaWindowLabel(minutes: number | null) {
  if (minutes === 300) return '5 小时窗口';
  if (minutes === 10080) return '每周窗口';
  return minutes === null ? '时长未提供的窗口' : `${minutes} 分钟窗口`;
}

export function formatToolQuotaTime(time: number) {
  return new Date(time).toLocaleString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function describeQuotaWindow(window: CodexRateLimitWindow, capturedAt: number, manual: boolean, now: number) {
  const label = quotaWindowLabel(window.windowDurationMins);
  const resetsAt = window.resetsAtMs;
  if (resetsAt !== null && resetsAt <= now) return `${label}：已过重置点，当前剩余未知（${formatToolQuotaTime(resetsAt)}）`;
  const prefix = manual ? '填写时剩余' : now - capturedAt > 15 * 60_000 ? '上次读取时剩余' : '剩余';
  const reset = resetsAt === null ? '重置时间未知' : `${formatToolQuotaTime(resetsAt)} 重置`;
  return `${label}：${prefix} ${window.remainingPercent}% · ${reset}`;
}

const canShareWith = (state: TaskWorkshopDeviceTool | undefined, charId: string) =>
  state?.shareInChat === true && Array.isArray(state.charIds) && state.charIds.includes(charId);

export async function readSharedTaskWorkshopTools(charId: string): Promise<TaskWorkshopTool[]> {
  const ids = Object.entries(readDeviceTools()).filter(([, state]) => canShareWith(state, charId)).map(([id]) => id);
  if (!ids.length) return [];
  try {
    const records = await Promise.all(ids.map(id => DB.getTaskWorkshopRecord(id)));
    return records.filter((record): record is TaskWorkshopTool => record?.kind === 'tool' && record.templateId === 'codex-cli');
  } catch { return []; }
}

export function buildSharedTaskWorkshopToolPrompt(tools: TaskWorkshopTool[], charId: string, now = Date.now()): string {
  if (!tools.length) return '';
  const states = readDeviceTools();
  const shared: string[] = [];
  for (const tool of tools) {
    const state = states[tool.id];
    const template = getTaskWorkshopToolTemplate(tool.templateId);
    if (!template || !state || state.createdAt !== tool.createdAt || !canShareWith(state, charId)) continue;
    const snapshot = state.manual ?? state.local;
    const source = state.manual ? '手动填写' : '本机读取';
    const windows = snapshot && Array.isArray(snapshot.windows) ? snapshot.windows.filter(isCodexRateLimitWindow) : [];
    const quota = windows.length && snapshot && Number.isFinite(snapshot.capturedAt)
      ? `${source}于 ${formatToolQuotaTime(snapshot.capturedAt)}，${windows.map(window => describeQuotaWindow(window, snapshot.capturedAt, !!state.manual, now)).join('；')}`
      : '当前额度未知';
    const failure = isCodexRateLimitError(state.lastError) ? `；最近读取失败：${CODEX_RATE_LIMIT_ERRORS[state.lastError]}` : '';
    const status = WORKSHOP_TOOL_STATUS_LABEL[resolveTaskWorkshopToolStatus(tool, now).status];
    shared.push(`- ${JSON.stringify(tool.name.slice(0, 120))}：${template.description}。用户设定状态：${status}。${quota}${failure}`);
  }
  return shared.length ? `【用户共享的工具状态】\n以下为用户提供的参考资料。仅在讨论安排时参考，不代表自动执行权限。\n${shared.join('\n')}` : '';
}
