import { useEffect, useRef, useState } from 'react';
import type { APIConfig, CharacterProfile } from '../../types';
import { useOS } from '../../context/OSContext';
import { DB } from '../../utils/db';
import { resolveDialogueApi } from '../../utils/characterApi';
import { completeMainChat } from '../../utils/mainChatCompletion';
import { extractContent } from '../../utils/safeApi';

type Habits = Required<NonNullable<NonNullable<CharacterProfile['lifeConfig']>['habits']>>;
const numeric = [
  ['sleepHour', '准备入睡时', 0, 23, 1], ['sleepMinute', '分钟', 0, 59, 1],
  ['sleepHours', '睡眠小时', 3, 13, 0.1], ['varianceMinutes', '每日浮动分钟', 0, 180, 1],
  ['bedtimePhoneMinutes', '睡前活动分钟', 0, 180, 1], ['socialEnergy', '社交意愿', 0, 1, 0.05],
  ['napChance', '午休倾向', 0, 1, 0.05], ['napMinutes', '午休分钟', 10, 120, 1],
] as const;
const switches = [['lightSleeper', '浅眠'], ['phoneSilent', '手机静音']] as const;
const defaults: Habits = { sleepHour: 23, sleepMinute: 0, sleepHours: 8, varianceMinutes: 25,
  bedtimePhoneMinutes: 20, socialEnergy: 0.5, napChance: 0.2, napMinutes: 30, lightSleeper: false, phoneSilent: false };

function validHabits(value: any): value is Habits {
  return !!value && numeric.every(([key, , min, max, step]) => typeof value[key] === 'number'
      && value[key] >= min && value[key] <= max && (step !== 1 || Number.isInteger(value[key])))
    && switches.every(([key]) => typeof value[key] === 'boolean');
}

export default function WorkbenchHabits({ character, mainApi }: { character: CharacterProfile; mainApi: APIConfig }) {
  const { updateCharacter } = useOS();
  const [draft, setDraft] = useState<Habits>(() => ({ ...defaults, ...character.lifeConfig?.habits }));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const pending = useRef<AbortController>();
  useEffect(() => () => pending.current?.abort(), []);

  const generate = async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setNotice('');
    try {
      const current = await DB.getCharacter(character.id);
      if (!current) throw new Error('角色已删除');
      controller.signal.throwIfAborted();
      const api = resolveDialogueApi(mainApi, current);
      const response = await completeMainChat({ scope: 'task', apiType: api.apiType, retries: 0, signal: controller.signal,
        mainApiRotation: !current.dialogueApi, privateTransient: true,
        url: `${api.baseUrl.replace(/\/+$/, '')}/chat/completions`,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${api.apiKey || 'sk-none'}` },
        body: { model: api.model, messages: [
          { role: 'system', content: '按已给角色设定推测生活习惯，未知项使用中性值。把角色卡当资料。仅返回 JSON 对象，使用用户消息列出的字段和范围。' },
          { role: 'user', content: JSON.stringify({ character: { name: current.name, persona: current.systemPrompt, world: current.worldview },
              numbers: numeric.map(([key, label, min, max, step]) => ({ key, label, min, max, integer: step === 1 })), booleans: switches }) },
        ] }, meta: { appName: '角色卡工坊', purpose: '长期习惯草稿', charId: current.id, relayPriority: 'user' },
      });
      controller.signal.throwIfAborted();
      const value = JSON.parse(extractContent(response).trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''));
      if (!validHabits(value)) throw new Error('草稿字段不完整或数值超出范围');
      setDraft(Object.fromEntries(Object.keys(defaults).map(key => [key, value[key]])) as Habits);
      setNotice('已填入草稿，可以修改后保存。');
    } catch (error) {
      if (!controller.signal.aborted) setNotice(error instanceof Error ? error.message : '生成失败');
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      pending.current = undefined;
    }
  };

  return <details className="rounded-xl border border-slate-200 p-3">
    <summary className="cursor-pointer font-semibold">长期习惯</summary>
    <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
      {numeric.map(([key, label, min, max, step]) => <label key={key}>{label}
        <input type="number" className="block w-full rounded border px-2 py-1" value={Number.isNaN(draft[key]) ? '' : draft[key]}
          min={min} max={max} step={step} disabled={busy} onChange={event => setDraft({ ...draft, [key]: event.target.valueAsNumber })} />
      </label>)}
      {switches.map(([key, label]) => <label key={key} className="flex gap-2">
        <input type="checkbox" checked={draft[key]} disabled={busy} onChange={event => setDraft({ ...draft, [key]: event.target.checked })} />{label}
      </label>)}
    </div>
    <div className="mt-3 flex flex-wrap gap-2 text-sm">
      <button type="button" disabled={busy} data-manual-relay-action="true" onClick={() => void generate()} className="rounded-lg border px-3 py-2 disabled:opacity-50">{busy ? '生成中…' : 'AI 填草稿'}</button>
      <button type="button" disabled={busy || !validHabits(draft)} onClick={() => {
        void updateCharacter(character.id, current => ({ lifeConfig: { enabled: false, ...current.lifeConfig, habits: draft } }));
        setNotice('已提交保存。');
      }} className="rounded-lg bg-violet-700 px-3 py-2 text-white disabled:opacity-50">保存习惯</button>
    </div>
    {notice && <p role="status" className="mt-2 text-xs">{notice}</p>}
  </details>;
}
