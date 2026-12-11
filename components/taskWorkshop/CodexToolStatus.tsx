import React, { useEffect, useRef, useState } from 'react';
import type { CharacterProfile, TaskWorkshopTool } from '../../types';
import { DB } from '../../utils/db';
import { canUseLocalChatBridge, CODEX_RATE_LIMIT_ERRORS, fetchCodexRateLimits, isCodexRateLimitError, isCodexRateLimitWindow } from '../../utils/taskWorkshopQuota';
import type { CodexRateLimitWindow } from '../../utils/taskWorkshopQuota';
import {
  describeQuotaWindow, formatToolQuotaTime, quotaWindowLabel, readTaskWorkshopDeviceTool, updateTaskWorkshopDeviceTool,
} from '../../utils/taskWorkshopDeviceTools';
import type { TaskWorkshopDeviceTool } from '../../utils/taskWorkshopDeviceTools';
import { TASK_WORKSHOP_DEVICE_KEY } from '../../utils/taskWorkshop';

const actionClass = 'rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 disabled:opacity-40';
const inputClass = 'mt-1 w-full min-w-0 rounded-lg bg-slate-50 px-2 py-2 text-sm text-slate-800 ring-1 ring-emerald-100';

function dateTimeInputValue(time: number | null | undefined) {
  if (!time) return '';
  const date = new Date(time);
  return new Date(time - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function CodexToolStatus({ tool, characters }: { tool: TaskWorkshopTool; characters: CharacterProfile[] }) {
  const [state, setState] = useState(() => readTaskWorkshopDeviceTool(tool));
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [now, setNow] = useState(Date.now);
  const request = useRef<AbortController | null>(null);
  const localAvailable = canUseLocalChatBridge();
  const snapshot = state.manual ?? state.local;

  useEffect(() => {
    const abort = () => request.current?.abort();
    const onStorage = (event: StorageEvent) => {
      if (event.key === TASK_WORKSHOP_DEVICE_KEY || event.key === null) setState(readTaskWorkshopDeviceTool(tool));
    };
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    window.addEventListener('pagehide', abort);
    window.addEventListener('storage', onStorage);
    return () => {
      abort();
      request.current = null;
      window.clearInterval(timer);
      window.removeEventListener('pagehide', abort);
      window.removeEventListener('storage', onStorage);
    };
  }, [tool.id, tool.createdAt]);

  const save = (patch: Partial<Omit<TaskWorkshopDeviceTool, 'createdAt'>>) => {
    try {
      setState(updateTaskWorkshopDeviceTool(tool, patch));
      setSaveError('');
      return true;
    } catch {
      setSaveError('无法保存本机工具设置，请检查浏览器存储。');
      return false;
    }
  };

  const refresh = async () => {
    if (request.current || !localAvailable) return;
    const lastAttemptAt = Date.now();
    if (!save({ lastAttemptAt, lastError: undefined })) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      let patch: Partial<TaskWorkshopDeviceTool>;
      try {
        const windows = await fetchCodexRateLimits(controller.signal);
        patch = { local: { capturedAt: Date.now(), windows }, lastError: undefined };
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        patch = { lastError: isCodexRateLimitError(code) ? code : 'unknown' };
      }
      if (controller.signal.aborted) return;
      const current = await DB.getTaskWorkshopRecord(tool.id);
      if (controller.signal.aborted || current?.kind !== 'tool' || current.templateId !== 'codex-cli' || current.createdAt !== tool.createdAt) return;
      if (readTaskWorkshopDeviceTool(tool).lastAttemptAt === lastAttemptAt) save(patch);
    } catch {
      if (!controller.signal.aborted) setSaveError('无法确认当前工具，读取结果未保存。');
    } finally {
      if (request.current === controller) { request.current = null; setLoading(false); }
    }
  };

  const toggleCharacter = (id: string) => {
    const current = readTaskWorkshopDeviceTool(tool);
    if (!current.shareInChat) return;
    const ids = current.charIds ?? [];
    save({ charIds: ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id] });
  };

  return <section className="mt-6 space-y-4 rounded-2xl bg-white p-4 ring-1 ring-emerald-100">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-black text-slate-900">本机额度与聊天共享</h3>
      <button type="button" onClick={() => void refresh()} disabled={!localAvailable || loading} className={actionClass}>{loading ? '读取中…' : '读取本机额度'}</button>
    </div>
    <div className="space-y-1.5 text-xs leading-5 text-slate-600" aria-live="polite">
      {!localAvailable && <p>{CODEX_RATE_LIMIT_ERRORS.bridge_unavailable}</p>}
      <p>上次成功读取 {state.local ? formatToolQuotaTime(state.local.capturedAt) : '暂无'}</p>
      {state.manual && <p>当前来源：手动填写 · {formatToolQuotaTime(state.manual.capturedAt)}</p>}
      {snapshot?.windows.length ? <ul className="space-y-1">
        {snapshot.windows.map((window, index) => <li key={index}>{describeQuotaWindow(window, snapshot.capturedAt, !!state.manual, now)}</li>)}
      </ul> : <p>{snapshot ? '本机读数未提供额度窗口。' : '暂无额度读数。'}</p>}
      {state.lastError && <p className="text-amber-800">{state.lastAttemptAt ? `${formatToolQuotaTime(state.lastAttemptAt)} · ` : ''}{CODEX_RATE_LIMIT_ERRORS[state.lastError]}</p>}
    </div>
    {!editing && <div className="flex flex-wrap gap-2">
      <button type="button" className={actionClass} onClick={() => setEditing(true)}>{state.manual ? '编辑手动额度' : '手动填写／覆盖额度'}</button>
      {state.manual && <button type="button" className={actionClass} onClick={() => save({ manual: undefined })}>恢复使用本机读数</button>}
    </div>}
    {editing && <ManualQuotaForm snapshot={snapshot} onCancel={() => setEditing(false)} onSave={windows => {
      if (save({ manual: { capturedAt: Date.now(), windows } })) setEditing(false);
    }} />}
    {saveError && <p role="alert" className="text-xs text-rose-700">{saveError}</p>}
    <div className="border-t border-emerald-100 pt-4">
      <label className="flex items-center justify-between gap-3 text-sm font-bold text-slate-800">
        在普通私聊中共享给角色
        <input type="checkbox" role="switch" checked={state.shareInChat === true} onChange={event => save({ shareInChat: event.target.checked })} className="h-5 w-5 shrink-0 accent-emerald-700" />
      </label>
      <p className="mt-1 text-xs leading-5 text-slate-500">开启后，和获授权角色普通私聊时，当前选中的聊天模型会收到工具与额度摘要。</p>
      {state.shareInChat && <fieldset className="mt-2 flex flex-wrap gap-2">
        <legend className="mb-2 text-xs font-bold text-slate-700">授权角色</legend>
        {characters.length ? characters.map(char => <label key={char.id} className="flex max-w-full items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-2 text-xs text-slate-800">
          <input type="checkbox" checked={state.charIds?.includes(char.id) ?? false} onChange={() => toggleCharacter(char.id)} className="shrink-0 accent-emerald-700" />
          <span className="truncate">{char.name}</span>
        </label>) : <p className="text-xs text-slate-500">当前用户空间还没有角色。</p>}
      </fieldset>}
    </div>
  </section>;
}

function ManualQuotaForm({ snapshot, onCancel, onSave }: {
  snapshot?: { windows: CodexRateLimitWindow[] };
  onCancel: () => void;
  onSave: (windows: CodexRateLimitWindow[]) => void;
}) {
  const [rows, setRows] = useState(() => {
    const windows = snapshot?.windows ?? [];
    const durations = new Set<number | null>([300, 10080, ...windows.map(window => window.windowDurationMins)]);
    return [...durations].map(minutes => {
      const previous = windows.find(window => window.windowDurationMins === minutes);
      return { minutes, percent: previous ? String(previous.remainingPercent) : '', reset: dateTimeInputValue(previous?.resetsAtMs) };
    });
  });
  const [error, setError] = useState('');
  return <form className="space-y-3" onSubmit={event => {
    event.preventDefault();
    const windows = rows.filter(row => row.percent.trim()).map(row => ({
      windowDurationMins: row.minutes, remainingPercent: Number(row.percent), resetsAtMs: row.reset ? new Date(row.reset).getTime() : null,
    }));
    if (!windows.length) { setError('请填写至少一个窗口的剩余百分比。'); return; }
    if (!windows.every(isCodexRateLimitWindow)) { setError('请检查剩余百分比和重置时间。'); return; }
    onSave(windows);
  }}>
    {rows.map(row => <fieldset key={String(row.minutes)} className="grid gap-2 rounded-xl bg-emerald-50/50 p-3 sm:grid-cols-2">
      <legend className="text-xs font-bold text-slate-700">{quotaWindowLabel(row.minutes)}</legend>
      <label className="min-w-0 text-xs text-slate-600">剩余额度（%）<input type="number" min={0} max={100} step="any" value={row.percent} onChange={event => {
        const percent = event.target.value;
        setRows(prev => prev.map(item => item.minutes === row.minutes ? { ...item, percent } : item));
      }} className={inputClass} /></label>
      <label className="min-w-0 text-xs text-slate-600">重置时间（可选）<input type="datetime-local" value={row.reset} onChange={event => {
        const reset = event.target.value;
        setRows(prev => prev.map(item => item.minutes === row.minutes ? { ...item, reset } : item));
      }} className={inputClass} /></label>
    </fieldset>)}
    {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onCancel} className="px-3 py-2 text-xs font-bold text-slate-600">取消</button>
      <button type="submit" className="rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white">保存手动额度</button>
    </div>
  </form>;
}
