import React, { useEffect, useRef, useState } from 'react';
import type { Emoji } from '../../types';
import { backfillStickerOriginal } from '../../utils/emojiLibrary';
import { trackEvent } from '../../utils/analytics';

type Entry = [string, Emoji[]];

export default function StickerOriginalBackfill({ missing, onSaved }: {
    missing?: Map<string, Emoji[]>;
    onSaved: () => Promise<void>;
}) {
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    const [failures, setFailures] = useState(new Map<string, string>());
    const active = useRef<AbortController | null>(null);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; active.current?.abort(); };
    }, []);

    async function save(entries: Entry[]) {
        if (!entries.length || active.current) return;
        const control = new AbortController();
        active.current = control;
        setBusy(true);
        let saved = 0, failed = 0;
        for (const [i, [url, rows]] of entries.entries()) {
            if (control.signal.aborted) break;
            setStatus(`正在补存 ${i + 1} / ${entries.length} · ${rows[0].name}`);
            let reason = '';
            try {
                await backfillStickerOriginal(url, rows);
                saved++;
            } catch (error) {
                failed++;
                reason = error instanceof Error && error.name === 'Error' ? error.message : '本机未能保存原图';
            }
            if (mounted.current) setFailures(previous => {
                const next = new Map(previous);
                if (reason) next.set(url, reason);
                else next.delete(url);
                return next;
            });
        }
        active.current = null;
        trackEvent('补存表情原图', { 结果: control.signal.aborted ? '停止' : failed ? saved ? '部分完成' : '失败' : '完成' });
        if (!mounted.current) return;
        setBusy(false);
        setStatus(`${control.signal.aborted ? '已停止。' : ''}本次已保存 ${saved} 张，失败 ${failed} 张。`);
        if (saved) {
            try { await onSaved(); }
            catch { if (mounted.current) setStatus(`已保存 ${saved} 张。重新打开本机空间可刷新列表。`); }
        }
    }

    const pending = missing ? [...missing.entries()] : [];
    const retry = pending.filter(([url]) => failures.has(url));
    return <>
        <div className="st-actions">
            <button className="st-primary" disabled={busy || !pending.length} onClick={() => void save(pending)}>
                补存原图{missing ? `（${missing.size}）` : ''}
            </button>
            {busy && <button onClick={() => active.current?.abort()}>本张完成后停止</button>}
            {!busy && retry.length > 1 && <button onClick={() => void save(retry)}>重试失败项</button>}
        </div>
        {status && <p role="status">{status}</p>}
        {retry.map(entry => <div key={entry[0]} className="st-check">
            <span>{entry[1].map(row => row.name).join('、')}<small>　{failures.get(entry[0])}</small></span>
            <button disabled={busy} onClick={() => void save([entry])}>重试</button>
        </div>)}
    </>;
}
