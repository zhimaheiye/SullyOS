import { useCallback, useEffect, useRef, useState } from 'react';
import { listCourtyardSessions, writeCourtyardSession, type CourtyardSession } from '../../../utils/newYearCourtyard';

export function useCourtyardSession() {
  const [session, setSession] = useState<CourtyardSession | null>(null);
  const [sessions, setSessions] = useState<CourtyardSession[]>([]);
  const [readOnly, setReadOnly] = useState(false);
  const [error, setError] = useState('');
  const current = useRef<CourtyardSession | null>(null), epoch = useRef(0), frozen = useRef(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve()), mounted = useRef(true);
  const refresh = useCallback(async () => {
    try { const rows = await listCourtyardSessions(); if (mounted.current) setSessions(rows); }
    catch { if (mounted.current) setError('活动记录读取失败，请重试'); }
  }, []);
  useEffect(() => { mounted.current = true; void refresh(); return () => { mounted.current = false; epoch.current++; }; }, [refresh]);
  const open = (value: CourtyardSession, replay = false) => {
    epoch.current++; current.current = value; frozen.current = replay; setReadOnly(replay); setSession(value); setError('');
  };
  const leave = () => {
    epoch.current++; current.current = null; setSession(null); setError('');
    void queue.current.then(refresh, refresh);
  };
  const commit = useCallback((change: (old: CourtyardSession) => CourtyardSession,
    guard?: (old: CourtyardSession) => boolean): Promise<CourtyardSession> => {
    const ticket = epoch.current, id = current.current?.id;
    const job = queue.current.catch(() => {}).then(async () => {
      const old = current.current;
      if (!mounted.current || epoch.current !== ticket || !old || old.id !== id || frozen.current)
        throw new Error('活动已经切换，本次修改未应用');
      if (guard && !guard(old)) throw new Error('现场已改变，本次旧结果未应用');
      const changed = change(old);
      if (changed === old) return old;
      const next = { ...changed, revision: (old.revision || 0) + 1, updatedAt: Date.now() };
      // Publish only after the transaction commits. Rejected writes leave both the field and its draft intact.
      await writeCourtyardSession(next);
      if (mounted.current && epoch.current === ticket) { current.current = next; setSession(next); }
      return next;
    });
    queue.current = job.then(() => {}, () => {});
    return job;
  }, []);
  const viewArea = (area: CourtyardSession['area']) => {
    if (frozen.current && current.current) { const next = { ...current.current, area }; current.current = next; setSession(next); }
  };
  return { session, sessions, readOnly, error, setError, open, leave, refresh, commit, viewArea, current };
}
