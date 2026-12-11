import React, { useEffect, useState } from 'react';
import { DECISION_FORMATS, isDecisionApiReady, readSystemDecision } from '../../utils/decisionApi';
import { readSpaceDecisionSettings, saveSpaceDecisionSettings, SPACE_DECISION_STORAGE } from '../../utils/spaceDecisions';
import DecisionConnectionFields from './DecisionConnectionFields';

export default function SpaceDecisionSettings({ dark = false, description }: { dark?: boolean; description?: string }) {
    const [draft, setDraft] = useState(readSpaceDecisionSettings);
    const [feedback, setFeedback] = useState('');
    useEffect(() => {
        const refresh = () => { setDraft(readSpaceDecisionSettings()); setFeedback(''); };
        const onStorage = (event: StorageEvent) => {
            if (!event.key || event.key.endsWith(SPACE_DECISION_STORAGE)) refresh();
        };
        window.addEventListener(SPACE_DECISION_STORAGE, refresh);
        window.addEventListener('storage', onStorage);
        return () => {
            window.removeEventListener(SPACE_DECISION_STORAGE, refresh);
            window.removeEventListener('storage', onStorage);
        };
    }, []);
    const system = readSystemDecision();
    return <form className={`space-y-3 ${dark ? 'text-slate-200' : 'text-slate-700'}`} onSubmit={event => {
        event.preventDefault();
        try { saveSpaceDecisionSettings(draft); setFeedback('已保存，下次判定时生效。'); }
        catch { setFeedback('保存失败，请检查浏览器本地存储。'); }
    }}>
        <label className="block space-y-1">
            <span className="text-sm font-semibold">答案之书的决策来源</span>
            <select className={`w-full min-h-11 rounded-xl border px-3 text-sm ${dark ? 'border-white/10 bg-slate-900' : 'border-slate-200 bg-white'}`}
                value={draft.followSystem ? 'system' : 'space'} onChange={event => {
                    setDraft({ ...draft, followSystem: event.target.value === 'system' }); setFeedback('');
                }}>
                <option value="space">单独配置</option>
                <option value="system">跟随系统决策模型</option>
            </select>
        </label>
        {draft.followSystem
            ? <p className="text-xs">设置 → API 配置 → 决策模型 · {isDecisionApiReady(system) ? DECISION_FORMATS[system.format].label : '未配置'}</p>
            : <DecisionConnectionFields config={draft.config} dark={dark} onChange={config => { setDraft({ ...draft, config }); setFeedback(''); }} />}
        <p className="text-xs leading-relaxed opacity-80">{description ?? '所选服务用于当前空间的答案之书、海龟汤主持、自主生活在线判定和主动消息 1.0 全员随机。答案之书发送本题与选项，海龟汤发送本局材料，自主生活发送时间和活动状态。全员随机可发送角色设定、私聊历史、生活卡和图片。'}</p>
        <button type="submit" className="min-h-11 w-full rounded-xl bg-primary px-4 font-bold text-white">保存决策 API</button>
        {feedback && <p role="status" className="text-xs">{feedback}</p>}
    </form>;
}
