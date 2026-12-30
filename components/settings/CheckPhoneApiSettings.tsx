import React, { useState } from 'react';
import type { APIConfig } from '../../types';
import { useCheckPhoneApi } from '../../hooks/useCheckPhoneApi';
import { setCheckPhoneApi } from '../../utils/checkPhoneApi';
import ApiSlotEditor from './ApiSlotEditor';

export function CheckPhoneApiEditor({ settings, source }: {
    settings: ReturnType<typeof useCheckPhoneApi>;
    source: '设置页' | '业务面板';
}) {
    return <ApiSlotEditor
        slotName="查手机"
        source={source}
        value={settings.slot}
        onCommit={setCheckPhoneApi}
        followButtonLabel="恢复跟随主 API"
        followSummary={settings.summary}
        helperText="手机记录、联系人对话、智能体和人格模拟共用此设置，对所有机主生效。"
        meta={{ appId: 'checkphone', appName: '查手机' }}
    />;
}

export function CheckPhoneApiCard({ mainApi }: { mainApi: APIConfig }) {
    const settings = useCheckPhoneApi(mainApi);
    const [open, setOpen] = useState(false);
    return <details onToggle={event => setOpen(event.currentTarget.open)} className="rounded-xl border border-slate-200 bg-white p-3">
        <summary className="cursor-pointer list-none">
            <strong className="text-sm text-slate-700">查手机文本生成</strong>
            <p className="mt-1 break-all text-[11px] text-indigo-600">{settings.label} · {settings.summary}</p>
        </summary>
        {open && <div className="mt-3 border-t border-slate-100 pt-3">
            <CheckPhoneApiEditor settings={settings} source="设置页" />
        </div>}
    </details>;
}
