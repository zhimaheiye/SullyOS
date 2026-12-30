import { useEffect, useState } from 'react';
import { apiSite, apiSiteInterval } from '../../utils/apiSitePacing';
import { setApiSiteInterval, subscribeRotation } from '../../utils/apiChannelRotation';

export default function ApiSiteIntervalField({ baseUrl }: { baseUrl?: string }) {
    const host = apiSite(baseUrl || '');
    const read = () => String(apiSiteInterval(host) || '');
    const [value, setValue] = useState(read);
    const [problem, setProblem] = useState('');
    useEffect(() => {
        const sync = () => setValue(String(apiSiteInterval(host) || ''));
        sync();
        setProblem('');
        return subscribeRotation(sync);
    }, [host]);
    if (!host) return null;

    return <div className="min-w-0">
        <label className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            <span>最小请求间隔（秒）</span>
            <input type="number" inputMode="decimal" min="0" step="any" placeholder="0"
                title={host} value={value} className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-800"
                onChange={event => { setValue(event.target.value); setProblem(''); }}
                onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
                onBlur={event => {
                    const seconds = Number(event.currentTarget.value);
                    if (!event.currentTarget.validity.valid) {
                        setProblem('请输入有效的请求间隔');
                        return;
                    }
                    if (seconds === apiSiteInterval(host)) return;
                    void Promise.resolve().then(() => setApiSiteInterval(baseUrl!, seconds)).catch(error =>
                        setProblem(error instanceof Error ? error.message : '保存请求间隔失败'));
                }} />
        </label>
        {problem && <p role="alert" className="mt-1 text-xs text-amber-700">{problem}</p>}
    </div>;
}
