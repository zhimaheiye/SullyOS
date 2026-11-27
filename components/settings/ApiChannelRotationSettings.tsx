/** group model mappings reference existing connections without changing API presets. */
import React, { useEffect, useRef, useState } from 'react';
import type { ApiPreset } from '../../types';
import { normalizeApiModel } from '../../utils/apiConfigNormalize';
import { loadRotationSettings, mutateRotationSettings, saveRotationGroup, subscribeRotation, rotationMemberProblem,
    rotationConnectionProblem, currentApiRotation, rotationHealth, rotationLastSuccess,
    validRotationMemberCount, normalizeRotationMaxAttempts, DEFAULT_ROTATION_MAX_ATTEMPTS, MAX_ROTATION_ATTEMPTS,
    type RotationGroup, type RotationSettings, type RotationMode } from '../../utils/apiChannelRotation';
import ApiRotationModelPicker from './ApiRotationModelPicker';
const button = 'rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 disabled:opacity-50';
type Picker = { presetId: string; models: string[] };
type PendingEdit = { group: RotationGroup | null } | null;
export default function ApiChannelRotationSettings({presets}:{presets:ApiPreset[]}) {
    const [settings,setSettings]=useState(loadRotationSettings),[draft,setDraft]=useState<RotationGroup|null>(null);
    const [picker,setPicker]=useState<Picker|null>(null),[error,setError]=useState(''),[open,setOpen]=useState(false);
    const [now,setNow]=useState(Date.now()),[saving,setSaving]=useState(false),[pendingEdit,setPendingEdit]=useState<PendingEdit>(null);
    const disabledPresetIds = settings.disabledPresetIds ?? [];
    const expected=useRef<RotationGroup|null>(null),baseline=useRef<RotationGroup|null>(null),active=useRef(true);
    const closePicker=()=>setPicker(null);
    useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
    useEffect(()=>subscribeRotation(()=>{setSettings(loadRotationSettings());setNow(Date.now());}, 'secondary'),[]);
    const pickerPreset = picker && presets.find(preset => preset.id === picker.presetId);
    const pickerUnavailable = !!picker && !!rotationConnectionProblem(pickerPreset || undefined);
    useEffect(() => { if (pickerUnavailable) setPicker(null); }, [pickerUnavailable]);
    useEffect(()=>{if(!open)return;const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[open]);
    const persist=async(change:(s:RotationSettings)=>RotationSettings)=>{
        try{const saved=await mutateRotationSettings(change);if(active.current){setSettings(saved);setError('');}return true;}
        catch{if(active.current)setError('无法保存轮询设置，请检查本机存储后重试。');return false;}
    };
    const beginEdit=(group:RotationGroup|null)=>{closePicker();const next=group?structuredClone(group):{groupId:crypto.randomUUID(),unifiedName:'',members:[],maxAttempts:DEFAULT_ROTATION_MAX_ATTEMPTS};
        expected.current=group?structuredClone(group):null;baseline.current=structuredClone(next);setPendingEdit(null);setDraft(next);setError('');};
    const draftDirty=!!draft&&JSON.stringify(draft)!==JSON.stringify(baseline.current);
    const edit=(group?:RotationGroup)=>{
        if(draft&&group?.groupId===draft.groupId)return;
        if(draft&&(draftDirty||picker)){setPendingEdit({group:group||null});return;}
        beginEdit(group||null);
    };
    const save=async()=>{if(!draft||saving||picker)return;setSaving(true);
        try{const saved=await saveRotationGroup(draft,expected.current);if(active.current){setSettings(saved);setPendingEdit(null);setDraft(null);setError('');}}
        catch(e){if(active.current)setError(e instanceof Error&&e.message.includes('组已被')?e.message:'无法保存映射，草稿已保留。请检查模型和本机存储后重试。');}
        finally{if(active.current)setSaving(false);}};
    const confirmModels = () => {
        if (!picker) return;
        const { presetId, models } = picker;
        setDraft(group => {
            if (!group) return group;
            const oldModels = new Set(group.members.filter(member => member.presetId === presetId).map(member => member.confirmedActualModelId));
            const lastIndex = group.members.map(member => member.presetId).lastIndexOf(presetId);
            const added = models.filter(model => !oldModels.has(model))
                .map(model => ({ presetId, confirmedActualModelId: model, modelScope: 'group' as const }));
            const members = group.members.flatMap((member, index) => {
                if (member.presetId !== presetId) return [member];
                const retained = models.includes(member.confirmedActualModelId)
                    ? [{ presetId, confirmedActualModelId: member.confirmedActualModelId, modelScope: 'group' as const }] : [];
                return index === lastIndex ? [...retained, ...added] : retained;
            });
            if (lastIndex === -1) members.push(...added);
            return { ...group, members };
        });
        closePicker();
    };
    const draftEditor=()=>draft&&<div className="min-w-0 rounded-lg border border-primary/20 p-2.5 space-y-3" aria-label={`编辑统一模型组 ${draft.unifiedName||'新建'}`}>
        <label className="block">统一模型名<input aria-label="统一模型名" maxLength={100} value={draft.unifiedName} disabled={saving} onChange={e=>setDraft({...draft,unifiedName:e.target.value})} className="mt-1 w-full min-w-0 rounded-lg border bg-white p-2"/></label>
        <label className="block">总尝试次数（含首次）
            <select aria-label="总尝试次数（含首次）" aria-describedby="api-rotation-attempts-help" value={normalizeRotationMaxAttempts(draft.maxAttempts)} disabled={saving}
                onChange={e=>setDraft({...draft,maxAttempts:Number(e.target.value)})} className="mt-1 w-full min-w-0 rounded-lg border bg-white p-2">
                {Array.from({length:MAX_ROTATION_ATTEMPTS},(_,index)=>index+1).map(count=><option key={count} value={count}>{count} 次</option>)}
            </select>
        </label>
        <p id="api-rotation-attempts-help" className="text-[11px] text-slate-500">1–10 次，含首次，默认 3 次。失败时先换渠道，每个渠道与模型组合最多尝试一次。只剩刚试过的渠道时提前停止。保存后从下一次请求生效。</p>
        {presets.map(preset => {
            const members = draft.members.filter(member => member.presetId === preset.id);
            const problem = rotationConnectionProblem(preset);
            const defaultModel = normalizeApiModel(preset.config.model);
            const choosing = picker?.presetId === preset.id;
            const openPicker = () => setPicker({ presetId: preset.id, models: members.map(member => member.confirmedActualModelId) });
            return <div key={preset.id} className="min-w-0 space-y-1" aria-label={`预设行 ${preset.name}`}>
                <label className="flex items-start gap-2 break-words">
                    <input type="checkbox" className="mt-0.5" aria-label={`渠道 ${preset.name}`} checked={members.length > 0}
                        disabled={saving || !!picker || (!members.length && !!problem)} onChange={event => {
                            if (event.target.checked && !defaultModel) { openPicker(); return; }
                            const next = event.target.checked
                                ? [...draft.members, { presetId: preset.id, confirmedActualModelId: defaultModel, modelScope: 'group' as const }]
                                : draft.members.filter(member => member.presetId !== preset.id);
                            setDraft({ ...draft, members: next });
                        }}/>
                    <span className="min-w-0 break-all">{preset.name}{disabledPresetIds.includes(preset.id) && <span className="ml-1 text-amber-600">已暂停轮询</span>}
                        {problem && <span className="ml-1 text-amber-600">{problem}</span>}</span>
                </label>
                {members.map(member => <p key={member.confirmedActualModelId} className="break-all text-[11px]">
                    {member.confirmedActualModelId}{member.needsConfirmation && <span className="ml-1 text-amber-600">旧映射需重新确认</span>}
                </p>)}
                {!problem && !choosing && <button type="button" className={button} disabled={saving || !!picker}
                    aria-label={`选择本组模型 ${preset.name}`} onClick={openPicker}>选择本组模型（可多选）</button>}
                {!problem && choosing && picker && <div className="min-w-0 space-y-2 rounded-lg border p-2" aria-label="本组模型选择器">
                    <ApiRotationModelPicker preset={preset} selected={picker.models} inline
                        onChange={models => setPicker({ presetId: preset.id, models })}
                        acceptModelList={() => JSON.stringify(loadRotationSettings().groups.find(group => group.groupId === draft.groupId) || null) === JSON.stringify(expected.current)}/>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className={button} onClick={confirmModels}>确认所选模型</button>
                        <button type="button" className={button} onClick={closePicker}>取消选模型</button>
                    </div>
                </div>}
            </div>;
        })}
        {[...new Set(draft.members.filter(m=>!presets.some(p=>p.id===m.presetId)).map(m=>m.presetId))].map(presetId =>
            <button type="button" className={button} disabled={saving || !!picker} key={presetId}
                onClick={()=>setDraft({...draft,members:draft.members.filter(member=>member.presetId!==presetId)})}>移除已删除的预设</button>)}
        {!presets.length&&<p>创建 API 预设后即可加入此组。</p>}
        {pendingEdit&&<div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-800"><p>当前组有未保存的修改。</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" className={button} onClick={()=>setPendingEdit(null)}>继续编辑</button><button type="button" className={button} onClick={()=>beginEdit(pendingEdit.group)}>放弃修改并切换</button></div></div>}
        <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={!draft.unifiedName.trim()||!!picker||saving} onClick={()=>void save()}>{saving?'保存中…':'保存映射'}</button><button type="button" className={button} disabled={saving} onClick={()=>{closePicker();setPendingEdit(null);setDraft(null);setError('');}}>取消</button></div>
    </div>;
    const groupStatus = settings.enabled || settings.activeGroupId
        ? currentApiRotation({ ...settings, enabled: true }, presets, now).problem
        : settings.groups.length ? '' : '暂无轮询组，请先新建';
    const managedPresetIds = new Set([
        ...disabledPresetIds,
        ...[...settings.groups, ...loadRotationSettings('secondary').groups].flatMap(group => group.members.map(member => member.presetId)),
    ]);
    const managedPresets = presets.filter(preset => managedPresetIds.has(preset.id));
    return <details className="mb-4 min-w-0 rounded-xl border border-slate-200 bg-white/60 p-3" onToggle={e=>setOpen(e.currentTarget.open)}>
        <summary className="cursor-pointer text-xs font-bold text-slate-700">API 轮询 · {settings.enabled?'已开启':'已关闭'}</summary>
        <div className="mt-3 space-y-3 text-xs text-slate-600">
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.enabled} onChange={e=>{const enabled=e.target.checked;void persist(s=>({...s,enabled}));}}/>启用 API 轮询</label>
            <label className="block">使用模式<select aria-label="使用模式" value={settings.mode||'round-robin'} onChange={e=>{const mode=e.target.value as RotationMode;void persist(s=>({...s,mode}));}} className="mt-1 w-full min-w-0 rounded-lg border bg-white p-2">
                <option value="failover">模式 1：仅故障切换</option><option value="round-robin">模式 2：均匀轮询</option></select></label>
            <p className="text-[11px] text-slate-500">{settings.mode==='failover'?'每次优先使用组内第一条有效渠道。':'每次新请求轮换可用渠道。'}重试先换渠道，再次轮到同一渠道时使用它的下一个可用模型。</p>
            <p className="text-[11px] text-slate-400">选中的各供应商可能收到同一份聊天请求并各自计费，超时也可能已计费。同组模型对应关系由你确认；列表不证明版本、价格或能力相同。</p>
            <label className="block">当前轮询组
                <select aria-label="当前轮询组" aria-describedby={groupStatus ? 'api-rotation-group-status' : undefined}
                    value={settings.activeGroupId || ''} className="mt-1 w-full min-w-0 rounded-lg border bg-white p-2"
                    onChange={e=>{const activeGroupId=e.target.value;void persist(s=>({...s,activeGroupId:activeGroupId||undefined}));}}>
                    <option value="">选择轮询组</option>
                    {!!settings.activeGroupId && !settings.groups.some(g=>g.groupId===settings.activeGroupId) && <option value={settings.activeGroupId} disabled>已删除的组</option>}
                    {settings.groups.map(group => {
                        const valid = validRotationMemberCount(group, presets, 'main', disabledPresetIds) > 0;
                        return <option key={group.groupId} value={group.groupId} disabled={!valid}>
                            {group.unifiedName}{!valid ? '（没有可用渠道）' : ''}
                        </option>;
                    })}
                </select>
            </label>
            {groupStatus && <p id="api-rotation-group-status" role="status" className="text-amber-700">{groupStatus}</p>}
            {managedPresets.length > 0 && <section aria-labelledby="api-rotation-presets-heading" className="min-w-0 space-y-2 rounded-lg border p-2.5">
                <h3 id="api-rotation-presets-heading" className="font-bold">跨组暂停渠道</h3>
                <p className="text-[11px] text-slate-500">暂停后，所有主 API 轮询组和副 API 池从下一次请求起跳过该预设，已选模型会保留。</p>
                {managedPresets.map(preset => {
                    const paused = disabledPresetIds.includes(preset.id);
                    const action = paused ? '恢复轮询' : '暂停轮询';
                    return <div key={preset.id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 break-words">{preset.name}{paused && <span className="ml-1 text-amber-600">已暂停</span>}</span>
                        <button type="button" className={`${button} shrink-0`} aria-label={`${preset.name} ${action}`} onClick={() => void persist(s => {
                            const ids = s.disabledPresetIds ?? [];
                            return { ...s, disabledPresetIds: paused ? ids.filter(id => id !== preset.id) : [...ids, preset.id] };
                        })}>{action}</button>
                    </div>;
                })}
            </section>}
            {settings.groups.map(group => {
                const count = validRotationMemberCount(group, presets, 'main', disabledPresetIds);
                const lastId = rotationLastSuccess(group.groupId);
                const last = presets.find(preset => preset.id === lastId);
                return <React.Fragment key={group.groupId}><div className="min-w-0 rounded-lg border p-2.5 space-y-2" aria-label={`统一模型组 ${group.unifiedName}`}>
                <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 break-words font-bold">{group.unifiedName}
                        {group.groupId === settings.activeGroupId && <span className="ml-1.5 whitespace-nowrap font-normal text-primary">
                            {settings.enabled && !groupStatus ? '使用中' : '当前组'}
                        </span>}
                    </span><button type="button" className={button} disabled={saving} aria-label={`编辑组 ${group.unifiedName}`} onClick={()=>edit(group)}>编辑</button>
                    <button type="button" className={button} disabled={saving} aria-label={`删除组 ${group.unifiedName}`} onClick={()=>{if(draft?.groupId===group.groupId)closePicker();void persist(s=>({...s,groups:s.groups.filter(g=>g.groupId!==group.groupId)})).then(ok=>{if(ok&&draft?.groupId===group.groupId)setDraft(null);});}}>删除</button></div>
                <p className="text-[11px] text-slate-500">{group.members.length ? `${count} 个有效轮询项` : '没有渠道'} · 最多 {normalizeRotationMaxAttempts(group.maxAttempts)} 次（含首次）{last?` · 上次成功：${last.name}`:''}</p>
                {group.members.map(m=>{const p=presets.find(p=>p.id===m.presetId),problem=(p&&disabledPresetIds.includes(m.presetId)?'已暂停轮询':rotationMemberProblem(m,p)),h=rotationHealth(m.presetId,p,m.confirmedActualModelId),seconds=Math.max(0,Math.ceil((h.cooldownUntil-now)/1000));return <div key={JSON.stringify([m.presetId,m.confirmedActualModelId])} className="min-w-0 break-words text-[11px] leading-relaxed">
                    <span>{p?.name||'已删除的预设'} · 本组实际模型：{m.confirmedActualModelId}</span><span className={problem?'ml-1 text-amber-600':'ml-1 text-slate-400'}>{problem||(seconds?`冷却 ${seconds}s（HTTP ${h.status}）`:h.lastSuccessAt?'上次命中成功':'可用')}</span></div>;})}</div>{draft?.groupId===group.groupId&&draftEditor()}</React.Fragment>;})}
            {draft&&!settings.groups.some(group=>group.groupId===draft.groupId)&&draftEditor()}
            {!draft&&<button type="button" className={button} onClick={()=>edit()}>新建统一模型组</button>}
            {error&&<p role="alert" className="text-red-600">{error}</p>}
        </div>
    </details>;
}
