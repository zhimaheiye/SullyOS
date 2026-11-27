import React, { useEffect } from 'react';
import { COLS, ROWS, type Piece } from '../../utils/teahouse/core';
import { ItemArt } from './Artwork';

export type ProductionFlight = { id: number; from: number; to: number; piece?: Piece; origin?: { x: number; y: number }; delay?: number };

export default function FlyingItem({ flight, finish }: { flight: ProductionFlight; finish: (id: number) => void }) {
  useEffect(() => {
    // Also release the hidden tile when animations are disabled or interrupted.
    const timer = window.setTimeout(() => finish(flight.id), 720 + (flight.delay || 0));
    return () => window.clearTimeout(timer);
  }, [flight.id, flight.delay, finish]);
  const style = {
    '--flight-from-x': `${flight.origin?.x ?? (flight.from % COLS + .5) / COLS * 100}%`,
    '--flight-from-y': `${flight.origin?.y ?? (Math.floor(flight.from / COLS) + .5) / ROWS * 100}%`,
    '--flight-to-x': `${(flight.to % COLS + .5) / COLS * 100}%`,
    '--flight-to-y': `${(Math.floor(flight.to / COLS) + .5) / ROWS * 100}%`,
    '--flight-turn': flight.to % COLS < flight.from % COLS ? '-18deg' : '18deg',
    '--flight-delay': `${flight.delay || 0}ms`,
  } as React.CSSProperties;
  return <div className="tea-production-flight" style={style} aria-hidden="true"
    onAnimationEnd={event => { if (event.target === event.currentTarget) finish(flight.id); }}>
    <span className="tea-flight-shadow"/>
    <span className="tea-flight-item"><ItemArt piece={flight.piece!}/></span>
    <span className="tea-flight-impact">✦</span>
  </div>;
}
