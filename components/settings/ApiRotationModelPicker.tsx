/** explicit model-list reads, multiple models per saved HTTP preset. */
import React, { useEffect, useRef, useState } from 'react';
import type { ApiPreset } from '../../types';
import { fetchRotationModels, rotationConnectionVersion } from '../../utils/apiRotationModels';
import { normalizeApiModel } from '../../utils/apiConfigNormalize';

export default function ApiRotationModelPicker({ preset, selected, onChange, inline = false, acceptModelList }: {
  preset: ApiPreset; selected: string[]; onChange: (models: string[]) => void; inline?: boolean; acceptModelList?: () => boolean;
}) {
  const [models, setModels] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const controller = useRef<AbortController | null>(null), sequence = useRef(0);
  const version = rotationConnectionVersion(preset), currentVersion = useRef(version);
  currentVersion.current = version;
  const cancel = () => { sequence.current++; controller.current?.abort(); controller.current = null; };
  useEffect(() => {
    cancel(); setModels([]); setBusy(false); setStatus('');
    return cancel;
  }, [version]);
  const fetchModels = async () => {
    cancel(); const request = new AbortController(); controller.current = request;
    const token = sequence.current; setBusy(true); setStatus('');
    const valid = () => !request.signal.aborted && token === sequence.current && currentVersion.current === version;
    try {
      const list = await fetchRotationModels(preset, request.signal);
      if (valid() && (acceptModelList?.() ?? true)) { setModels(list.map(normalizeApiModel)); setStatus(`已取得 ${list.length} 个模型，可多选`); }
    } catch { if (valid() && (acceptModelList?.() ?? true)) setStatus('模型列表暂不可用，可手动填写模型 ID'); }
    finally { if (valid()) { controller.current = null; setBusy(false); } }
  };
  const options = [...new Set([...selected, normalizeApiModel(preset.config.model), ...models])]
    .filter(model => model && model.toLowerCase().includes(filter.trim().toLowerCase()));
  const controls = <div className="mt-2 space-y-2">
      <button type="button" className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700" onClick={() => void fetchModels()}>{busy ? '重新拉取模型列表' : '拉取模型列表'}</button>
      <input className="w-full rounded-lg border p-2 text-xs" placeholder="搜索模型" aria-label={`${preset.name}搜索模型`} value={filter} onChange={event => setFilter(event.target.value)} />
      <div className="max-h-56 space-y-1 overflow-y-auto">
        {options.map(model => <label key={model} className="flex items-start gap-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-700">
          <input type="checkbox" className="mt-0.5" checked={selected.includes(model)} onChange={event => onChange(event.target.checked ? [...selected, model] : selected.filter(item => item !== model))} />
          <span className="min-w-0 break-all">{model}</span>
        </label>)}
        {!options.length && <p className="text-xs text-slate-500">没有匹配的模型，可拉取列表或手动添加。</p>}
      </div>
      <label className="block text-[11px] text-slate-500">手动添加模型 ID（每行一个）
        <textarea className="mt-1 w-full rounded-lg border p-2 text-xs text-slate-700" rows={2} value={manual} onChange={event => setManual(event.target.value)} />
      </label>
      <button type="button" className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700" onClick={() => {
        const added = manual.split(/\r?\n/).map(normalizeApiModel).filter(Boolean);
        if (!added.length) { setStatus('请输入模型 ID'); return; }
        onChange([...new Set([...selected, ...added])]); setManual(''); setFilter(''); setStatus('已加入草稿，请保存设置');
      }}>加入已选模型</button>
      {status && <p role="status" className="text-[11px] text-slate-500">{status}</p>}
    </div>;
  if (inline) return controls;
  return <details className="mt-2 rounded-lg border border-indigo-100 bg-white p-2" onToggle={event => {
    if (!event.currentTarget.open) { cancel(); setBusy(false); }
  }}>
    <summary className="cursor-pointer text-xs font-medium text-indigo-600">选择模型（可多选）</summary>
    {controls}
  </details>;
}
