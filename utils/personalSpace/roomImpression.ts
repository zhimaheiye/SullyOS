import { sceneEntranceObjects } from '../../apps/personalSpace/sceneLayout';
import { getSpaceItemVariant, type SpaceItemVariant } from './itemVariants';
import { canSeeRoom, canUseItem, ROOM_IMPRESSION_OBJECT_LIMIT, type ItemKind, type RoomImpression, type Space, type SpaceItem, type SpaceRoom } from './model';

const furniture: Partial<Record<ItemKind, string>> = {
  desk: '书桌', chair: '椅子', sofa: '沙发', shelf: '架子', lamp: '灯', plant: '绿植',
  bed: '床', table: '桌子', laptop: '笔记本电脑', monitor: '屏幕', mirror: '镜子', book: '书册', scroll: '卷轴', phone: '手机',
  board: '板面', picture: '挂画', window: '窗', rug: '地毯', stove: '炉灶', fridge: '冰箱', cabinet: '柜子',
};
const shapes: Partial<Record<SpaceItemVariant, string>> = {
  writingTable: '矮案', rushSeat: '圆蒲团', oilLamp: '油灯', floorLamp: '落地灯', woodDaybed: '木榻',
  robeStand: '衣架', rootStand: '根木架', bookStand: '矮圆几', cornerChest: '木箱', brickHearth: '砖灶',
  steamer: '蒸笼', earthenJar: '陶瓮', tripod: '三脚架', scrollRack: '卷架',
};
const themes: Record<Space['theme'], string> = { home: '居家', office: '办公', ancient: '古风', fantasy: '幻想' };

function visibleLabel(item: SpaceItem) {
  const variant = item.variant && getSpaceItemVariant(item.kind, item.variant) ? item.variant : undefined;
  return (variant && shapes[variant]) ?? furniture[item.kind];
}

function canNotice(space: Space, item: SpaceItem, items: readonly SpaceItem[], charId: string) {
  const visited = new Set<string>();
  let piece: SpaceItem | undefined = item;
  while (piece) {
    if (visited.has(piece.id) || !canUseItem(space, piece, charId)) return false;
    visited.add(piece.id);
    const parentId: string | undefined = piece.parentId;
    if (!parentId) return true;
    piece = items.find(entry => entry.id === parentId);
  }
  return false;
}

export function rememberRoomEntrance(space: Space, room: SpaceRoom, charId: string, at: number, scheduleKey?: string): Space {
  if (space.archived || !canSeeRoom(space, room, charId) || space.ownerId !== charId && space.access[charId] === 'deny') return space;
  if (room.width <= 0 || room.depth <= 0) return space;
  const previous = space.roomImpressions?.find(view => view.charId === charId && view.roomId === room.id);
  if (previous && (previous.at >= at || scheduleKey && previous.scheduleKey === scheduleKey)) return space;
  const items = room.items.map(item => ({ ...item, ...space.positions?.[item.id] })).filter(item => item.scale > 0);
  const objects: RoomImpression['objects'] = [];
  const described = new Set<string>();
  for (const { item, side, prominence } of sceneEntranceObjects({ ...room, items }, space.door)) {
    const label = visibleLabel(item);
    if (!label || prominence < .003 || described.has(side + label) || !canNotice(space, item, items, charId)) continue;
    described.add(side + label);
    objects.push({ itemId: item.id, side, label });
    if (objects.length >= ROOM_IMPRESSION_OBJECT_LIMIT) break;
  }
  const next: RoomImpression = { charId, roomId: room.id, at, scheduleKey, roomName: room.name.slice(0, 120), width: room.width, depth: room.depth, theme: space.theme, objects };
  return { ...space, roomImpressions: [...(space.roomImpressions ?? []).filter(view => view !== previous), next] };
}

export function roomImpressionText(space: Space, room: SpaceRoom, charId: string) {
  if (space.archived || !canSeeRoom(space, room, charId) || space.ownerId !== charId && space.access[charId] === 'deny') return;
  const view = space.roomImpressions?.find(entry => entry.charId === charId && entry.roomId === room.id);
  if (!view) return;
  const sideOrder = ['左侧', '前方', '右侧'] as const;
  const items = room.items.map(item => ({ ...item, ...space.positions?.[item.id] }));
  const visible = view.objects.filter(piece => {
    const current = items.find(item => item.id === piece.itemId);
    return !current || canNotice(space, current, items, charId);
  });
  const arrangement = sideOrder.flatMap(side => {
    const labels = visible.filter(piece => piece.side === side).map(piece => piece.label);
    return labels.length ? [side + '可见' + labels.join('、')] : [];
  });
  const width = Math.round(view.width * 10) / 10, depth = Math.round(view.depth * 10) / 10;
  const style = themes[view.theme];
  const text = [`宽约 ${width} 米，进深约 ${depth} 米` + (style ? `，${style}风格` : ''), ...arrangement].join('；') + '。';
  return { at: view.at, room: view.roomName, text };
}
