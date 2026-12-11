import React, { useState } from 'react';
import type { GoodsDesign, GoodsFinish, GoodsKind, GoodsMode } from './artwork';

export const materialNames: Record<GoodsKind, string> = {
  badge: '圆形吧唧', palette: '印象色卡', card: '双闪小卡',
};

const finishes: Record<GoodsFinish, string> = {
  matte: '哑光', gloss: '亮膜', shards: '碎玻璃', laser: '镭射', glitter: '细闪',
};

interface Props {
  design: GoodsDesign;
  mode: GoodsMode;
  setMode: (mode: GoodsMode) => void;
  change: (patch: Partial<GoodsDesign>) => void;
  extract: () => void;
  pickSlot: (slot: number) => void;
}

export default function GoodsControls({ design, mode, setMode, change, extract, pickSlot }: Props) {
  const [panel, setPanel] = useState<'surface' | 'crop' | 'colors'>('surface');
  const [slot, setSlot] = useState(0);
  const activeSlot = Math.min(slot, Math.max(0, design.palette.length - 1));
  function openPanel(next: typeof panel) {
    setPanel(next);
    setMode(next === 'crop' ? 'crop' : 'view');
    if (next === 'crop' || next === 'colors') change({ back: false });
  }
  function paint(tool: 'paint' | 'erase') {
    if (mode === tool) { setMode('view'); return; }
    change({ localFoil: true, back: false });
    setMode(tool);
  }
  return <section className="gs-controls">
    <div className="gs-tabs" aria-label="编辑工具">
      <button type="button" aria-pressed={panel === 'surface'} onClick={() => openPanel('surface')}>表面工艺</button>
      <button type="button" aria-pressed={panel === 'crop'} onClick={() => openPanel('crop')}>裁剪构图</button>
      {design.kind === 'palette' && <button type="button" aria-pressed={panel === 'colors'} onClick={() => openPanel('colors')}>色卡配色</button>}
    </div>
    {panel === 'surface' && <>
      {design.kind === 'card' && <>
        <div className="gs-row"><span>卡形</span><div className="gs-pills">
          <button type="button" aria-pressed={design.cardShape !== 'square'} onClick={() => change({ cardShape: 'portrait' })}>圆角竖卡</button>
          <button type="button" aria-pressed={design.cardShape === 'square'} onClick={() => change({ cardShape: 'square' })}>方色纸</button>
        </div></div>
        <div className="gs-row"><span>镶边</span><div className="gs-pills">
          {(['silver', 'gold', 'none'] as const).map(edge => <button type="button" key={edge}
            aria-pressed={(design.edge ?? 'silver') === edge} onClick={() => change({ edge })}>
            {{ silver: '银边', gold: '金边', none: '无镶边' }[edge]}</button>)}
        </div></div>
      </>}
      <div className="gs-finishes">{(Object.keys(finishes) as GoodsFinish[]).map(finish =>
        <button type="button" key={finish} aria-pressed={finish === design.finish}
          onClick={() => change({ finish })}><i className={'gs-film gs-film-' + finish}/>{finishes[finish]}</button>)}</div>
      <div className="gs-row"><label className="gs-check"><input type="checkbox" checked={design.localFoil}
        onChange={e => { change({ localFoil: e.target.checked, back: false }); setMode(e.target.checked ? 'paint' : 'view'); }}/>仅在涂抹处上工艺</label></div>
      {design.localFoil && <div className="gs-pills">
        <button type="button" aria-pressed={mode === 'paint'} onClick={() => paint('paint')}>画笔</button>
        <button type="button" aria-pressed={mode === 'erase'} onClick={() => paint('erase')}>橡皮</button>
        <button type="button" disabled={!design.strokes.length} onClick={() => change({ strokes: design.strokes.slice(0, -1) })}>撤回一笔</button>
        <button type="button" disabled={!design.strokes.length} onClick={() => change({ strokes: [] })}>清空涂层</button>
      </div>}
    </>}
    {panel === 'crop' && <div className="gs-crop">
      <label>缩放 <input type="range" min="1" max="3" step=".01" value={design.zoom}
        onChange={e => { change({ zoom: Number(e.target.value), back: false }); setMode('crop'); }}/>
        <output>{Math.round(design.zoom * 100)}%</output></label>
      <button className="gs-link" type="button" onClick={() => change({ zoom: 1, panX: 0, panY: 0 })}>重置构图</button>
    </div>}
    {panel === 'colors' && design.kind === 'palette' && <>
      <div className="gs-row"><span>版式</span><div className="gs-pills">
        <button type="button" aria-pressed={design.paletteLayout !== 'swatch'} onClick={() => change({ paletteLayout: 'strip' })}>系列色条</button>
        <button type="button" aria-pressed={design.paletteLayout === 'swatch'} onClick={() => change({ paletteLayout: 'swatch' })}>单色印象</button>
      </div></div>
      <div className="gs-swatches">{design.palette.map((color, i) =>
        <button type="button" key={i} aria-label={`第 ${i + 1} 色 ${color}`} aria-pressed={activeSlot === i}
          style={{ backgroundColor: color }} onClick={() => { setSlot(i); pickSlot(i); }}/>)}</div>
      <div className="gs-pills">
        <button type="button" onClick={extract}>从图中提取配色</button>
        <button type="button" aria-pressed={mode === 'pick'} onClick={() => { pickSlot(activeSlot); setMode('pick'); }}>点图取色</button>
        {design.paletteLayout === 'swatch' && <button type="button" aria-pressed={(design.primaryColorIndex ?? 0) === activeSlot}
          onClick={() => change({ primaryColorIndex: activeSlot })}>设为主色</button>}
        {design.palette[activeSlot] && <label className="gs-color">调色<input type="color" aria-label="调整选中的颜色" value={design.palette[activeSlot]}
          onChange={e => change({ palette: design.palette.map((color, i) => i === activeSlot ? e.target.value : color) })}/></label>}
      </div>
      <label className="gs-name">背面色名或来源<input maxLength={24} value={design.paletteNotes?.[activeSlot] ?? ''}
        placeholder="例如：瞳色" onChange={e => {
          const paletteNotes = design.palette.map((_, i) => i === activeSlot ? e.target.value : design.paletteNotes?.[i] ?? '');
          change({ paletteNotes });
        }}/></label>
    </>}
  </section>;
}
