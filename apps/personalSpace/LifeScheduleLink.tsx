import { useEffect, useRef, useState } from 'react';
import { useOS } from '../../context/OSContext';
import { AppID, type ScheduleSlot } from '../../types';
import { requestPersonalSpaceDoorLaunch } from '../../utils/personalSpace/lifeLaunch';
import { resolveIndoorScheduleLocation, type PersonalSpaceScheduleLink } from '../../utils/personalSpace/lifeSchedule';
import { canBeInRoom } from '../../utils/personalSpace/lifePerception';
import { canEnter, canSeeRoom, SELF, type Space } from '../../utils/personalSpace/model';
import { PERSONAL_SPACE_CHANGED } from '../../utils/personalSpaceStore';

// Schedule cards render several slots together. Share a concurrent local read.
let pendingSpaces: Promise<Space[]> | undefined;
function readSpaces() {
  if (!pendingSpaces) {
    pendingSpaces = import('../../utils/personalSpace/store').then(store => store.listSpaces())
      .finally(() => { pendingSpaces = undefined; });
  }
  return pendingSpaces;
}

function visibleDoor(spaces: Space[], link: PersonalSpaceScheduleLink) {
  const space = spaces.find(entry => entry.id === link.spaceId);
  const room = space?.rooms.find(entry => entry.id === link.roomId);
  return !!space && !space.archived && !!room && canSeeRoom(space, room, SELF) &&
    (canEnter(space, SELF) || space.access[SELF] === 'invite');
}

export default function LifeScheduleLink({ slot, charId }: { slot: ScheduleSlot; charId: string }) {
  const { openApp, characters } = useOS();
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [link, setLink] = useState<PersonalSpaceScheduleLink>();
  const pending = useRef(false);
  const latest = useRef(0);
  useEffect(() => {
    let generation = 0;
    setLink(undefined);
    const character = characters.find(char => char.id === charId);
    const refresh = () => {
      const ticket = ++generation;
      if (!character || !(slot.personalSpace || slot.location || slot.homePosition?.kind === 'home')) return;
      void readSpaces().then(spaces => {
        const candidate = resolveIndoorScheduleLocation(character, slot, spaces, characters);
        if (ticket === generation) setLink(candidate && visibleDoor(spaces, candidate) ? candidate : undefined);
      }).catch(() => {});
    };
    refresh();
    window.addEventListener(PERSONAL_SPACE_CHANGED, refresh);
    return () => { latest.current++; generation++; window.removeEventListener(PERSONAL_SPACE_CHANGED, refresh); };
  }, [slot, charId, characters]);
  if (!link) return null;
  const open = async () => {
    if (pending.current) return;
    const ticket = latest.current;
    pending.current = true;
    setWorking(true);
    setMessage('');
    try {
      const spaces = await import('../../utils/personalSpace/store').then(store => store.listSpaces());
      if (latest.current !== ticket) return;
      const character = characters.find(char => char.id === charId);
      const currentLink = character && resolveIndoorScheduleLocation(character, slot, spaces, characters);
      if (!currentLink || currentLink.spaceId !== link.spaceId || currentLink.roomId !== link.roomId) throw new Error('这个日程的空间入口已变化');
      const space = spaces.find(site => site.id === link.spaceId);
      const room = space?.rooms.find(room => room.id === link.roomId);
      if (!space || !room || !canBeInRoom(space, room, charId) || !visibleDoor(spaces, link) ||
        slot.homePosition?.kind === 'home' && slot.homePosition.roomId !== room.homeRoomId) throw new Error('这个日程的空间入口已变化');
      requestPersonalSpaceDoorLaunch({ spaceId: space.id, roomId: room.id });
      openApp(AppID.PERSONAL_SPACE);
    } catch (error) {
      if (latest.current === ticket) setMessage(error instanceof Error ? error.message : '空间暂时不可用');
    } finally { pending.current = false; setWorking(false); }
  };
  return <span className="block text-[11px] mt-1">
    <button type="button" className="rounded-full bg-white/10 px-2 py-1 disabled:opacity-40" disabled={working}
      onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); void open(); }}>到{link.roomName}门口</button>
    {message && <span role="status" className="ml-1 opacity-70">{message}</span>}
  </span>;
}
