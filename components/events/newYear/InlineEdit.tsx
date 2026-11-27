import React, { useRef, useState } from 'react';
import { AREAS, type Area } from '../../../utils/newYearCourtyard';

export function InlineEdit({ value, label, onSave, onEditingChange, maxLength = 80, readOnly = false }: {
  value: string; label: string; onSave: (value: string) => Promise<unknown>; onEditingChange?: (editing: boolean) => void;
  maxLength?: number; readOnly?: boolean;
}) {
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState(value), [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const composing = useRef(false), inFlight = useRef(false);
  const close = () => { setEditing(false); setError(''); onEditingChange?.(false); };
  const save = async () => {
    if (inFlight.current || composing.current) return;
    if (!draft.trim()) { setError('请填写内容'); return; }
    inFlight.current = true; setSaving(true); setError('');
    try { await onSave(draft.trim()); close(); }
    catch (e) { setError(e instanceof Error ? e.message : '未保存，请重试'); }
    finally { inFlight.current = false; setSaving(false); }
  };
  if (readOnly) return <span>{value || '未填写'}</span>;
  if (!editing) return <button type="button" className="cy-inline-text" aria-label={label}
    onClick={() => { setDraft(value); setEditing(true); onEditingChange?.(true); }}>{value || '填写内容'}<span aria-hidden="true"> ✎</span></button>;
  return <span className="cy-inline-editor">
    <span className="cy-inline-input-row"><input aria-label={label} autoFocus value={draft} maxLength={maxLength} disabled={saving}
      onChange={e => setDraft(e.target.value)} onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing || composing.current || e.keyCode === 229) return;
        if (e.key === 'Enter') { e.preventDefault(); void save(); }
        if (e.key === 'Escape' && !saving) { e.preventDefault(); close(); }
      }} /><button type="button" aria-label={`保存${label}`} disabled={saving} onClick={() => void save()}>{saving ? '保存中' : '✓'}</button>
      <button type="button" aria-label={`取消${label}`} disabled={saving} onClick={close}>×</button></span>
    {error && <small role="alert">{error}</small>}
  </span>;
}

export function InlineArea({ value, name, onSave, readOnly, onEditingChange }: {
  value: Area; name: string; onSave: (area: Area) => Promise<unknown>; readOnly: boolean; onEditingChange?: (editing: boolean) => void;
}) {
  const [editing, setEditing] = useState(false), [error, setError] = useState(''), [saving, setSaving] = useState(false);
  if (readOnly) return <span className="cy-person-area">{value}</span>;
  if (!editing) return <button className="cy-person-area" aria-label={`修改${name}的位置`}
    onClick={() => { setEditing(true); onEditingChange?.(true); }}>{value}⌄</button>;
  return <span className="cy-inline-editor"><select autoFocus aria-label={`${name}的位置`} value={value} disabled={saving}
    onKeyDown={e => { if (e.key === 'Escape') { setEditing(false); onEditingChange?.(false); } }}
    onChange={async e => {
      const area = e.target.value as Area; setSaving(true); setError('');
      try { await onSave(area); setEditing(false); onEditingChange?.(false); }
      catch (failure) { setError(failure instanceof Error ? failure.message : '位置未保存'); }
      finally { setSaving(false); }
    }}>{AREAS.map(area => <option key={area}>{area}</option>)}</select>
    <button aria-label={`取消修改${name}的位置`} disabled={saving} onClick={() => { setEditing(false); onEditingChange?.(false); }}>×</button>
    {error && <small role="alert">{error}</small>}
  </span>;
}
