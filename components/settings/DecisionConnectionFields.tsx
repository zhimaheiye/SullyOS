import React, { useEffect, useState } from 'react';
import type { DecisionApiConfig, DecisionProfile } from '../../types';
import { DECISION_PROVIDERS, decisionKeys, decisionProfile, editDecisionProfile, normalizeApiBaseUrl, normalizeApiModel } from '../../utils/apiConfigNormalize';
import { DECISION_FORMATS, readSystemDecision, SYSTEM_DECISION_KEY } from '../../utils/decisionApi';
function ApiSecretInput({ value, onApply, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value'> & {
    value: string; onApply: (value: string) => void;
}) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    return <input {...props} type="password" autoComplete="off" value={draft} onChange={event => setDraft(event.target.value)}
        onBlur={() => { if (draft !== value) onApply(draft); }} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }} />;
}

function ConnectionText({ label, value, placeholder, url, onApply, fieldClass }: {
    label: string; value: string; placeholder: string; url?: boolean; onApply: (value: string) => void; fieldClass: string;
}) {
    const [draft, setDraft] = useState(value);
    useEffect(() => setDraft(value), [value]);
    const cleaned = url ? normalizeApiBaseUrl(draft) : normalizeApiModel(draft);
    const invalid = !!url && !!cleaned && !/^https?:\/\/[^/\s]+/i.test(cleaned);
    return <label className="block space-y-1">
        <span className="text-xs font-semibold">{label}</span>
        <input aria-label={label} aria-invalid={invalid} type={url ? 'url' : 'text'} pattern={url ? 'https?://.+' : undefined} value={draft}
            placeholder={placeholder} onChange={e => setDraft(e.target.value)} className={fieldClass}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
            onBlur={() => { if (!invalid && cleaned !== value) onApply(cleaned); }} />
        {invalid && <span role="alert" className="text-xs text-red-500">地址未生效，请填写以 http:// 或 https:// 开头的 API 基础地址。</span>}
    </label>;
}

export default function DecisionConnectionFields({ config, onChange, dark = false }: {
    config: DecisionApiConfig; onChange: (config: DecisionApiConfig, keyEdited?: boolean) => void; dark?: boolean;
}) {
    const { format } = config;
    const profile = decisionProfile(config);
    const formatInfo = DECISION_FORMATS[format];
    const apply = (patch: Partial<DecisionProfile>) => onChange(editDecisionProfile(config, format, patch), !!patch.apiKey);
    const keys = decisionKeys(profile.apiKey, format);
    const gemini = format === 'gemini';
    const openAi = format === 'openai';
    const fieldClass = 'w-full min-h-10 rounded-xl border px-3 py-2 text-sm font-mono ' +
        (dark ? 'bg-slate-900 border-white/10 text-slate-100' : 'bg-white/60 border-slate-200 text-slate-800');
    return <div className={`space-y-3 ${dark ? 'text-slate-200' : 'text-slate-700'}`}>
        <div role="group" aria-label="决策服务商" className="flex gap-1 rounded-xl border border-slate-400/30 p-1">
            {DECISION_PROVIDERS.map(id => <button key={id} type="button" aria-pressed={format === id}
                onClick={() => { if (id !== format) onChange(editDecisionProfile(config, id)); }}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold ${format === id ? 'bg-primary text-white' : ''}`}>
                {DECISION_FORMATS[id].label}
            </button>)}
        </div>
        <div className="space-y-1">
            <span className="text-xs font-semibold">API Key</span>
            {(gemini ? [...keys, ''] : [profile.apiKey]).map((key, index) =>
                <ApiSecretInput key={format + index} aria-label={formatInfo.label + ' 决策密钥' + (gemini ? ' ' + (index + 1) : '')}
                    value={key} placeholder={keys.length && gemini ? '添加另一个 Gemini 密钥' : '填写密钥'}
                    onApply={value => {
                        const updated = [...keys];
                        updated[index] = value;
                        apply({ apiKey: updated.join('\n') });
                    }} className={fieldClass + ' text-left'} />)}
            {gemini && <p className="text-xs opacity-75">密钥轮流使用，遇到限流时本次改用下一把。同一 Google 项目共享配额。</p>}
        </div>
        <ConnectionText key={format + '-url'} label="决策 API 地址" value={profile.baseUrl} placeholder={formatInfo.defaultBaseUrl}
            url onApply={baseUrl => apply({ baseUrl })} fieldClass={fieldClass} />
        <ConnectionText key={format + '-model'} label={openAi ? '决策模型 · OpenAI Decisions' : '决策模型'} value={profile.model}
            placeholder={openAi ? `默认 ${formatInfo.defaultModel}（留空即可）` : formatInfo.defaultModel}
            onApply={model => apply({ model })} fieldClass={fieldClass} />
    </div>;
}


export function SystemDecisionSettings() {
    const [config, setConfig] = useState(readSystemDecision);
    const [status, setStatus] = useState('');
    return <details className="rounded-xl border border-slate-200 p-3">
        <summary className="cursor-pointer font-semibold">决策模型</summary>
        <DecisionConnectionFields config={config} onChange={next => {
            try {
                localStorage.setItem(SYSTEM_DECISION_KEY, JSON.stringify(next));
                setConfig(next);
                setStatus('已保存');
            } catch { setStatus('无法保存，请检查本机存储'); }
        }} />
        <p role="status" className="text-xs text-slate-500">{status}</p>
    </details>;
}
