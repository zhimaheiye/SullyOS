import React, { useState } from 'react';
import { STAGES, courtyardDumplings, type Area, type CourtyardSession } from '../../../utils/newYearCourtyard';
import { CourtyardScene } from './CourtyardScene';
import { DumplingFigure, DumplingPlayback, SparkView } from './CourtyardPlay';
import './courtyard.css';

export function EveLegacyReplay({ session, name, onClose }: {
  session: CourtyardSession;
  name: (id?: string) => string;
  onClose: () => void;
}) {
  const [area, setArea] = useState<Area>(session.area);
  const [playing, setPlaying] = useState('');
  const [spark, setSpark] = useState(0);
  const [run, setRun] = useState(0);
  const records = courtyardDumplings(session);
  const selected = records.find(record => record.id === playing);
  return <div className="courtyard-root h-full min-h-0 flex flex-col overflow-hidden">
    <header className="cy-header"><button onClick={onClose} aria-label="回到活动记录">‹</button><strong>旧时除夕 · 包饺子</strong><span>重温</span></header>
    <main className="cy-main flex-1 min-h-0 overflow-y-auto">
      <section className="cy-present"><p>{session.participants.map(name).join('、')} · {STAGES[session.stage]}</p></section>
      <CourtyardScene session={{ ...session, area }} onGo={setArea}/>
      <section className="cy-crew-content" aria-label="那晚的人们">
        {session.participants.filter(id => session.people[id]?.area === area).map(id => <div key={id} className="cy-person"><div className="cy-person-content"><strong>{name(id)}</strong><p>{session.people[id]?.activity || '刚到大院'}</p></div></div>)}
      </section>
      <section className="cy-place-actions"><h3>门上的春联</h3>
        {session.coupletPair ? <div className="cy-couplet-reading"><p>上联　{session.coupletPair.upper}</p><p>下联　{session.coupletPair.lower}</p><p>横批　{session.coupletPair.heading}</p></div> : session.couplet && <p>{session.couplet}</p>}
        {session.draftCouplet && <div className="cy-couplet-preview"><h3>{name(session.draftCouplet.authorId)}写下的春联</h3><p>{session.draftCouplet.pair.upper}</p><p>{session.draftCouplet.pair.lower}</p><p>{session.draftCouplet.pair.heading}</p></div>}
        {!session.coupletPair && !session.couplet && !session.draftCouplet && <p>这场还没有写春联。</p>}
      </section>
      {session.food.length > 0 && <section className="cy-place-actions"><h3>饭桌上</h3><p>{session.food.join('、')}</p></section>}
      {records.length > 0 && <section className="cy-tray" aria-label="这一场包好的饺子"><h3>那一盘饺子 · {records.length} 个</h3>
        <div className="cy-dumpling-list">{records.map(record => <div key={record.id} className="cy-dumpling-item"><svg viewBox="0 0 300 160" aria-hidden="true"><DumplingFigure shape={record.shape} filling={record.filling}/></svg><strong>{name(record.authorId)}</strong><small>{record.shape} · {record.filling}馅{record.served ? ' · 已上桌' : ''}</small><button onClick={() => setPlaying(record.id)}>重看包法</button></div>)}</div>
        {selected && <DumplingPlayback key={selected.id} record={selected} name={name(selected.authorId)}/>}
      </section>}
      {session.sparks.length > 0 && <section className="cy-spark-gallery"><h3>夜空中留下的光迹</h3>
        <div key={`${spark}:${run}`}><SparkView spark={session.sparks[spark]}/></div>
        <div className="cy-actions"><button onClick={() => setRun(n => n + 1)}>重播光迹</button><select aria-label="选择曾经画过的呲花" value={spark} onChange={e => setSpark(Number(e.target.value))}>{session.sparks.map((item, i) => <option key={i} value={i}>{item.author === '你' ? '你' : name(item.author)} · 第{i + 1}笔</option>)}</select></div>
      </section>}
      <details className="cy-all-events" open><summary>完整的那晚 · {session.events.length} 条</summary>{session.events.map((event, i) => <div className="cy-log-line" key={event.id || i}><small>{event.area}{event.privateTo && ` · 与${name(event.privateTo)}私聊`}</small><p>{event.actorId && `${name(event.actorId)}：`}{event.text}</p></div>)}</details>
    </main>
  </div>;
}
