/** A separately selected pool for the existing auxiliary text tasks. */
import React, { useEffect, useRef, useState } from 'react';
import type { ApiPreset } from '../../types';
import ApiRotationModelPicker from './ApiRotationModelPicker';
import {
  DEFAULT_ROTATION_MAX_ATTEMPTS, MAX_ROTATION_ATTEMPTS, loadRotationSettings, mutateRotationSettings,
  normalizeRotationMaxAttempts, rotationConnectionProblem, rotationMemberProblem, secondaryApiRotation,
  subscribeRotation, validRotationMemberCount, type RotationGroup,
} from '../../utils/apiChannelRotation';

const emptyGroup = (): RotationGroup => ({ groupId: 'secondary-api-pool', unifiedName: '副 API 轮询池', members: [], maxAttempts: DEFAULT_ROTATION_MAX_ATTEMPTS });
const savedGroup = () => {
  const settings = loadRotationSettings('secondary');
  return settings.groups.find(group => group.groupId === settings.activeGroupId) || emptyGroup();
};

export default function SecondaryApiPoolSettings({ presets }: { presets: ApiPreset[] }) {
  const [draft, setDraft] = useState<RotationGroup>(savedGroup);
  const expected = useRef(JSON.stringify(loadRotationSettings('secondary')));
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const [, refresh] = useState(0);
  useEffect(() => subscribeRotation(() => refresh(value => value + 1), 'secondary'), []);
  const current = secondaryApiRotation(undefined, presets);
  const changedElsewhere = expected.current !== JSON.stringify(loadRotationSettings('secondary'));
  const pausedPresetIds = loadRotationSettings().disabledPresetIds ?? [];
  const count = validRotationMemberCount(draft, presets, 'secondary', pausedPresetIds);
  const selectModels = (presetId: string, models: string[]) => {
    setStatus('');
    setDraft(old => ({ ...old, members: [
      ...old.members.filter(member => member.presetId !== presetId),
      ...models.map(model => ({ presetId, confirmedActualModelId: model, modelScope: 'group' as const })),
    ] }));
  };
  const remove = (id: string) => setDraft(old => ({ ...old, members: old.members.filter(member => member.presetId !== id) }));
  const reload = () => {
    expected.current = JSON.stringify(loadRotationSettings('secondary'));
    setDraft(savedGroup()); setEditorVersion(value => value + 1); setStatus('已载入保存的池子');
  };
  const save = async () => {
    if (savingRef.current) return;
    if (draft.members.some(member => !member.confirmedActualModelId.trim())) {
      setStatus('请为每个已选渠道填写实际模型 ID'); return;
    }
    savingRef.current = true; setSaving(true);
    try {
      const next = await mutateRotationSettings(latest => {
        if (JSON.stringify(latest) !== expected.current) throw new Error('池子已在别处更改。请重新载入后编辑，当前草稿未覆盖。');
        return { enabled: true, mode: 'round-robin', activeGroupId: draft.groupId,
          groups: [{ ...draft, unifiedName: '副 API 轮询池' }] };
      }, 'secondary');
      expected.current = JSON.stringify(next); setDraft(next.groups[0]); setEditorVersion(value => value + 1);
      const { problem } = secondaryApiRotation(next, presets);
      setStatus(problem ? `已保存 · ${problem}` : '已保存 · 在下方为功能选择「副 API 轮询池」即可使用');
    } catch (error) { setStatus(error instanceof Error ? error.message : '池子保存失败'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  return <details className="rounded-xl border border-indigo-200 bg-white p-3">
    <summary className="cursor-pointer list-none">
      <strong className="text-sm text-indigo-700">副 API 轮询池</strong>
      <p className="mt-1 text-[11px] text-slate-500">{current.problem || '已就绪 · 按请求依次轮换'}</p>
    </summary>
    <div className="mt-3 space-y-3 border-t border-indigo-100 pt-3">
      <p className="text-xs text-slate-600">每个 API 预设算一个渠道。新请求和重试都先轮渠道，再次轮到同一渠道时使用它的下一个可用模型。保存后可为各项功能选择此池。</p>
      {!presets.length && <p className="text-xs text-amber-700">请先在主 API 设置中保存 API 预设，再回到这里选择。</p>}
      <fieldset disabled={saving} className="space-y-2">
        <legend className="mb-2 text-xs font-medium text-slate-700">预设与模型 · {count} 项有效</legend>
        {presets.map(preset => {
          const members = draft.members.filter(item => item.presetId === preset.id);
          const problem = rotationConnectionProblem(preset);
          return <div key={preset.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2">
            <strong className="break-all text-xs text-slate-700">{preset.name} · 已选 {members.length} 个模型</strong>
            {pausedPresetIds.includes(preset.id) && <span className="ml-1 text-[11px] text-amber-700">已在主 API 设置中暂停</span>}
            {members.map(member => <div key={member.confirmedActualModelId} className="mt-2 flex items-start justify-between gap-2 text-[11px] text-slate-600">
              <span className="min-w-0 break-all">{member.confirmedActualModelId}{rotationMemberProblem(member, preset) && <span className="ml-1 text-amber-700">（不可用）</span>}</span>
              <button type="button" className="shrink-0 text-indigo-600" aria-label={`移除 ${preset.name} ${member.confirmedActualModelId}`} onClick={() => selectModels(preset.id, members.filter(item => item !== member).map(item => item.confirmedActualModelId))}>移除</button>
            </div>)}
            {!problem && <ApiRotationModelPicker key={editorVersion} preset={preset} selected={members.map(member => member.confirmedActualModelId)} onChange={models => selectModels(preset.id, models)} />}
            {problem && <p className="mt-1 text-[11px] text-amber-700">{problem}</p>}
          </div>;
        })}
        {draft.members.filter(member => !presets.some(preset => preset.id === member.presetId)).map(member =>
          <div key={JSON.stringify([member.presetId, member.confirmedActualModelId])} className="flex items-center justify-between gap-2 text-xs text-amber-700">
            <span className="min-w-0 break-all">预设已删除 · {member.confirmedActualModelId}</span>
            <button type="button" className="shrink-0 rounded-lg bg-slate-100 px-3 py-2" onClick={() => remove(member.presetId)}>移出池子</button>
          </div>)}
        <label className="block text-xs text-slate-700">总尝试次数（含首次）
          <select className="mt-1 w-full rounded-lg border bg-white p-2" value={normalizeRotationMaxAttempts(draft.maxAttempts)}
            onChange={event => setDraft(old => ({ ...old, maxAttempts: Number(event.target.value) }))}>
            {Array.from({ length: MAX_ROTATION_ATTEMPTS }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} 次</option>)}
          </select>
        </label>
      </fieldset>
      <p className="text-[11px] text-slate-500">仅在输出前有限换渠，每个预设＋模型最多一次。同一连接的同一模型自动去重。各供应商可能收到同一请求并分别计费，超时也可能已计费。无可用项时停止，不借主 API。</p>
      {changedElsewhere && <p role="alert" className="text-xs text-amber-700">保存的池子已更改；当前草稿保留，请重新载入后编辑。</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50" disabled={saving || changedElsewhere} onClick={() => void save()}>{saving ? '保存中…' : '保存池子'}</button>
        <button type="button" className="rounded-lg bg-slate-100 px-4 py-2 text-xs" disabled={saving} onClick={reload}>取消修改／重新载入</button>
      </div>
      {status && <p role="status" className="text-xs text-indigo-700">{status}</p>}
    </div>
  </details>;
}
