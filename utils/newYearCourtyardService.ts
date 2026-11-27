import type { APIConfig, CharacterProfile, UserProfile } from '../types';
import { ContextBuilder } from './context';
import { completeTextTask } from './textTaskCompletion';
import { AREAS, STAGES, courtyardDumplings, parseCourtyardReply, parsePeoplePlan, visibleCourtyardEvents,
  type CourtyardAction, type CourtyardSession } from './newYearCourtyard';

const complete = async (api: APIConfig, messages: { role: string; content: any }[], signal: AbortSignal) => {
  const result = await completeTextTask({ id: 'specialMoments', api, messages, signal,
    body: { temperature: 0.8 }, privateTransient: true, meta: { appName: '特别时光', purpose: 'new-year-courtyard' } });
  return result?.choices?.[0]?.message?.content;
};

export async function planCourtyardPeople(session: CourtyardSession, characters: CharacterProfile[], api: APIConfig, signal: AbortSignal) {
  // This is a shared stage arrangement, so no full persona, private chat, worldbook, impression or memory is loaded.
  const participants = session.participants.map(id => {
    const char = characters.find(c => c.id === id);
    return { charId: id, name: char?.name || '来宾', publicNote: char?.description?.slice(0, 160) || '', ...session.people[id] };
  });
  const raw = await complete(api, [{ role: 'system', content: `在用户家的北方农村大院过虚构除夕。请按用户描述为每位已选来宾安排位置和具体活动，尊重明确人数、位置及未完成事项。只安排已有来宾，不增添家人、客人，不移动或替用户做事。不要全写成相同活动。只返回 JSON：{"people":[{"charId":"参加者ID","area":"门口|厨房|堂屋|院子","activity":"80字内可观察行为"}]}，每人恰好一次。不得请求工具或输出计划。` },
    { role: 'user', content: JSON.stringify({ task: 'planPeople', description: session.sceneDescription || '按当前阶段让大家自然地忙起来',
      stage: STAGES[session.stage], participants, areas: AREAS,
      facts: { lantern: session.lantern, couplet: session.coupletPair || session.couplet, blessing: !!session.blessing,
        food: session.food, dumplingCount: courtyardDumplings(session).length } }) }], signal);
  return parsePeoplePlan(raw, session.participants);
}

export async function requestCourtyardAction(session: CourtyardSession, action: CourtyardAction, actor: CharacterProfile,
  user: UserProfile, api: APIConfig, signal: AbortSignal, names: Record<string, string> = {}) {
  if (actor.id !== action.actorId || !session.participants.includes(actor.id)) throw new Error('互动角色不属于本场');
  const actorArea = session.people[actor.id]?.area || '门口';
  const details: Record<CourtyardAction['kind'], string> = {
    talk: '回应当前用户原话。自己的实际行动可给 selfAction；仅计划稍后去时 movement=later，不表示到达。',
    invite: '用户邀请你到厨房帮忙。可接受，也可真实拒绝或稍后再来。必须返回 accepted 布尔值；接受并实际走来时，selfAction 必须含 area=厨房、movement=arrived 和具体 activity。稍后/拒绝 accepted=false，不能给已到达的位置。',
    dumpling: '你和用户正在厨房包饺子。用一句符合性格的回应描述这一次包制，返回 dumpling:{shape:规整|歪歪扭扭|肚子鼓|边没捏好,filling:少量|正常|过多}。只做一个，不替用户操作。',
    couplet: '用户请你写一副年味春联。返回 couplet:{upper:上联,lower:下联,heading:横批}，上下联等长，不超过24字。附自己简短的回应。',
    spark: '在院子用屏幕呲花画图案，返回 shapeId:heart|star|flower|circle|smile|wave 和 style:careful|shaky|quick|messy。附自己简短反应，不强制告白。',
    tv: '点评电视里的虚构晚会片段，可以喜欢也可吐槽，不引用真实节目台词，不假定你来自现代或原本熟悉春晚。',
  };
  const instruction = `这是用户家北方农村大院的独立虚构除夕，现实日期无关。用户是主人，角色是客人，可能互不相识，不强迫恋爱或同乡身份。只演绎你自己，不替玩家说话或行动，不替未在场者编造行为，不泄漏他人或自己的私密档案原文。${details[action.kind]}
只输出完整 JSON：{"lines":[{"charId":"${actor.id}","text":"自己的台词或行动"}],"selfAction":{"charId":"${actor.id}","area":"四个合法区域之一，可省略","activity":"80字内，可省略","movement":"arrived|later|staying"}}。lines为1–3条，只允许本角色ID。selfAction可整体省略；除明确请求的受控字段外，不能覆盖会话、人物表或用户位置。`;
  const present = session.participants.filter(id => session.people[id]?.area === actorArea).map(id => ({ charId: id,
    name: id === actor.id ? actor.name : names[id] || id, ...session.people[id] }));
  const messages = await ContextBuilder.buildCharacterRequest({ char: actor, user, instructions: instruction,
    includeLifeContext: false, timeOptions: { skipTimeAwareness: true } }, [{ role: 'user', content: JSON.stringify({
      task: action.kind, actionId: action.id, actorId: actor.id, request: action.text, userArea: action.area,
      actorArea, present, stage: STAGES[session.stage], description: session.sceneDescription || '',
      recent: visibleCourtyardEvents(session.events, actorArea, action.privateTo || '', actor.id),
      objects: { ...(actorArea === '门口' || actorArea === '院子' ? { lantern: session.lantern, blessing: !!session.blessing, couplet: session.coupletPair || session.couplet } : {}),
        food: actorArea === '厨房' || actorArea === '堂屋' ? session.food : [],
        dumplings: courtyardDumplings(session).filter(record => actorArea === '厨房' ? !record.served : actorArea === '堂屋' && record.served)
          .map(({ id, shape, filling, authorId, served }) => ({ id, shape, filling, authorId, served })) },
    }) }]);
  if (signal.aborted) throw new DOMException('已停止', 'AbortError');
  return parseCourtyardReply(await complete(api, messages, signal), [actor.id]);
}

/** An explicit whole-house invitation shares only public notes, never individual private contexts. */
export async function requestCourtyardInvitations(session: CourtyardSession, characters: CharacterProfile[], api: APIConfig, signal: AbortSignal) {
  const guests = session.participants.filter(id => session.people[id]?.area !== '厨房').map(charId => {
    const char = characters.find(c => c.id === charId);
    return { charId, name: char?.name || '来宾', publicNote: char?.description?.slice(0, 160) || '', ...session.people[charId] };
  });
  const raw = await complete(api, [{ role: 'system', content: '用户在自家春节大院招呼大家到厨房一起包饺子。只回应现有名单。每人可以接受、暂不来或拒绝，尊重正在做的事情。返回完整 JSON {"invitations":[{"charId":"ID","accepted":true,"activity":"接受后具体做什么，80字内","reply":"一句公开回应，160字内"}]}。每个被邀请人恰好一次，不替玩家行动，不编造家人。accepted=true 表示已经走到厨房，稍后来必须为 false。' },
    { role: 'user', content: JSON.stringify({ task: 'inviteGroup', guests, stage: STAGES[session.stage] }) }], signal);
  let data: any;
  try { data = JSON.parse(String(raw).replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')); }
  catch { throw new Error('邀请没有返回完整结果，大家的位置已保留'); }
  const seen = new Set<string>();
  if (!Array.isArray(data?.invitations) || data.invitations.length !== guests.length) throw new Error('邀请结果缺人，大家的位置已保留');
  return data.invitations.map((item: any): { charId: string; accepted: boolean; activity: string; reply: string } => {
    if (!guests.some(guest => guest.charId === item?.charId) || seen.has(item.charId) || typeof item.accepted !== 'boolean'
      || typeof item.activity !== 'string' || !item.activity.trim() || item.activity.length > 80
      || typeof item.reply !== 'string' || !item.reply.trim() || item.reply.length > 160) throw new Error('邀请结果的人物或回应无效，大家的位置已保留');
    seen.add(item.charId); return { charId: item.charId, accepted: item.accepted, activity: item.activity.trim(), reply: item.reply.trim() };
  });
}
