import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { LifeRecordSettings, LifeReminderChoice } from '../../types';
import { useOS } from '../../context/OSContext';
import { isAmsg2EnabledForChar } from '../../utils/amsg2Tasks';
import { trackDiaryEvent } from '../../utils/analytics';
import {
    DEFAULT_WATER_REMINDER, LIFE_REMINDER_DEFAULT_TEXT, LIFE_REMINDER_TEXT_MAX, WATER_REMINDER_INTERVALS,
    waterReminderTimes, type LifeReminderType,
} from '../../utils/lifeReminderCore';
import { readLifeReminderMarks, subscribeLifeReminderMarks } from '../../utils/lifeReminderMarks';
import { ActiveMsgStore } from '../../utils/activeMsgStore';
import { AMSG_GLOBAL_CONFIG_EVENT, isAmsg2WorkerActive } from '../../utils/amsgGlobalGate';
import { checkLifeReminderReadiness } from '../../utils/lifeReminders';
import { SESSION_SPACE_ID } from '../../utils/userSpaces';

export type LifeSettingsPatch = Partial<LifeRecordSettings> | ((current: LifeRecordSettings | null) => Partial<LifeRecordSettings>);

const NOT_READY = {
    'no-worker': '请先在「设置 → 主动消息 2.0」完成连接',
    'worker-outdated': '请先在「设置 → 主动消息 2.0」点击「更新 Worker」',
    unreachable: '暂时无法连接 Worker，请稍后重试',
} as const;

const muted = { color: 'var(--lf-muted)' };
const pickStyle = { background: 'var(--lf-chip-bg)', border: '1px solid var(--lf-rule)', color: 'var(--lf-crimson)' };
const pickClass = 'text-xs px-2 py-1 rounded-full outline-none font-bold min-w-0';

interface FieldProps {
    type: LifeReminderType;
    /** 提醒编号里空间之后的那一段，如 `med:计划编号`。 */
    idTail: string;
    label: string;
    value: LifeReminderChoice | undefined;
    onChange: (next: LifeReminderChoice | undefined) => Promise<unknown>;
    /** 角色来说时每天最多几次，一次以上才提示用量。 */
    perDay?: number;
    children?: React.ReactNode;
}

/** 到点提醒的开关、发送方和应用通知文案。用药、饮水共用，见 docs/life-reminders.md。 */
const LifeReminderField: React.FC<FieldProps> = ({ type, idTail, label, value, onChange, perDay = 1, children }) => {
    const { characters, addToast } = useOS();
    const [checking, setChecking] = useState(false);
    const busy = useRef(false);
    const [activeWorker, setActiveWorker] = useState<string | null | undefined>(undefined);
    useEffect(() => {
        let revision = 0, mounted = true;
        const refresh = () => {
            const current = ++revision;
            void ActiveMsgStore.getGlobalConfig().then(config => {
                if (mounted && current === revision) setActiveWorker(isAmsg2WorkerActive(config) ? config!.workerUrl! : null);
            }).catch(() => { if (mounted && current === revision) setActiveWorker(undefined); });
        };
        refresh();
        window.addEventListener(AMSG_GLOBAL_CONFIG_EVENT, refresh);
        return () => { mounted = false; window.removeEventListener(AMSG_GLOBAL_CONFIG_EVENT, refresh); };
    }, []);
    const senders = useMemo(() => characters.filter(isAmsg2EnabledForChar), [characters]);
    const scheduledSender = useSyncExternalStore(subscribeLifeReminderMarks, () => {
        try {
            const marks = readLifeReminderMarks();
            const mark = marks.reminders[`${SESSION_SPACE_ID}:${idTail}`];
            return activeWorker && marks.workerUrl === activeWorker && mark?.value ? mark.sender : null;
        } catch { return null; }
    }, () => null);
    // 选的角色已删除或关了 2.0 时，实际由应用发通知，这里照实显示。
    const sender = value && senders.some(c => c.id === value.sender) ? value.sender : 'app';

    const save = async (next: LifeReminderChoice | undefined, check = false) => {
        if (busy.current) return;
        busy.current = true;
        setChecking(true);
        try {
            if (check) {
                const readiness = await checkLifeReminderReadiness();
                if (readiness !== 'ready') { addToast(NOT_READY[readiness], 'error'); return; }
            }
            if (await onChange(next) === false) return;
            if (type !== 'med') trackDiaryEvent('设置生活提醒', { type, sender: !next ? 'off' : next.sender === 'app' ? 'app' : 'character' });
        } catch { addToast('提醒设置未保存，请重新核对后重试', 'error'); }
        finally { busy.current = false; setChecking(false); }
    };

    return (
        <div className="w-full space-y-1.5 text-xs" style={muted}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <label className="flex items-center gap-1.5 py-2">
                    <input type="checkbox" className="shrink-0 accent-[var(--lf-crimson)]" aria-label={label}
                        checked={!!value} disabled={checking} onChange={e => void save(e.target.checked ? { sender: 'app' } : undefined, e.target.checked)} />
                    到点提醒
                </label>
                {value && (
                    <select aria-label={`${label}发送方`} value={sender} disabled={checking} className={`${pickClass} ml-auto max-w-[60%]`} style={pickStyle}
                        onChange={e => void save({ ...value, sender: e.target.value })}>
                        <option value="app">应用通知</option>
                        {senders.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                )}
            </div>
            {value && <fieldset disabled={checking} className="min-w-0">{children}</fieldset>}
            {value && sender === 'app' && (
                <input key={value.text ?? ''} defaultValue={value.text ?? ''} disabled={checking} maxLength={LIFE_REMINDER_TEXT_MAX}
                    aria-label={`${label}通知内容`} placeholder={LIFE_REMINDER_DEFAULT_TEXT[type]} className="lf-ruled-input w-full"
                    onBlur={e => {
                        const text = e.target.value.trim() || undefined;
                        if (text !== value.text) void save({ ...value, text });
                    }} />
            )}
            {checking && <p role="status">正在保存提醒设置…</p>}
            {value && sender !== 'app' && perDay > 1 && <p>每天最多调用模型 {perDay} 次</p>}
            {value && (activeWorker === null ? <p role="status">主动消息 2.0 未连接或已关闭</p>
                : !scheduledSender ? <p role="status">等待同步至云端</p>
                : scheduledSender === 'app' && sender !== 'app' ? <p role="status">当前由应用通知兜底</p>
                : scheduledSender !== sender ? <p role="status">等待切换提醒发送方</p> : null)}
        </div>
    );
};

export const WaterReminderField: React.FC<{
    settings: LifeRecordSettings | null;
    onSaveSettings: (patch: LifeSettingsPatch) => Promise<void>;
}> = ({ settings, onSaveSettings }) => {
    const { addToast } = useOS();
    const current = { ...DEFAULT_WATER_REMINDER, enabled: false, sender: 'app', ...settings?.waterReminder };
    const patch = (next: Partial<typeof current>) => onSaveSettings(latest => {
        const persisted = { ...DEFAULT_WATER_REMINDER, enabled: false, sender: 'app', ...latest?.waterReminder };
        if (next.enabled === undefined && !persisted.enabled) throw new Error('饮水提醒已关闭');
        if (next.enabled === true && persisted.enabled !== current.enabled) throw new Error('饮水提醒已变更');
        if (next.sender !== undefined && persisted.sender !== current.sender) throw new Error('发送方已变更');
        if ('text' in next && persisted.text !== current.text) throw new Error('提醒文案已变更');
        const waterReminder = { ...persisted, ...next };
        if (waterReminder.enabled && waterReminderTimes(waterReminder.start, waterReminder.end, waterReminder.intervalMinutes).length === 0) throw new Error('饮水提醒时间有误');
        return { waterReminder };
    });
    const setRange = (next: { start?: string; end?: string }) => {
        const start = next.start ?? current.start, end = next.end ?? current.end;
        if (waterReminderTimes(start, end, current.intervalMinutes).length === 0) {
            addToast('结束时间需不早于开始时间', 'error');
            return;
        }
        void patch(next).catch(() => addToast('饮水提醒时间未保存，请重试', 'error'));
    };
    return (
        <LifeReminderField type="water" idTail="water" label="饮水提醒"
            value={current.enabled ? { sender: current.sender, text: current.text } : undefined}
            onChange={next => patch(next ? {
                ...(next.sender !== current.sender || !current.enabled ? { sender: next.sender } : {}),
                ...(current.enabled && 'text' in next && next.text !== current.text ? { text: next.text } : {}),
                ...(!current.enabled ? { enabled: true } : {}),
            } : { enabled: false })}
            perDay={waterReminderTimes(current.start, current.end, current.intervalMinutes).length}>
            <div className="flex flex-wrap items-center gap-2">
                <input type="time" aria-label="饮水提醒开始时间" value={current.start} className="lf-ruled-input w-[84px] tabular-nums"
                    onChange={e => { if (e.target.value) setRange({ start: e.target.value }); }} />
                <span>至</span>
                <input type="time" aria-label="饮水提醒结束时间" value={current.end} className="lf-ruled-input w-[84px] tabular-nums"
                    onChange={e => { if (e.target.value) setRange({ end: e.target.value }); }} />
                <select aria-label="饮水提醒间隔" value={current.intervalMinutes} className={`${pickClass} ml-auto`} style={pickStyle}
                    onChange={e => void patch({ intervalMinutes: Number(e.target.value) }).catch(() => addToast('饮水提醒间隔未保存，请重试', 'error'))}>
                    {WATER_REMINDER_INTERVALS.map(n => <option key={n} value={n}>每 {n / 60} 小时</option>)}
                </select>
            </div>
        </LifeReminderField>
    );
};

export default LifeReminderField;
