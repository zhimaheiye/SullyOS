import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from '@phosphor-icons/react';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import { devices, durations, scenes, type Category, type WishDetails } from '../../utils/wishVaultTypes';

export const VaultFeedback = createContext<{ message: string; error: boolean; busy: boolean; stop?: () => void }>({ message: '', error: false, busy: false });

export function VaultDialog({ title, close, children, full = false }: { title: string; close: () => void; children: ReactNode; full?: boolean }) {
  const feedback = useContext(VaultFeedback);
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  useLocalBackHandler(() => { close(); return true; }, 70);
  return <dialog ref={ref} className={`wv-dialog ${full ? 'wv-dialog-full' : ''}`} aria-labelledby={id}
    onCancel={event => { event.preventDefault(); close(); }}>
    <header><h2 id={id}>{title}</h2>{feedback.stop && <button type="button" className="wv-link" onClick={feedback.stop}>停止朗读</button>}<button type="button" className="wv-icon" onClick={close} aria-label="关闭"><X size={21}/></button></header>
    {feedback.message ? <p className="wv-feedback" role={feedback.error ? "alert" : "status"}>{feedback.message}</p>
      : feedback.busy && <p className="wv-feedback" role="status">处理中…</p>}
    <div className="wv-dialog-body">{children}</div>
  </dialog>;
}

export function VaultSelect<T extends string>({ label, value, options, change, any }: {
  label: string; value: T | ''; options: Record<T, string>; change: (value: T) => void; any?: string;
}) {
  return <label className="wv-field">{label}<select value={value} onChange={event => change(event.target.value as T)}>
    {any && <option value="">{any}</option>}
    {(Object.entries(options) as [T, string][]).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
  </select></label>;
}
export const categoryOptions = (categories: Category[]) => Object.fromEntries(categories.map(category => [category.id, category.name]));
export const emptyWish = (categoryId = 'other', title = ''): WishDetails => ({ title, categoryId, scene: 'anywhere', device: 'none', duration: 'medium' });
export function WishFields({ wish, change, categories }: { wish: WishDetails; change: (wish: WishDetails) => void; categories: Category[] }) {
  return <>
    <label className="wv-field">愿望名称<input maxLength={80} value={wish.title} onChange={event => change({ ...wish, title: event.target.value })} placeholder="留一件想做的事" required /></label>
    <div className="wv-fields-grid">
      <VaultSelect label="分类" value={wish.categoryId} options={categoryOptions(categories)} change={categoryId => change({ ...wish, categoryId })} />
      <VaultSelect label="场景" value={wish.scene} options={scenes} change={scene => change({ ...wish, scene })} />
      <VaultSelect label="设备" value={wish.device} options={devices} change={device => change({ ...wish, device })} />
      <VaultSelect label="预计时长" value={wish.duration} options={durations} change={duration => change({ ...wish, duration })} />
    </div>
  </>;
}
