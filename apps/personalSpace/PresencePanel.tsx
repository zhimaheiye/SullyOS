import { useId, useMemo, useState } from 'react';
import { MagnifyingGlass, Users, X } from '@phosphor-icons/react';
import TokenImg from '../../components/os/TokenImg';
import { useOS } from '../../context/OSContext';
import { manualSpacePresenceProblem } from '../../utils/personalSpace/lifePresence';
import { canSeeRoom, SELF, type Space, type SpaceRoom } from '../../utils/personalSpace/model';
import { canVisitAsPersonalSpaceCharacter, personalSpaceCharacterLabels } from '../../utils/personalSpace/participants';
import type { LifeSituation, occupants } from '../../utils/personalSpace/lifeWhereabouts';
import './presence.css';

export type PresenceChoice = 'here' | 'away' | 'auto';
export type PresenceView = {
    people: ReturnType<typeof occupants>;
    manual: Space['presence'];
    situation: LifeSituation;
    leftAt: ReadonlyMap<string, number>;
};

interface Props {
    space: Space;
    room: SpaceRoom;
    view?: PresenceView;
    readFailed: boolean;
    saving: readonly string[];
    errors: Record<string, string>;
    onChange: (id: string, state: PresenceChoice, roomId: string) => void;
    onRetry: () => void;
    onClose: () => void;
}

export default function PresencePanel({ space, room, view, readFailed, saving, errors, onChange, onRetry, onClose }: Props) {
    const { characters, characterGroups } = useOS();
    const id = useId();
    const [query, setQuery] = useState('');
    const rosterSource = view?.situation.allCharacters ?? characters;
    const labels = useMemo(() => personalSpaceCharacterLabels(rosterSource, characterGroups), [rosterSource, characterGroups]);
    const liveSpace = view?.situation.spaces.find(candidate => candidate.id === space.id) ?? space;
    const currentRoom = liveSpace.rooms.find(candidate => candidate.id === room.id) ?? room;
    const visibleRooms = new Map(liveSpace.rooms.filter(candidate => canSeeRoom(liveSpace, candidate, SELF)).map(candidate => [candidate.id, candidate]));
    const locations = new Map(view?.people.map(entry => [entry.character.id, visibleRooms.get(entry.roomId)]));
    const positionOrder = (charId: string) => locations.get(charId)?.id === room.id ? 2 : locations.get(charId) ? 1 : 0;
    const matches = query.trim().toLocaleLowerCase();
    const roster = rosterSource.filter(char => canVisitAsPersonalSpaceCharacter(char) &&
        (!matches || labels.get(char.id)?.toLocaleLowerCase().includes(matches)))
        .sort((a, b) => Number(b.id === liveSpace.ownerId) - Number(a.id === liveSpace.ownerId) || positionOrder(b.id) - positionOrder(a.id));

    return <section className="ps-presence" role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); return; }
        if (event.key !== 'Tab') return;
        const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input');
        const edge = event.shiftKey ? controls[0] : controls[controls.length - 1];
        if (event.target !== edge) return;
        event.preventDefault();
        (event.shiftKey ? controls[controls.length - 1] : controls[0])?.focus();
    }}>
        <header>
            <div><Users size={22} weight="duotone" aria-hidden="true"/><h2 id={id}>在场角色</h2></div>
            <button type="button" autoFocus onClick={onClose} aria-label="关闭在场角色"><X size={20}/></button>
        </header>
        <div className="ps-presence-context">
            <strong>{room.name}</strong>
            <p>打开邀请到这里，关闭请离空间。手动状态保留 20 分钟，可提前恢复自动。</p>
        </div>
        {readFailed ? <div className="ps-presence-message" role="alert">暂时无法读取在场状态。<button type="button" onClick={onRetry}>重试</button></div>
        : !view ? <p className="ps-presence-message" role="status">正在查看谁在这里…</p>
        : <>
            <label className="ps-presence-search">
                <MagnifyingGlass size={18} aria-hidden="true"/><input type="search" value={query}
                    onChange={event => setQuery(event.target.value)} aria-label="搜索角色" placeholder="搜索角色"/>
            </label>
            <ul className="ps-presence-list">
                {roster.map(char => {
                    const owner = char.id === liveSpace.ownerId;
                    const name = labels.get(char.id) ?? char.name;
                    const where = locations.get(char.id);
                    const present = Boolean(where);
                    const elsewhere = where && where.id !== room.id ? where : undefined;
                    const busy = saving.includes(char.id);
                    const persisted = view.manual[char.id];
                    const manual = persisted?.manual === 'away' || visibleRooms.has(persisted?.roomId ?? '') ? persisted?.manual : undefined;
                    const unavailable = manualSpacePresenceProblem(liveSpace, where ?? currentRoom, char.id, view.situation);
                    const cannotMove = elsewhere ? manualSpacePresenceProblem(liveSpace, currentRoom, char.id, view.situation) : undefined;
                    const hint = [
                        elsewhere ? `在${elsewhere.name}` : undefined,
                        present && view.situation.blocked.has(char.id) ? '忙碌中' : undefined,
                        unavailable || (manual === 'away' ? '已手动请离' : manual === 'here' && present ? '手动在场' : ''),
                    ].filter(Boolean).join(' · ');
                    const error = errors[char.id];
                    return <li key={char.id} className="ps-presence-row">
                        <span className="ps-presence-avatar" aria-hidden="true">{char.avatar ? <TokenImg src={char.avatar} alt=""/> : name.slice(0, 1)}</span>
                        <div className="ps-presence-role">
                            <div><strong title={name}>{name}</strong>{owner && <span>主人</span>}</div>
                            {hint && <small title={hint}>{hint}</small>}
                            {(manual || elsewhere) && <div className="ps-presence-commands">
                                {elsewhere && <button type="button" disabled={busy || Boolean(cannotMove)} title={cannotMove}
                                    aria-label={`叫${name}到这里`} onClick={() => onChange(char.id, 'here', room.id)}>叫到这里</button>}
                                {manual && <button type="button" disabled={busy}
                                    aria-label={`恢复${name}的自动在场状态`} onClick={() => onChange(char.id, 'auto', room.id)}>恢复自动</button>}
                            </div>}
                        </div>
                        <button type="button" className="ps-presence-switch" role="switch" aria-label={`${name}在场`}
                            aria-checked={present} aria-busy={busy} aria-disabled={busy || Boolean(unavailable)} disabled={Boolean(unavailable)}
                            title={unavailable || (present ? '请离空间' : '邀请到这里')}
                            onClick={() => { if (!busy) onChange(char.id, present ? 'away' : 'here', where?.id ?? room.id); }}>
                            <span aria-hidden="true"/>{busy ? '保存中…' : present ? '在场' : '不在'}
                        </button>
                        {error && <small className="ps-presence-error" role="alert">{error}</small>}
                    </li>;
                })}
                {!roster.length && <li className="ps-presence-empty">{matches ? '没有匹配的角色。' : '这里还没有可选角色。'}</li>}
            </ul>
        </>}
    </section>;
}
