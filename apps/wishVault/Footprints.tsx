import { useState } from 'react';
import { CaretLeft, CaretRight, PencilSimple, Play } from '@phosphor-icons/react';
import { countOutcomes, dayNumber, outcomes, shiftWishDate, wishDate, type Goal, type LapseLesson, type Log, type SavedLine, type Wish } from '../../utils/wishVaultTypes';
import { FireflyJar } from './Visuals';

export const clockLabel = (time: number, timeZone: string) => new Intl.DateTimeFormat('zh-CN', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(time);
const fullDate = (time: number, timeZone: string) => `${wishDate(time, timeZone)} ${clockLabel(time, timeZone)}`;

export function Footprints({ logs, goals, current, wishes, lessons, lines, now, today, resume, note, editLesson, editLine, play, busy }: {
  logs: Log[]; goals: Goal[]; current?: Goal; wishes: Wish[]; lessons: LapseLesson[]; lines: SavedLine[]; now: number; today: string;
  resume: (log: Log) => void; note: (log: Log) => void; editLesson: (lesson: LapseLesson) => void;
  editLine: (line: SavedLine) => void; play: (line: SavedLine) => void; busy: boolean;
}) {
  const [view, setView] = useState<'calendar' | 'lessons' | 'lines'>('calendar');
  const [scope, setScope] = useState(current?.id || '');
  const goal = goals.find(item => item.id === scope);
  const day = goal ? wishDate(now, goal.timeZone) : today;
  const [selected, setSelected] = useState(() => goal ? day < goal.start ? goal.start : day > goal.end ? goal.end : day : day);
  const [month, setMonth] = useState(selected.slice(0, 7));
  const first = `${month}-01`;
  const nextMonth = (offset: number) => {
    const value = new Date(`${first}T00:00:00Z`);
    value.setUTCMonth(value.getUTCMonth() + offset);
    return value.toISOString().slice(0, 7);
  };
  const last = shiftWishDate(`${nextMonth(1)}-01`, -1);
  const mondayOffset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const scoped = scope ? logs.filter(log => log.goalId === scope) : logs;
  const byDay = new Map<string, Log[]>();
  for (const log of scoped) byDay.set(log.date, [...byDay.get(log.date) || [], log]);
  const entries = byDay.get(selected) || [];
  const chooseScope = (id: string) => {
    setScope(id);
    const next = goals.find(item => item.id === id);
    const date = next ? wishDate(now, next.timeZone) : today;
    const nextDay = next ? date < next.start ? next.start : date > next.end ? next.end : date : date;
    setSelected(nextDay);
    setMonth(nextDay.slice(0, 7));
  };
  const moveMonth = (offset: number) => {
    const next = nextMonth(offset);
    setMonth(next);
    setSelected(goal?.start.startsWith(next) ? goal.start : `${next}-01`);
  };
  return <>
    <div className="wv-switch" aria-label="足迹视图">
      <button aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>日历</button>
      <button aria-pressed={view === 'lessons'} onClick={() => setView('lessons')}>我的经验</button>
      <button aria-pressed={view === 'lines'} onClick={() => setView('lines')}>珍藏语音句</button>
    </div>
    {view === 'calendar' && <>
      <section className="wv-card wv-calendar">
        <label className="wv-field">查看范围<select value={scope} onChange={event => chooseScope(event.target.value)}>
          <option value="">全部日常与冲刺</option>{goals.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        {goal && <p className="wv-muted">{goal.start} 至 {goal.end} · {goal.timeZone}</p>}
        <div className="wv-calendar-head">
          <button className="wv-icon" aria-label="上个月" disabled={!!goal && month <= goal.start.slice(0, 7)} onClick={() => moveMonth(-1)}><CaretLeft/></button>
          <strong>{month.slice(0, 4)} 年 {Number(month.slice(5))} 月</strong>
          <button className="wv-icon" aria-label="下个月" disabled={!!goal && month >= goal.end.slice(0, 7)} onClick={() => moveMonth(1)}><CaretRight/></button>
        </div>
        <div className="wv-calendar-grid">
          {'一二三四五六日'.split('').map(name => <span className="wv-weekday" key={name}>{name}</span>)}
          {Array.from({ length: mondayOffset }, (_, index) => <span key={`pad-${index}`} />)}
          {Array.from({ length: dayNumber(last) - dayNumber(first) + 1 }, (_, index) => {
            const date = shiftWishDate(first, index);
            const items = byDay.get(date) || [];
            const outside = goal && (date < goal.start || date > goal.end);
            return <button key={date} aria-pressed={date === selected} aria-current={date === day ? 'date' : undefined} disabled={!!outside}
              aria-label={`${date}${items.length ? `，${items.length} 条记录` : ''}`} onClick={() => setSelected(date)}>
              <span>{index + 1}</span>{items.length > 0 && <FireflyJar size="sm" counts={countOutcomes(items)}/>}
            </button>;
          })}
        </div>
      </section>
      <section className="wv-section"><h2>{selected} 的足迹</h2>
        {!entries.length && <p className="wv-muted">这天还没有记录。</p>}
        {entries.map(log => {
          const wish = wishes.find(item => item.id === log.wishId);
          return <article className="wv-card wv-entry" key={log.id}>
            <div className="wv-row"><small>{clockLabel(log.createdAt, log.timeZone)}{log.charName && ` · ${log.charName}`}</small><strong>{log.outcome ? outcomes[log.outcome] : '待决定'}</strong></div>
            <h3>{log.thought}</h3>
            {!!log.turns.length && <details><summary>查看协商原文（{log.turns.length} 条）</summary>
              {log.turns.map(turn => <p className="wv-quote" key={turn.id}><b>{turn.role === 'user' ? '我' : log.charName || '角色'}</b>{turn.text}</p>)}
            </details>}
            {wish && <p>已入柜 · {wish.title}</p>}
            {log.rest && <p>休息 · {log.rest}</p>}
            {log.activity && <p>实际去做 · {log.activity}</p>}
            {log.minutes !== undefined && <p>约 {log.minutes} 分钟</p>}
            {log.reflection && <p>复盘 · {log.reflection}</p>}
            {log.decidedAt && wishDate(log.decidedAt, log.timeZone) !== log.date && <small className="wv-muted">决定于 {fullDate(log.decidedAt, log.timeZone)}</small>}
            {log.notedAt && <small className="wv-muted">补记于 {fullDate(log.notedAt, log.timeZone)}</small>}
            {!log.outcome && <button className="wv-link" onClick={() => resume(log)}>继续协商</button>}
            {(log.outcome === 'rested' || log.outcome === 'lapsed') && <button className="wv-link" onClick={() => note(log)}>补记</button>}
          </article>;
        })}
      </section>
    </>}
    {view === 'lessons' && <section className="wv-section">
      {!lessons.length && <p className="wv-muted">在「还是去玩了」的记录里，可以把复盘存成经验。</p>}
      {lessons.map(lesson => <article className="wv-card wv-entry" key={lesson.id}>
        <div className="wv-row"><small>{lesson.trigger}</small><button className="wv-icon" aria-label="编辑经验" onClick={() => editLesson(lesson)}><PencilSimple/></button></div>
        <p className="wv-quote">{lesson.text}</p><small className="wv-muted">{lesson.enabled ? '已启用' : '已停用'}</small>
      </article>)}
    </section>}
    {view === 'lines' && <section className="wv-section">
      {!lines.length && <p className="wv-muted">协商里想留住的声音，可以收藏到这里。</p>}
      {lines.map(line => <article className="wv-card wv-entry" key={line.id}>
        <div className="wv-row"><h3>{line.title || line.charName || '珍藏语音句'}</h3><button className="wv-icon" aria-label="编辑珍藏语音句" onClick={() => editLine(line)}><PencilSimple/></button></div>
        <p className="wv-quote">{line.text}</p>
        <div className="wv-row"><button className="wv-button" disabled={busy || !line.enabled} onClick={() => play(line)}><Play weight="fill"/>重播原声</button>
          {!line.enabled && <small className="wv-muted">已停用</small>}</div>
      </article>)}
    </section>}
  </>;
}
