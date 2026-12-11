import { useState } from 'react';
import { ArrowDown, ArrowUp, Image, Sparkle } from '@phosphor-icons/react';
import { processImageToBlob } from '../../utils/file';
import type { OutcomeDetails } from '../../utils/wishVaultStore';
import { dayNumber, localWishZone, shiftWishDate, wishDate, type Category, type Goal, type LapseLesson, type Log, type Outcome, type SavedLine, type Wish, type WishDetails } from '../../utils/wishVaultTypes';
import { WishFields } from './Fields';
import { svgSource, useBlobUrl, WishArt } from './Visuals';

type Artwork = { blob: Blob } | { svg: string } | { reset: true };
export function WishEditor({ initial, categories, locked, busy, save, generate }: {
  initial: Wish; categories: Category[]; locked: boolean; busy: boolean; save: (wish: Wish, artwork?: Artwork) => void;
  generate: (details: WishDetails, category: string) => Promise<string | undefined>;
}) {
  const [wish, setWish] = useState(initial);
  const [artwork, setArtwork] = useState<Artwork>();
  const [candidate, setCandidate] = useState<string>();
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const upload = artwork && 'blob' in artwork ? artwork.blob : undefined;
  const uploaded = useBlobUrl(upload);
  const category = categories.find(item => item.id === wish.categoryId);
  const preview = uploaded || (artwork && 'svg' in artwork ? svgSource(artwork.svg) : undefined);
  const pickImage = async (file?: File) => {
    if (!file) return;
    setProcessing(true);
    setError('');
    try {
      if (!/^image\/(png|jpeg|webp|gif|avif|bmp)$/.test(file.type)) throw new Error('请选 PNG、JPEG、WebP、GIF、AVIF 或 BMP 图片');
      if (file.size > 25 * 1024 * 1024) throw new Error('请选择小于 25 MB 的图片');
      const blob = await processImageToBlob(file, { maxWidth: 800, quality: .9, outputType: 'image/webp', flattenGif: true });
      setArtwork({ blob }); setCandidate(undefined);
    } catch (failure) { setError(failure instanceof Error ? failure.message : '图片暂时无法处理'); }
    finally { setProcessing(false); }
  };
  return <form className="wv-form" onSubmit={event => { event.preventDefault(); save(wish, artwork); }}>
    <div className="wv-art-stage"><WishArt wish={artwork ? undefined : initial} ornament={category?.ornament || 'other'} preview={preview}/></div>
    <WishFields wish={wish} change={value => setWish(current => ({ ...current, ...value }))} categories={categories}/>
    {locked && <p className="wv-muted">留到对应冲刺结束后解锁。</p>}
    {wish.status === 'redeemed' && <p className="wv-muted">这件愿望已经兑现。</p>}
    <div className="wv-actions">
      <label className="wv-button wv-upload"><Image/>上传图片<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp" disabled={busy || processing}
        onChange={event => { void pickImage(event.target.files?.[0]); event.target.value = ''; }}/></label>
      <button className="wv-button" type="button" disabled={busy || processing || !wish.title.trim()} data-manual-relay-action
        onClick={async () => { const next = await generate(wish, category?.name || '其它'); if (next) setCandidate(next); }}><Sparkle/>生成摆件</button>
      <button className="wv-link" type="button" disabled={busy || processing} onClick={() => { setArtwork({ reset: true }); setCandidate(undefined); }}>用默认摆件</button>
    </div>
    {candidate && <div className="wv-card wv-form"><h3>摆件预览</h3><WishArt ornament={category?.ornament || 'other'} preview={svgSource(candidate)}/>
      <div className="wv-actions"><button className="wv-button" type="button" onClick={() => { setArtwork({ svg: candidate }); setCandidate(undefined); }}>用这个</button>
        <button className="wv-link" type="button" onClick={() => setCandidate(undefined)}>舍弃预览</button></div>
    </div>}
    {error && <p role="alert" className="wv-muted">{error}</p>}
    <button className="wv-primary" disabled={busy || processing || !wish.title.trim()}>{initial.version ? '保存愿望' : '放进柜子'}</button>
  </form>;
}

export function GoalEditor({ busy, save }: { busy: boolean; save: (goal: Goal) => void }) {
  const [zone] = useState(localWishZone);
  const [start, setStart] = useState(() => wishDate(Date.now(), zone));
  const [end, setEnd] = useState(() => shiftWishDate(start, 6));
  const [title, setTitle] = useState('');
  const [encouragement, setEncouragement] = useState('');
  const valid = title.trim() && Number.isFinite(dayNumber(start)) && Number.isFinite(dayNumber(end)) && end >= start && end >= wishDate(Date.now(), zone);
  return <form className="wv-form" onSubmit={event => {
    event.preventDefault();
    if (valid) save({ id: crypto.randomUUID(), version: 0, kind: 'goal', title: title.trim(), start, end, timeZone: zone, encouragement: encouragement.trim(), createdAt: Date.now() });
  }}>
    <label className="wv-field">目标名称<input required maxLength={80} value={title} onChange={event => setTitle(event.target.value)} placeholder="例如，完成这周的复习"/></label>
    <div className="wv-fields-grid">
      <label className="wv-field">开始日期<input type="date" required value={start} min="1900-01-01" max="9999-12-30" onChange={event => setStart(event.target.value)}/></label>
      <label className="wv-field">结束日期<input type="date" required min={start > wishDate(Date.now(), zone) ? start : wishDate(Date.now(), zone)} max="9999-12-30" value={end} onChange={event => setEnd(event.target.value)}/></label>
    </div>
    <label className="wv-field">想对自己说的话<textarea rows={2} maxLength={300} value={encouragement} onChange={event => setEncouragement(event.target.value)}/></label>
    <p className="wv-muted">按 {zone} 的日历计时，结束日过完后解锁。</p>
    <button className="wv-primary" disabled={busy || !valid}>开启冲刺</button>
  </form>;
}
export function OutcomeEditor({ log, outcome, categories, goal, busy, save, back }: {
  log: Log; outcome: Outcome; categories: Category[]; goal?: Goal; busy: boolean; save: (details: OutcomeDetails) => void; back?: () => void;
}) {
  const [wish, setWish] = useState<WishDetails>({ title: log.thought.slice(0, 80), categoryId: 'other', scene: 'anywhere', device: 'none', duration: 'medium', ...log.suggestion });
  const [rest, setRest] = useState(log.rest || '');
  const [activity, setActivity] = useState(log.activity || '');
  const [minutes, setMinutes] = useState(log.minutes === undefined ? '' : String(log.minutes));
  const [reflection, setReflection] = useState(log.reflection || '');
  const [lesson, setLesson] = useState(false);
  const [lock, setLock] = useState(false);
  const submit = () => save({ wish, lock, rest: rest.trim(), activity: activity.trim(), minutes: minutes === '' ? undefined : Number(minutes),
    reflection: reflection.trim(), lesson: lesson ? reflection.trim() : undefined });
  return <form className="wv-form" onSubmit={event => { event.preventDefault(); submit(); }}>
    {outcome === 'resisted' && <><WishFields wish={wish} change={setWish} categories={categories}/>
      {goal && <label className="wv-check"><input type="checkbox" checked={lock} onChange={event => setLock(event.target.checked)}/>留到这段冲刺结束再解锁</label>}
    </>}
    {outcome === 'rested' && <>
      <p className="wv-muted">给自己缓一缓，也是一种稳住。</p>
      <label className="wv-field">怎么歇一会儿（可选）<input maxLength={300} value={rest} onChange={event => setRest(event.target.value)} placeholder="听首歌、喝杯水、起来走走…"/></label>
    </>}
    {outcome === 'lapsed' && <>
      <label className="wv-field">实际去做了什么<input required maxLength={400} value={activity} onChange={event => setActivity(event.target.value)}/></label>
      <label className="wv-field">大约花了几分钟（可稍后补记）<input type="number" min="0" max="10080" step="1" value={minutes} onChange={event => setMinutes(event.target.value)}/></label>
      <label className="wv-field">复盘（可选）<textarea rows={3} maxLength={700} value={reflection} onChange={event => setReflection(event.target.value)} placeholder="下次遇到这个念头，我可以试试…"/></label>
      <label className="wv-check"><input type="checkbox" checked={lesson} disabled={!reflection.trim()} onChange={event => setLesson(event.target.checked)}/>存为经验</label>
    </>}
    <div className="wv-actions">
      <button className="wv-primary" disabled={busy || (outcome === 'resisted' && !wish.title.trim()) || (outcome === 'lapsed' && !activity.trim())}>{log.outcome ? '保存补记' : outcome === 'resisted' ? '确认入柜' : '记下这个结局'}</button>
      {back && <button type="button" className="wv-link" onClick={back}>回到协商</button>}
    </div>
  </form>;
}

export function CategoryEditor({ categories, busy, save }: { categories: Category[]; busy: boolean; save: (items: Category[]) => void }) {
  const [items, setItems] = useState(categories);
  const move = (index: number, offset: number) => setItems(previous => {
    const next = [...previous];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    return next;
  });
  return <form className="wv-form" onSubmit={event => {
    event.preventDefault();
    save(items.map((item, order) => ({ ...item, name: item.name.trim(), order })));
  }}>
    {items.map((item, index) => <div className="wv-category-row" key={item.id}>
      <input aria-label={`第 ${index + 1} 层名称`} value={item.name} maxLength={24} required
        onChange={event => setItems(previous => previous.map(row => row.id === item.id ? { ...row, name: event.target.value } : row))}/>
      <button type="button" className="wv-icon" aria-label={`上移 ${item.name}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp/></button>
      <button type="button" className="wv-icon" aria-label={`下移 ${item.name}`} disabled={index === items.length - 1} onClick={() => move(index, 1)}><ArrowDown/></button>
    </div>)}
    <button type="button" className="wv-button" onClick={() => setItems(previous => [...previous, { id: crypto.randomUUID(), kind: 'category', version: 0, order: previous.length, name: '', ornament: 'other' }])}>添加一层</button>
    <button className="wv-primary" disabled={busy || items.some(item => !item.name.trim())}>保存层板</button>
  </form>;
}

export function MemoryEditor({ item, busy, save }: { item: LapseLesson | SavedLine; busy: boolean; save: (item: LapseLesson | SavedLine) => void }) {
  const [value, setValue] = useState(item.kind === 'lesson' ? item.text : item.title);
  const [enabled, setEnabled] = useState(item.enabled);
  return <form className="wv-form" onSubmit={event => {
    event.preventDefault();
    save(item.kind === 'lesson' ? { ...item, text: value.trim(), enabled } : { ...item, title: value.trim(), enabled });
  }}>
    {item.kind === 'lesson' ? <label className="wv-field">经验<textarea rows={4} value={value} maxLength={700} required onChange={event => setValue(event.target.value)}/></label>
      : <><p className="wv-quote">{item.text}</p><label className="wv-field">收藏名称<input value={value} maxLength={80} onChange={event => setValue(event.target.value)}/></label></>}
    <label className="wv-check"><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)}/>启用{item.kind === 'lesson' ? '这条经验' : '这段收藏'}</label>
    <button className="wv-primary" disabled={busy || item.kind === 'lesson' && !value.trim()}>保存</button>
  </form>;
}
