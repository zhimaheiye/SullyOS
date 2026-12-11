import React, { useRef, useState } from 'react';
import { ArrowClockwise, ArrowLeft, ArrowRight, ArrowSquareOut, GlobeSimple, House, PaperPlaneTilt } from '@phosphor-icons/react';
import { useOS } from '../context/OSContext';
import { useLocalBackHandler } from '../hooks/useLocalBackHandler';
import { trackEvent } from '../utils/analytics';
import { webAddress } from './webBrowser/address';
import recommendations from './webBrowser/recommendations.json';
import WebShareSheet from './webBrowser/WebShareSheet';

export default function WebBrowserApp() {
  const { closeApp, addToast } = useOS();
  const [history, setHistory] = useState<string[]>(['']);
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [revision, setRevision] = useState(0);
  const [share, setShare] = useState(false);
  const loads = useRef(0);
  const [navigatedInside, setNavigatedInside] = useState(false);
  const current = history[index];
  const currentUrl = current ? new URL(current) : null;
  const entry = currentUrl && recommendations.find(item => {
    const target = webAddress(item.url);
    return target?.origin === currentUrl.origin && target.pathname === currentUrl.pathname &&
      (!target.search || target.search === currentUrl.search) && (!target.hash || target.hash === currentUrl.hash);
  });
  const externalTool = entry?.openMode === 'external';

  function resetFrame(value: string) {
    setInput(value);
    setRevision(i => i + 1);
    loads.current = 0;
    setNavigatedInside(false);
  }

  function visit(value: string) {
    const target = webAddress(value);
    if (!target) { addToast('请输入有效的 HTTP 或 HTTPS 网址', 'error'); return; }
    if (current !== target.href) {
      setHistory([...history.slice(0, index + 1), target.href]);
      setIndex(index + 1);
    }
    resetFrame(target.href);
  }

  function go(to: number) {
    setIndex(to);
    resetFrame(history[to]);
  }

  useLocalBackHandler(() => { go(index - 1); return true; }, 15, index > 0 && !share);

  const addressBar = <form className="flex w-full items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 pl-3 text-slate-600 shadow-sm"
    onSubmit={event => { event.preventDefault(); visit(input); }}>
    <GlobeSimple size={20} className="shrink-0 text-sky-700" />
    <input aria-label="网页地址" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go"
      placeholder="输入或粘贴网址" value={input} onChange={e => setInput(e.target.value)}
      className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none" />
    <button aria-label="访问网址" className="rounded-xl bg-sky-700 p-2 text-white disabled:opacity-40" disabled={!input.trim()}><ArrowRight size={19} /></button>
  </form>;

  return <div className="flex h-full min-h-0 flex-col bg-slate-50 text-slate-800" style={{ paddingTop: 'var(--chrome-top)' }}>
    <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 py-2">
      <button type="button" aria-label="返回桌面" onClick={closeApp} className="px-2 py-1">返回</button>
      {current ? addressBar : <h1 className="font-semibold">浏览器</h1>}
    </header>
    {current ? <>
      {!externalTool && <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2 text-xs">
        <span className="min-w-0 truncate text-slate-500">{entry?.title || new URL(current).hostname}</span>
        <a href={current} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1 text-sky-800">
          打开原站 <ArrowSquareOut size={16} />
        </a>
      </div>}
      {externalTool ? <div className="grid min-h-0 flex-1 place-content-center gap-3 overflow-auto px-7 text-center">
        <h2 className="font-semibold">{entry?.title || new URL(current).host}</h2>
        <p className="text-sm text-slate-600">在独立页面使用，可沿用同一浏览器里保存的数据。</p>
        <a href={current} target="_blank" rel="noopener noreferrer" className="mx-auto rounded-xl bg-sky-700 px-5 py-2.5 text-sm text-white">打开工具</a>
      </div> : <iframe key={revision} title={entry?.title || '外部网页'} src={current} referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-forms allow-popups" className="min-h-0 w-full flex-1 border-0 bg-white"
        onLoad={() => { loads.current += 1; if (loads.current > 1) setNavigatedInside(true); }} />}
      <nav aria-label="网页导航" className="flex shrink-0 items-center justify-around gap-1 border-t border-slate-200 bg-white px-2 pt-1"
        style={{ paddingBottom: 'calc(var(--safe-bottom, 0px) + .25rem)' }}>
        <button aria-label="后退" disabled={index === 0} onClick={() => go(index - 1)} className="p-2.5 disabled:opacity-30"><ArrowLeft size={21} /></button>
        <button aria-label="前进" disabled={index === history.length - 1} onClick={() => go(index + 1)} className="p-2.5 disabled:opacity-30"><ArrowRight size={21} /></button>
        {!externalTool && <button aria-label="刷新地址栏网页" onClick={() => resetFrame(current)} className="p-2.5"><ArrowClockwise size={21} /></button>}
        <button aria-label="浏览器首页" onClick={() => go(0)} className="p-2.5"><House size={21} /></button>
        <button onClick={() => setShare(true)} className="flex items-center gap-1.5 rounded-xl bg-sky-100 px-3 py-2 text-sm font-semibold text-sky-900">
          <PaperPlaneTilt size={18} /> 分享给角色
        </button>
      </nav>
    </> : <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-8">
      <div className="mx-auto w-full max-w-lg">
        <div className="pb-8 pt-12">{addressBar}</div>
        {recommendations.length > 0 && <section>
          <h2 className="mb-3 text-base font-semibold">开发者推荐</h2>
          <div className="space-y-3">{recommendations.map(item => {
            const target = webAddress(item.url);
            if (!target) return null;
            const external = item.openMode === 'external';
            return <a key={target.href} href={target.href} target={external ? '_blank' : undefined} rel="noopener noreferrer"
              onClick={event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                if (!external) event.preventDefault();
                visit(target.href);
                trackEvent('点开浏览器推荐');
              }} className="block w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm">
            <span className="flex items-center justify-between gap-3 font-semibold">{item.title}
              {external ? <ArrowSquareOut size={18} className="shrink-0 text-sky-700" /> : <ArrowRight size={18} className="shrink-0 text-sky-700" />}
            </span>
            <span className="mt-2 block text-sm leading-relaxed text-slate-600">{item.description}</span>
            <span className="mt-3 block break-all text-xs text-sky-800">{target.host}{external && ' · 独立页面打开'}</span>
          </a>;
          })}</div>
        </section>}
        {history.length > 1 && <button className="mt-5 flex items-center gap-2 p-2 text-sm text-sky-800" onClick={() => go(1)}>前进 <ArrowRight size={16} /></button>}
      </div>
    </main>}
    {share && <WebShareSheet initialUrl={navigatedInside ? '' : current} initialTitle={navigatedInside ? '' : entry?.title || ''}
      onClose={() => setShare(false)} />}
  </div>;
}
