import React, { useEffect, useRef, useState } from 'react';
import { BookOpen } from '@phosphor-icons/react';
import SpaceDecisionSettings from '../../components/settings/SpaceDecisionSettings';
import { trackEvent } from '../../utils/analytics';
import { readSpaceDecisionRoute, requestSpaceDecisions } from '../../utils/spaceDecisions';
import { DECISION_FORMATS } from '../../utils/decisionApi';
import { StationDrawer } from './StationParts';

export default function StationAnswerBook({ visible }: { visible: boolean }) {
  const [question, setQuestion] = useState('');
  const [optionsText, setOptionsText] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);

  if (!visible) return null;
  const options = [...new Set(optionsText.split(/\r?\n/).map(line => line.trim()).filter(Boolean))];
  const valid = !!question.trim() && options.length >= 2 && options.length <= 255;
  const route = readSpaceDecisionRoute();

  async function choose(event: React.FormEvent) {
    event.preventDefault();
    if (pending.current || !valid) return;
    const controller = new AbortController();
    pending.current = controller;
    setError('');
    setBusy(true);
    try {
      const route = readSpaceDecisionRoute();
      if (!route) throw new Error('请先配置决策 API 的密钥。');
      const criteria: Record<string, string> = Object.fromEntries(options.map((text, i) => [`option_${i + 1}`, text]));
      const { pick } = await requestSpaceDecisions(route, { question: question.trim() }, {
        pick: { type: 'choice', prompt: '结合用户的问题和其中提到的偏好，从候选项中选出最合适的一项。', options: criteria },
      }, controller.signal);
      controller.signal.throwIfAborted();
      if (typeof pick !== 'string') throw new Error('本次未选中有效选项，请再试一次。');
      setAnswer(criteria[pick]);
      trackEvent('回神小站直接选择');
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : '决策请求失败，请再试一次。');
        trackEvent('回神小站操作失败');
      }
    } finally {
      pending.current = undefined;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (answer) return <section className="station-shelf" aria-label="答案之书">
    <p className="station-answer-page" role="status">{answer}</p>
    <div className="station-actions"><button onClick={() => setAnswer('')}>返回修改</button></div>
  </section>;

  return <section className="station-card station-invitation" aria-label="答案之书">
    <form className="station-stack" onSubmit={choose}>
      <label className="station-field"><span>你想问什么？</span>
        <textarea rows={3} required value={question} disabled={busy} onChange={event => setQuestion(event.target.value)} />
      </label>
      <label className="station-field"><span>备选项（每行一个，至少两项不同的选择）</span>
        <textarea rows={4} required value={optionsText} disabled={busy} onChange={event => setOptionsText(event.target.value)} />
      </label>
      {options.length > 255 && <p role="alert" className="station-muted">一次最多可选 255 项。</p>}
      <p className="station-muted">{route ? '点击后，会把本题和选项发给 ' + DECISION_FORMATS[route.config.format].label + ' 决策接口。' : '请先配置决策 API。'}</p>
      <button type="submit" className="station-primary station-hero-action" disabled={busy || !valid}>
        <BookOpen size={18} />{busy ? '正在翻开…' : '直接帮我选'}
      </button>
    </form>
    {error && <p role="alert">{error}</p>}
    <div className="station-actions"><button disabled={busy} onClick={() => setSettingsOpen(true)}>配置决策 API</button></div>
    {settingsOpen && <StationDrawer title="决策 API" onClose={() => { setSettingsOpen(false); setError(''); }}>
      <SpaceDecisionSettings />
    </StationDrawer>}
  </section>;
}
