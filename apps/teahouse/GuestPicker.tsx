import React, { useRef, useState } from 'react';
import type { Guest } from '../../utils/teahouse/core';

export default function GuestPicker({ guests, selected, select, avatar, disabled = false, label = '选择角色' }: {
  guests: Guest[]; selected?: Guest; select: (id: string) => void;
  avatar: (id: string, name: string) => React.ReactNode; disabled?: boolean; label?: string;
}) {
  const [query, setQuery] = useState('');
  const details = useRef<HTMLDetailsElement>(null);
  const visible = guests.filter(g => g.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <details className="tea-guest-picker" ref={details}>
    <summary>{selected && avatar(selected.id, selected.name)}<span>{selected?.name || label}</span><small>{label} ▾</small></summary>
    <input type="search" aria-label="搜索角色" placeholder="搜索小手机里的角色" value={query} onChange={e => setQuery(e.target.value)}/>
    <div className="tea-guests">{visible.map(g => <button key={g.id} disabled={disabled} className={selected?.id === g.id ? 'chosen' : ''} onClick={() => { select(g.id); setQuery(''); if (details.current) details.current.open = false; }}>{avatar(g.id, g.name)}<span>{g.name}</span></button>)}</div>
    {!visible.length && <p className="tea-note">没有找到角色</p>}
  </details>;
}
