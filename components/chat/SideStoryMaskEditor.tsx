import React, { useState } from 'react';
import { loadStoryMaskWords, saveStoryMaskWords } from '../../utils/sideStoryMask';
export function useSideStoryMaskEditor() {
    const [rules, setRules] = useState(loadStoryMaskWords);
    const [draft, setDraft] = useState('');
    const reset = () => setDraft('');
    const [saveFailed, setSaveFailed] = useState(false);
    const save = (next: string[]) => { setRules(next); setSaveFailed(!saveStoryMaskWords(next)); };
    const apply = () => { if (draft.trim()) save([...new Set([...rules, draft.trim()])]); reset(); };
    return { rules, draft, setDraft, reset, save, saveFailed, apply, finishEdit: reset, previewRules: rules };
}
export default function SideStoryMaskEditor({ editor }: { editor: ReturnType<typeof useSideStoryMaskEditor> }) {
    return <div className="space-y-3 text-sm" data-manual-relay-control="">
        <p className="text-slate-500">只影响截图显示，复制仍保留原文。</p>
        {editor.saveFailed && <p role="alert">词表未保存。<button type="button" onClick={() => editor.save(editor.rules)}>重试保存</button></p>}
        {!!editor.rules.length && <button type="button" className="text-rose-600" onClick={() => {
            if (window.confirm('确定删除全部打码词？')) { editor.save([]); editor.reset(); }
        }}>清空词表</button>}
        <div className="flex gap-2">
            <input aria-label="新增打码词" value={editor.draft} onChange={event => editor.setDraft(event.target.value)}
                className="min-w-0 flex-1 rounded-lg border p-2 dark:bg-slate-800" />
            <button type="button" onClick={editor.apply} disabled={!editor.draft.trim()} className="rounded-lg border p-2">添加</button>
        </div>
        {editor.rules.map(word => <div key={word} className="flex justify-between gap-2">
            <span className="break-all">{word}</span><button type="button" onClick={() => editor.save(editor.rules.filter(item => item !== word))}>删除</button>
        </div>)}
    </div>;
}
