import React, { useEffect, useRef, useState } from 'react';
import Modal from '../../components/os/Modal';
import { useOS } from '../../context/OSContext';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import { trackEvent } from '../../utils/analytics';
import { DB } from '../../utils/db';
import type { ExtractedWebpage } from '../../utils/webpageExtractor';
import { canUsePageReader, webAddress } from './address';

const MAX_PASSAGE = 1500; // Same length as the webpage_card projection in messageFormat.
const field = 'mt-1 block w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal text-slate-800';

export default function WebShareSheet({ initialUrl, initialTitle, onClose }: {
  initialUrl: string; initialTitle: string; onClose: () => void;
}) {
  const { characters, addToast } = useOS();
  const contacts = characters;
  const [address, setAddress] = useState(initialUrl);
  const [title, setTitle] = useState(initialTitle);
  const [passage, setPassage] = useState('');
  const [recipient, setRecipient] = useState('');
  const [notice, setNotice] = useState('');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const pending = useRef<AbortController | null>(null);
  const url = webAddress(address);
  const readable = url && canUsePageReader(url);
  const char = contacts.find(item => item.id === recipient);

  useEffect(() => () => {
    pending.current?.abort();
    pending.current = null;
  }, []);
  function close() { if (!savingRef.current) onClose(); }
  useLocalBackHandler(() => { close(); return true; }, 60);

  function stopReading() {
    pending.current?.abort();
    pending.current = null;
    setReading(false);
  }

  function changeAddress(value: string) {
    stopReading();
    setAddress(value);
    setTitle('');
    setPassage('');
    setNotice('');
  }

  async function readPage() {
    if (!url || !readable || pending.current) return;
    const request = new AbortController();
    pending.current = request;
    setReading(true);
    setNotice('');
    const timeout = window.setTimeout(() => request.abort(), 65000);
    try {
      const { extractWebpageContent } = await import('../../utils/webpageExtractor');
      const page = await extractWebpageContent(url.href, { directFirst: true, signal: request.signal });
      request.signal.throwIfAborted();
      const text = page.content.trim() || page.excerpt.trim();
      if (!text) throw new Error('没有读到正文');
      setTitle(page.title.slice(0, 200));
      setPassage(text.slice(0, MAX_PASSAGE));
      setNotice('已读到网页文字，可直接编辑下面的摘录。');
      trackEvent('浏览器提取正文');
    } catch {
      if (pending.current !== request) return;
      setNotice(request.signal.aborted ? '读取超时，可以重试或粘贴摘录。' : '未能读取正文，可以粘贴摘录或只发链接。');
      trackEvent('浏览器提取失败');
    } finally {
      clearTimeout(timeout);
      if (pending.current === request) {
        pending.current = null;
        setReading(false);
      }
    }
  }

  async function send() {
    if (savingRef.current || reading || !url || !char) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (!await DB.getCharacter(char.id)) throw new Error('接收角色已不存在');
      const body = passage.trim();
      const page: Pick<ExtractedWebpage, 'title' | 'url' | 'siteName' | 'content' | 'excerpt'> = {
        title: title.trim() || url.hostname, url: url.href, siteName: url.hostname, content: body,
        excerpt: body.slice(0, 140),
      };
      await DB.saveMessage({ charId: char.id, role: 'user', type: 'webpage_card', content: page.title,
        metadata: { source: 'web_browser', webpage: page } });
      trackEvent('浏览器分享网页');
      addToast(`已分享到与${char.name}的聊天`, 'success');
      onClose();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '发送失败，可重试');
      trackEvent('浏览器分享失败');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return <Modal isOpen title="分享网页给角色" onClose={close} footer={<>
    <button className="rounded-xl bg-slate-100 px-4 py-2.5 text-sm" onClick={close} disabled={saving}>取消</button>
    <button className="flex-1 rounded-xl bg-sky-700 px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
      disabled={!url || !char || reading || saving} onClick={() => void send()}>
      {saving ? '发送中…' : passage.trim() ? '发送网页和摘录' : '只发送链接'}
    </button>
  </>}>
    <div className="space-y-3 text-sm">
      <label className="block font-medium">分享网址
        <input className={field} value={address} inputMode="url" autoCapitalize="none" spellCheck={false}
          disabled={saving} placeholder="粘贴要分享的页面链接" onChange={e => changeAddress(e.target.value)} />
      </label>
      <p className="text-xs leading-relaxed text-slate-500">{initialUrl ? '如果在站内又打开了别的页面，可换成那一页的链接。' : '已在站内跳转。请粘贴目标页的网址，可长按网页里的链接复制。'}</p>
      <div className="flex items-center gap-3">
        <button className="shrink-0 rounded-xl bg-sky-50 px-3 py-2 font-semibold text-sky-800 disabled:opacity-40"
          disabled={!readable || saving} onClick={reading ? stopReading : () => void readPage()}>{reading ? '取消提取' : '提取正文'}</button>
        <span className="text-xs leading-relaxed text-slate-500">{url && !readable ? '这个地址请手动粘贴摘录。' : '优先直读原站，必要时会将此网址发给网页解析服务。'}</span>
      </div>
      <label className="block font-medium">网页标题
        <input className={field} value={title} maxLength={200} placeholder={url?.hostname || '网页标题'}
          disabled={saving || reading} onChange={e => setTitle(e.target.value)} />
      </label>
      <label className="block font-medium">角色会看到的摘录 <span className="font-normal text-slate-500">（{passage.length}/{MAX_PASSAGE}）</span>
        <textarea className={field} rows={5} value={passage} maxLength={MAX_PASSAGE} disabled={saving || reading}
          placeholder="提取网页文字，或粘贴你想一起聊的段落" onChange={e => setPassage(e.target.value)} />
      </label>
      <label className="block font-medium">发给
        <select className={field} disabled={saving || !contacts.length} value={char?.id || ''} onChange={e => setRecipient(e.target.value)}>
          <option value="">{contacts.length ? '选择角色' : '暂无可分享的角色'}</option>
          {contacts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <p role="status" className="text-xs text-slate-600">{reading ? '正在读取公开网页…' : notice}</p>
    </div>
  </Modal>;
}
