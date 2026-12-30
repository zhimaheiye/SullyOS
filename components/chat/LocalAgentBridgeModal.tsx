import React,{useEffect,useRef,useState} from 'react';
import {ArrowSquareOut,Copy,CheckCircle,PaperPlaneTilt,Stop,ArrowClockwise} from '@phosphor-icons/react';
import Modal from '../os/Modal';
import LocalAgentReport from './LocalAgentReport';
import LocalAgentPresetManager from './LocalAgentPresetManager';
import {loadPresets, noteLimit, renderPreset, type AgentPreset} from '../../utils/localAgentTemplates';
import {useLocalBackHandler} from '../../hooks/useLocalBackHandler';
import {copyTextToClipboard} from '../../utils/clipboard';
import {AgentModelError,agentExport,assertAgentTask,confirmAgentReport,parseAgentReport,readAgentTask,runAgentModel,startAgentTask,subscribeAgentTask,updateAgentTask,type AgentTask,type AgentReport,type AgentModelInput} from '../../utils/localAgentBridge';

type Props=Omit<AgentModelInput,'task'|'signal'|'isCurrent'|'busy'> & {charId:string;charName:string;hasRoleApi:boolean;isCurrent:()=>boolean;replyBusy:boolean;onClose:()=>void;onUpdated:()=>void};
type Fields=Pick<AgentTask,'direction'|'goal'|'reason'|'wanted'|'paste'|'template'> & {agentNote: string};
const empty:Fields={direction:'',goal:'',reason:'',wanted:'',paste:'',agentNote:''};
const fields=(task:AgentTask):Fields=>({direction:task.direction,goal:task.goal,reason:task.reason,wanted:task.wanted,paste:task.paste,template:task.template,agentNote:task.agentNote??''});
const field='w-full min-w-0 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-primary disabled:opacity-60';
const action='inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-700 disabled:opacity-40';
export default function LocalAgentBridgeModal(props:Props){
  const [task,setTask]=useState<AgentTask|null>(null),[form,setForm]=useState<Fields>(empty),[error,setError]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[preview,setPreview]=useState<AgentReport|null>(null);
  const [editing,setEditing]=useState(false);
  const [presets,setPresets]=useState<AgentPreset[]>([]),[managing,setManaging]=useState(false);
  const [libraryError,setLibraryError]=useState('');
  const [failure,setFailure]=useState<AgentModelError|null>(null);
  const [now,setNow]=useState(Date.now);
  const saveError=useRef<Error|null>(null);
  const current=useRef<AgentTask|null>(null),draft=useRef(form),alive=useRef(true),pending=useRef(0),serial=useRef(Promise.resolve()),controller=useRef<AbortController|null>(null),latestProps=useRef(props),busyRef=useRef(false);
  latestProps.current=props;
  const install=(value:AgentTask)=>{current.current=value;if(alive.current){setTask(value);setForm(fields(value));draft.current=fields(value);}};
  const load=async()=>{const value=await readAgentTask(props.charId)||await startAgentTask(props.charId);if(alive.current){install(value);saveError.current=null;}};
  const reloadPresets=async()=>{const items=await loadPresets();if(alive.current){setPresets(items);setLibraryError('');}};
  useEffect(()=>{void reloadPresets().catch(e=>setLibraryError(e.message));},[props.charId]);
  useEffect(()=>{alive.current=true;void load().catch(e=>setError(String(e.message||e)));const unsub=subscribeAgentTask(()=>{void readAgentTask(props.charId).then(value=>{if(busyRef.current&&controller.current&&value?.run?.id!==current.current?.run?.id&&value?.stage==='cancelled')controller.current.abort();if(value&&alive.current&&!pending.current&&!busyRef.current&&value.revision!==(current.current?.revision)){install(value);setPreview(null);}}).catch(e=>{if(alive.current)setError(String(e));});});return()=>{alive.current=false;controller.current?.abort();unsub();};},[props.charId]);
  useEffect(() => {
    if (!task?.run) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, task.run.until - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [task?.run?.until]);
  const change=(patch:Partial<Fields>)=>{
    
    const next={...draft.current,...patch};draft.current=next;setForm(next);setPreview(null);
    pending.current++;setStatus('保存中…');
    serial.current=serial.current.then(async()=>{const old=current.current;if(!old)throw Error('请等待读取完成');
      const before=fields(old);
      const contentChange=Object.keys(next).some(key=>key!=='paste'&&(key==='template'?JSON.stringify(before.template)!==JSON.stringify(next.template):before[key as keyof Fields]!==next[key as keyof Fields]));
      const result=await updateAgentTask(old,t=>({...t,...next,...(contentChange?{stage:'draft' as const,exported:undefined,report:undefined,noTask:false,...(t.stage!=='draft'?{taskId:crypto.randomUUID(),createdAt:Date.now(),expiresAt:Date.now()+7*86400000}:{})}:{})}),{allowInvalid:!contentChange});
      saveError.current=null;current.current=result;if(alive.current){setTask(result);setError('');}
    }).catch(e=>{saveError.current=e instanceof Error?e:Error(String(e));if(alive.current)setError(saveError.current.message);}).finally(()=>{pending.current--;if(alive.current&&!pending.current)setStatus(saveError.current?'输入尚未保存，请保留后重试':'输入已保存在本机');});
  };
  const input=(name:Exclude<keyof Fields,'template'>,value:string)=>change({[name]:value});
  function applyPreset(preset:AgentPreset|undefined, raw:string) {
    const old=draft.current, selection=old.template;
    if(selection?.input===raw && JSON.stringify(selection.preset)===JSON.stringify(preset))return;
    const previous=selection && renderPreset(selection.preset,selection.input);
    const rendered=preset && renderPreset(preset,raw);
    const keepDirection=old.direction!==(previous?.direction??'');
    const keepNote=old.agentNote!==(previous?.agentNote??'');
    change({
      template:preset ? {preset,input:raw,reviewDirection:keepDirection,reviewNote:keepNote} : undefined,
      direction:keepDirection ? old.direction : rendered?.direction??'',
      agentNote:keepNote ? old.agentNote : rendered?.agentNote??'',
      goal:'',reason:'',wanted:'',
    });
  }
  const selection=form.template;
  function librarySaved(items:AgentPreset[]) {
    if(!alive.current)return;
    setPresets(items);
    const selected=draft.current.template;
    if(!selected || current.current?.stage!=='draft' || current.current.run)return;
    const updated=items.find(p=>p.id===selected.preset.id);
    const before=presets.find(p=>p.id===selected.preset.id);
    if(updated && JSON.stringify(updated)!==JSON.stringify(before))
      applyPreset(updated, updated.mode===selected.preset.mode ? selected.input : '');
  }
  const rendered=selection && renderPreset(selection.preset,selection.input);
  function reviewField(name:'direction'|'agentNote', replace:boolean) {
    if(!selection||!rendered)return;
    change({template:{...selection,[name==='direction'?'reviewDirection':'reviewNote']:false},...(replace?{[name]:rendered[name]}:{})});
  }
  function reviewActions(name:'direction'|'agentNote') {
    const needsReview=name==='direction'?selection?.reviewDirection:selection?.reviewNote;
    if(!needsReview||rendered?.error)return null;
    return <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800"><span>已保留手动编辑</span>
      <button disabled={disabled} className="rounded-lg bg-amber-50 p-2" onClick={()=>reviewField(name,true)}>按新目标更新{name==='direction'?'方向':'提示'}</button>
      <button disabled={disabled} className="p-2" onClick={()=>reviewField(name,false)}>沿用当前文字</button></div>;
  }
  const operate=async(work:()=>Promise<void>,recover=false)=>{if(busyRef.current)return;busyRef.current=true;setBusy(true);setError('');setStatus('');try{await serial.current;if(saveError.current&&!recover)throw saveError.current;await work();}catch(e){if(alive.current){setStatus(e instanceof Error&&e.name==='AbortError'?'已停止生成，输入和已确认结果仍保留':'');setError(e instanceof Error&&e.name==='AbortError'?'':e instanceof Error?e.message:String(e));}}finally{busyRef.current=false;if(alive.current)setBusy(false);}};
  const close=()=>{controller.current?.abort();void serial.current.then(()=>latestProps.current.onClose());};
  useLocalBackHandler(()=>{if(managing)setManaging(false);else close();return true;},80,true);
  const model=async(kind:'draft'|'digest')=>{
    const old=current.current;if(!old)return;
    const abort=new AbortController();controller.current=abort;setFailure(null);setStatus('准备上下文…');
    try{const value=await runAgentModel({...latestProps.current,task:old,signal:abort.signal,isCurrent:()=>alive.current&&latestProps.current.isCurrent(),busy:()=>latestProps.current.replyBusy},kind,phase=>setStatus(`${phase}…`));install(value);setPreview(null);setStatus(kind==='draft'?(value.noTask?'角色说明了这次无法拟出任务':'草稿已保存，可直接编辑或复制'):'角色已回应');props.onUpdated();}
    catch (error) { if (error instanceof AgentModelError && alive.current) setFailure(error); throw error; }
    finally{controller.current=null;const value=await readAgentTask(props.charId).catch(()=>null);if(value&&alive.current){current.current=value;setTask(value);}}
  };
  const retrySave = async () => {
    const value = await failure?.retrySave?.();
    if (!value) return;
    install(value);
    setFailure(null);
    props.onUpdated();
  };
  const frozen=!!task&&['confirmed','done','cancelled'].includes(task.stage),disabled=busy||!task||!!(task.run && task.run.until > Math.max(now, Date.now()));
  return <Modal isOpen title={<span className="inline-flex items-center gap-2"><ArrowSquareOut size={21}/>委托 Agent</span>} onClose={close}>
    <div className="min-w-0 space-y-4 text-sm">
      {managing?<LocalAgentPresetManager presets={presets} onSave={librarySaved} onReload={reloadPresets} onBack={()=>setManaging(false)} onUse={p=>{if(disabled||frozen){setManaging(false);return;}applyPreset(p,selection?.preset.mode===p.mode?selection.input:'');setManaging(false);}}/>:<>
      <p className="text-xs leading-5 text-slate-500">拟稿与理解使用{props.hasRoleApi?'角色独立 API':'全局主聊天 API'}。任务由你审阅后复制给 Agent。</p>
      {!task?<p role="status">正在读取本机委托…</p>:<>
        {!frozen&&(task.stage==='draft'||editing)&&<>
          <div className="flex min-w-0 items-center gap-2"><select aria-label="委托模板" className={field} disabled={disabled} value={selection?.preset.id??''} onChange={e=>applyPreset(presets.find(p=>p.id===e.target.value),'')}>
            <option value="">不使用模板</option>{selection&&!presets.some(p=>p.id===selection.preset.id)&&<option value={selection.preset.id}>{selection.preset.name}（本次）</option>}{presets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select><button className={action+' shrink-0'} disabled={disabled||!!libraryError} onClick={()=>setManaging(true)}>管理模板</button></div>
          {libraryError&&<p role="alert">模板读取失败 <button className={action} onClick={()=>void reloadPresets().catch(e=>setLibraryError(e.message))}>重试</button></p>}
          {selection&&selection.preset.mode!=='none'&&<div className="space-y-1"><label className="block space-y-1"><span>{selection.preset.mode==='bili'?'视频分享':selection.preset.mode==='web'?'网页分享':'本次输入'}</span>
            <textarea rows={2} className={field} value={selection.input} disabled={disabled} maxLength={8000} placeholder={selection.preset.placeholder} onChange={e=>applyPreset(selection.preset,e.target.value)}/></label>
            {selection.input&&<div className="flex items-center justify-between gap-2 text-xs text-slate-500"><span className="break-all" role="status">{rendered?.summary||rendered?.error}</span><button className="shrink-0 p-1" disabled={disabled} onClick={()=>applyPreset(selection.preset,'')}>清空输入</button></div>}</div>}
          <label className="block space-y-1"><span>这次想了解什么（可选）</span><textarea className={field} aria-label="委托方向" placeholder="留空时，角色会从近期话题或自己的兴趣里选一个小任务" maxLength={3000} value={form.direction} disabled={disabled} onChange={e=>input('direction',e.target.value)}/></label>
          {reviewActions('direction')}
          {(selection||form.agentNote)&&<details className="rounded-2xl bg-slate-50 p-3"><summary className="cursor-pointer text-xs font-semibold text-slate-600">Agent 执行提示 · 仅复制时附带（{form.agentNote.length} 字）</summary>
            <textarea aria-label="Agent 执行提示" className={field+' mt-2'} rows={5} maxLength={noteLimit} disabled={disabled} value={form.agentNote} onChange={e=>input('agentNote',e.target.value)}/></details>}
          {reviewActions('agentNote')}
          <button className={`${action} w-full`} disabled={disabled||props.replyBusy||task.stage==='copied'} onClick={()=>void operate(()=>model('draft'))}><ArrowClockwise size={18}/>{form.goal?'重新拟稿':'请角色拟定任务'}</button>
          {!busy&&task.noTask&&<p role="status" className="rounded-2xl bg-slate-50 p-3">{task.reason}</p>}
          {form.goal&&<section className="space-y-3 rounded-2xl bg-indigo-50/70 p-3"><label className="block space-y-1"><span>任务目标</span><textarea className={`${field} min-h-28`} aria-label="任务目标" maxLength={4000} disabled={disabled} value={form.goal} onChange={e=>input('goal',e.target.value)}/></label>
            <label className="block space-y-1"><span>为什么想查</span><textarea className={field} aria-label="委托理由" maxLength={1500} disabled={disabled} value={form.reason} onChange={e=>input('reason',e.target.value)}/></label>
            <label className="block space-y-1"><span>希望取得的信息</span><textarea className={field} aria-label="所需信息" maxLength={2000} disabled={disabled} value={form.wanted} onChange={e=>input('wanted',e.target.value)}/></label>
            <p className="text-xs leading-5 text-slate-500">任务本身限定访问内容；外部 Agent 仍须遵守自己的权限，不读凭据、不全盘扫描、不执行写入或发布。</p>
            <button className={`${action} w-full !bg-primary !text-white`} disabled={disabled} onClick={()=>void operate(async()=>{const old=current.current!;await assertAgentTask(old);const exported=old.exported||agentExport(old);if(!await copyTextToClipboard(exported))throw Error('复制失败，请重试；没有派发或执行任务');if(old.stage!=='copied')install(await updateAgentTask(old,t=>({...t,stage:'copied',exported})));setEditing(false);setStatus('已复制，等待你交给 Agent 执行；应用没有自动运行任务');})}><Copy size={18}/>复制只读任务</button>
          </section>}
        </>}
        {task.exported&&<section className="space-y-3 rounded-2xl bg-slate-50 p-3"><p className="whitespace-pre-wrap break-words font-medium">{task.goal}</p>{task.stage==='copied'&&!editing&&<div className="flex flex-wrap gap-2"><button className={action} disabled={disabled} onClick={()=>void operate(async()=>{await assertAgentTask(current.current!);if(!await copyTextToClipboard(current.current!.exported!))throw Error('复制失败，请重试');setStatus('已再次复制同一任务，没有自动执行');})}><Copy size={16}/>再次复制</button><button className={action} disabled={disabled} onClick={()=>setEditing(true)}>修改任务</button></div>}<details><summary className="cursor-pointer text-xs">查看完整任务包</summary><pre className="mt-2 whitespace-pre-wrap break-all text-xs leading-5">{task.exported}</pre></details></section>}
        {task.stage==='copied'&&<section className="space-y-3"><label className="block space-y-1"><span>粘贴 Agent 执行结果</span><textarea className={`${field} min-h-40`} aria-label="Agent执行结果" value={form.paste} maxLength={40001} disabled={disabled} onChange={e=>input('paste',e.target.value)} placeholder="将 Agent 按任务模板返回的完整 JSON 粘贴在这里"/></label>
          {task.stage==='copied'&&<button className={`${action} w-full`} disabled={disabled||!form.paste.trim()} onClick={()=>void operate(async()=>{await assertAgentTask(current.current!);setPreview(parseAgentReport(current.current!.paste,current.current!));})}>预览执行结果</button>}
        </section>}
        {(preview||task.report)&&<section className="rounded-2xl border border-slate-200 p-3"><LocalAgentReport report={(preview||task.report)!}/></section>}
        {preview&&task.stage==='copied'&&<button className={`${action} w-full !bg-primary !text-white`} disabled={disabled||props.replyBusy} onClick={()=>void operate(async()=>{const old=current.current!;if(latestProps.current.replyBusy)throw Error('主聊天正在生成，请稍后');const value=await confirmAgentReport(old);install(value);props.onUpdated();await model('digest');})}><PaperPlaneTilt size={18}/>确认结果并交给角色</button>}
        {task.stage==='confirmed'&&<>
          <p className="text-xs text-slate-500">外部报告已保存在本次私聊。</p>
          {failure?.retrySave&&<p className="text-xs text-amber-700">回复暂存在当前页面，关闭或刷新后可能丢失。</p>}
          <button className={`${action} w-full !bg-primary !text-white`} disabled={busy||props.replyBusy||(!failure?.retrySave&&disabled)} onClick={()=>void operate(failure?.retrySave?retrySave:()=>model('digest'))}><PaperPlaneTilt size={18}/>{failure?.retrySave?'重试保存回复':error?'重试角色理解':'请角色理解已保存结果'}</button>
        </>}
        {task.stage==='done'&&<p className="flex items-center gap-2 text-emerald-700"><CheckCircle size={20}/>角色已回应，结果和回复保存在本次私聊</p>}
        {task.stage==='cancelled'&&<p>委托已取消，旧结果不能回填；原输入仍保留。</p>}
        <div className="flex flex-wrap gap-2">{busy&&controller.current&&<button className={action} onClick={()=>controller.current?.abort() }><Stop size={17}/>停止生成</button>}
          {task.stage!=='done'&&task.stage!=='cancelled'&&<button className={action} disabled={busy} onClick={()=>void operate(async()=>{install(await updateAgentTask(current.current!,t=>({...t,stage:'cancelled',run:undefined}),{allowInvalid:true}));setPreview(null);setStatus('任务已取消，输入保留');})}>取消任务</button>}
          {!busy&&<button className={action} onClick={()=>void operate(async()=>{install(await startAgentTask(props.charId));setPreview(null);setStatus('已开始新委托，旧结果不再接受');})}>重新开始</button>}
        </div>
      </>}
      {status&&<p role="status" className="text-xs leading-5 text-slate-500">{status}</p>}
      {error&&<div className="space-y-2"><p role="alert" className="break-words text-sm text-red-600">{error}</p>
        {failure&&<details className="break-words text-xs text-slate-500"><summary className="cursor-pointer">失败详情</summary>
          <p className="mt-1">{failure.evidence.phase} · HTTP {failure.evidence.http??'未知'} · {failure.evidence.elapsedMs} ms</p>
          <p>正文 {failure.evidence.characters? `已收到 ${failure.evidence.characters} 字符` : '未检测到'} · 结束原因 {failure.evidence.finish??'未知'} · 流式完成 {failure.evidence.sse==null?'未知':failure.evidence.sse?'是':'否'}</p>
        </details>}
        {(!failure||/重新读取/.test(error))&&<button className={action} disabled={busy} onClick={()=>void operate(async()=>{await load();setFailure(null);},true)}>重新读取已保存内容</button>}
      </div>}
      </>}
    </div>
  </Modal>;
}
