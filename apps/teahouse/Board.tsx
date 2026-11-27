import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { COLS, ROWS, LINES, RESOURCES, canMerge, demandIndices, isGenerator, pieceName, type TeaGame, type Order } from '../../utils/teahouse/core';
import { ItemArt, GameIcon } from './Artwork';
import FlyingItem, { type ProductionFlight } from './ProductionFlight';

export default function Board({ game, tracked, selected, disabled, select, move, store, flash, flights, finishFlight, fillMode }: {
  game: TeaGame; selected: number | null; disabled: boolean; select: (i: number) => void; move: (from: number, to: number) => void;
  store: (index: number) => void; flash?: { index: number; id: number; indices?: number[] };
  tracked?: Order;
  flights: ProductionFlight[]; finishFlight: (id: number) => void;
  fillMode: boolean;
}) {
  const board = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; from: number; x: number; y: number; moved: boolean }>();
  const suppressClick = useRef(0);
  const [drag, setDrag] = useState<{ from: number; to: number; x: number; y: number }>();
  const needed = new Set(game.orders.flatMap(o => demandIndices(game, o)).filter(i => i >= 0));
  const at = (x: number, y: number) => {
    const r = board.current?.getBoundingClientRect();
    if (!r || x < r.left || x >= r.right || y < r.top || y >= r.bottom) return -1;
    return Math.floor((y - r.top) / r.height * ROWS) * COLS + Math.floor((x - r.left) / r.width * COLS);
  };
  const clear = () => { gesture.current = undefined; setDrag(undefined); };
  return <div ref={board} className={`tea-board ${fillMode ? 'tea-fill-mode' : ''}`} role="group" aria-label="合成棋盘，七列九行；可拖拽，或点选物品后点相同物品合成">
    {game.board.map((p, i) => {
      const mergeTarget = selected !== null && selected !== i && canMerge(game.board[selected], p);
      const related = p && p.lock !== 'sealed' && tracked?.needs.some(need => (p.family === need.family && p.level <= need.level) || LINES[p.family].product === need.family);
      const incoming = flights.find(f => f.to === i && (!f.piece || (p?.family === f.piece.family && p.level === f.piece.level)));
      const launch = flights.filter(f => f.from === i && f.piece).slice(-1)[0];
      return <button key={i} type="button" disabled={disabled}
        className={`tea-cell ${p?.lock || 'empty'} ${fillMode && p?.lock === 'open' && isGenerator(p) ? 'fill-ready' : ''} ${incoming ? 'production-incoming' : ''} ${related ? 'order-related' : ''} ${selected === i ? 'selected' : ''} ${mergeTarget ? 'match' : ''} ${drag?.to === i ? 'drop-target' : ''} ${drag?.from === i ? 'drag-source' : ''}`}
        aria-label={`第${Math.floor(i / COLS) + 1}行第${i % COLS + 1}列，${p?.lock === 'sealed' ? '封板，周围合成后揭开' : p ? `${pieceName(p)}，${p.level}级${p.lock === 'web' ? '，待配对解锁' : isGenerator(p) ? '，生成器' : ''}` : '空格'}`}
        aria-pressed={selected === i}
        onPointerDown={e => {
          if (incoming) finishFlight(incoming.id);
          if (fillMode || !e.isPrimary || e.button !== 0 || p?.lock !== 'open') return;
          gesture.current = { id: e.pointerId, from: i, x: e.clientX, y: e.clientY, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          const g = gesture.current; if (!g || g.id !== e.pointerId) return;
          if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 6) g.moved = true;
          if (g.moved) setDrag({ from: g.from, to: at(e.clientX, e.clientY), x: e.clientX, y: e.clientY });
        }}
        onPointerUp={e => {
          const g = gesture.current; if (!g || g.id !== e.pointerId) return;
          if (g.moved) {
            suppressClick.current = Date.now() + 400;
            const to = at(e.clientX, e.clientY);
            if (to >= 0 && to !== g.from) move(g.from, to);
            else if (to < 0 && document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-tea-storage-drop]')) store(g.from);
          }
          clear(); if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerCancel={() => { suppressClick.current = Date.now() + 400; clear(); }} onLostPointerCapture={clear}
        onClick={() => { if (Date.now() >= suppressClick.current) select(i); }}>
        {p && p.lock !== 'sealed' && <><ItemArt key={launch?.id ?? 'still'} piece={p} className={launch ? 'tea-producer-kick' : ''}/><span className="tea-level">{p.level}</span>
          {p.lock === 'web' ? <span className="tea-lock" aria-hidden="true">⌁</span> : isGenerator(p) ? <GameIcon name="high_voltage" className="tea-producer"/> : RESOURCES[p.family] ? <span className="tea-collect-badge" aria-hidden="true">+</span> : needed.has(i) ? <span className="tea-check" aria-hidden="true">✓</span> : null}</>}
        {p?.lock === 'sealed' && <span className="tea-planks" aria-hidden="true"/>}
        {launch && <span key={launch.id} className="tea-producer-puff" aria-hidden="true">✧</span>}
        {(flash?.index === i || flash?.indices?.includes(i)) && <span key={flash!.id} className="tea-merge-spark" aria-hidden="true">✦<i>✧</i><b>✦</b></span>}
      </button>;
    })}
    {flights.filter(f => f.piece && game.board[f.to]?.family === f.piece.family && game.board[f.to]?.level === f.piece.level).map(f => <FlyingItem key={f.id} flight={f} finish={finishFlight}/>)}
    {drag && game.board[drag.from] && createPortal(<div className="tea-drag-ghost" style={{ left: drag.x, top: drag.y }}><ItemArt piece={game.board[drag.from]!}/></div>, document.body)}
  </div>;
}
