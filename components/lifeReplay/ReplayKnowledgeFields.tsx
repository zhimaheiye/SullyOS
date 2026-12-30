import React from 'react';
import type { LifeReplayKnowledge } from '../../types';

export function ReplayKnowledgeFields({ value, onChange, disabled }: {
  value: LifeReplayKnowledge;
  onChange: (value: LifeReplayKnowledge) => void;
  disabled?: boolean;
}) {
  return <fieldset className="space-y-3" disabled={disabled}>
    <label className="block text-sm font-bold text-slate-800">过去的我知道什么
      <select className="mt-2 block w-full rounded-xl border border-indigo-100 bg-white p-3" value={value.mode}
        onChange={event => onChange({ ...value, mode: event.target.value === 'later' ? 'later' : 'then' })}>
        <option value="then">只知道当时及以前的事</option>
        <option value="later">也能知道后来发生的事</option>
      </select>
    </label>
    {value.mode === 'later' && <label className="block text-xs font-bold text-slate-700">让过去的我知道的后来经历
      <textarea className="mt-2 block w-full rounded-xl border border-indigo-100 bg-white p-3 text-sm font-normal" rows={3}
        value={value.laterFacts} onChange={event => onChange({ ...value, laterFacts: event.target.value })}
        placeholder="写下你希望当时的自己知道的事，也可以留空，在现场亲口说。" />
    </label>}
  </fieldset>;
}
