import React, { useState } from 'react';
import { X } from '@phosphor-icons/react';
import { cancelQuickRetryWait, retryQuickAction, type QuickRetryState } from '../../utils/quickRetry';

export function QuickRetryControls({ action, inline = false, onRetry }: { action: QuickRetryState; inline?: boolean; onRetry?: () => void }) {
    const waiting = action.phase === 'waiting';
    const time = action.retryAt && new Date(action.retryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return <div className={inline ? 'mb-2 rounded-lg bg-white/5 px-3 py-2 text-xs text-amber-100' : 'min-w-0 text-xs text-slate-700'}>
        <p className="font-semibold break-words">{action.label}</p>
        <p role="status" className="mt-1 max-h-20 overflow-auto whitespace-pre-wrap break-words">
            {action.message}{waiting && time ? ` · ${time}` : ''}
        </p>
        {action.phase !== 'running' && <button type="button"
            data-manual-relay-action={waiting ? undefined : ''}
            className={`mt-2 rounded-lg px-3 py-2 font-bold ${inline ? 'bg-amber-200/15 text-amber-100' : 'bg-slate-100 text-slate-800'}`}
            onClick={() => {
                if (waiting) cancelQuickRetryWait(action.key);
                else { retryQuickAction(action.key); onRetry?.(); }
            }}>
            {waiting ? '取消等待' : action.rotation ? '重新轮询并重试' : '重试'}
        </button>}
    </div>;
}

export function QuickRetryNotice({ latest }: { latest?: QuickRetryState }) {
    const [dismissed, setDismissed] = useState<QuickRetryState | undefined>();
    if (!latest || latest.phase === 'running' || latest === dismissed) return null;
    return <div className="pointer-events-auto flex max-w-[85%] items-start gap-3 rounded-2xl border border-black/5 bg-white/95 px-4 py-3 shadow-xl">
        <QuickRetryControls action={latest}/>
        <button type="button" aria-label="收起提示" className="rounded-lg p-1 text-slate-500" onClick={() => setDismissed(latest)}><X size={16}/></button>
    </div>;
}
