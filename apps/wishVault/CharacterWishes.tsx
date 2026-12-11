import { useState, type ReactNode } from 'react';
import { Check, PencilSimple, Sparkle, ArrowCounterClockwise } from '@phosphor-icons/react';
import type { APIConfig, CharacterProfile, UserProfile } from '../../types';
import type { ConfirmRequestOptions } from '../../hooks/useConfirmDialog';
import { generateCharWish } from '../../utils/wishVaultGeneration';
import { completeCharWish, createCharWish, deleteCharWish, editCharWish, reopenCharWish } from '../../utils/wishVaultStore';
import { charWishLimits, type CharWish, type CharWishText } from '../../utils/wishVaultTypes';
import { VaultDialog, VaultSelect } from './Fields';

type Author = Pick<CharWish, 'charId' | 'charName'>;
type Panel = { kind: 'generating'; author: Author } | { kind: 'preview'; author: Author; draft: CharWishText }
  | { kind: 'edit' | 'complete'; wish: CharWish };

export function CharacterWishes({ wishes, characters, selectedId, select, api, user, busy, run, cancel, requestConfirm }: {
  wishes: CharWish[]; characters: CharacterProfile[]; selectedId: string; select: (id: string) => void;
  api: APIConfig; user: UserProfile; busy: boolean;
  run: (task: (signal: AbortSignal) => Promise<void>, inDialog?: boolean) => Promise<void | undefined>;
  cancel: () => void; requestConfirm: (request: ConfirmRequestOptions, signal: AbortSignal) => Promise<boolean>;
}) {
  const [panel, setPanel] = useState<Panel>();
  const names = new Map<string, string>(characters.map(char => [char.id, char.name]));
  for (const wish of wishes) {
    if (!names.has(wish.charId)) names.set(wish.charId, wish.charName);
  }
  const filterId = names.has(selectedId) ? selectedId : '';
  const character = characters.find(char => char.id === filterId);
  const visible = filterId ? wishes.filter(wish => wish.charId === filterId) : wishes;
  const pending = visible.filter(wish => wish.completedAt === undefined);
  const completed = visible.filter(wish => wish.completedAt !== undefined);

  const close = () => { cancel(); setPanel(undefined); };
  const generate = () => {
    if (!character) return;
    const char = { ...character };
    const author = { charId: char.id, charName: char.name };
    const recentTitles = wishes.filter(wish => wish.charId === author.charId).slice(0, 10).map(wish => wish.title);
    void run(async signal => {
      setPanel({ kind: 'generating', author });
      const draft = await generateCharWish(api, signal, char, user, recentTitles);
      signal.throwIfAborted();
      setPanel({ kind: 'preview', author, draft });
    }, true);
  };
  const saveText = (current: Extract<Panel, { kind: 'preview' }> | CharWish, text: CharWishText) => void run(async signal => {
    signal.throwIfAborted();
    if (current.kind === 'preview') {
      await createCharWish(current.author, text, signal);

    } else {
      await editCharWish(current, text, signal);
    }
    if (!signal.aborted) setPanel(undefined);
  }, true);
  const complete = (wish: CharWish, memory: string) => void run(async signal => {
    await completeCharWish(wish, memory, signal);

    if (!signal.aborted) setPanel(undefined);
  }, true);
  const remove = (wish: CharWish) => void run(async signal => {
    if (!await requestConfirm({ title: '删除这条角色愿望？', message: <>「{wish.title}」及其回忆将从愿望寄存处移除。</>, confirmText: '删除愿望' }, signal)) return;
    await deleteCharWish(wish, signal);
    if (!signal.aborted) setPanel(undefined);
  }, true);

  const renderWish = (wish: CharWish) => <article key={wish.id} className="wv-card wv-entry">
    <h3>{wish.title}</h3>
    <small>{wish.charName}</small>
    <p className="wv-quote">{wish.details}</p>
    {wish.memory && <p className="wv-quote"><b>完成回忆</b>{wish.memory}</p>}
    <div className="wv-actions">
      {wish.completedAt === undefined ? <button className="wv-button" disabled={busy} onClick={() => setPanel({ kind: 'complete', wish })}><Check/>标记完成</button>
        : <button className="wv-button" disabled={busy} onClick={() => void run(async signal => { await reopenCharWish(wish, signal); })}><ArrowCounterClockwise/>重新打开</button>}
      <button className="wv-link" disabled={busy} onClick={() => setPanel({ kind: 'edit', wish })}><PencilSimple/>编辑</button>
    </div>
  </article>;

  return <>
    <section className="wv-card wv-form" aria-label="指定角色">
      <VaultSelect label="角色" value={filterId} any="全部角色" options={Object.fromEntries(names)} change={select}/>
      <button className="wv-primary" disabled={!character || busy} onClick={generate}><Sparkle/>生成愿望</button>
      {!characters.length && <p className="wv-muted">在神经链接添加角色后，可以请 TA 生成愿望。</p>}
    </section>
    <section className="wv-section">
      <h2>待实现</h2>
      {pending.length ? pending.map(renderWish) : <p className="wv-muted">还没有待实现的角色愿望。</p>}
    </section>
    {!!completed.length && <details key={filterId} className="wv-card wv-completed-wishes">
      <summary>已完成 · {completed.length}</summary>
      <div className="wv-section">{completed.map(renderWish)}</div>
    </details>}

    {panel?.kind === 'generating' && <VaultDialog title="生成角色愿望" close={close}>
      <div className="wv-form"><p className="wv-muted">愿望作者 · {panel.author.charName}</p>
        <button className="wv-button" onClick={close}>{busy ? '取消生成' : '关闭'}</button></div>
    </VaultDialog>}
    {panel?.kind === 'preview' && <VaultDialog title="预览角色愿望" close={close}>
      <WishTextForm author={panel.author.charName} initial={panel.draft} busy={busy} submit="收下" save={text => saveText(panel, text)}
        secondary={<button className="wv-button" type="button" onClick={close}>暂不收下</button>}/>
    </VaultDialog>}
    {panel?.kind === 'edit' && <VaultDialog title="编辑角色愿望" close={close}>
      <WishTextForm author={panel.wish.charName} initial={panel.wish} busy={busy} submit="保存" save={text => saveText(panel.wish, text)}
        secondary={<button className="wv-link wv-wish-delete" type="button" disabled={busy} onClick={() => remove(panel.wish)}>删除愿望</button>}/>
    </VaultDialog>}
    {panel?.kind === 'complete' && <VaultDialog title="标记完成" close={close}>
      <form className="wv-form" onSubmit={event => {
        event.preventDefault();
        complete(panel.wish, String(new FormData(event.currentTarget).get('memory') ?? ''));
      }}>
        <h3>{panel.wish.title}</h3>
        <label className="wv-field">回忆（选填）<textarea name="memory" rows={4} maxLength={charWishLimits.memory} defaultValue={panel.wish.memory}/></label>
        <button className="wv-primary" disabled={busy}>确认完成</button>
      </form>
    </VaultDialog>}
  </>;
}

function WishTextForm({ author, initial, busy, submit, save, secondary }: {
  author: string; initial: CharWishText; busy: boolean; submit: string; save: (text: CharWishText) => void; secondary: ReactNode;
}) {
  return <form className="wv-form" onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    save({ title: String(data.get('title') ?? ''), details: String(data.get('details') ?? '') });
  }}>
    <p className="wv-muted">愿望作者 · {author}</p>
    <label className="wv-field">标题<input name="title" required maxLength={charWishLimits.title} defaultValue={initial.title}/></label>
    <label className="wv-field">说明<textarea name="details" rows={5} required maxLength={charWishLimits.details} defaultValue={initial.details}/></label>
    <div className="wv-actions"><button className="wv-primary" disabled={busy}>{submit}</button>{secondary}</div>
  </form>;
}
