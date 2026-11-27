import React, { useEffect } from 'react';

export default function BoardFullNotice({ id, finish }: { id: number; finish: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => finish(id), 1600);
    return () => window.clearTimeout(timer);
  }, [id, finish]);
  // A fixed offset per notice keeps older notices still when siblings expire.
  const slot = (id - 1) % 6;
  return <div className="tea-board-full-notice" style={{ marginTop: slot * 14, marginLeft: (slot % 3 - 1) * 5 }}
    onAnimationEnd={event => { if (event.target === event.currentTarget) finish(id); }}>
    <strong>棋盘满了</strong><span>先合成或收起一些物品</span>
  </div>;
}
