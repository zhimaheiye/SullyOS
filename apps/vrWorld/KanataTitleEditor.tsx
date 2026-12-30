import { readFishingMarketView } from '../../utils/vrWorld/fishingMarket';
import { sarNpcContentEnabled } from '../../utils/vrWorld/sarNpcPreference';
import React, { useEffect, useRef, useState } from 'react';
import { PencilSimple } from '@phosphor-icons/react';
import { useOS } from '../../context/OSContext';
import { KANATA_TITLE_LIMIT, saveKanataTitle, normalizeKanataTitle } from '../../utils/vrWorld/kanataTitle';

export function KanataTitleEditor({ ownerId, unlocked = true, earnedTitles = [], backRef }: { ownerId: string; unlocked?:boolean; earnedTitles?:string[]; backRef?:React.MutableRefObject<((navigate?:boolean)=>boolean)|null> }) {
    const { userProfile, characters } = useOS();
    const profile = ownerId === 'user' ? userProfile : characters.find(char => char.id === ownerId);
    const title = normalizeKanataTitle(profile?.vrState?.title);
    const [editing, setEditing] = useState(false), [draft, setDraft] = useState(''), [saving, setSaving] = useState(false), [error, setError] = useState('');
    const root = useRef<HTMLDivElement>(null), wasEditing = useRef(false),lock=useRef(false);
    const base=useRef({title:'',revision:undefined as string|undefined,seed:0});
    const leave=(navigate=false)=>{if(!editing)return false;if(lock.current)return true;if(draft!==base.current.title&&!window.confirm('放弃未保存的称号？'))return true;setEditing(false);return !navigate;};
    useEffect(()=>{if(backRef)backRef.current=leave;return()=>{if(backRef)backRef.current=null;};});
    useEffect(() => { if (wasEditing.current && !editing) root.current?.querySelector('button')?.focus(); wasEditing.current = editing; }, [editing]);
    const length = Array.from(draft.trim()).length;
    const save = async (event: React.FormEvent) => {
        event.preventDefault(); if (lock.current || length > KANATA_TITLE_LIMIT) return;
        if(!sarNpcContentEnabled()||!unlocked||!profile){setError('称号入口已关闭或角色已不存在');return;}
        lock.current=true;setSaving(true); setError('');
        try {
            await saveKanataTitle(ownerId,userProfile,base.current,draft);
            setEditing(false);
        } catch(cause) { setError(cause instanceof Error?cause.message:'称号保存失败，请重试。'); }
        finally { lock.current=false;setSaving(false); }
    };
    if (!sarNpcContentEnabled()) return null;
    if (!unlocked) return <div className="sar-title-editor"><p>彼方称号 · 与艾文的二星回忆后开放</p></div>;
    return <div ref={root} className="sar-title-editor">
        {!editing&&error&&<p role="alert">{error}</p>}
        {!editing ? <button type="button" aria-label="修改彼方称号" disabled={!profile} onClick={() => { try{base.current={title,revision:profile?.vrState?.titleRevision,seed:readFishingMarketView().seed};setDraft(title);setError('');setEditing(true);}catch(cause){setError(cause instanceof Error?cause.message:'称号资料读取失败');} }}><span>彼方称号<strong>{title || '还没有称号'}</strong></span><PencilSimple size={16}/></button>
            : <form onSubmit={save} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); leave(); } }}>
                <label htmlFor="kanata-title">彼方称号<small>{length} / {KANATA_TITLE_LIMIT}</small></label>
                <input id="kanata-title" aria-label="彼方称号" autoFocus value={draft} onChange={event => setDraft(event.target.value)} placeholder="写一个喜欢的称号" aria-invalid={length > KANATA_TITLE_LIMIT} disabled={saving}/>
                {earnedTitles.length > 0 && <label>获得的称号<select aria-label="选择已获得称号" value="" disabled={saving} onChange={event=>{if(event.target.value)setDraft(event.target.value);}}><option value="">选一个称号</option>{earnedTitles.map(t=><option key={t} value={t}>{t}</option>)}</select></label>}
                <p>{ownerId === 'user' ? '留空保存即可清除。' : '角色也可以在活动中改自己的称号。留空保存即可清除。'}</p>
                {error && <p role="alert">{error}</p>}
                <div><button type="button" disabled={saving} onClick={()=>leave()}>取消</button><button type="submit" disabled={saving || length > KANATA_TITLE_LIMIT}>{saving ? '保存中…' : '保存称号'}</button></div>
            </form>}
    </div>;
}
