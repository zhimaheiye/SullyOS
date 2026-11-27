import React, { useEffect, useRef, useState } from 'react';
import type { CharacterLifePlace, CharacterProfile, CharacterRealPlaceSchedule } from '../../types';
import { editableLifePlaces, isSchedulePlaceSafetyCurrent, schedulePlaceUrl, scheduleRegionLabel, searchSchedulePlaces, searchScheduleRegions, type PlaceCandidate, type PlaceProvider, type PlaceRegion } from '../../utils/scheduleRealPlaces';
import { loadUserLocationConfig } from '../../utils/userLocationPrivacy';

const inputClass = 'min-w-0 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs';
const actionClass = 'shrink-0 text-xs font-bold text-violet-600 disabled:opacity-40';

function PlaceEditor({ initial, provider, region, onSave, onCancel }: {
    initial: CharacterLifePlace; provider: PlaceProvider; region?: PlaceRegion;
    onSave: (place: CharacterLifePlace) => void; onCancel: () => void;
}) {
    const [draft, setDraft] = useState(initial);
    const [lookup, setLookup] = useState(false);
    const [keyword, setKeyword] = useState(initial.binding?.place.name || initial.name);
    const [results, setResults] = useState<PlaceCandidate[]>([]);
    const [notice, setNotice] = useState('');
    const serial = useRef(0), safety = useRef(''), selectedSafety = useRef('');
    useEffect(() => {
        serial.current++; setResults([]); setNotice(''); setLookup(false);
        return () => { serial.current++; };
    }, [provider, region?.adcode, region?.placeId]);
    const search = async () => {
        if (!region || !keyword.trim()) return;
        const request = ++serial.current;
        setResults([]); setNotice('正在查询…');
        try {
            const snapshot = JSON.stringify(loadUserLocationConfig());
            const places = await searchSchedulePlaces(region, 'place', keyword.trim(), provider);
            if (request !== serial.current) return;
            safety.current = snapshot; setResults(places);
            setNotice(places.length ? '' : '没有找到匹配地点，仍可手动保存名称。');
        } catch (e) { if (request === serial.current) setNotice(e instanceof Error ? e.message : '地图查询失败'); }
    };
    const save = () => {
        if (draft.binding && draft.binding !== initial.binding && !isSchedulePlaceSafetyCurrent(selectedSafety.current)) {
            setNotice('本机地图设置已变化，请重新选择地图地点。'); setLookup(true); return;
        }
        const name = draft.name.trim(), purpose = draft.purpose.trim();
        if (name || purpose) onSave({ ...draft, name, purpose, binding: name ? draft.binding : undefined });
    };
    return <div className="space-y-2 rounded-xl border border-violet-200 bg-white p-3">
        <label className="block text-xs">地点名称<input autoFocus className={inputClass} value={draft.name} placeholder="例如巷口咖啡厅"
            onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        <label className="block text-xs">用途（选填）<input className={inputClass} value={draft.purpose} placeholder="例如排练、学习"
            onChange={e => setDraft({ ...draft, purpose: e.target.value })} /></label>
        {draft.binding && <div className="flex flex-wrap items-baseline gap-2 text-xs">
            <a className="text-blue-600" href={schedulePlaceUrl(draft.binding.place)} target="_blank" rel="noreferrer">{draft.binding.place.name} ↗</a>
            <button type="button" onClick={() => setDraft({ ...draft, binding: undefined })}>解除关联</button>
        </div>}
        {region && <button type="button" className={actionClass} aria-expanded={lookup} onClick={() => {
            setLookup(!lookup); setKeyword(draft.binding?.place.name || draft.name); serial.current++; setResults([]); setNotice('');
        }}>{lookup ? '收起地图查询' : draft.binding ? '更换地图地点' : '关联真实地图地点'}</button>}
        {lookup && region && <div>
            <div className="flex items-center gap-2"><input aria-label="地图地点关键词" className={inputClass} placeholder={`在${region.name}查找地点`}
                value={keyword} onChange={e => { serial.current++; setKeyword(e.target.value); setResults([]); setNotice(''); }}
                onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void search(); } }} />
                <button type="button" className={actionClass} disabled={!keyword.trim()} onClick={search}>查找</button></div>
            {results.map(candidate => <button type="button" key={candidate.id} className="block w-full border-b py-2 text-left text-xs" onClick={() => {
                if (!isSchedulePlaceSafetyCurrent(safety.current)) { setResults([]); setNotice('本机设置已变化，请重新查询'); return; }
                const { latitude, longitude, ...place } = candidate;
                selectedSafety.current = safety.current;
                setDraft({ ...draft, name: draft.name.trim() || place.name, binding: { place, region } });
                setLookup(false); setResults([]); setNotice('');
            }}>{candidate.name} · {candidate.district || candidate.city}</button>)}
        </div>}
        {notice && <p role="status" className="text-xs text-slate-600">{notice}</p>}
        <div className="flex items-center gap-4">
            <button type="button" className={actionClass} disabled={!draft.name.trim() && !draft.purpose.trim()} onClick={save}>保存地点</button>
            <button type="button" className="text-xs" onClick={onCancel}>取消</button>
        </div>
    </div>;
}

export default function RealPlaceScheduleSettings({ character, onChange }: {
    character: CharacterProfile; onChange: (config: CharacterRealPlaceSchedule) => void;
}) {
    const config: CharacterRealPlaceSchedule = character.realPlaceSchedule || { enabled: false };
    const provider = config.provider || 'amap';
    let hasKey = false;
    if (config.enabled) {
        try { const saved = loadUserLocationConfig(); hasKey = !!(provider === 'amap' ? saved.amapKey : saved.geoapifyKey); }
        catch { /* Manual places remain available. */ }
    }
    const places = editableLifePlaces(config);
    const [editing, setEditing] = useState<CharacterLifePlace>();
    const [keyword, setKeyword] = useState(''), [regions, setRegions] = useState<PlaceRegion[]>([]);
    const [notice, setNotice] = useState('');
    const serial = useRef(0);
    useEffect(() => {
        serial.current++; setRegions([]); setNotice(''); setKeyword('');
        return () => { serial.current++; };
    }, [character.id, config.enabled, provider, config.region?.adcode, config.region?.placeId]);
    const persist = (next: Partial<CharacterRealPlaceSchedule>) => {
        // Materialize all old provider profiles together before a region or provider can change.
        const savedLocations: CharacterRealPlaceSchedule['savedLocations'] = {};
        for (const source of ['amap', 'geoapify'] as const) {
            const region = source === provider ? config.region : config.savedLocations?.[source]?.region;
            if (region) savedLocations[source] = { region };
        }
        onChange({ ...config, anchors: undefined, savedLocations, lifePlaces: places, ...next });
    };
    const searchRegion = async () => {
        const request = ++serial.current;
        setRegions([]); setNotice('正在查询区域…');
        try {
            const found = await searchScheduleRegions(keyword.trim(), undefined, provider);
            if (request !== serial.current) return;
            setRegions(found); setNotice(found.length ? '' : '没有找到匹配区域');
        } catch (e) { if (request === serial.current) setNotice(e instanceof Error ? e.message : '区域查询失败'); }
    };
    const editor = editing && <PlaceEditor key={editing.id} initial={editing} provider={provider} region={hasKey ? config.region : undefined}
        onCancel={() => setEditing(undefined)} onSave={item => {
            persist({ lifePlaces: places.some(place => place.id === item.id) ? places.map(place => place.id === item.id ? item : place) : [...places, item] });
            setEditing(undefined);
        }} />;
    return <section className="mb-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-slate-700">
        <div className="flex items-center justify-between"><h4 className="text-sm font-bold">角色地点</h4>
            <button type="button" className={actionClass} disabled={!!editing} onClick={() => setEditing({ id: crypto.randomUUID(), name: '', purpose: '' })}>＋ 添加地点</button></div>
        <div className="grid gap-2">{places.map(item => editing?.id === item.id ? <React.Fragment key={item.id}>{editor}</React.Fragment> :
            <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="min-w-0 flex-1 break-words"><strong className="block text-sm">{item.name || item.purpose}</strong>
                    {item.name && item.purpose && <span className="text-xs text-slate-500">{item.purpose}</span>}
                    {item.binding && <a href={schedulePlaceUrl(item.binding.place)} target="_blank" rel="noreferrer" className="ml-1 text-xs text-blue-600">地图查看</a>}</div>
                <button type="button" className={actionClass} disabled={!!editing} onClick={() => setEditing(item)}>{item.name ? '编辑' : '填写'}</button>
                <button type="button" className="text-xs text-slate-500 disabled:opacity-40" disabled={!!editing} onClick={() => persist({ lifePlaces: places.filter(place => place.id !== item.id) })}>移除</button>
            </div>)}
            {editing && !places.some(place => place.id === editing.id) && editor}
        </div>
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold">真实地点增强</span>
            <button type="button" role="switch" aria-label="真实地点增强" aria-checked={config.enabled} onClick={() => persist({ enabled: !config.enabled })}
                className={`h-6 w-10 rounded-full p-1 ${config.enabled ? 'bg-primary' : 'bg-slate-300'}`}><span className={`block h-4 w-4 rounded-full bg-white transition-transform ${config.enabled ? 'translate-x-4' : ''}`}/></button></div>
        {config.enabled && <div className="space-y-2">
            <label className="block text-xs">地图服务<select className={inputClass} value={provider} onChange={e => {
                const source = e.target.value as PlaceProvider; persist({ provider: source, region: config.savedLocations?.[source]?.region });
            }}><option value="amap">高德 · 中国地点</option><option value="geoapify">Geoapify · 全球地点</option></select></label>
            <p className="text-xs">生活区域：{config.region ? scheduleRegionLabel(config.region) : '未设置'}
                {config.region && <button type="button" className="ml-2 text-slate-500" onClick={() => persist({ region: undefined })}>清除区域</button>}</p>
            <div className="flex items-center gap-2"><input aria-label="搜索角色生活城市或区县" className={inputClass} value={keyword} placeholder="城市或区县"
                onChange={e => { serial.current++; setKeyword(e.target.value); setNotice(''); setRegions([]); }} />
                <button type="button" disabled={!hasKey || !keyword.trim()} className={actionClass} onClick={searchRegion}>查区域</button></div>
            {!hasKey && <p className="text-xs text-amber-700">查地图地点前，请在「系统设置 → 实时感知 → 真实定位」保存所选服务的 Key。</p>}
            {regions.map(region => <button type="button" className="block py-1 text-left text-xs" key={region.placeId || region.adcode}
                onClick={() => { persist({ region }); setRegions([]); setKeyword(''); }}>{scheduleRegionLabel(region)}</button>)}
            {notice && <p role="status" className="text-xs">{notice}</p>}
            <p className="text-[10px] text-slate-500">使用本机已保存的地图 Key。仅通过区域和隐私检查的地点可标记为真实地点。</p>
            {provider === 'geoapify' && <p className="text-[10px]">Powered by <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">Geoapify</a> · © OpenStreetMap contributors</p>}
        </div>}
    </section>;
}
