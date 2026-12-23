export interface PersonalSpaceDoorLaunch {
  spaceId: string;
  doorId?: string;
  roomId?: string;
}

let pendingDoor: { door: PersonalSpaceDoorLaunch; accepted: boolean } | undefined;

export function requestPersonalSpaceDoorLaunch(door: PersonalSpaceDoorLaunch) {
  pendingDoor = { door, accepted: false };
}

export function acceptPersonalSpaceDoorLaunch() {
  if (pendingDoor && !pendingDoor.accepted) pendingDoor.accepted = true;
  else pendingDoor = undefined;
}

export function cancelPersonalSpaceDoorLaunch() {
  pendingDoor = undefined;
}

export function takePersonalSpaceDoorLaunch() {
  const door = pendingDoor?.accepted ? pendingDoor.door : undefined;
  pendingDoor = undefined;
  return door;
}
