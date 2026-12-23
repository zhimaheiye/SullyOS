import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowBendUpLeft, ArrowRight, ArrowsOutCardinal, BookOpen, CaretLeft, CaretRight, ChatCircle, DeviceMobile, Lamp, Monitor, NotePencil, Scroll, Sparkle, X } from '@phosphor-icons/react';
import { useOS } from '../../context/OSContext';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import { SESSION_SPACE_ID } from '../../utils/userSpaces';
import { readSpaceImageUrl, spaceMediaUrl, spaceTemplateDocument } from '../../utils/personalSpace/designMedia';
import { discoverPersonalSpaceNotes, hasPersonalSpaceInvitation } from '../../utils/personalSpace/lifePresence';
import {
  adoptItemInteractionChoice, bookMoveTargets, feedEntries, generateItemInteractionChoices, generateItemText,
  ITEM_INTERACTION_ACTION_LIMIT, itemHasBox, itemHasFeed, itemHasPages, itemInteractionHistory, itemNotes, itemPageCount,
  moveItemBook, performItemInteraction, readItemFeed, resolveItemQuestionBox, switchItemLight, writeItemNote, writeItemPost,
  writeItemVision, type ItemInteractionChoices,
} from '../../utils/personalSpace/itemActions';
import { canSeeRoom, canUseItem, SELF, type Space, type SpaceEvent, type SpaceItem, type SpaceRoom } from '../../utils/personalSpace/model';
import './itemPanel.css';

interface Props {
  space: Space;
  room: SpaceRoom;
  item: SpaceItem;
  page: number;
  onPage: (page: number) => void;
  onClose: () => void;
  onBox: (charId: string) => void;
  onFocus: (id: string) => void;
}

type Surface = 'base' | 'move' | 'feed' | 'screen' | 'interaction';
type WriteAction = 'note' | 'reply' | 'post' | 'comment' | 'vision' | 'generate-post' | 'generate-comment' | 'generate-vision';
interface Draft { text: string; anonymous: boolean }
const drafts = new Map<string, Draft>();

function useItemAssetFont(font?: string) {
  const id = useId();
  const family = 'SpaceObject' + id.replace(/[^a-z0-9]/gi, '');
  const [current, setCurrent] = useState<string>();
  useEffect(() => {
    setCurrent(undefined);
    const source = font && spaceMediaUrl('font', font);
    if (!source || typeof FontFace === 'undefined') return;
    let live = true;
    const face = new FontFace(family, `url("${source}")`);
    void face.load().then(loaded => {
      if (!live) return;
      document.fonts.add(loaded);
      setCurrent(family);
    }).catch(() => {});
    return () => { live = false; document.fonts.delete(face); };
  }, [family, font]);
  return current;
}

function ItemSurface({ space, room, item, page, onPage, onClose, onBox, onFocus }: Props) {
  const { characters, apiConfig, userProfile } = useOS();
  const [surface, setSurface] = useState<Surface>('base');
  const [writer, setWriter] = useState<{ kind: WriteAction; key: string; parentId?: string }>();
  const [draft, setDraft] = useState<Draft>({ text: '', anonymous: true });
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [destination, setDestination] = useState('');
  const [interactionDraft, setInteractionDraft] = useState('');
  const [choiceGroup, setChoiceGroup] = useState<ItemInteractionChoices>();
  const [recentInteraction, setRecentInteraction] = useState<SpaceEvent>();
  const [historyLimit, setHistoryLimit] = useState(10);
  const titleId = useId();
  const job = useRef<AbortController>();
  const content = useRef<HTMLDivElement>(null);
  const interactionResult = useRef<HTMLElement>(null);
  const address = useMemo(() => ({ spaceId: space.id, roomId: room.id, itemId: item.id }), [space.id, room.id, item.id]);
  const allowed = !space.archived && hasPersonalSpaceInvitation(space, SELF) && canSeeRoom(space, room, SELF) && canUseItem(space, item, SELF);
  const font = useItemAssetFont(allowed ? item.font : undefined);
  const image = useMemo(() => allowed ? readSpaceImageUrl(item.image) : undefined, [item.image, allowed]);
  const pageNumber = Math.max(0, Math.min(itemPageCount(item) - 1, Math.floor(page || 0)));
  const notes = itemHasPages(item) ? itemNotes(space, address, pageNumber) : [];
  const isBook = item.kind === 'book' || item.kind === 'scroll';
  const isMirror = item.kind === 'mirror';
  const isLamp = item.kind === 'lamp';
  const role = characters.find(char => char.id === (item.ownerId ?? space.ownerId));
  const interactionHistory = useMemo(() => allowed ? itemInteractionHistory(space, room, item) : [], [space, room, item, allowed]);
  const latestInteraction = interactionHistory.at(-1);
  const visibleChoices = choiceGroup?.expected.lastEventId === latestInteraction?.id &&
    choiceGroup?.expected.lastState === latestInteraction?.interaction.state ? choiceGroup : undefined;
  const lit = space.lights[item.id] ?? true;
  const nearby = room.items.filter(piece => piece.id !== item.id && piece.id !== item.parentId && canUseItem(space, piece, SELF) &&
    (piece.parentId === item.id || !!item.parentId && piece.parentId === item.parentId ||
      (piece.kind === 'monitor' || piece.kind === 'laptop') && (item.kind === 'monitor' || item.kind === 'laptop')));
  const moveTargets = bookMoveTargets(space, room, item);
  const selectedTarget = moveTargets.find(target => target.id === destination) ?? moveTargets[0];
  const template = useMemo(() => {
    if (!allowed || !item.html && !item.css) return;
    try {
      return { document: spaceTemplateDocument(item.html || '<main><h1>{{name}}</h1></main>', item.css, item.font,
        { name: item.name, room: room.name, space: space.name, description: item.description || '' }) };
    } catch { return { problem: '这份页面的排版内容不可用。' }; }
  }, [allowed, item.html, item.css, item.font, item.name, item.description, room.name, space.name]);

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    if (allowed) return;
    job.current?.abort();
    setChoiceGroup(undefined);
    setRecentInteraction(undefined);
  }, [allowed]);
  useEffect(() => { if (surface === 'interaction') content.current?.scrollTo(0, 0); }, [surface]);
  useEffect(() => {
    if (surface === 'interaction' && recentInteraction) interactionResult.current?.scrollIntoView({ block: 'nearest' });
  }, [recentInteraction, surface]);
  useEffect(() => {
    if (!allowed || !itemHasPages(item)) return;
    const controller = new AbortController();
    void discoverPersonalSpaceNotes(address.spaceId, address.roomId, address.itemId, pageNumber, controller.signal).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '无法打开这页');
    });
    return () => controller.abort();
  }, [address, allowed, item.kind, pageNumber, space.events]);
  useEffect(() => {
    if (!allowed || surface !== 'feed' || !itemHasFeed(item)) return;
    const controller = new AbortController();
    void readItemFeed(address, controller.signal).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '无法读取主页');
    });
    return () => controller.abort();
  }, [address, allowed, item.kind, item.app, space.events, surface]);

  const back = () => {
    if (job.current) { job.current.abort(); return true; }
    setError('');
    setStatus('');
    if (writer) setWriter(undefined);
    else if (surface !== 'base') {
      if (surface === 'interaction') { setChoiceGroup(undefined); setRecentInteraction(undefined); }
      setSurface('base');
    }
    else onClose();
    return true;
  };
  useLocalBackHandler(back, 31);

  function openWriter(kind: WriteAction, parentId?: string) {
    const key = JSON.stringify([SESSION_SPACE_ID, space.id, item.id, kind, pageNumber, parentId]);
    setWriter({ kind, parentId, key });
    setDraft(drafts.get(key) ?? { text: '', anonymous: kind === 'note' || kind === 'reply' });
    setError('');
    setStatus('');
  }

  function changeDraft(next: Draft) {
    if (writer) {
      drafts.set(writer.key, next);
      if (drafts.size > 32) drafts.delete(drafts.keys().next().value as string);
    }
    setDraft(next);
  }

  async function run<T>(operate: (signal: AbortSignal) => Promise<T>, success: (result: T) => void) {
    if (job.current || !allowed) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const value = await operate(controller.signal);
      if (controller.signal.aborted) return;
      success(value);
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : '这次操作未完成');
      }
    } finally {
      if (job.current === controller) {
        job.current = undefined;
        if (!controller.signal.aborted || document.contains(root.current)) setBusy(false);
      }
    }
  }

  const root = useRef<HTMLElement>(null);
  const author = (event: SpaceEvent) => event.anonymous ? '无署名' : event.actorId === SELF ? userProfile.name || '我'
    : characters.find(char => char.id === event.actorId)?.name ?? '来访者';
  const isGeneration = writer?.kind.startsWith('generate-') ?? false;
  const draftLimit = isGeneration ? 240 : writer?.kind === 'vision' ? 250 : writer?.kind === 'post' || writer?.kind === 'comment' ? 1200 : 600;
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!writer || (!isGeneration && !draft.text.trim())) return;
    const current = writer;
    const done = (message: string) => {
      drafts.delete(current.key);
      setWriter(undefined);
      setStatus(message);
    };
    if (current.kind === 'note' || current.kind === 'reply') {
      void run(signal => writeItemNote(address, { ...draft, parentId: current.parentId, page: pageNumber }, signal),
        () => done(current.kind === 'reply' ? '已写下回字。' : isBook ? '已夹在这页。' : '已留在板上。'));
    } else if (current.kind === 'post' || current.kind === 'comment') {
      void run(signal => writeItemPost(address, { ...draft, parentId: current.parentId }, signal),
        () => done(current.kind === 'post' ? '已发布到这个主页。' : '评论已保存。'));
    } else if (current.kind === 'vision') {
      void run(signal => writeItemVision(address, draft.text, signal), () => done('镜面已留下这行字。'));
    } else {
      const type = current.kind === 'generate-vision' ? 'vision' : 'feed';
      void run(signal => generateItemText(address, { type, parentId: current.parentId, direction: draft.text,
        api: apiConfig, user: userProfile, characters, signal }), () => done(type === 'vision' ? '镜面已留下新的文字。' : '已保存角色的文字。'));
    }
  };

  const title = writer ? ({ note: item.kind === 'scroll' ? '写批注' : isBook ? '夹一张便签' : '写一条留言', reply: '写回字', post: '写动态', comment: '写评论', vision: '留一行字',
    'generate-post': '请角色发帖', 'generate-comment': '请角色评论', 'generate-vision': '请角色写镜面文字' } as const)[writer.kind]
    : surface === 'move' ? '放到哪里' : surface === 'feed' ? '个人主页' : surface === 'interaction' ? `互动 · ${item.name}` : item.name;

  const picture = image && <img className="ps-object-image" src={image} alt={item.name} draggable={false} />;
  const pageContent = item.pages?.[pageNumber];
  const mirrorText = [...space.events].reverse().find(event => event.kind === 'vision' && event.roomId === room.id && event.itemId === item.id && event.knownBy.includes(SELF));
  const feed = surface === 'feed' ? feedEntries(space, address).filter(event => event.knownBy.includes(SELF)) : [];

  function renderEntry(entry: SpaceEvent, footer?: ReactNode) {
    const replied = surface === 'base' && entry.parentId && notes.find(note => note.id === entry.parentId);
    const at = new Date(entry.at);
    return <article className="ps-object-entry" key={entry.id} data-reply={!!entry.parentId || undefined}>
      <div className="ps-object-entry-by"><span>{author(entry)}</span>{Number.isFinite(at.getTime()) && <time dateTime={at.toISOString()}>{at.toLocaleDateString('zh-CN')}</time>}</div>
      {replied && <blockquote>{replied.text.slice(0, 90)}{replied.text.length > 90 ? '…' : ''}</blockquote>}
      <p>{entry.text}</p>{footer}
    </article>;
  }

  function finishInteraction(event: SpaceEvent) {
    setChoiceGroup(undefined);
    setRecentInteraction(event);
    setStatus('互动已保存。');
  }

  const interactionOptions = (signal: AbortSignal) => ({ api: apiConfig, page: pageNumber, signal });
  const resultEvent = recentInteraction ?? latestInteraction;
  const previousInteractions = surface === 'interaction' ? interactionHistory.filter(entry => entry.id !== resultEvent?.id) : [];
  const currentInteraction = latestInteraction && (!recentInteraction || latestInteraction.at >= recentInteraction.at)
    ? latestInteraction : recentInteraction;
  const interactionState = currentInteraction?.interaction?.state;

  let body: ReactNode;
  if (!allowed) body = <p className="ps-object-muted">这件物品现在无法查看。</p>;
  else if (writer) body = <form className="ps-object-form" onSubmit={save}>
    {isGeneration && <p className="ps-object-muted">{role?.name ?? '绑定角色'}使用其聊天来源。发送物件文字资料{writer.parentId ? '及选中的帖子' : ''}{writer.kind === 'generate-vision' ? '和镜面的初始文字' : ''}。</p>}
    <label className="ps-object-field">{isGeneration ? '想写什么（可选）' : '正文'}<textarea autoFocus rows={3} maxLength={draftLimit} value={draft.text}
      placeholder={isGeneration ? '留空，让角色按当下语气写。' : undefined} disabled={busy} onChange={event => changeDraft({ ...draft, text: event.target.value })} /></label>
    <div className="ps-object-actions ps-object-form-actions">
      {!isGeneration && writer.kind !== 'vision' && <label className="ps-object-check"><input type="checkbox" checked={!draft.anonymous} disabled={busy}
        onChange={event => changeDraft({ ...draft, anonymous: !event.target.checked })} />署名</label>}
      <button className="ps-object-primary" type="submit" data-manual-relay-action={isGeneration ? title : undefined} disabled={busy || (!isGeneration && !draft.text.trim())}>
        {busy ? '正在处理…' : isGeneration ? '生成并保存' : writer.kind === 'post' || writer.kind === 'comment' ? '发布' : '留下'}
      </button>
    </div>
  </form>;
  else if (surface === 'interaction') body = <div className="ps-item-interaction">
    <section className="ps-item-interaction-state" aria-label="物件状态">
      <h3>当前状态</h3><p>{interactionState || '暂无记录的状态。'}</p>
    </section>
    <form className="ps-object-form" onSubmit={event => {
      event.preventDefault();
      if (!interactionDraft.trim()) return;
      void run(signal => performItemInteraction(address, interactionDraft, interactionOptions(signal)), result => {
        setInteractionDraft('');
        finishInteraction(result);
      });
    }}>
      <label className="ps-object-field">想对它做什么？<textarea rows={2} maxLength={ITEM_INTERACTION_ACTION_LIMIT} value={interactionDraft}
        disabled={busy} onChange={event => setInteractionDraft(event.target.value)} /></label>
      <p className="ps-object-muted">生成会用{role ? `${role.name}的对话来源` : '主 API'}发送这个物件的文字、当前状态及你输入的动作。</p>
      <div className="ps-object-actions ps-object-form-actions">
        {busy && <button type="button" onClick={() => job.current?.abort()}>取消</button>}
        <button type="button" data-manual-relay-action={visibleChoices ? '换组选项' : '生成几个互动'} disabled={busy}
          onClick={() => void run(signal => generateItemInteractionChoices(address, interactionOptions(signal)), setChoiceGroup)}>
          <Sparkle size={16} />{visibleChoices ? '换一组' : '生成几个互动'}
        </button>
        <button className="ps-object-primary" type="submit" data-manual-relay-action="生成物件互动结果" disabled={busy || !interactionDraft.trim()}>
          {busy ? '处理中…' : '生成结果'}
        </button>
      </div>
    </form>
    {choiceGroup && !visibleChoices && <p className="ps-object-muted" role="status">物件状态已有变化，可以重新生成互动。</p>}
    {visibleChoices && <section className="ps-item-interaction-choices" aria-label="可选互动">
      <p className="ps-object-muted">选中一项后揭晓并保存结果。</p>
      {visibleChoices.choices.map((choice, index) => <button type="button" key={choice.action} disabled={busy}
        onClick={() => void run(signal => adoptItemInteractionChoice(address, visibleChoices, index, signal), finishInteraction)}>
        <span>{choice.action}</span><ArrowRight size={15} />
      </button>)}
    </section>}
    {resultEvent?.interaction && <section className="ps-item-interaction-result" ref={interactionResult} aria-label="互动结果" aria-live="polite">
      <h3>{recentInteraction ? '这次的结果' : '最近一次互动'}</h3>
      <p className="ps-item-interaction-action">{resultEvent.interaction.action}</p><p>{resultEvent.interaction.result}</p>
    </section>}
    {!!previousInteractions.length && <details className="ps-item-interaction-history">
      <summary>更早的互动</summary>
      {previousInteractions.slice(-historyLimit).reverse().map(entry => <article key={entry.id} className="ps-object-entry">
        <div className="ps-object-entry-by">{new Date(entry.at).toLocaleString('zh-CN')}</div>
        <p className="ps-item-interaction-action">{entry.interaction.action}</p><p>{entry.interaction.result}</p>
      </article>)}
      {previousInteractions.length > historyLimit && <button type="button" onClick={() => setHistoryLimit(limit => limit + 10)}>查看更多</button>}
    </details>}
  </div>;
  else if (surface === 'move') body = <div className="ps-object-form">
    <label className="ps-object-field">放置点<select value={selectedTarget?.id ?? ''} disabled={busy || !selectedTarget} onChange={event => setDestination(event.target.value)}>
      {!selectedTarget && <option value="">房间里还没有可用的放置点</option>}
      {moveTargets.map(target => <option key={target.id} value={target.id}>{target.name}</option>)}
    </select></label>
    <div className="ps-object-actions ps-object-form-actions"><button type="button" className="ps-object-primary" disabled={!selectedTarget || busy}
      onClick={() => selectedTarget && void run(signal => moveItemBook(address, selectedTarget.id, item.parentId, signal), () => {
        setSurface('base'); onFocus(selectedTarget.id);
      })}>放到这里</button></div>
  </div>;
  else if (surface === 'feed') {
    const posts = feed.filter(event => event.kind === 'post').slice(-12).reverse();
    body = <>
      <div className="ps-object-actions ps-object-feed-actions"><button className="ps-object-primary" type="button" onClick={() => openWriter('post')}><NotePencil size={17} />写动态</button>
        <button type="button" disabled={!role} onClick={() => openWriter('generate-post')}><Sparkle size={16} />请角色发帖</button></div>
      {!role && <p className="ps-object-muted">在布置中指定角色后可以请 TA 发帖。</p>}
      {!posts.length && <p className="ps-object-muted">主页还空着。</p>}
      {posts.map(post => <div className="ps-object-thread" key={post.id}>
        {renderEntry(post, <div className="ps-object-actions ps-object-small-actions"><button type="button" onClick={() => openWriter('comment', post.id)}><ChatCircle size={15} />评论</button>
          {role && <button type="button" onClick={() => openWriter('generate-comment', post.id)}>请角色评论</button>}</div>)}
        {feed.filter(reply => reply.kind === 'reply' && reply.parentId === post.id).slice(-8).map(reply => renderEntry(reply))}
      </div>)}
    </>;
  } else if (surface === 'screen') body = template?.document ? <iframe className="ps-object-template" title={item.name} sandbox="" referrerPolicy="no-referrer" srcDoc={template.document} />
    : <p className="ps-object-muted">{template?.problem ?? '尚未布置页面。'}</p>;
  else if (itemHasPages(item)) body = <>
    {(pageContent || image) && <div className="ps-object-paper">{picture}{pageContent && <p style={font ? { fontFamily: `${font}, serif` } : undefined}>{pageContent}</p>}</div>}
    <div className="ps-object-actions ps-object-paper-actions">
      {itemPageCount(item) > 1 && <div className="ps-object-pages"><button type="button" aria-label="上一页" disabled={pageNumber === 0}
        onClick={() => onPage(pageNumber - 1)}><CaretLeft size={17} /></button><span>{pageNumber + 1} / {itemPageCount(item)}</span>
        <button type="button" aria-label="下一页" disabled={pageNumber + 1 === itemPageCount(item)} onClick={() => onPage(pageNumber + 1)}><CaretRight size={17} /></button></div>}
      <button className="ps-object-primary" type="button" onClick={() => openWriter('note')}><NotePencil size={16} />{item.kind === 'scroll' ? '写批注' : isBook ? '夹便签' : '写留言'}</button>
      {isBook && <button type="button" onClick={() => setSurface('move')}><ArrowsOutCardinal size={16} />移到别处</button>}
    </div>
    {notes.map(note => renderEntry(note, <div className="ps-object-actions ps-object-small-actions"><button type="button" onClick={() => openWriter('reply', note.id)}>
      <ArrowBendUpLeft size={15} />写回字</button></div>))}
  </>;
  else if (isMirror) body = <>
    <div className="ps-object-mirror">{picture}{(mirrorText?.text || item.pages?.[0]) && <p style={font ? { fontFamily: `${font}, serif` } : undefined}>{mirrorText?.text || item.pages?.[0]}</p>}</div>
    <div className="ps-object-actions"><button type="button" onClick={() => openWriter('vision')}><NotePencil size={16} />留一行字</button>
      {role && <button className="ps-object-primary" type="button" onClick={() => openWriter('generate-vision')}><Sparkle size={16} />请角色写一段</button>}</div>
  </>;
  else body = <>
    {picture}
    {item.description && <p className="ps-object-description" style={font ? { fontFamily: `${font}, serif` } : undefined}>{item.description}</p>}
    {!item.description && item.pages?.[0] && <p className="ps-object-description" style={font ? { fontFamily: `${font}, serif` } : undefined}>{item.pages[0]}</p>}
    {(isLamp || template || itemHasBox(item) || itemHasFeed(item)) && <div className="ps-object-actions">
      {isLamp && <button className="ps-object-primary" type="button" disabled={busy} onClick={() => void run(signal => switchItemLight(address, !lit, signal),
        () => setStatus(lit ? '灯已关。' : '灯已开。'))}><Lamp size={18} />{lit ? '关灯' : '开灯'}</button>}
      {template && <button type="button" onClick={() => setSurface('screen')}><Monitor size={17} />打开页面</button>}
      {itemHasFeed(item) && <button type="button" onClick={() => setSurface('feed')}><ChatCircle size={17} />主页</button>}
      {itemHasBox(item) && <button type="button" disabled={busy} onClick={() => void run(signal => resolveItemQuestionBox(address, signal), onBox)}>
        <NotePencil size={17} />提问箱</button>}
    </div>}
  </>;

  const symbol = item.kind === 'scroll' ? <Scroll /> : isBook ? <BookOpen /> : isLamp ? <Lamp /> :
    item.kind === 'phone' ? <DeviceMobile /> : item.kind === 'monitor' || item.kind === 'laptop' ? <Monitor /> : isMirror ? <Sparkle /> : undefined;
  return <section className="ps-object-tray" data-theme={space.theme} data-kind={item.kind} data-expanded={surface !== 'base' || !!writer || undefined}
    aria-labelledby={titleId} ref={root}>
    <header className="ps-object-header"><div>{symbol}<h2 id={titleId}>{title}</h2></div><div className="ps-object-header-actions">
      {allowed && !writer && surface === 'base' && <button className="ps-object-interaction-button" type="button" disabled={busy}
        onClick={() => { setError(''); setStatus(''); setSurface('interaction'); }}><Sparkle size={16} />互动</button>}
      <button className="ps-object-close" type="button" aria-label={writer || surface !== 'base' ? '返回上一层' : item.kind === 'scroll' ? '收起卷轴' : isBook ? '合上书' : '抬头'}
        onClick={back}><X size={20} /></button>
    </div></header>
    <div className="ps-object-content" tabIndex={0} ref={content}>
      {allowed && !writer && surface === 'base' && interactionState && <details className="ps-object-current-state">
        <summary>当前状态</summary><p>{interactionState}</p>
      </details>}
      {body}
      {allowed && !writer && surface === 'base' && !!nearby.length && <nav aria-label="同一处的物件" className="ps-object-nearby">
        {nearby.slice(0, 8).map(piece => <button key={piece.id} type="button" disabled={busy} onClick={() => onFocus(piece.id)}>{piece.name}<ArrowRight size={13} /></button>)}
      </nav>}
      {error && <p className="ps-object-error" role="alert">{error}</p>}
      {status && <p className="ps-object-muted" role="status">{status}</p>}
    </div>
  </section>;
}

export default function ItemPanel(props: Props) {
  return <ItemSurface key={JSON.stringify([props.space.id, props.room.id, props.item.id, props.item.kind, props.item.variant])} {...props} />;
}
