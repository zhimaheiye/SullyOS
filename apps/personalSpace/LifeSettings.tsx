import { useEffect, useRef, useState } from 'react';
import { Clock, MapPin, Users, X } from '@phosphor-icons/react';
import { useOS } from '../../context/OSContext';
import { DEFAULT_SPACE_LIFE, savePersonalSpaceLife } from '../../utils/personalSpace/lifeClock';
import { canBeInRoom } from '../../utils/personalSpace/lifePerception';
import { canEnter, canSeeRoom, SELF, type Access, type Space, type SpaceDesign, type SpaceLife } from '../../utils/personalSpace/model';
import { canVisitAsPersonalSpaceCharacter, isPersonalSpaceCharacter, personalSpaceCharacterLabel } from '../../utils/personalSpace/participants';
import './lifeSettings.css';

export function LifeBinding({ design, onChange }: { design: SpaceDesign; onChange: (design: SpaceDesign) => void }) {
  const { characters } = useOS();
  const homeRooms = characters.find(char => char.id === design.ownerId)?.home3D?.rooms ?? [];
  return <details className="ps-life-binding">
    <summary><MapPin size={18} weight="duotone" />家园与日程</summary>
    <div className="ps-life-fields">
      {!homeRooms.length && <p>空间内的房间可作为角色日程的室内安排。</p>}
      {homeRooms.length > 0 && design.rooms.map(room => <div className="ps-life-binding-room" key={room.id}>
        <strong>{room.name}</strong>
        {!!homeRooms.length && <label>对应 3D 家园房间<select value={room.homeRoomId ?? ''} onChange={event => onChange({ ...design,
          rooms: design.rooms.map(item => item.id === room.id ? { ...item, homeRoomId: event.target.value || undefined } : item) })}>
          <option value="">无</option>{homeRooms.map(home => <option key={home.id} value={home.id}>{home.name}</option>)}
        </select></label>}
      </div>)}
    </div>
  </details>;
}

const accessLabels: Record<Access, string> = { resident: '常住', visit: '可自行到访', invite: '需邀请', deny: '不可进入' };
const modes = { off: '关闭', individual: '按人定时', random: '随机一人' } as const;

export function LifeSettings({ space, onClose, roomId, outside = false }: { space: Space; onClose: () => void; roomId?:string; outside?:boolean }) {
  const { characters: installedCharacters, userProfile, apiConfig } = useOS();
  const characters = installedCharacters.filter(isPersonalSpaceCharacter);
  const [baseline] = useState(() => ({ access: space.access, life: space.life }));
  const [settings, setSettings] = useState(() => space.life ?? DEFAULT_SPACE_LIFE);
  const [access, setAccess] = useState(() => space.access);
  const [manual, setManual] = useState('');
  const [guest, setGuest] = useState('');
  const [destination, setDestination] = useState(() => roomId ?? space.rooms[0]?.id ?? '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const job = useRef<AbortController>();
  useEffect(() => () => job.current?.abort(), []);
  const choices = characters.filter(char => char.scheduleStyle !== 'mindful' && canEnter({ ...space, access }, char.id));
  const liveChoices = characters.filter(char => char.scheduleStyle !== 'mindful' && space.rooms.some(room => canBeInRoom(space, room, char.id)));
  const rooms = space.rooms.filter(room => canSeeRoom(space, room, SELF));
  const selectedRoom = rooms.find(room => room.id === destination) ?? rooms[0];
  const guests = selectedRoom ? characters.filter(char => canVisitAsPersonalSpaceCharacter(char) && canSeeRoom(space, selectedRoom, char.id) &&
    (canEnter(space, char.id) || (space.ownerId === SELF && space.access[char.id] === 'invite'))) : [];
  const selectedGuest = guests.find(char => char.id === guest) ?? guests[0];
  const members = [{ id: SELF, name: userProfile.name || '我' }, ...characters.map(char => ({ id: char.id, name: personalSpaceCharacterLabel(char.id, char.name) }))];
  const setLife = (change: Partial<SpaceLife>) => setSettings(current => ({ ...current, ...change }));
  const save = async () => {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setError('');
    try { await savePersonalSpaceLife(space.id, settings, access, baseline, controller.signal); if (!controller.signal.aborted) onClose(); }
    catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '无法保存来往设置'); }
    finally { if (job.current === controller) { job.current = undefined; setBusy(false); } }
  };
  const act = async () => {
    const charId = (liveChoices.find(char => char.id === manual) ?? liveChoices[0])?.id;
    if (!charId || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setError('');
    setMessage('正在等角色行动…');
    try {
      const { runPersonalSpaceActivity } = await import('../../utils/personalSpace/lifeActivity');
      const result = await runPersonalSpaceActivity({ spaceId: space.id, charId, api: apiConfig, user: userProfile, signal: controller.signal });
      if (!controller.signal.aborted) setMessage(result === 'saved' ? '已留下本次活动。' : '这次没有行动。可能在忙、没有可到达的房间，或选择不行动。');
    } catch (cause) {
      if (!controller.signal.aborted) { setMessage(''); setError(cause instanceof Error ? cause.message : '本次活动未能完成'); }
    } finally {
      if (job.current === controller) { job.current = undefined; setBusy(false); }
    }
  };
  const invite = async () => {
    if (!selectedGuest || !selectedRoom || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { invitePersonalSpaceCharacter } = await import('../../utils/personalSpace/lifePresence');
      await invitePersonalSpaceCharacter(space.id, selectedRoom.id, selectedGuest.id, controller.signal);
      if (!controller.signal.aborted) setMessage(outside ? '邀请已处理。' : `${selectedGuest.name}正在${selectedRoom.name}。`);
    } catch (cause) {
      if (!controller.signal.aborted) { setError(cause instanceof Error ? cause.message : '本次邀请未能完成'); }
    } finally {
      if (job.current === controller) { job.current = undefined; setBusy(false); }
    }
  };
  return <section className="ps-life-settings" aria-label="空间来往">
    <header><div><Users size={21} weight="duotone" /><h2>空间来往</h2></div><button type="button" disabled={busy} onClick={onClose} aria-label="关闭来往设置"><X size={18} /></button></header>
    <div className="ps-life-body">
      <div className="ps-life-members">{members.map(member => <label key={member.id}><span>{member.id === SELF ? `${member.name}（我）` : member.name}</span>
        {member.id === space.ownerId ? <small>空间主人</small> : <select disabled={busy} value={access[member.id] ?? (member.id === SELF ? 'deny' : '')} onChange={event => {
          const option = event.target.value;
          setAccess(value => {
            const next = { ...value };
            if (option) next[member.id] = option as Access;
            else delete next[member.id];
            return next;
          });
        }}>
          {member.id !== SELF && <option value="">仅手动邀请</option>}
          {Object.entries(accessLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>}
      </label>)}</div>
      <div className="ps-life-activities">
        <h3><Clock size={18} weight="duotone" />自由活动</h3>
        <div className="ps-life-modes" role="group" aria-label="自由活动调度方式">{Object.entries(modes).map(([id, label]) =>
          <button key={id} type="button" disabled={busy} aria-pressed={settings.mode === id} onClick={() => setLife({ mode: id as SpaceLife['mode'] })}>{label}</button>)}</div>
        {settings.mode === 'random' && <div className="ps-life-range">
          <label>最短间隔（分钟）<input type="number" min="1" max="1440" disabled={busy} value={settings.minMinutes} onChange={event => setLife({ minMinutes: Number(event.target.value) })} /></label>
          <label>最长间隔（分钟）<input type="number" min="1" max="1440" disabled={busy} value={settings.maxMinutes} onChange={event => setLife({ maxMinutes: Number(event.target.value) })} /></label>
        </div>}
        {settings.mode !== 'off' && <div className="ps-life-individual">{choices.length ? choices.map(char => <div key={char.id}>
          <label><input type="checkbox" disabled={busy} checked={char.id in settings.intervals} onChange={event => {
            const intervals = { ...settings.intervals };
            if (event.target.checked) intervals[char.id] = 60;
            else delete intervals[char.id];
            setLife({ intervals });
          }} />{char.name}</label>
          {char.id in settings.intervals && settings.mode === 'individual' && <label className="ps-life-minutes"><input aria-label={`${char.name}的活动间隔`} type="number" min="1" max="1440" disabled={busy} value={settings.intervals[char.id]}
            onChange={event => setLife({ intervals: { ...settings.intervals, [char.id]: Number(event.target.value) } })} />分钟</label>}
          {(space.life?.failures?.[char.id] ?? 0) >= 3 && <small>连续失败已暂停，保存后恢复</small>}
        </div>) : <p>先允许至少一位角色到访。</p>}</div>}
        <p className="ps-life-subtle">使用角色的聊天来源。自动活动在糯米机网页开启时运行。</p>
      </div>
      <div className="ps-life-manual"><label>邀请角色<select value={selectedGuest?.id ?? ''} disabled={busy || !guests.length} onChange={event => setGuest(event.target.value)}>
        {!guests.length && <option value="">暂无可以邀请的角色</option>}{guests.map(char => <option key={char.id} value={char.id}>{personalSpaceCharacterLabel(char.id, char.name)}</option>)}
      </select></label>{rooms.length > 1 && <label>到哪个房间<select value={selectedRoom?.id ?? ''} disabled={busy} onChange={event => setDestination(event.target.value)}>
        {rooms.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
      </select></label>}<button type="button" disabled={busy || !selectedGuest || !selectedRoom} onClick={() => void invite()}>邀请到场</button></div>
      <div className="ps-life-manual"><label>手动活动<select value={liveChoices.some(char => char.id === manual) ? manual : liveChoices[0]?.id ?? ''} disabled={busy || !liveChoices.length} onChange={event => setManual(event.target.value)}>
        {!liveChoices.length && <option value="">暂无已保存来往权限的角色</option>}{liveChoices.map(char => <option key={char.id} value={char.id}>{char.name}</option>)}
      </select></label><button type="button" disabled={busy || !liveChoices.length} onClick={() => void act()}>现在活动一次</button></div>
      {message && <p role="status" className="ps-life-subtle">{message}</p>}
      {error && <p role="alert" className="ps-life-error">{error}</p>}
    </div>
    <footer><button type="button" disabled={busy} onClick={onClose}>关闭</button><button className="ps-life-primary" type="button" disabled={busy} onClick={() => void save()}>保存设置</button></footer>
  </section>;
}

export default LifeSettings;
