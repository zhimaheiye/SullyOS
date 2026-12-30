import React, { useEffect, useRef, useState } from 'react';
import { CaretDown, CaretRight } from '@phosphor-icons/react';
import type { CharacterProfile } from '../../types';
const FIELD_CLASS = 'w-full bg-white border border-slate-200';
const INLINE_BUTTON_CLASS = 'px-3 py-2 text-sm text-slate-600';

interface ScheduleCustomPromptSettingsProps {
    character: CharacterProfile;
    onSave: (prompt: string | undefined,expected?:string) => void | Promise<void>;
    disabled?: boolean;
}

const ScheduleCustomPromptSettings: React.FC<ScheduleCustomPromptSettingsProps> = ({
    character,
    onSave,
    disabled = false,
}) => {
    const savedRaw = character.scheduleCustomPrompt || '';
    const savedValue = savedRaw.trim();
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState(savedRaw);
    const [savedNotice, setSavedNotice] = useState(false);
    const [saving,setSaving]=useState(false),[saveError,setSaveError]=useState('');
    const lock=useRef(false),base=useRef(character.scheduleCustomPrompt);
    const prevCharIdRef = useRef(character.id);
    const prevSavedRef = useRef(savedValue);

    useEffect(() => {
        if (prevCharIdRef.current !== character.id) {
            prevCharIdRef.current = character.id;
            prevSavedRef.current = savedValue;
            base.current=character.scheduleCustomPrompt;
            setSaveError('');setOpen(false);
            setDraft(savedRaw);
            setSavedNotice(false);
            return;
        }
        if (prevSavedRef.current !== savedValue) {
            const wasClean = draft.trim() === prevSavedRef.current;
            prevSavedRef.current = savedValue;
            if (wasClean) {base.current=character.scheduleCustomPrompt;setDraft(savedRaw);}
        }
    }, [character.id, character.scheduleCustomPrompt,savedRaw, savedValue, draft]);

    const dirty = draft.trim() !== savedValue;

    const commit=async(next:string|undefined)=>{
        if(disabled||lock.current)return;
        lock.current=true;setSaving(true);setSaveError('');setSavedNotice(false);
        try{await onSave(next,base.current);base.current=next;setDraft(next||'');setSavedNotice(true);}
        catch(error){setSaveError(error instanceof Error?error.message:'提示词未保存，请重试');}
        finally{lock.current=false;setSaving(false);}
    };
    const handleSave=()=>{if(dirty)void commit(draft.trim()||undefined);};
    const handleClear=()=>{
        if(disabled||lock.current)return;
        if(savedValue)void commit(undefined);
        else {setDraft('');setSavedNotice(false);setSaveError('');}
    };

    return (
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-slate-700">
            <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen(prev => !prev)}
                className="flex min-h-[32px] w-full items-center justify-between gap-2 text-left"
            >
                <span className="text-xs font-bold text-slate-700">自定义日程提示词</span>
                <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-slate-500">
                    {savedValue && <span>已设置</span>}
                    {open ? (
                        <CaretDown size={14} weight="bold" aria-hidden="true" className="text-slate-400" />
                    ) : (
                        <CaretRight size={14} weight="bold" aria-hidden="true" className="text-slate-400" />
                    )}
                </span>
            </button>

            {open && (
                <div className="mt-2.5 space-y-2.5">
                    <textarea
                        aria-label="角色自定义日程提示词"
                        rows={4}
                        value={draft}
                        disabled={disabled||saving}
                        onChange={e => {
                            setDraft(e.target.value);
                            setSavedNotice(false);setSaveError('');
                        }}
                        placeholder="例如：冬季怕冷，晚上偏爱室内热茶和看书，减少户外活动；留空则按原逻辑生成。"
                        className={`${FIELD_CLASS} !min-h-[96px] !rounded-xl !px-3 !py-2 !text-[13px] resize-y leading-relaxed`}
                    />
                    <div className="flex items-center justify-between gap-2">
                        <p role="status" className="min-w-0 flex-1 text-[11px] text-slate-500">
                            {saveError || (saving?'保存中…':dirty ? '未保存' : savedNotice ? '已保存，下次生成或重抽生效' : '')}
                        </p>
                        <div className="flex shrink-0 items-center gap-2">
                            {(draft.trim() || savedValue) && (
                                <button
                                    type="button"
                                    disabled={disabled||saving}
                                    onClick={handleClear}
                                    className={INLINE_BUTTON_CLASS}
                                >
                                    清空
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={!dirty || disabled || saving}
                                onClick={handleSave}
                                className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-xl bg-primary px-3.5 text-[13px] font-bold text-white transition-colors hover:bg-primary/90 disabled:opacity-45"
                            >
                                保存
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
};

export default ScheduleCustomPromptSettings;
