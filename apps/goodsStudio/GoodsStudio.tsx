import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, DownloadSimple, Images, LinkSimple, PaperPlaneTilt, UploadSimple, X } from '@phosphor-icons/react';
import { useOS } from '../../context/OSContext';
import type { CharacterProfile } from '../../types';
import { dataUrlToBlob, getBlobForRef, isBlobRef, useBlobRefUrl } from '../../utils/blobRef';
import { characterOptionLabels } from '../../utils/characterOptionLabels';
import { shareOrDownloadBlob } from '../../utils/shareExport';
import { createGoodsDesign, type GoodsDesign, type GoodsKind, type GoodsMode } from './artwork';
import GoodsControls, { materialNames } from './GoodsControls';
import Preview, { type GoodsPreviewHandle } from './Preview';
import { importGoodsImage, sendGoodsImage } from './media';
import { deleteGoodsWork, listGoodsWorks, readGoodsWork, saveGoodsWork, type GoodsWork } from './store';
import sampleArt from './star-cat.webp';
import './studio.css';

type Screen = 'home' | 'edit' | 'gallery';
type Sheet = 'url' | 'send' | 'leave' | 'delete' | null;
const kinds = Object.keys(materialNames) as GoodsKind[];
const modeHint: Record<GoodsMode, string> = {
  view: '拖动看反光', crop: '拖动图片调整构图', paint: '在图案上涂出闪光区域',
  erase: '擦除涂过的区域', pick: '点图案为选中色块取色',
};

function Thumb({ src }: { src: string }) {
  const url = useBlobRefUrl(src);
  return url ? <img src={url} alt="" loading="lazy"/> : <span className="gs-missing"><Images size={22}/></span>;
}
function MaterialButtons({ kind, choose }: { kind: GoodsKind; choose: (next: GoodsKind) => void }) {
  return <div className="gs-materials" aria-label="周边类型">{kinds.map(value =>
    <button key={value} type="button" onClick={() => choose(value)} aria-pressed={kind === value}>
      <i aria-hidden="true" className={'gs-shape gs-shape-' + value}/>{materialNames[value]}
    </button>)}</div>;
}

export default function GoodsStudio() {
  const { closeApp, registerBackHandler, addToast, characters, characterGroups } = useOS();
  const [screen, setScreen] = useState<Screen>('home');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [origin, setOrigin] = useState<'home' | 'gallery'>('home');
  const [kind, setKind] = useState<GoodsKind>('badge');
  const [src, setSrc] = useState('');
  const [design, setDesign] = useState<GoodsDesign>(() => createGoodsDesign());
  const [work, setWork] = useState<GoodsWork | null>(null);
  const [works, setWorks] = useState<GoodsWork[]>([]);
  const [mode, setMode] = useState<GoodsMode>('view');
  const [motion, setMotion] = useState(false);
  const [ready, setReady] = useState(false), [dirty, setDirty] = useState(false);
  const [url, setUrl] = useState(''), [recipient, setRecipient] = useState('');
  const [problem, setProblem] = useState(''), [busy, setBusy] = useState(false);
  const preview = useRef<GoodsPreviewHandle>(null), upload = useRef<HTMLInputElement>(null);
  const lock = useRef(false), colorSlot = useRef(0), samplePalette = useRef(false);
  const recipients = characters;
  const labels = useMemo(() => characterOptionLabels(recipients, characterGroups), [recipients, characterGroups]);

  async function perform(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setProblem('');
    try { await task(); }
    catch (error) { setProblem(error instanceof Error ? error.message : '操作未完成，请重试。'); }
    finally { lock.current = false; setBusy(false); }
  }
  function enterEditor(image: string, value: GoodsDesign, previous: 'home' | 'gallery', record: GoodsWork | null = null) {
    samplePalette.current = !record;
    setOrigin(previous); setSrc(image); setWork(record); setDesign(value); setReady(false);
    setDirty(!record); setMode('view'); setMotion(false); setProblem(''); setSheet(null); setScreen('edit'); colorSlot.current = 0;
  }
  async function importSource(input: Blob | string, title: string) {
    const image = await importGoodsImage(input);
    enterEditor(image, { ...createGoodsDesign(kind), title }, 'home');
  }

  const change = useCallback((patch: Partial<GoodsDesign>) => {
    if (!lock.current) { setDesign(current => ({ ...current, ...patch })); setDirty(true); }
  }, []);
  function readyChanged(value: boolean) {
    setReady(value);
    if (value && samplePalette.current && preview.current) {
      samplePalette.current = false;
      try {
        const palette = preview.current.extractPalette();
        setDesign(current => ({ ...current, palette }));
      } catch { /* Images with no opaque pixels keep the editable default palette. */ }
    }
  }
  function leaveEditor() {
    setScreen(origin); setWork(null); setSrc(''); setDirty(false); setProblem(''); setSheet(null);
  }
  const back = () => {
    if (lock.current) return;
    setProblem('');
    if (sheet) setSheet(null);
    else if (screen === 'edit') { if (dirty) setSheet('leave'); else leaveEditor(); }
    else if (screen === 'gallery') setScreen('home');
    else closeApp();
  };
  useEffect(() => registerBackHandler(() => { back(); return true; }), [registerBackHandler, screen, sheet, dirty, origin, closeApp]);
  function openGallery() {
    void perform(async () => { const rows = await listGoodsWorks(); setWorks(rows); setScreen('gallery'); });
  }

  async function snapshot() {
    if (!preview.current || !ready) throw new Error('图片还在载入，请稍后重试。');
    return preview.current.exportPng();
  }
  function save(asCopy: boolean, leave = false) {
    void perform(async () => {
      try {
        const previous = asCopy ? null : work;
        const title = design.title.trim() || materialNames[design.kind];
        const saved = await saveGoodsWork({
          id: previous?.id, title, design, sourceImage: previous?.sourceRef || src,
          previewImage: await snapshot(), expectedUpdatedAt: previous?.updatedAt,
        });
        setWork(saved); setDesign(saved.design); setDirty(false);
        setWorks(rows => [saved, ...rows.filter(row => row.id !== saved.id)]);
        addToast('已保存到我的作品', 'success');
        if (leave) leaveEditor();
      } catch (error) { throw error; }
    });
  }
  function send() {
    if (!labels.has(recipient)) return;
    void perform(async () => {
      try {
        if (screen === 'gallery' && !work) throw Error('请选择作品');
        const saved = screen === 'gallery' && work ? await readGoodsWork(work.id, work.updatedAt) : undefined;
        const image = saved ? await savedPicture(saved) : await snapshot();
        await sendGoodsImage(recipient, image, saved);
        setSheet(null);
        addToast(`成品图已发给${labels.get(recipient) || '角色'}`, 'success');
      } catch (error) { throw error; }
    });
  }
  async function savedPicture(row: GoodsWork) {
    if (!row.previewRef) throw new Error('成品图片尚未恢复，请从整合或媒体备份补图。');
    const image = isBlobRef(row.previewRef) ? await getBlobForRef(row.previewRef) : dataUrlToBlob(await importGoodsImage(row.previewRef));
    if (!image) throw new Error('未找到成品图片，请从整合或媒体备份补图。');
    return image;
  }
  function removeWork() {
    if (!work) return;
    void perform(async () => {
      await deleteGoodsWork(work.id, work.updatedAt);
      setWorks(rows => rows.filter(row => row.id !== work.id));
      const destination = screen === 'gallery' ? 'gallery' : origin;
      leaveEditor(); setScreen(destination); addToast('作品已删除', 'success');
    });
  }
  function download() {
    void perform(async () => {
      const name = (design.title.trim() || materialNames[design.kind]).replace(/[<>:"/\\|?*]/g, '_');
      const outcome = await shareOrDownloadBlob({ blob: await snapshot(), fileName: name + '.png', preferDownloadOnWeb: true });
      if (outcome !== 'cancelled') addToast(outcome === 'shared' ? '已分享成品图片' : '已开始下载成品图片', 'success');
    });
  }
  function setEditorKind(next: GoodsKind) {
    if (next === design.kind) return;
    setMode('view');
    change({ kind: next, back: false, finish: createGoodsDesign(next).finish });
  }
  const sensor = typeof window === 'undefined' ? undefined : window.DeviceOrientationEvent as
    (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined;
  async function toggleMotion() {
    if (motion && mode === 'view') { setMotion(false); return; }
    if (!sensor) return;
    try {
      if (sensor.requestPermission && await sensor.requestPermission() !== 'granted') throw new Error();
      setMode('view'); setMotion(true); setProblem('');
    } catch { setProblem('未取得手机倾斜权限，仍可用手指拖动预览。'); }
  }
  const openSend = () => { setProblem(''); setRecipient(''); setSheet('send'); };
  const headline = screen === 'home' ? '周边工坊' : screen === 'gallery' ? '我的作品' : materialNames[design.kind];
  const notice = problem && <p className="gs-error" role="alert">{problem}</p>;
  return <section className="gs-app" aria-label="周边工坊">
    <header className="gs-nav"><button type="button" aria-label="返回" disabled={busy} onClick={back}><ArrowLeft size={21}/></button>
      <h1>{headline}</h1>
      {screen === 'home' ? <button type="button" className="gs-gallery-link" disabled={busy} onClick={openGallery}><Images size={17}/> 我的作品</button>
      : screen === 'edit' ? <button type="button" disabled={busy || !ready} aria-label="导出成品 PNG" title="导出成品 PNG" onClick={download}><DownloadSimple size={20}/></button> : <span/>}
    </header>
    <main className="gs-main" key={screen} aria-busy={busy}>
      {screen === 'home' && <div className="gs-content gs-home">
        <div className="gs-display" aria-hidden="true">
          <div className="gs-sample-card"><img alt="" src={sampleArt}/><i/></div>
          <div className="gs-sample-badge"><img alt="" src={sampleArt}/></div>
        </div>
        <section className="gs-block"><h2>选择物料</h2><MaterialButtons kind={kind} choose={setKind}/></section>
        <section className="gs-block"><h2>导入图片</h2><div className="gs-source-list">
          <button type="button" disabled={busy} onClick={() => upload.current?.click()}><UploadSimple/><span>上传图片</span><ArrowRight/></button>
          <button type="button" disabled={busy} onClick={() => { setUrl(''); setProblem(''); setSheet('url'); }}><LinkSimple/><span>图片 URL</span><ArrowRight/></button>
        </div><button type="button" className="gs-link gs-sample-link" disabled={busy}
          onClick={() => { void perform(async () => importSource(await (await fetch(sampleArt)).blob(), '追星猫')); }}>用示例图试做</button></section>
        <input type="file" accept="image/*" ref={upload} hidden onChange={e => {
          const file = e.target.files?.[0]; e.target.value = '';
          if (file) void perform(() => importSource(file, file.name.replace(/\.[^.]+$/, '')));
        }}/>
      </div>}
      {screen === 'gallery' && <div className="gs-content">
        <div className="gs-section-heading"><span>共 {works.length} 件</span><button type="button" className="gs-link" disabled={busy} onClick={() => setScreen('home')}>制作新周边</button></div>
        {works.length ? <div className="gs-grid">{works.map(row => <article key={row.id}>
          <button type="button" disabled={busy} onClick={() => void perform(async () => {
            const current = await readGoodsWork(row.id, row.updatedAt);
            if (!current.sourceRef) throw new Error('作品原图尚未恢复，请从整合或媒体备份补图。');
            enterEditor(await importGoodsImage(current.sourceRef), current.design, 'gallery', current);
          })}><Thumb src={row.previewRef}/><strong>{row.title}</strong><small>{materialNames[row.design.kind]}</small></button>
          <div className="gs-grid-actions">
            <button type="button" disabled={busy} onClick={() => { setWork(row); openSend(); }}><PaperPlaneTilt size={14}/> 发给角色</button>
            <button type="button" aria-label={`删除${row.title}`} disabled={busy}
              onClick={() => { setWork(row); setProblem(''); setSheet('delete'); }}>删除</button>
          </div></article>)}</div> : <p className="gs-empty">保存的周边会出现在这里。</p>}
      </div>}
      {screen === 'edit' && <fieldset disabled={busy} className="gs-content gs-editor">
        <MaterialButtons kind={design.kind} choose={setEditorKind}/>
        <div className="gs-stage">
          <Preview ref={preview} src={src} mode={mode} design={design} motionEnabled={motion && !sheet && !busy} onChange={change} onReady={readyChanged} onError={setProblem}
            onPickColor={color => { change({ palette: design.palette.map((c, i) => i === colorSlot.current ? color : c) }); setMode('view'); }}/>
          <div className="gs-stage-actions"><button type="button" aria-pressed={mode === 'view'} onClick={() => setMode('view')}>转动预览</button>
            {sensor && navigator.maxTouchPoints > 0 && <button type="button" aria-pressed={motion && mode === 'view'} onClick={() => void toggleMotion()}>手机倾斜</button>}
            <button type="button" onClick={() => { setMode('view'); change({ back: !design.back }); }}>{design.back ? '看正面' : '看背面'}</button></div>
        </div>
        <p className="gs-hint">{modeHint[mode]}</p>
        <GoodsControls key={design.kind} design={design} mode={mode} setMode={setMode} change={change} pickSlot={i => { colorSlot.current = i; }}
          extract={() => { try { const colors = preview.current?.extractPalette(); if (colors) change({ palette: colors }); }
            catch (error) { setProblem(error instanceof Error ? error.message : '取色失败'); } }}/>
        <label className="gs-name">作品名称<input value={design.title} maxLength={100} placeholder={materialNames[design.kind]}
          onChange={e => change({ title: e.target.value })}/></label>
        {work && <div className="gs-section-heading">
          <button type="button" className="gs-link" disabled={!ready || busy} onClick={() => save(true)}>另存为新作品</button>
          <button type="button" className="gs-link" disabled={busy} onClick={() => { setProblem(''); setSheet('delete'); }}>删除作品</button>
        </div>}
      </fieldset>}
      {!sheet && notice}
      {busy && !sheet && <p className="gs-hint" role="status">处理中…</p>}
    </main>
    {screen === 'edit' && <footer className="gs-footer"><button type="button" disabled={!ready || busy} onClick={() => save(false)}><Check size={18}/>{work ? '保存修改' : '保存作品'}</button>
      <button type="button" className="gs-primary" disabled={!ready || busy} onClick={openSend}><PaperPlaneTilt size={18}/> 发给角色</button></footer>}
    {sheet && <div className="gs-overlay" onClick={e => { if (e.target === e.currentTarget && !busy) { setSheet(null); setProblem(''); } }}>
      <section role="dialog" aria-modal="true" aria-labelledby="gs-sheet-title" className="gs-sheet">
        <div className="gs-section-heading"><h2 id="gs-sheet-title">{{ url: '从 URL 导入', send: '发给角色', leave: '保存这件作品？', delete: '删除这件作品？' }[sheet]}</h2>
          <button type="button" className="gs-icon" aria-label="关闭" disabled={busy} onClick={() => { setSheet(null); setProblem(''); }}><X size={20}/></button></div>
        {sheet === 'url' && <form onSubmit={e => { e.preventDefault(); void perform(() => importSource(url.trim(), '')); }}>
          <label className="gs-name">图片直链<input type="url" autoFocus required placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)}/></label>
          <button type="submit" className="gs-primary" disabled={!url.trim() || busy}>{busy ? '正在导入…' : '导入图片'}</button></form>}
        {sheet === 'send' && <><label className="gs-name">接收角色<select value={labels.has(recipient) ? recipient : ''} onChange={e => setRecipient(e.target.value)} disabled={busy}>
          <option value="">{recipients.length ? '选择角色' : '当前没有可接收的角色'}</option>
          {recipients.map(person => <option key={person.id} value={person.id}>{labels.get(person.id)}</option>)}</select></label>
          <p className="gs-hint">发送{screen === 'gallery' && work ? '《' + work.title + '》保存的' : '当前展示的'}{(screen === 'gallery' && work ? work.design.back : design.back) ? '背面' : '正面'}成品图到这位角色的私聊。</p>
          <button type="button" className="gs-primary" disabled={!labels.has(recipient) || busy} onClick={send}>{busy ? '正在发送…' : '发送图片'}</button></>}
        {sheet === 'leave' && <div className="gs-dialog-actions"><button type="button" disabled={busy} onClick={leaveEditor}>放弃修改</button>
          <button type="button" className="gs-primary" disabled={!ready || busy} onClick={() => save(false, true)}>保存并返回</button></div>}
        {sheet === 'delete' && <div className="gs-dialog-actions">
          <button type="button" disabled={busy} onClick={() => setSheet(null)}>保留</button>
          <button type="button" className="gs-primary" disabled={busy} onClick={removeWork}>确认删除</button>
        </div>}
        {notice}
      </section></div>}
  </section>;
}
