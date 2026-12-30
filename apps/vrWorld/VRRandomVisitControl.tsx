import React, { useEffect, useRef, useState } from 'react';
import { readRandomVisits, saveRandomVisits, validVisitRange, type RandomVisitSchedule, type RandomVisitChange } from '../../utils/vrWorld/randomVisits';

export function VRRandomVisitControl({ schedule, enrolled }: { schedule: RandomVisitSchedule | null; enrolled: number }) {
    const [busy, setBusy] = useState(false);
    const saving = useRef(false);
    const [error, setError] = useState('');
    const refresh = () => { void readRandomVisits().then(() => setError(''), () => setError('无法读取随机活动设置')); };
    useEffect(refresh, []);

    async function save(change: RandomVisitChange) {
        if (saving.current) return;
        saving.current = true; setBusy(true);
        setError('');
        try { await saveRandomVisits(change); }
        catch { setError('设置保存失败，请重试'); }
        finally { saving.current = false; setBusy(false); }
    }
    const enabled = schedule?.enabled === true;
    return <section className="rounded-2xl border border-indigo-300/20 bg-indigo-400/[0.08] p-3.5">
        <div className="flex items-center justify-between gap-3">
            <b className="text-[13px] text-indigo-100">全员随机活动</b>
            <button type="button" role="switch" aria-label="全员随机活动" aria-checked={enabled} disabled={!schedule || busy}
                onClick={() => void save({ enabled: !enabled })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${enabled ? 'bg-indigo-400' : 'bg-white/15'}`}>
                <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${enabled ? 'translate-x-5' : ''}`} />
            </button>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-indigo-200/75">从全部已接入角色中随机选一位去逛，包括「仅手动活动」的角色。关闭后恢复各自原来的安排。</p>
        {schedule?.enabled && <>
            <form key={`${schedule.minMinutes}-${schedule.maxMinutes}`} className="mt-3 flex flex-wrap items-end gap-2 text-[11px] text-indigo-100"
                onSubmit={event => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const minMinutes = Number(data.get('min')), maxMinutes = Number(data.get('max'));
                    if (!validVisitRange(minMinutes, maxMinutes)) { setError('请填写正整数分钟，最长间隔须大于或等于最短间隔'); return; }
                    void save({ minMinutes, maxMinutes });
                }}>
                {(['min', 'max'] as const).map(key => <label key={key} className="grid gap-1">
                    {key === 'min' ? '最短（分钟）' : '最长（分钟）'}
                    <input name={key} type="number" min="1" step="1" required disabled={busy}
                        defaultValue={key === 'min' ? schedule.minMinutes : schedule.maxMinutes}
                        className="w-20 rounded-lg border border-white/15 bg-black/25 px-2 py-1.5 tabular-nums" />
                </label>)}
                <button type="submit" disabled={busy} className="rounded-lg bg-indigo-400/20 px-3 py-2 font-semibold disabled:opacity-50">保存间隔</button>
            </form>
            <p className="mt-2 text-[10.5px] text-indigo-200/65">{enrolled ? `${enrolled} 位已接入 · 下次抽选 ${new Date(schedule.nextAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '等待角色接入'} · 调用失败就跳过本轮。</p>
        </>}
        {error && <p role="alert" className="mt-2 text-[11px] text-rose-300">{error}{!schedule && <button type="button" className="ml-2 underline" onClick={refresh}>重新读取</button>}</p>}
    </section>;
}
