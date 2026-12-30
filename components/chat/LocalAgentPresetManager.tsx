import React, { useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, Copy, PencilSimple, Plus, Trash } from '@phosphor-icons/react';
import { checkPreset, defaultPresets, noteLimit, savePresets, variablesFor, type AgentPreset, type InputMode } from '../../utils/localAgentTemplates';

const field = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm';
const button = 'rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40';
const modes: Record<InputMode, string> = {bili: 'B站视频分享', web: '网页分享', text: '一般文字或路径', none: '无需输入'};

function PromptField({role, value, mode, onChange}: {role?: boolean; value: string; mode: InputMode; onChange: (value: string) => void}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const label = role ? '角色拟稿方向' : 'Agent 执行提示（仅复制时附带）';
  function insert(name: string) {
    const el = area.current;
    if (!el) return;
    const token = '{{' + name + '}}', start = el.selectionStart;
    onChange(value.slice(0, start) + token + value.slice(el.selectionEnd));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + token.length, start + token.length); });
  }
  return <div className="space-y-1">
    <label className="block">{label}<textarea ref={area} className={field} rows={role ? 3 : 5} value={value} maxLength={role ? 3000 : noteLimit} onChange={e => onChange(e.target.value)} /></label>
    <div className="flex flex-wrap gap-1">{variablesFor(mode, role).map(name => <button type="button" key={name} className="rounded-lg bg-indigo-50 px-2 py-1 text-xs text-indigo-700" onClick={() => insert(name)}>＋{name}</button>)}</div>
  </div>;
}

export default function LocalAgentPresetManager({presets, onSave, onUse, onBack, onReload}: {
  presets: AgentPreset[]; onSave: (items: AgentPreset[]) => void; onUse: (preset: AgentPreset) => void;
  onBack: () => void; onReload: () => Promise<void>;
}) {
  const [edit, setEdit] = useState<AgentPreset | null>(null);
  const [deleting, setDeleting] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function save(next: AgentPreset[]) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      if (edit) checkPreset(edit);
      await savePresets(presets, next); onSave(next); setEdit(null); setDeleting('');
    } catch (e) { setError((e as Error).message); }
    finally { lock.current = false; setBusy(false); }
  }
  function moveUp(index: number) {
    const next = [...presets];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    void save(next);
  }
  const missing = defaultPresets.filter(p => !presets.some(item => item.id === p.id));
  return <fieldset disabled={busy} className="min-w-0 space-y-3">
    <button className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600" onClick={() => { setError(''); if (edit) setEdit(null); else onBack(); }}><ArrowLeft/>{edit ? '返回模板列表' : '返回委托'}</button>
    {edit ? <>
      <label className="block">模板名称<input className={field} value={edit.name} maxLength={80} onChange={e => setEdit({...edit, name: e.target.value})}/></label>
      <label className="block">输入方式<select className={field} value={edit.mode} onChange={e => setEdit({...edit, mode: e.target.value as InputMode})}>{Object.entries(modes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      {edit.mode !== 'none' && <label className="block">输入框提示<input className={field} value={edit.placeholder} maxLength={200} onChange={e => setEdit({...edit, placeholder: e.target.value})}/></label>}
      <PromptField role mode={edit.mode} value={edit.direction} onChange={direction => setEdit({...edit, direction})}/>
      <PromptField mode={edit.mode} value={edit.agentNote} onChange={agentNote => setEdit({...edit, agentNote})}/>
      <button className={button + ' w-full !bg-primary !text-white'} onClick={() => void save(presets.some(p => p.id === edit.id) ? presets.map(p => p.id === edit.id ? edit : p) : [...presets, edit])}>保存模板</button>
    </> : <>
      {presets.map((p, index) => <section key={p.id} className="rounded-2xl border border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2"><span className="break-words font-semibold">{p.name}</span><button className={button} onClick={() => onUse(p)}>使用</button></div>
        <div className="mt-1 flex gap-1 text-slate-500">
          <button className="p-2" title="编辑" aria-label={'编辑' + p.name} onClick={() => setEdit({...p})}><PencilSimple/></button>
          <button className="p-2" title="复制模板" aria-label={'复制' + p.name} onClick={() => setEdit({...p, id: crypto.randomUUID(), name: p.name + ' 副本'})}><Copy/></button>
          <button className="p-2 disabled:opacity-30" title="上移" aria-label={'上移' + p.name} disabled={!index} onClick={() => moveUp(index)}><ArrowUp/></button>
          <button className="p-2" title="删除" aria-label={'删除' + p.name} onClick={() => setDeleting(p.id)}><Trash/></button>
        </div>
        {deleting === p.id && <div className="flex gap-2"><button className={button} onClick={() => setDeleting('')}>保留</button><button className={button + ' text-red-600'} onClick={() => void save(presets.filter(item => item.id !== p.id))}>确认删除模板</button></div>}
      </section>)}
      <div className="flex flex-wrap gap-2"><button className={button} onClick={() => setEdit({id: crypto.randomUUID(), name: '', mode: 'text', placeholder: '', direction: '', agentNote: ''})}><Plus className="mr-1 inline"/>新建模板</button>
        {missing.length > 0 && <button className={button} onClick={() => void save([...presets, ...missing])}>补回内置模板</button>}</div>
    </>}
    {error && <div role="alert" className="space-y-2 text-red-600">{error}{error.includes('重新读取') && <button className={button} onClick={() => void onReload().then(() => { setEdit(null); setError(''); }).catch(e => setError(e.message))}>重新读取模板</button>}</div>}
  </fieldset>;
}
