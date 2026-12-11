import { useEffect, useRef, useState } from 'react';
import { BookmarkSimple, ChatCircle, Coffee, DeviceMobile, Play, Student } from '@phosphor-icons/react';
import { negotiateWish, wishVoiceAvailable } from '../../utils/wishVaultGeneration';
import { decideWishLog, saveWishRecords } from '../../utils/wishVaultStore';
import { localWishZone, outcomes, wishDate, type Category, type Goal, type LapseLesson, type Log, type Outcome, type SavedLine, type Turn } from '../../utils/wishVaultTypes';
import type { APIConfig, CharacterProfile, UserProfile } from '../../types';
import { OutcomeEditor } from './Editors';
import { VaultDialog, VaultSelect } from './Fields';

export type VaultOperation = <T>(task: (signal: AbortSignal) => Promise<T>) => Promise<T | undefined>;
const outcomeIcons = { resisted: Student, rested: Coffee, lapsed: DeviceMobile };
const persistLog = async (log: Log) => (await saveWishRecords([log]))[0] as Log;

export function Negotiation({ initial, char, user, api, goals, categories, lessons, lines, busy, run, close, onSettled, onVoice }: {
  initial: Log; char?: CharacterProfile; user: UserProfile; api: APIConfig; goals: Goal[]; categories: Category[];
  lessons: LapseLesson[]; lines: SavedLine[]; busy: boolean; run: VaultOperation; close: () => void;
  onSettled: () => void; onVoice: (log: Log, turn: Turn, save: boolean) => void;
}) {
  const [log, setLog] = useState(initial);
  const [followup, setFollowup] = useState('');
  const [outcome, setOutcome] = useState<Outcome>();
  const conversationEnd = useRef<HTMLDivElement>(null);
  useEffect(() => { if (log.turns.length) conversationEnd.current?.scrollIntoView({ block: 'nearest' }); }, [log.turns.length]);
  const goal = goals.find(item => item.id === log.goalId);
  const freeze = (next: Log) => {
    if (next.version) return next;
    const timeZone = goal?.timeZone || localWishZone();
    const createdAt = Date.now();
    return { ...next, thought: next.thought.trim(), timeZone, createdAt, date: wishDate(createdAt, timeZone) };
  };
  const record = async (next: Log) => {
    const saved = await persistLog(freeze(next));
    setLog(saved);

    return saved;
  };
  const requestClose = async () => {
    if (busy || log.version || !log.thought.trim()) { close(); return; }
    if (await run(() => record(log))) close();
  };
  const ask = async (withFollowup: boolean) => {
    if (!char || !log.thought.trim()) return;
    const text = followup.trim();
    const turns: Turn[] = withFollowup && text ? [...log.turns, { id: crypto.randomUUID(), role: 'user', text }] : log.turns;
    await run(async signal => {
      const pending = log.pendingReply && turns === log.turns ? log : await record({ ...log, turns, pendingReply: true });
      if (withFollowup) setFollowup('');
      const { reply, suggestion } = await negotiateWish(api, signal, char, user, pending, goal, categories, lessons);
      signal.throwIfAborted();
      await record({ ...pending, pendingReply: false, suggestion: { ...pending.suggestion, ...suggestion },
        turns: [...pending.turns, { id: crypto.randomUUID(), role: 'assistant', text: reply }] });

    });
  };
  return <VaultDialog title={outcome ? outcomes[outcome] : '协商一下'} close={() => void requestClose()} full>
    {outcome ? <OutcomeEditor log={log} outcome={outcome} categories={categories} goal={goal} busy={busy} back={() => setOutcome(undefined)}
      save={details => void run(async () => {
        const saved = log.version ? log : await record(log);
        await decideWishLog(saved, outcome, details);

        onSettled();
      })}/> : <div className="wv-form">
      <div className="wv-card wv-form">
        {log.version ? <div><strong>此刻想做的事</strong><p className="wv-quote">{log.thought}</p></div>
          : <label className="wv-field">此刻想做的事<textarea rows={3} maxLength={500} value={log.thought}
            onChange={event => setLog(current => ({ ...current, thought: event.target.value }))} placeholder="例如，想点开一部剧看两集"/></label>}
        {log.version ? goal && <p className="wv-muted">关联冲刺 · {goal.title}</p> : <VaultSelect label="关联冲刺" value={log.goalId || ''}
          options={Object.fromEntries(goals.map(item => [item.id, item.title]))} any="日常" change={goalId => setLog(current => ({ ...current, goalId: goalId || undefined }))}/>}
      </div>
      {log.turns.map(turn => {
        const saved = lines.find(line => line.turnId === turn.id);
        return <article className={`wv-turn wv-turn-${turn.role}`} key={turn.id}>
          <strong>{turn.role === 'user' ? '我' : log.charName || '角色'}</strong><p className="wv-quote">{turn.text}</p>
          {turn.role === 'assistant' && (saved || char && wishVoiceAvailable(char, api)) && <div className="wv-actions">
            <button className="wv-link" disabled={busy} onClick={() => onVoice(log, turn, false)}><Play/>朗读</button>
            <button className="wv-link" disabled={busy} onClick={() => onVoice(log, turn, true)}><BookmarkSimple/>{saved ? '补存原声' : '收藏原声'}</button>
          </div>}
        </article>;
      })}
      <div ref={conversationEnd}/>
      {!char && <p className="wv-muted">当前可直接记录自己的决定。</p>}
      {char && <div className="wv-form">
        {!!log.turns.length && !log.pendingReply && <label className="wv-field">再说一句<textarea rows={2} maxLength={500} value={followup} onChange={event => setFollowup(event.target.value)}/></label>}
        <button className="wv-button" data-manual-relay-action disabled={busy || !log.thought.trim() || !!log.turns.length && !log.pendingReply && !followup.trim()}
          onClick={() => void ask(!!log.turns.length && !log.pendingReply)}><ChatCircle/>{log.pendingReply ? '重试角色回应' : log.turns.length ? '继续聊' : `请 ${char.name} 说说`}</button>
      </div>}
      <section className="wv-outcomes" aria-label="由我决定">
        {(Object.keys(outcomes) as Outcome[]).map(value => {
          const Icon = outcomeIcons[value];
          return <button key={value} disabled={busy || !log.thought.trim()} onClick={() => setOutcome(value)}><Icon weight="duotone"/>
            <span>{outcomes[value]}{value === 'rested' && <small>普通结局</small>}</span></button>;
        })}
      </section>
    </div>}
  </VaultDialog>;
}
