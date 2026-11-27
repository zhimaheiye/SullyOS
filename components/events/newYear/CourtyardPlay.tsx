import React, { useEffect, useRef, useState } from 'react';
import { cleanPoints, type CourtyardDumpling, type DumplingShape, type Filling, type Point, type Spark, type SparkShape } from '../../../utils/newYearCourtyard';

export const SPARK_LABELS: [Exclude<SparkShape, 'custom'>, string][] = [['heart', '爱心'], ['star', '星星'], ['flower', '花'], ['circle', '圆'], ['smile', '笑脸'], ['wave', '乱挥']];
const sparkPaths: Record<Exclude<SparkShape, 'custom'>, string> = {
  heart: 'M50 82 C5 54 16 17 38 25 Q50 30 50 39 Q50 30 62 25 C84 17 95 54 50 82',
  star: 'M50 8 L60 37 L92 37 L66 56 L76 87 L50 68 L24 87 L34 56 L8 37 L40 37 Z',
  flower: 'M50 50 C15 15 42 4 50 33 C58 4 85 15 50 50 C85 15 97 44 65 50 C97 57 85 85 50 50 C65 90 35 90 50 50 C15 85 3 57 35 50 C3 44 15 15 50 50',
  circle: 'M50 12 A38 38 0 1 1 49.9 12', smile: 'M50 12 A38 38 0 1 1 49.9 12 M35 38 L36 39 M64 38 L65 39 M32 57 Q50 75 68 57',
  wave: 'M5 50 C15 12 25 88 35 50 S55 12 65 50 S85 88 95 50',
};
const dumplingPaths: Record<DumplingShape, string> = {
  '规整': 'M75 91 Q150 9 225 91 Q150 140 75 91',
  '歪歪扭扭': 'M75 91 Q105 4 150 55 Q205 5 224 91 Q150 134 75 91',
  '肚子鼓': 'M75 91 Q150 9 225 91 Q150 159 75 91',
  '边没捏好': 'M75 91 Q115 34 145 58 L156 69 Q187 31 225 91 Q150 140 75 91',
};

export function DumplingFigure({ phase = 3, progress = 100, roller = 140, shape = '规整', filling = '正常' }: {
  phase?: number; progress?: number; roller?: number; shape?: DumplingShape; filling?: Filling;
}) {
  return <g>
    <ellipse className="cy-dough-disc" cx="150" cy="85" rx={35 + progress * .4} ry={35 - progress * .15} fill="#fbe9c8" stroke="#e0bd8e" strokeWidth="2"/>
    {phase === 2 && <g fill="#9b673c" transform={`translate(150 85) scale(${filling === '少量' ? .65 : filling === '过多' ? 1.35 : 1}) translate(-150 -85)`}><circle cx="140" cy="80" r="9"/><circle cx="156" cy="80" r="10"/><circle cx="148" cy="91" r="9"/><path d="M138 78 l6 6 M157 82 l-5 6" stroke="#768d53" strokeWidth="3"/></g>}
    {phase === 3 && <g className="cy-folded"><path d={dumplingPaths[shape]} fill="#ffedcd" stroke="#d8b68d" strokeWidth="3"/>
      <path className="cy-pleats" d="M100 81 l6 9 M122 68 l5 9 M145 63 l4 9 M169 68 l-3 9 M191 81 l-5 9" stroke="#c6a17b" strokeWidth="3" strokeLinecap="round"/></g>}
    {phase === 0 && <g transform={`translate(${roller} 0)`}><rect x="-7" y="22" width="14" height="122" rx="7" fill="#815132"/><rect x="-12" y="40" width="24" height="86" rx="8" fill="#b67a48"/></g>}
  </g>;
}

export function DumplingWorkbench({ onFinish }: { onFinish: (shape: DumplingShape, filling: Filling, id: string) => Promise<unknown> }) {
  const [phase, setPhase] = useState(0), [progress, setProgress] = useState(0), [roller, setRoller] = useState(150);
  const [shape, setShape] = useState<DumplingShape>('规整'), [filling, setFilling] = useState<Filling>('正常');
  const [saving, setSaving] = useState(false), [error, setError] = useState('');
  const gesture = useRef<{ id: number; x: number; distance: number } | null>(null), madeId = useRef(crypto.randomUUID()), lock = useRef(false);
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect(); return Math.max(45, Math.min(255, (e.clientX - rect.left) / rect.width * 300));
  };
  const finishGesture = () => {
    const total = gesture.current?.distance || 0; gesture.current = null;
    if (total >= 75) { setProgress(100); setPhase(1); }
  };
  const finish = async () => {
    if (lock.current) return; lock.current = true; setSaving(true); setError('');
    try { await onFinish(shape, filling, madeId.current); madeId.current = crypto.randomUUID(); setPhase(0); setProgress(0); }
    catch (e) { setError(e instanceof Error ? e.message : '还没保存，饺子留在案板上'); }
    finally { lock.current = false; setSaving(false); }
  };
  return <section className="cy-workbench" aria-label="自己包一个饺子"><h3>在案板边包一个</h3>
    <svg viewBox="0 0 300 160" className="cy-dough-board" aria-label="拖动擀面杖" onPointerDown={e => {
      if (phase || gesture.current) return; e.currentTarget.setPointerCapture(e.pointerId);
      const x = point(e); gesture.current = { id: e.pointerId, x, distance: progress }; setRoller(x);
    }} onPointerMove={e => {
      const old = gesture.current; if (!old || old.id !== e.pointerId || phase) return;
      const x = point(e); old.distance = Math.min(100, old.distance + Math.abs(x - old.x)); old.x = x;
      setRoller(x); setProgress(old.distance);
    }} onPointerUp={finishGesture} onPointerCancel={() => { gesture.current = null; }} onLostPointerCapture={() => { gesture.current = null; }}>
      <rect x="2" y="2" width="296" height="156" rx="16" fill="#c18c59"/><path d="M18 145 H282 M18 17 H282" stroke="#b6814e"/>
      {[25, 59, 83, 202, 242, 269].map((x, i) => <circle key={x} cx={x} cy={40 + (i % 3) * 34} r="2" fill="#f4dfb8" opacity=".7"/>)}
      <DumplingFigure phase={phase} progress={progress} roller={roller} shape={shape} filling={filling}/>
    </svg>
    {phase === 0 && <><p>左右推一推擀面杖，面皮会跟着变薄。</p><button onClick={() => { gesture.current = null; setProgress(100); setPhase(1); }}>点一下擀好</button></>}
    {phase === 1 && <div className="cy-actions">{(['少量', '正常', '过多'] as const).map(amount => <button key={amount} onClick={() => { setFilling(amount); setPhase(2); }}>放{amount}馅</button>)}</div>}
    {phase === 2 && <button onClick={() => setPhase(3)}>合拢饺子皮</button>}
    {phase === 3 && <><div className="cy-actions">{(Object.keys(dumplingPaths) as DumplingShape[]).map(v => <button key={v} aria-pressed={shape === v} disabled={saving} onClick={() => setShape(v)}>{v}</button>)}</div><button className="cy-primary" disabled={saving} onClick={() => void finish()}>{saving ? '放进盘子…' : '捏好，放进盘子'}</button></>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function DumplingPlayback({ record, name }: { record: CourtyardDumpling; name: string }) {
  const [phase, setPhase] = useState(0), [run, setRun] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setPhase(3); return; }
    setPhase(0); const timers = [1, 2, 3].map(p => setTimeout(() => setPhase(p), p * 330));
    return () => timers.forEach(clearTimeout);
  }, [record.id, run]);
  return <section className="cy-playback" aria-label={`${name}的包制过程`}><strong>{name} · {phase === 3 ? '包好了' : ['擀皮', '面皮准备好了', '放馅'][phase]}</strong>
    <svg viewBox="0 0 300 160"><DumplingFigure phase={phase} progress={phase ? 100 : 40} shape={record.shape} filling={record.filling}/></svg>
    <span>{record.shape} · {record.filling}馅</span><button onClick={() => setRun(v => v + 1)}>重看包法</button>
  </section>;
}

export function SparkView({ spark }: { spark: Spark }) {
  const points = cleanPoints(spark.points);
  const path = spark.shape === 'custom' ? points.map(([x, y], i) => `${i ? 'L' : 'M'}${x * 100} ${y * 100}`).join(' ') : sparkPaths[spark.shape];
  const safePath = path || sparkPaths.star;
  return <svg viewBox="0 0 100 100" role="img" aria-label="呲花轨迹" className={`cy-spark cy-spark-${spark.style || 'careful'}`}>
    <path className="cy-spark-trace" d={safePath} fill="none" stroke="#ffd879" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" pathLength="100"/>
    {[0, 1, 2, 3].map(i => <circle key={i} className="cy-spark-tip" r={i ? .7 : 1.5} fill={i ? '#f1ba58' : '#fff5d7'} opacity={1 - i * .18}>
      <animateMotion dur="2s" begin={`${i * .1}s`} path={safePath} fill="freeze"/>
      <animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.1;.7;1" dur="2.6s" fill="freeze"/>
    </circle>)}
  </svg>;
}

export function SparkCanvas({ onSave }: { onSave: (shape: SparkShape, points?: Point[], id?: string) => Promise<unknown> }) {
  const [drawing, setDrawing] = useState<Point[]>([]), [error, setError] = useState(''), [saving, setSaving] = useState(false);
  const points = useRef<Point[]>([]), pointer = useRef<number | null>(null), draftId = useRef(crypto.randomUUID());
  const point = (e: React.PointerEvent<SVGSVGElement>): Point => { const r = e.currentTarget.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
  const save = async (shape: SparkShape, path?: Point[]) => {
    if (saving) return; setSaving(true); setError('');
    try { await onSave(shape, path, draftId.current); points.current = []; setDrawing([]); draftId.current = crypto.randomUUID(); }
    catch (e) { setError(e instanceof Error ? e.message : '轨迹还未保存，请重试'); }
    finally { setSaving(false); }
  };
  return <section className="cy-spark-workbench"><h3>拿一根呲花</h3><div className="cy-actions">{SPARK_LABELS.map(([shape, label]) => <button key={shape} disabled={saving} onClick={() => void save(shape)}>{label}</button>)}</div>
    <svg viewBox="0 0 320 180" className="cy-spark-canvas" aria-label="自由画呲花" onPointerDown={e => {
      if (saving || pointer.current !== null) return; e.currentTarget.setPointerCapture(e.pointerId); pointer.current = e.pointerId;
      points.current = [point(e)]; setDrawing(points.current); draftId.current = crypto.randomUUID();
    }} onPointerMove={e => {
      if (pointer.current !== e.pointerId || points.current.length >= 200) return;
      points.current = [...points.current, point(e)]; setDrawing(points.current);
    }} onPointerUp={e => { if (pointer.current !== e.pointerId) return; pointer.current = null;
      if (points.current.length > 1) void save('custom', points.current); }} onPointerCancel={() => { pointer.current = null; points.current = []; setDrawing([]); }}
      onLostPointerCapture={() => { pointer.current = null; }}>
      <path d={drawing.map(([x, y], i) => `${i ? 'L' : 'M'}${x * 320} ${y * 180}`).join(' ')} fill="none" stroke="#ffe1a0" strokeWidth="2"/>
    </svg><p>也可以直接在这里画，松手留下这一笔。</p>
    {error && <p role="alert">{error} {points.current.length > 1 && <button onClick={() => void save('custom', points.current)}>重试保存轨迹</button>}</p>}
  </section>;
}
