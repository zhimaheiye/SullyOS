import React, { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowsOutCardinal, ArrowCounterClockwise, Camera, CaretLeft, DoorOpen, DownloadSimple, Eye, PaintBrush, Plus, Sparkle, UploadSimple, X } from '@phosphor-icons/react';
import { useOS } from '../../context/OSContext';
import { copyTextToClipboard } from '../../utils/clipboard';
import { shareOrDownloadBlob } from '../../utils/shareExport';
import {
    addImportedItem, applySpacePackage, blankDesign, copySpaceDesign, makeSpacePackage, newSpaceItem, newSpaceRoom,
    parseSpacePackageText, sampleDesign, SPACE_ITEM_LABELS, SPACE_THEMES, spaceLayoutProblems, takePendingSpacePackage,
    validateSpaceDesign, type SpaceDesignImport,
} from '../../utils/personalSpace/design';
import { generateSpaceDesign, spaceDesignGuide } from '../../utils/personalSpace/designGeneration';
import { MAX_SPACE_PACKAGE_BYTES, readSpaceMedia, spaceMediaUrl, spaceTemplateDocument } from '../../utils/personalSpace/designMedia';
import { isSpaceMediaId, retainUnchangedSpaceMedia } from '../../utils/personalSpace/media';
import { ITEM_KINDS, SELF, type Access, type CreatorProps, type ItemKind, type SpaceDesign, type SpaceItem, type SpaceRoom } from '../../utils/personalSpace/model';
import { isPersonalSpaceCharacter, personalSpaceCharacterLabels } from '../../utils/personalSpace/participants';
import { LifeBinding } from './LifeSettings';
import Scene from './Scene';
import { sceneMoveProblem, sceneShiftItems, sceneView } from './sceneLayout';
import { cameraPose, sceneCamera } from './sceneCamera';
import './creator.css';

type Tab = 'room' | 'objects' | 'visits';
type Panel = 'move' | 'appearance' | 'camera';
type Sheet = 'ai' | 'import' | 'export' | 'samples' | null;
const themeNotes = { home: '斜照、书桌与一把扶手椅', office: '两处工位和独立茶水间', ancient: '推开纸门，落座读卷', fantasy: '星光、夜灯与能留下文字的镜面' };
const permissions = { resident: '常住', visit: '可自行到访', invite: '需邀请', deny: '不可进入' };
const message = (error: unknown) => error instanceof Error ? error.message : '当前操作未完成';
const metre = (value: number) => Math.round(value * 100) / 100;

function blockedCamera(design: SpaceDesign) {
    for (const room of design.rooms) {
        const {eye} = cameraPose(sceneView(room, 'room').pose);
        const entrance = cameraPose(sceneView(room, 'door').pose);
        if (!sceneCamera(room,'door','room',entrance.eye)) return '「'+room.name+'」的门口无法通行，请给开门和落脚留出空间。';
        for (const piece of room.items) {
            if (!piece.camera) continue;
            const reachable = sceneCamera(room,'room',piece.id,eye);
            if (!reachable) return `「${room.name}」通往「${piece.name}」的镜头被挡住了，可以移动物件或调整经由点。`;
        }
    }
}

function SvgInput({onApply}:{onApply:(url:string)=>void}) {
    const [source,setSource]=useState('');
    const [warning,setWarning]=useState('');
    return <details className="psc-disclosure">
        <summary>粘贴 SVG 代码</summary>
        <Field label="物件图案"><textarea value={source} rows={4} spellCheck={false} placeholder="<svg …>…</svg>"
            onChange={event=>{setSource(event.target.value);setWarning('');}}/></Field>
        <button type="button" disabled={!source.trim()} onClick={()=>{
            const url=spaceMediaUrl('svg',source.trim());
            if(!url) {setWarning('无法使用这段 SVG。请检查图形格式，移除脚本和外部链接。');return;}
            onApply(url);setSource('');setWarning('图案已应用到草稿。');
        }}>应用图案</button>
        {warning && <p role="status">{warning}</p>}
    </details>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
    return <label className="psc-field"><span>{label}</span>{children}</label>;
}

function NumberField({ label, value, min, max, step = 0.1, onChange }: {
    label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void;
}) {
    return <Field label={label}><input type="number" value={metre(value)} min={min} max={max} step={step}
        onChange={event => { if (Number.isFinite(event.target.valueAsNumber)) onChange(event.target.valueAsNumber); }} /></Field>;
}

function rotatePlace(items: SpaceItem[], id: string, rotation: number): SpaceItem[] {
    const anchor = items.find(item => item.id === id);
    if (!anchor) return items;
    const radians = (rotation - anchor.rotation) * Math.PI / 180;
    const cos = Math.cos(radians), sin = Math.sin(radians);
    const map = new Map(items.map(item => [item.id, item]));
    const around = (point: { x: number; z: number }) => {
        const dx = point.x - anchor.x, dz = point.z - anchor.z;
        return { x: metre(anchor.x + dx * cos + dz * sin), z: metre(anchor.z - dx * sin + dz * cos) };
    };
    return items.map(item => {
        let node: SpaceItem | undefined = item;
        const seen = new Set<string>();
        while (node && node.id !== id && !seen.has(node.id)) {
            seen.add(node.id);
            node = node.parentId ? map.get(node.parentId) : undefined;
        }
        if (node?.id !== id) return item;
        return { ...item, ...around(item), rotation: ((item.rotation + rotation - anchor.rotation + 540) % 360) - 180,
            camera: item.camera && { ...item.camera, via: item.camera.via?.map(around) } };
    });
}

export default function Creator({ initial, ownerId, start, onSave, onClose }: CreatorProps) {
    const { apiConfig, characters: installedCharacters, characterGroups, userProfile, registerBackHandler } = useOS();
    const characters = useMemo(() => installedCharacters.filter(isPersonalSpaceCharacter), [installedCharacters]);
    const [design, setDesign] = useState<SpaceDesign>(() => initial ? copySpaceDesign(initial) : start === 'sample' ? sampleDesign('home', ownerId) : blankDesign(ownerId));
    const [roomId, setRoomId] = useState(() => design.rooms[0].id);
    const [selection, setSelection] = useState('');
    const [tab, setTab] = useState<Tab>('room');
    const [panel, setPanel] = useState<Panel>('move');
    const [kind, setKind] = useState<ItemKind>('desk');
    const [preview, setPreview] = useState(start === 'sample');
    const [focus, setFocus] = useState<string>(start === 'sample' ? 'door' : 'room');
    const [previewPage, setPreviewPage] = useState(0);
    const [sheet, setSheet] = useState<Sheet>(() => start === 'ai' ? 'ai' : start === 'import' ? 'import' : start === 'new' ? 'samples' : null);
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [undoDesign, setUndoDesign] = useState<SpaceDesign>();
    const [confirmLeave, setConfirmLeave] = useState(false);
    const [confirmSave, setConfirmSave] = useState(false);
    const [templatePreview, setTemplatePreview] = useState<string>();
    const [incoming, setIncoming] = useState<SpaceDesignImport>();
    const [paste, setPaste] = useState('');
    const [brief, setBrief] = useState('');
    const [reference, setReference] = useState<{ name: string; url: string }>();
    const [shareMedia, setShareMedia] = useState(false);
    const [sharePages, setSharePages] = useState(false);
    const [shareItem, setShareItem] = useState(false);
    const generation = useRef<AbortController | null>(null);
    const pendingFile = useRef(0);
    const room = design.rooms.find(entry => entry.id === roomId) ?? design.rooms[0];
    const item = room.items.find(entry => entry.id === selection);
    const previewPages = preview ? room.items.find(entry => entry.id === focus)?.pages : undefined;
    const labels = useMemo(() => personalSpaceCharacterLabels(characters, characterGroups), [characters, characterGroups]);
    const roster = [{ id: SELF, name: userProfile.name?.trim() ? `${userProfile.name}（我）` : '我' },
        ...characters.map(character => ({ id: character.id, name: labels.get(character.id) ?? character.name }))];
    const removedIds = new Set(initial?.rooms.flatMap(entry => [entry.id, ...entry.items.map(piece => piece.id)]).filter(id =>
        !design.rooms.some(entry => entry.id === id || entry.items.some(piece => piece.id === id))));
    const impacted = initial?.events.filter(event => removedIds.has(event.roomId) || Boolean(event.itemId && removedIds.has(event.itemId))).length ?? 0;
    const parserProblems = incoming?.kind === 'space' ? spaceLayoutProblems(incoming.design.rooms) : [];

    useEffect(() => {
        if (start !== 'import') return;
        try { const pending = takePendingSpacePackage(); if (pending) setIncoming(pending); } catch (error) { setNotice(message(error)); }
    }, [start]);
    useEffect(() => () => { generation.current?.abort(); pendingFile.current += 1; }, []);

    const back = useCallback(() => {
        if (generation.current) { generation.current.abort(); return true; }
        if (busy) return true;
        if (confirmLeave) setConfirmLeave(false);
        else if (confirmSave) setConfirmSave(false);
        else if (templatePreview !== undefined) setTemplatePreview(undefined);
        else if (sheet) { setSheet(null); pendingFile.current += 1; }
        else if (preview) { setPreview(false); setFocus('room'); }
        else if (dirty) setConfirmLeave(true);
        else onClose();
        return true;
    }, [busy, confirmLeave, confirmSave, dirty, onClose, preview, sheet, templatePreview]);
    useEffect(() => registerBackHandler(back), [back, registerBackHandler]);

    function update(updater: (previous: SpaceDesign) => SpaceDesign, undoable = true) {
        if (undoable) setUndoDesign(design);
        setDesign(updater);
        setDirty(true);
    }
    function changeRoom(patch: Partial<SpaceRoom>) {
        update(previous => ({ ...previous, rooms: previous.rooms.map(value => value.id === room.id ? { ...value, ...patch } : value) }));
    }
    function changeItem(patch: Partial<SpaceItem>) {
        changeRoom({ items: room.items.map(value => value.id === item?.id ? { ...value, ...patch } : value) });
    }
    function selectRoom(id: string) {
        setRoomId(id); setSelection(''); setFocus(preview ? 'door' : 'room'); setNotice('');
    }
    function selectObject(id: string) {
        if (preview) { setFocus(id); setPreviewPage(0); return; }
        if (id === 'room' || id === 'door') { setSelection(''); setTab('room'); return; }
        setSelection(id); setTab('objects');
    }
    function move(id: string, x: number, z: number) {
        const nx = metre(x), nz = metre(z);
        const problem = sceneMoveProblem(room, id, nx, nz, design.door);
        if (problem) { setNotice(problem); return; }
        changeRoom({ items: sceneShiftItems(room.items, id, nx, nz) });
        setNotice('');
    }
    function removeObject() {
        if (!item) return;
        changeRoom({ items: room.items.filter(value => value.id !== item.id).map(value => value.parentId === item.id ? { ...value, parentId: item.parentId, y: item.parentId ? value.y : 0 } : value) });
        setSelection(''); setFocus('room');
    }
    function installDraft(from: SpaceDesignImport, asUpdate = false) {
        if (from.kind === 'item') {
            const next = addImportedItem(room, from.item, asUpdate);
            changeRoom({ items: [...room.items.filter(value => value.id !== next.id), next] });
            setSelection(next.id); setTab('objects'); setFocus('room'); setPreview(false);
        } else {
            update(previous => applySpacePackage(previous, from.design));
            setRoomId(from.design.rooms[0].id); setSelection(''); setFocus('door'); setPreview(true);
        }
        setIncoming(undefined); setPaste(''); setSheet(null); setNotice('');
    }
    const readPackage = (source: string) => {
        setIncoming(parseSpacePackageText(source, design.ownerId));
        setNotice('');
    };
    async function loadFile(file?: File) {
        if (!file) return;
        const ticket = ++pendingFile.current;
        try {
            if (file.size > MAX_SPACE_PACKAGE_BYTES) throw new Error('制作包限 24 MB');
            const raw = await file.text();
            if (ticket === pendingFile.current) readPackage(raw);
        } catch (error) {
            if (ticket !== pendingFile.current) return;
            setIncoming(undefined); setNotice(message(error)); }
    }
    async function exportPackage() {
        setBusy(true);
        try {
            const bundle = makeSpacePackage(design, shareItem ? item : undefined, shareMedia, sharePages);
            const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
            if (blob.size > MAX_SPACE_PACKAGE_BYTES) throw new Error('制作包超过 24 MB，可以去掉素材或单独分享物件。');
            const name = (shareItem ? item?.name : design.name)?.replace(/[<>:"/\\|?*]/g, '_') || '个人空间';
            const result = await shareOrDownloadBlob({ blob, fileName: `${name}.sully-space.json`, shareTitle: name, nativeChunked: true });
            if (result !== 'cancelled') { setNotice('制作包已导出'); setSheet(null); }
        } catch (error) { setNotice(message(error)); }
        finally { setBusy(false); }
    }
    async function save() {
        const problem = validateSpaceDesign(design)[0] ?? blockedCamera(design);
        if (problem) { setNotice(problem); setConfirmSave(false); return; }
        if (impacted && !confirmSave) { setConfirmSave(true); return; }
        setBusy(true);
        try { await onSave(retainUnchangedSpaceMedia(copySpaceDesign(design), initial)); }
        catch (error) { setNotice(message(error)); }
        finally { setBusy(false); setConfirmSave(false); }
    }
    async function generate(event: FormEvent) {
        event.preventDefault();
        if (generation.current || !brief.trim()) return;
        const controller = new AbortController();
        generation.current = controller;
        setNotice('');
        try {
            setBusy(true);
            const result = await generateSpaceDesign(apiConfig, brief.trim(), reference?.url, design.ownerId, design.theme, controller.signal);
            setIncoming(result); setSheet('import'); setReference(undefined);
        } catch (error) { if (!controller.signal.aborted) { setNotice(message(error)); } }
        finally { if (generation.current === controller) { generation.current = null; setBusy(false); } }
    }
    async function uploadAsset(file: File | undefined, role: 'picture' | 'font' | 'reference') {
        if (!file) return;
        const requestRoom = room.id, requestItem = item?.id;
        try {
            const type = role === 'font' ? 'font' : role === 'picture' && /\.svg$/i.test(file.name) ? 'svg' : 'image';
            const raw = await readSpaceMedia(file, type);
            const url = spaceMediaUrl(type, raw);
            if (!url) throw new Error('无法读取素材');
            if (role === 'reference') setReference({ name: file.name, url });
            else update(previous => ({ ...previous, rooms: previous.rooms.map(entry => entry.id !== requestRoom ? entry : {
                ...entry, items: entry.items.map(piece => piece.id !== requestItem ? piece : { ...piece, [role === 'font' ? 'font' : 'image']: url }),
            }) }));
            setNotice('');
        } catch (error) { setNotice(message(error)); }
    }
    const showPreview = () => {
        setPreview(value => !value); setFocus(preview ? 'room' : 'door'); setNotice('');
    };
    const camera = item?.camera ?? (item ? { height: 1.18, distance: 0.9, angle: 0, via: [] as { x: number; z: number }[] } : undefined);
    const ownership = !initial && <div className="psc-grid">
        <Field label="空间归属"><select value={design.shared ? 'shared' : design.ownerId === SELF ? 'mine' : 'character'} onChange={event => {
            const kind = event.target.value;
            const person = kind === 'mine' ? SELF : design.ownerId === SELF && kind === 'character' ? characters[0]?.id ?? SELF : design.ownerId;
            if (kind === 'character' && person === SELF) return;
            update(value => ({ ...value, shared: kind === 'shared', ownerId: person,
                access: person !== SELF && !value.access[SELF] ? { ...value.access, [SELF]: 'visit' } : value.access }), false);
        }}><option value="mine">我的</option><option value="character" disabled={!characters.length}>角色的</option><option value="shared">共同的</option></select></Field>
        {(design.shared || design.ownerId !== SELF) && <Field label="主人"><select value={design.ownerId} onChange={event => {
            const person = event.target.value;
            update(value => ({ ...value, ownerId: person, access: person !== SELF && !value.access[SELF] ? { ...value.access, [SELF]: 'visit' } : value.access }), false);
        }}>{roster.filter(person => design.shared || person.id !== SELF).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>}
    </div>;

    return <section className="psc" aria-label="个人空间布置">
        <header className="psc-top"><button type="button" onClick={back}><CaretLeft size={16} />{preview ? '布置' : '取消'}</button>
            <h1>{preview ? '空间预览' : '布置'}</h1><button type="button" className="psc-primary" disabled={busy} onClick={() => void save()}>{busy && !sheet ? '保存中' : '完成'}</button></header>
        <div className="psc-frame">
            <div className="psc-stage">
                <Scene key={room.id} room={room} theme={design.theme} door={design.door} focus={focus} onSelect={selectObject} readingPage={previewPage}
                    editing={!preview} selected={selection || undefined} onMove={move} onBlocked={setNotice} />
                <div className="psc-stage-top"><span>{design.name.trim() || '未命名空间'} <i /> {room.name}</span>
                    <button type="button" onClick={showPreview}><Eye size={17}/>{preview ? '返回布置' : '预览'}</button></div>
            </div>
            <div className="psc-workbench">
                {preview && <nav className="psc-views" aria-label="预览视点">
                    <button type="button" aria-pressed={focus === 'door'} onClick={() => setFocus('door')}>门外</button>
                    <button type="button" aria-pressed={focus === 'room'} onClick={() => setFocus('room')}>屋内</button>
                    {room.items.filter(piece => piece.camera).map(piece => <button type="button" aria-pressed={focus === piece.id} key={piece.id} onClick={() => selectObject(piece.id)}>{piece.name}</button>)}
                </nav>}
                <div className={`psc-heading${preview ? '' : ' psc-space-heading'}`}>
                    {preview ? <h2>{room.name}</h2> : <Field label="空间名称">
                        <input value={design.name} maxLength={60} placeholder="未命名空间" onChange={event => {
                            const name = event.target.value;
                            update(value => ({ ...value, name }));
                        }}/>
                    </Field>}
                    <div className="psc-actions">{undoDesign && !preview && <button type="button" aria-label="撤回上次布置" title="撤回上次布置" onClick={() => { setDesign(undoDesign); setUndoDesign(undefined); setNotice('已撤回上次布置'); }}><ArrowCounterClockwise size={16}/></button>}
                        <button type="button" title="设计包" onClick={() => setSheet('import')}><UploadSimple size={17}/><span>导入</span></button>
                        <button type="button" onClick={() => { setShareItem(false); setSheet('export'); }}><DownloadSimple size={17}/><span>分享</span></button></div></div>
                {!preview && <details className="psc-disclosure psc-space-settings">
                    <summary>空间设置</summary>
                    <div className="psc-controls">
                        <div className="psc-grid">
                            <Field label="空间分区"><input value={design.zone ?? ''} placeholder="例如家、工作的地方" maxLength={100} onChange={event => { const zone = event.target.value; update(value => ({ ...value, zone })); }}/></Field>
                            <Field label="室内风格"><select value={design.theme} onChange={event => { const theme = event.target.value as SpaceDesign['theme']; update(value => ({ ...value, theme })); }}>
                                {Object.entries(SPACE_THEMES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></Field>
                            <Field label="门扇"><select value={design.door} onChange={event => { const door = event.target.value as SpaceDesign['door']; update(value => ({ ...value, door })); }}><option value="wood">木门</option><option value="glass">玻璃门</option><option value="paper">推拉纸门</option></select></Field>
                        </div>
                        <Field label="空间介绍"><textarea rows={2} maxLength={1200} value={design.description ?? ''} onChange={event => { const description = event.target.value; update(value => ({ ...value, description })); }}/></Field>
                        <div className="psc-actions">
                            <button type="button" onClick={() => setSheet('samples')}>样板</button>
                            <button type="button" onClick={() => setSheet('ai')}><Sparkle size={16}/>让 AI 设计</button>
                        </div>
                    </div>
                </details>}
                <nav className="psc-rooms" aria-label="房间">{design.rooms.map(entry => <button type="button" key={entry.id} aria-pressed={entry.id === room.id} onClick={() => selectRoom(entry.id)}><DoorOpen size={15}/>{entry.name || '房间'}</button>)}
                    {!preview && design.rooms.length < 12 && <button type="button" onClick={() => {
                        const next = newSpaceRoom();
                        update(previous => ({ ...previous, rooms: [...previous.rooms, next] })); selectRoom(next.id); setTab('room');
                    }}><Plus size={15}/>房间</button>}</nav>
                {!!previewPages?.length && <div className="psc-page"><p>{previewPages[previewPage] ?? previewPages[0]}</p>
                    <div className="psc-actions"><button type="button" disabled={previewPage === 0} onClick={() => setPreviewPage(value => value - 1)}>上一页</button>
                        <button type="button" disabled={previewPage >= previewPages.length - 1} onClick={() => setPreviewPage(value => value + 1)}>下一页</button></div></div>}
                {!preview && <>
                    <nav className="psc-tabs" aria-label="布置设置">
                        <button type="button" aria-pressed={tab === 'room'} onClick={() => { setTab('room'); setSelection(''); }}>布局</button>
                        <button type="button" aria-pressed={tab === 'objects'} onClick={() => setTab('objects')}>物件</button>
                        <button type="button" aria-pressed={tab === 'visits'} onClick={() => setTab('visits')}>来往</button>
                    </nav>
                    {tab === 'room' && <div className="psc-controls">
                        <div className="psc-grid">
                            <Field label="房间名称"><input value={room.name} maxLength={60} onChange={event => changeRoom({ name: event.target.value })}/></Field>
                            <Field label="房间用途"><input value={room.purpose ?? ''} placeholder="例如阅读、泡茶" maxLength={160} onChange={event => changeRoom({ purpose: event.target.value })}/></Field>
                            <Field label="光线"><select value={room.light ?? 'day'} onChange={event => changeRoom({ light: event.target.value as SpaceRoom['light'] })}><option value="day">日间</option><option value="sunset">夕照</option><option value="night">夜晚</option></select></Field>
                            <NumberField label="宽（m）" value={room.width} min={2.6} max={16} onChange={width => changeRoom({ width })}/>
                            <NumberField label="深（m）" value={room.depth} min={2.6} max={16} onChange={depth => changeRoom({ depth })}/>
                            <NumberField label="层高（m）" value={room.height ?? 3.1} min={2.3} max={5} onChange={height => changeRoom({ height })}/>
                            <NumberField label="门宽（m）" value={room.doorWidth ?? 1.1} min={0.65} max={2.4} onChange={doorWidth => changeRoom({ doorWidth })}/>
                            <NumberField label="门偏移（m）" value={room.doorOffset ?? 0} min={-room.width / 2} max={room.width / 2} onChange={doorOffset => changeRoom({ doorOffset })}/>
                            <Field label="开门方向"><select value={room.doorSwing ?? 'right'} onChange={event => changeRoom({ doorSwing: event.target.value as SpaceRoom['doorSwing'] })}><option value="left">向左</option><option value="right">向右</option></select></Field>
                            <Field label="墙面"><input type="color" value={room.wall ?? '#e5d2b6'} onChange={event => changeRoom({ wall: event.target.value })}/></Field>
                            <Field label="地板"><input type="color" value={room.floor ?? '#a98b67'} onChange={event => changeRoom({ floor: event.target.value })}/></Field>
                        </div>
                        {design.rooms.length > 1 && <div className="psc-actions">
                            <button type="button" disabled={room.id === design.rooms[0].id} onClick={() => update(value => ({ ...value, rooms: [room, ...value.rooms.filter(entry => entry.id !== room.id)] }))}>设为入口</button>
                            <button type="button" className="psc-danger" onClick={() => { const rooms = design.rooms.filter(value => value.id !== room.id); update(value => ({ ...value, rooms })); selectRoom(rooms[0].id); }}>移除房间</button>
                        </div>}
                    </div>}
                    {tab === 'objects' && <div className="psc-controls">
                        <div className="psc-grid psc-object-pickers">
                            <Field label="在房间里选择"><select value={item?.id ?? ''} onChange={event => setSelection(event.target.value)}><option value="">选择物件</option>{room.items.map(piece => <option key={piece.id} value={piece.id}>{piece.name || '未命名物件'}</option>)}</select></Field>
                            <Field label="添加物件"><select value={kind} onChange={event => setKind(event.target.value as ItemKind)}>{ITEM_KINDS.map(type => <option key={type} value={type}>{SPACE_ITEM_LABELS[type]}</option>)}</select></Field>
                            <button type="button" disabled={room.items.length >= 64} onClick={() => {
                                const next = newSpaceItem(kind, 0, kind === 'window' ? -room.depth / 2 + 0.06 : 0);
                                if (kind === 'window') next.y = 1.13;
                                changeRoom({ items: [...room.items, next] }); setSelection(next.id); setPanel('move');
                            }}><Plus size={17}/>添加</button>
                        </div>
                        {item && <>
                            <nav className="psc-tools" aria-label="选择物件工具">
                                <button type="button" aria-pressed={panel === 'move'} onClick={() => setPanel('move')}><ArrowsOutCardinal size={22}/>移动与旋转</button>
                                <button type="button" aria-pressed={panel === 'appearance'} onClick={() => setPanel('appearance')}><PaintBrush size={22}/>外观与内容</button>
                                <button type="button" aria-pressed={panel === 'camera'} onClick={() => setPanel('camera')}><Camera size={22}/>镜头</button>
                            </nav>
                            {panel === 'move' && <div className="psc-grid">
                                <NumberField label="左右（m）" value={item.x} min={-room.width / 2} max={room.width / 2} onChange={x => move(item.id, x, item.z)}/>
                                <NumberField label="前后（m）" value={item.z} min={-room.depth / 2} max={room.depth / 2} onChange={z => move(item.id, item.x, z)}/>
                                <NumberField label="离地（m）" value={item.y} min={0} max={4} step={0.01} onChange={y => changeItem({ y })}/>
                                <NumberField label="旋转（°）" value={item.rotation} min={-180} max={180} step={5} onChange={rotation => changeRoom({ items: rotatePlace(room.items, item.id, rotation) })}/>
                                <NumberField label="尺寸倍率" value={item.scale} min={0.15} max={3} step={0.05} onChange={scale => changeItem({ scale })}/>
                                <Field label="承托物"><select value={item.parentId ?? ''} onChange={event => changeItem({ parentId: event.target.value || undefined })}><option value="">独立放置</option>{room.items.filter(piece => piece.id !== item.id && ['desk', 'table', 'shelf', 'cabinet', 'bed', 'chair', 'sofa'].includes(piece.kind)).map(piece => <option key={piece.id} value={piece.id}>{piece.name}</option>)}</select></Field>
                            </div>}
                            {panel === 'appearance' && <>
                                <div className="psc-grid">
                                    <Field label="名称"><input value={item.name} maxLength={60} onChange={event => changeItem({ name: event.target.value })}/></Field>
                                    <Field label="颜色"><input type="color" value={item.color ?? '#a68a64'} onChange={event => changeItem({ color: event.target.value })}/></Field>
                                    <Field label="图片或安全 SVG"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml,.svg" onChange={event => { void uploadAsset(event.target.files?.[0], 'picture'); event.target.value = ''; }}/></Field>
                                    <Field label="本地字体"><input type="file" accept=".woff,.woff2,.ttf,.otf" onChange={event => { void uploadAsset(event.target.files?.[0], 'font'); event.target.value = ''; }}/></Field>
                                </div>
                                <SvgInput key={item.id} onApply={image=>changeItem({image})}/>
                                {(isSpaceMediaId(item.image) || isSpaceMediaId(item.font)) && <p>此物件的素材尚未单独恢复，可选择文件替换。</p>}
                                <div className="psc-actions">{item.image && <button type="button" onClick={() => changeItem({ image: undefined })}>移除图片</button>}{item.font && <button type="button" onClick={() => changeItem({ font: undefined })}>移除字体</button>}</div>
                                <Field label="观察描述"><textarea rows={2} value={item.description ?? ''} maxLength={800} onChange={event => changeItem({ description: event.target.value })}/></Field>
                                <Field label="初始文字页（用单独一行 --- 分页）"><textarea rows={3} value={item.pages?.join('\n---\n') ?? ''} onChange={event => changeItem({ pages: event.target.value ? event.target.value.split('\n---\n') : undefined })}/></Field>
                                {['phone', 'laptop', 'monitor'].includes(item.kind) && <Field label="设备应用"><select value={item.app ?? 'none'} onChange={event => changeItem({ app: event.target.value as SpaceItem['app'] })}><option value="none">空白屏幕</option><option value="box">原有提问箱</option><option value="feed">个人站</option><option value="both">提问箱与个人站</option></select></Field>}
                                <details className="psc-disclosure"><summary>静态 HTML 样式</summary>
                                    <Field label="HTML"><textarea rows={3} maxLength={12_000} value={item.html ?? ''} onChange={event => changeItem({ html: event.target.value })}/></Field>
                                    <Field label="CSS"><textarea rows={3} maxLength={12_000} value={item.css ?? ''} onChange={event => changeItem({ css: event.target.value })}/></Field>
                                    <button type="button" onClick={() => {
                                        try { setTemplatePreview(spaceTemplateDocument(item.html || '<p>{{name}}</p>', item.css, item.font, { name: item.name })); }
                                        catch (error) { setNotice(message(error)); }
                                    }}><Eye size={16}/>预览模板</button>
                                </details>
                            </>}
                            {panel === 'camera' && camera && <>
                                <div className="psc-grid">
                                    <NumberField label="高度（m）" value={camera.height} min={0.18} max={3} onChange={height => changeItem({ camera: { ...camera, height } })}/>
                                    <NumberField label="距离（m）" value={camera.distance} min={0.15} max={8} onChange={distance => changeItem({ camera: { ...camera, distance } })}/>
                                    <NumberField label="相对方向（°）" value={camera.angle} min={-180} max={180} step={5} onChange={angle => changeItem({ camera: { ...camera, angle } })}/>
                                </div>
                                {(camera.via ?? []).map((point, index, stops) => <div className="psc-grid psc-via" key={index}>
                                    <NumberField label={`经由 ${index + 1} · 左右`} min={-room.width / 2} max={room.width / 2} value={point.x} onChange={x => changeItem({ camera: { ...camera, via: stops.map((stop, n) => n === index ? { ...stop, x } : stop) } })}/>
                                    <NumberField label={`经由 ${index + 1} · 前后`} min={-room.depth / 2} max={room.depth / 2} value={point.z} onChange={z => changeItem({ camera: { ...camera, via: stops.map((stop, n) => n === index ? { ...stop, z } : stop) } })}/>
                                    <button type="button" aria-label={`移除经由点 ${index + 1}`} onClick={() => changeItem({ camera: { ...camera, via: stops.filter((_, n) => n !== index) } })}><X size={18}/></button>
                                </div>)}
                                <div className="psc-actions"><button type="button" disabled={(camera.via?.length ?? 0) >= 12} onClick={() => changeItem({ camera: { ...camera, via: [...(camera.via ?? []), { x: 0, z: room.depth / 2 - 1 }] } })}><Plus size={16}/>经由点</button>
                                    <button type="button" onClick={() => { setPreview(true); setFocus(item.id); }}><Eye size={16}/>试拍</button>
                                    <button type="button" onClick={() => changeItem({ camera: undefined })}><ArrowCounterClockwise size={16}/>恢复默认</button></div>
                            </>}
                            <button type="button" className="psc-danger" onClick={removeObject}>从房间移除物件</button>
                        </>}
                    </div>}
                    {tab === 'visits' && <div className="psc-controls">
                        <div className="psc-grid"><Field label="主人"><select value={design.ownerId} onChange={event => {
                            const ownerId = event.target.value;
                            update(value => ({ ...value, ownerId, access: ownerId !== SELF && !value.access[SELF] ? { ...value.access, [SELF]: 'visit' } : value.access }));
                        }}>{roster.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>
                            <Field label="空间归属"><select value={design.shared ? 'shared' : 'private'} onChange={event => { const shared = event.target.value === 'shared'; update(value => ({ ...value, shared })); }}><option value="private">我的或角色的空间</option><option value="shared">共同空间</option></select></Field></div>
                        <details className="psc-disclosure" open><summary>谁能进门</summary>
                            <div className="psc-grid">{roster.filter(person => person.id !== design.ownerId).map(person => <Field label={person.name} key={person.id}>
                                <select value={design.access[person.id] ?? (person.id === SELF ? 'deny' : '')} onChange={event => {
                                    const option = event.target.value;
                                    update(value => {
                                        const access = { ...value.access };
                                        if (option) access[person.id] = option as Access;
                                        else delete access[person.id];
                                        return { ...value, access };
                                    });
                                }}>
                                    {person.id !== SELF && <option value="">仅手动邀请</option>}
                                    {Object.entries(permissions).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>)}</div></details>
                        <details className="psc-disclosure"><summary>{room.name} · 房间准入</summary>
                            <p>勾选后限列出的成员，空间主人始终可以进入。</p>
                            {roster.filter(person => person.id !== design.ownerId && ['resident', 'visit', 'invite'].includes(design.access[person.id])).map(person =>
                                <label key={person.id} className="psc-check"><input type="checkbox" checked={room.allowed?.includes(person.id) ?? false}
                                    onChange={event => changeRoom({ allowed: event.target.checked ? [...(room.allowed ?? []), person.id] : room.allowed?.filter(id => id !== person.id) })}/>{person.name}</label>)}
                        </details>
                        <details className="psc-disclosure"><summary>物件权限</summary>
                            <Field label="物件"><select value={item?.id ?? ''} onChange={event => setSelection(event.target.value)}><option value="">选择物件</option>{room.items.map(piece => <option key={piece.id} value={piece.id}>{piece.name}</option>)}</select></Field>
                            {item && <><Field label="物件主人"><select value={item.ownerId ?? design.ownerId} onChange={event => changeItem({ ownerId: event.target.value })}>{roster.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>
                                <label className="psc-check"><input type="checkbox" checked={item.private ?? false} onChange={event => changeItem({ private: event.target.checked })}/>仅物件主人可用</label></>}
                        </details>
                        <LifeBinding design={design} onChange={next => update(() => next)}/>
                    </div>}
                </>}
                {notice && !sheet && <p className="psc-feedback" role="status">{notice}</p>}
            </div>
        </div>
        {(sheet || confirmLeave || confirmSave || templatePreview !== undefined) && <div className="psc-overlay">
            <section className="psc-sheet" role="dialog" aria-modal="true" aria-label={templatePreview !== undefined ? '模板预览' : confirmLeave ? '离开布置' : confirmSave ? '保存布局更新' : '空间制作'}>
                <header className="psc-heading"><h2>{templatePreview !== undefined ? '模板预览' : confirmLeave ? '退出布置？' : confirmSave ? '保存布局更新？' : sheet === 'ai' ? '让 AI 设计' : sheet === 'import' ? '导入制作包' : sheet === 'export' ? '分享制作包' : '选择一间样板'}</h2>
                    <button type="button" aria-label="关闭面板" disabled={busy && !generation.current} onClick={() => { if (generation.current) generation.current.abort(); else back(); }}><X size={22}/></button></header>
                {confirmLeave ? <><p>这次布置仍在草稿里，退出后会丢弃。</p><div className="psc-actions"><button type="button" onClick={() => setConfirmLeave(false)}>继续布置</button><button type="button" className="psc-danger" onClick={onClose}>退出</button></div></>
                : confirmSave ? <><p>{impacted} 条来往记录引用了被移除的房间或物件，保存后仍可在历史里查看原文。</p><button type="button" className="psc-primary" disabled={busy} onClick={() => void save()}>保存布置</button></>
                : templatePreview !== undefined ? <iframe className="psc-template" title="物件 HTML 预览" sandbox="" srcDoc={templatePreview}/>
                : sheet === 'samples' ? <>{ownership}<div className="psc-samples">{Object.entries(SPACE_THEMES).map(([value, name]) => <button type="button" data-theme={value} key={value} onClick={() => {
                    const next = sampleDesign(value as SpaceDesign['theme'], design.ownerId);
                    if (initial || undoDesign) { setIncoming({ kind: 'space', design: next }); setSheet('import'); return; }
                    update(value => ({ ...next, shared: next.shared || value.shared, access: value.access })); setRoomId(next.rooms[0].id); setSelection(''); setFocus('door'); setPreview(true); setSheet(null);
                }}><DoorOpen size={24}/><span>{name}<small>{themeNotes[value as keyof typeof themeNotes]}</small></span></button>)}</div><button type="button" onClick={() => setSheet(null)}>自己布置</button></>
                : sheet === 'ai' ? <form className="psc-form" onSubmit={generate}>
                    {ownership}
                    <Field label="从门口看见什么"><textarea rows={5} maxLength={6000} value={brief} onChange={event => setBrief(event.target.value)} placeholder="比如窗在右边，光从桌面落到地上。我想先在椅子坐下，再转向床头的卷轴。" /></Field>
                    <Field label="参考草图或照片（可选）"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" onChange={event => { void uploadAsset(event.target.files?.[0], 'reference'); event.target.value = ''; }}/></Field>
                    {reference && <div className="psc-reference"><img src={reference.url} alt="本次发送的参考图"/><span>{reference.name}</span><button type="button" onClick={() => setReference(undefined)}>移除</button></div>}
                    <p>点生成后，用主 API 处理上面的描述{reference ? '和这张参考图' : ''}。参考原图留在本次制作。</p>
                    <div className="psc-actions"><button type="submit" className="psc-primary" disabled={busy || !brief.trim()}>{busy ? '正在设计…' : '生成草稿'}</button>
                        <button type="button" disabled={busy} onClick={async () => setNotice(await copyTextToClipboard(brief.trim() ? `${spaceDesignGuide}\n\n我的空间需求：\n${brief.trim()}` : spaceDesignGuide) ? '制作说明已复制' : '复制失败')}>复制制作说明</button></div>
                </form>
                : sheet === 'import' ? <div className="psc-form">
                    {ownership}
                    {incoming ? <><div className="psc-package"><DoorOpen size={22}/><div><strong>{incoming.kind === 'space' ? incoming.design.name : incoming.item.name}</strong><small>{incoming.kind === 'space' ? `${incoming.design.rooms.length} 个房间 · ${incoming.design.rooms.flatMap(entry => entry.items).length} 件物件` : SPACE_ITEM_LABELS[incoming.item.kind]} · {(
                        incoming.kind === 'space' ? incoming.design.rooms.flatMap(entry => entry.items) : [incoming.item]
                    ).filter(piece => piece.image || piece.font).length} 件含素材</small></div></div>
                        {parserProblems.length > 0 && <p className="psc-feedback" role="status">{parserProblems[0]}。请进入布置后调整。</p>}
                        {incoming.kind === 'space' && (dirty || initial) && <p>将替换这份草稿的平面与摆设。同一房间内保留原 ID 的物件可接续本机权限与内容。</p>}
                        <div className="psc-actions"><button type="button" className="psc-primary" onClick={() => installDraft(incoming)}>{incoming.kind === 'space' ? '打开预览' : '放到当前房间'}</button>
                            {incoming.kind === 'item' && room.items.some(piece => piece.id === incoming.item.id) && <button type="button" onClick={() => installDraft(incoming, true)}>更新同一物件</button>}
                            <button type="button" onClick={() => setIncoming(undefined)}>换一个文件</button></div></>
                    : <><Field label="选择空间或单件 JSON"><input type="file" accept=".json,application/json,application/vnd.sullyos.installable+json" onChange={event => { void loadFile(event.target.files?.[0]); event.target.value = ''; }}/></Field>
                        <Field label="或粘贴制作包"><textarea rows={5} value={paste} onChange={event => setPaste(event.target.value)}/></Field>
                        <button type="button" disabled={!paste.trim()} onClick={() => { try { readPackage(paste); } catch (error) { setNotice(message(error)); } }}>读取设计</button></>}
                </div>
                : <div className="psc-form">
                    <Field label="分享对象"><select value={shareItem ? 'item' : 'space'} onChange={event => setShareItem(event.target.value === 'item')}><option value="space">完整空间</option>{item && <option value="item">{item.name}（单件）</option>}</select></Field>
                    <label className="psc-check"><input type="checkbox" checked={shareMedia} onChange={event => setShareMedia(event.target.checked)}/>包含物件图片、SVG 和字体</label>
                    <label className="psc-check"><input type="checkbox" checked={sharePages} onChange={event => setSharePages(event.target.checked)}/>包含作者设定的初始文字页</label>
                    <p>制作包仅分享布置，来往记录、成员权限和地图关联留在本机。分享前可在物件「外观与内容」移除个人素材与模板文字。</p>
                    <button type="button" className="psc-primary" disabled={busy} onClick={() => void exportPackage()}>{busy ? '正在准备…' : '分享制作包'}</button>
                </div>}
                {notice && <p className="psc-feedback" role="status">{notice}</p>}
            </section>
        </div>}
    </section>;
}
