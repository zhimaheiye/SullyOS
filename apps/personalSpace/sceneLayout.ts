import type { SpaceDesign, SpaceItem, SpaceRoom } from '../../utils/personalSpace/model';
import { getSpaceItemVariant } from '../../utils/personalSpace/itemVariants';

type Point = { x: number; z: number };
export type ScenePose = { eye: readonly [number, number, number]; target: readonly [number, number, number] };

// Width, depth and height in metres, before the item transform is applied.
export const sceneDimensions = {
    desk: [1.95, .78, .79], table: [1.38, .78, .70], chair: [.64, .62, 1.01], sofa: [1.02, .95, .93],
    shelf: [1.36, .4, 2.08], cabinet: [1.3, .48, .88], bed: [1.52, 2.06, .84],
    book: [.32, .44, .045], scroll: [.52, .33, .026], lamp: [.34, .34, .45], cup: [.14, .14, .13],
    plant: [.33, .33, .69], laptop: [.50, .37, .36], monitor: [.58, .24, .48], phone: [.10, .19, .02],
    mirror: [.42, .21, .53], board: [.90, .09, .58], picture: [.41, .035, .53], window: [2.05, .14, 1.51],
    rug: [1.52, 2.04, .013], stove: [.82, .64, .9], fridge: [.75, .67, 1.78], custom: [.32, .26, .32],
} as const satisfies Record<SpaceItem['kind'], readonly [number, number, number]>;

const floorFurniture = new Set<SpaceItem['kind']>(['desk', 'table', 'shelf', 'sofa', 'bed', 'chair', 'cabinet', 'stove', 'fridge', 'custom', 'plant']);
const wallObjects = new Set<SpaceItem['kind']>(['window', 'picture', 'board']);
const nearObjects = new Set<SpaceItem['kind']>(['book', 'scroll', 'cup', 'phone']);
const radians = (degrees: number) => degrees * Math.PI / 180;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const itemVariant = (item: SpaceItem) => getSpaceItemVariant(item.kind, item.variant);
const solidFurniture = (item: SpaceItem) => itemVariant(item)?.solid ?? floorFurniture.has(item.kind);
const walkingObstacle = (item: SpaceItem) => item.y <= .42 && solidFurniture(item) && !(item.variant && item.parentId);

export function itemDimensions(item: SpaceItem): readonly [number, number, number] {
    return itemVariant(item)?.dimensions ?? sceneDimensions[item.kind];
}

export function sceneSurfaceHeight(item: SpaceItem) {
    const top = item.kind === 'chair' ? .48 : item.kind === 'sofa' ? .45 : item.kind === 'shelf' ? .56 : itemDimensions(item)[2];
    return item.y + top * item.scale;
}

export function sceneDoor(room: SpaceRoom) {
    const width = Math.min(room.width * .92, room.doorWidth ?? 1.1);
    const edge = (room.width - width) / 2 - .08;
    return { width, x: Math.max(-edge, Math.min(edge, room.doorOffset ?? 0)), z: room.depth / 2, swing: room.doorSwing ?? 'right' };
}

export function scenePoint(origin: Point, angle: number, x: number, z: number): Point {
    const cos = Math.cos(radians(angle)), sin = Math.sin(radians(angle));
    return { x: origin.x + x * cos + z * sin, z: origin.z - x * sin + z * cos };
}

export function sceneShiftItems(items: SpaceItem[], id: string, x: number, z: number): SpaceItem[] {
    const origin = items.find(item => item.id === id);
    if (!origin) return items;
    const moved = new Set([id]);
    let count = 0;
    while (moved.size !== count) {
        count = moved.size;
        for (const item of items) if (item.parentId && moved.has(item.parentId)) moved.add(item.id);
    }
    const dx = x - origin.x, dz = z - origin.z;
    return items.map(item => {
        if (!moved.has(item.id)) return item;
        const camera = item.camera?.via ? { ...item.camera, via: item.camera.via.map(point => ({ x: point.x + dx, z: point.z + dz })) } : item.camera;
        return { ...item, x: item.x + dx, z: item.z + dz, camera };
    });
}

function footprint(item: SpaceItem, padding: number) {
    const [width, depth] = itemDimensions(item);
    return [width * item.scale / 2 + padding, depth * item.scale / 2 + padding] as const;
}

function footprintCorners(item: SpaceItem, padding: number) {
    const [w, d] = footprint(item, padding);
    return [scenePoint(item, item.rotation, -w, -d), scenePoint(item, item.rotation, -w, d), scenePoint(item, item.rotation, w, d), scenePoint(item, item.rotation, w, -d)];
}

function clearsItem(a: Point, b: Point, item: SpaceItem, padding: number) {
    const [w, d] = footprint(item, padding);
    const local = (p: Point) => scenePoint({ x: 0, z: 0 }, -item.rotation, p.x - item.x, p.z - item.z);
    const start = local(a), end = local(b);
    let enter = 0, exit = 1;
    for (const [from, to, edge] of [[start.x, end.x, w], [start.z, end.z, d]]) {
        const delta = to - from;
        if (Math.abs(delta) < .0001) {
            if (Math.abs(from) >= edge) return true;
            continue;
        }
        const lo = (-edge - from) / delta, hi = (edge - from) / delta;
        enter = Math.max(enter, Math.min(lo, hi));
        exit = Math.min(exit, Math.max(lo, hi));
        if (enter > exit) return true;
    }
    return false;
}

function inside(room: SpaceRoom, p: Point, padding: number) {
    return Math.abs(p.x) <= room.width / 2 - padding && Math.abs(p.z) <= room.depth / 2 - padding;
}

export function sceneItemFits(room: SpaceRoom, item: SpaceItem) {
    return item.y + itemDimensions(item)[2] * item.scale <= (room.height ?? 3.1) + .001 &&
        footprintCorners(item, 0).every(corner => inside(room, corner, -.001));
}

const walkingPadding = .17;

export function sceneClear(room: SpaceRoom, a: Point, b: Point, ignore: ReadonlySet<string> = new Set()) {
    if (b.z > room.depth / 2 - .08 || a.z > room.depth / 2 - .08) {
        const { x, z, width, swing } = sceneDoor(room);
        if (!inside(room, a, .08) && Math.abs(a.x - x) > width / 2 - walkingPadding) return false;
        if (!inside(room, b, .08) && Math.abs(b.x - x) > width / 2 - walkingPadding) return false;
        if (a.z !== b.z && (a.z - z) * (b.z - z) <= 0) {
            const crossing = a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z);
            if (Math.abs(crossing - x) > width / 2 - walkingPadding) return false;
        }
        // Open swing leaf occupies the hinge side of the entrance.
        const hingeX = x + (swing === 'right' ? 1 : -1) * width / 2;
        if (!clearsItem(a, b, { id: '', name: '', kind: 'picture', x: hingeX, y: 0, z: z - .48 * width, rotation: 90, scale: width / .41 }, .13)) return false;
    } else if (!inside(room, a, .08) || !inside(room, b, .08)) return false;
    return room.items.every(item => ignore.has(item.id) || !walkingObstacle(item) || clearsItem(a, b, item, walkingPadding));
}

export function sceneWalkAnchors(room: SpaceRoom, point: Point, nearby?: ReadonlySet<string>, lastClear?: Point) {
    if (sceneClear(room, point, point)) return [point];
    const obstacles = room.items.filter(item => walkingObstacle(item) && !clearsItem(point, point, item, walkingPadding));
    if (!obstacles.length || nearby && obstacles.some(item => !nearby.has(item.id))) return [];
    const leaving = new Set(obstacles.map(item => item.id));
    const boxes = obstacles.map(item => {
        const [width, depth] = footprint(item, walkingPadding + .045);
        const local = scenePoint({ x: 0, z: 0 }, -item.rotation, point.x - item.x, point.z - item.z);
        return { item, local, width, depth };
    });
    const directions = new Set([...Array.from({ length: 12 }, (_, i) => i * 30),
        ...obstacles.flatMap(item => [0, 90, 180, 270].map(offset => (360 + offset + item.rotation) % 360))]);
    const edgePoints = [...directions].map(angle => {
        const x = Math.cos(radians(angle)), z = Math.sin(radians(angle));
        // Exit all footprints that already contain the camera, including an overlapping seat and table.
        const step = Math.max(...boxes.map(({ item, local, width, depth }) => {
            const axis = scenePoint({ x: 0, z: 0 }, -item.rotation, x, z);
            const toX = Math.abs(axis.x) < .0001 ? Infinity : ((axis.x < 0 ? -width : width) - local.x) / axis.x;
            const toZ = Math.abs(axis.z) < .0001 ? Infinity : ((axis.z < 0 ? -depth : depth) - local.z) / axis.z;
            return Math.min(toX, toZ);
        }));
        return { x: point.x + x * step, z: point.z + z * step };
    });
    if (lastClear) edgePoints.push(lastClear);
    return edgePoints.filter(anchor => sceneClear(room, anchor, anchor) && sceneClear(room, point, anchor, leaving))
        .sort((a, b) => distance(point, a) - distance(point, b));
}

export function sceneSightClear(room: SpaceRoom, pose: ScenePose, id: string) {
    return room.items.every(item => {
        if (id === item.id || (!itemVariant(item) && !floorFurniture.has(item.kind))) return true;
        const upper = item.y + itemDimensions(item)[2] * item.scale;
        for (let index = 0; index < 13; index++) {
            const t = index / 13;
            const [ex, ey, ez] = pose.eye, [tx, ty, tz] = pose.target;
            const y = ey + (ty - ey) * t;
            if (y <= item.y + .015 || y >= upper - .018) continue;
            const point = { x: ex + (tx - ex) * t, z: ez + (tz - ez) * t };
            if (!clearsItem(point, point, item, -.008)) return false;
        }
        return true;
    });
}

function indoorPath(room: SpaceRoom, start: Point, end: Point, ignore: ReadonlySet<string>): Point[] | undefined {
    if (sceneClear(room, start, end, ignore)) return [end];
    const nodes = [start, end];
    for (const item of room.items) {
        if (ignore.has(item.id) || !walkingObstacle(item)) continue;
        const [w, d] = footprint(item, walkingPadding + .045);
        for (const x of [-w, w]) for (const z of [-d, d]) {
            const point = scenePoint(item, item.rotation, x, z);
            if (inside(room, point, .08) && sceneClear(room, point, point, ignore)) nodes.push(point);
        }
    }
    const costs = nodes.map(() => Infinity), previous = nodes.map(() => -1), visited = new Set<number>();
    costs[0] = 0;
    for (let step = 0; step < nodes.length; step++) {
        let from = -1;
        for (let i = 0; i < nodes.length; i++) if (!visited.has(i) && (from < 0 || costs[i] < costs[from])) from = i;
        if (from < 0 || !Number.isFinite(costs[from])) break;
        if (from === 1) {
            const path = [];
            for (let current = 1; current > 0; current = previous[current]) path.unshift(nodes[current]);
            return path;
        }
        visited.add(from);
        for (let i = 1; i < nodes.length; i++) {
            if (visited.has(i)) continue;
            const cost = costs[from] + distance(nodes[from], nodes[i]);
            if (cost < costs[i] && sceneClear(room, nodes[from], nodes[i], ignore)) {
                costs[i] = cost;
                previous[i] = from;
            }
        }
    }
}

export function sceneRoute(room: SpaceRoom, start: Point, end: Point, ignore: ReadonlySet<string>, via: Point[] = []) {
    const door = sceneDoor(room);
    const threshold = { x: door.x, z: door.z - .36 };
    const stops = [...(start.z > door.z ? [threshold] : []), ...via, ...(end.z > door.z ? [threshold] : []), end];
    const path: Point[] = [];
    let from = start;
    for (const to of stops) {
        const segment = indoorPath(room, from, to, ignore);
        if (!segment) return undefined;
        path.push(...segment);
        from = to;
    }
    return path;
}

export function sceneRoomOverview(room: SpaceRoom): { target: ScenePose['target']; field: number } {
    const preferred = room.items.find(item => item.kind === 'desk' || item.kind === 'table' || item.kind === 'window');
    const tabletop = preferred?.kind === 'table' && itemVariant(preferred) ? sceneSurfaceHeight(preferred) : undefined;
    const lowTable = tabletop !== undefined && tabletop < sceneDimensions.table[2];
    return {
        target: [(preferred?.x ?? .1) * .33, lowTable ? tabletop + .24 : 1.31, preferred?.z ?? -room.depth * .34],
        field: lowTable ? 84 : 62,
    };
}

// Sample the door-side view without creating a renderer. Intersections use the
// same oriented item bounds as the walking and close-up layout.
export function sceneEntranceObjects(room: SpaceRoom, doorStyle: SpaceDesign['door']) {
    const { pose } = sceneView(room, 'room');
    const [ex, ey, ez] = pose.eye;
    const [tx, ty, tz] = pose.target;
    const forward = Math.hypot(tx - ex, tz - ez);
    const total = Math.hypot(forward, ty - ey);
    if (forward < .05 || tz >= ez) return [];
    const fx = (tx - ex) / forward, fz = (tz - ez) / forward;
    const pitchCos = forward / total, pitchSin = (ty - ey) / total;
    const horizontal = Math.tan(radians(sceneRoomOverview(room).field / 2));
    const vertical = horizontal / .85;
    const boxes = room.items.map(item => {
        const [width, depth, height] = itemDimensions(item).map(size => size * item.scale);
        const angle = radians(item.rotation), cos = Math.cos(angle), sin = Math.sin(angle);
        return { item, width, depth, height, cos, sin };
    });
    const blockers = boxes.filter(({ item, height }) => height > .18 &&
        (solidFurniture(item) || item.kind === 'monitor' || item.kind === 'laptop'));
    if (doorStyle === 'wood') {
        const door = sceneDoor(room);
        const hinge = door.x + (door.swing === 'right' ? 1 : -1) * door.width / 2;
        blockers.push({ item: { id: '', kind: 'custom', name: '', x: hinge, y: 0, z: door.z - door.width / 2, rotation: 0, scale: 1 },
            width: .08, depth: door.width, height: Math.min(room.height ?? 3.1, 2.25), cos: 1, sin: 0 });
    }
    function firstHit(box: typeof boxes[number], x: number, y: number, z: number) {
        const { item, cos, sin, width, height, depth } = box;
        const ox = ex - item.x, oz = ez - item.z;
        let enter = 0, exit = 1;
        for (const [origin, delta, low, high] of [
            [ox * cos - oz * sin, x * cos - z * sin, -width / 2, width / 2],
            [ey - item.y, y, 0, height],
            [ox * sin + oz * cos, x * sin + z * cos, -depth / 2, depth / 2],
        ]) {
            if (Math.abs(delta) < .0001) {
                if (origin < low || origin > high) return Infinity;
                continue;
            }
            const a = (low - origin) / delta, b = (high - origin) / delta;
            enter = Math.max(enter, Math.min(a, b));
            exit = Math.min(exit, Math.max(a, b));
            if (enter > exit) return Infinity;
        }
        return enter;
    }
    return boxes.flatMap(box => {
        const { item, width, depth, height } = box;
        const samples = [[0, .55, 0], [0, .87, 0], [-.37, .55, 0], [.37, .55, 0], [0, .55, -.37], [0, .55, .37]];
        for (const [sx, sy, sz] of samples) {
            const point = scenePoint(item, item.rotation, sx * width, sz * depth);
            const x = point.x - ex, y = item.y + sy * height - ey, z = point.z - ez;
            const along = x * fx + z * fz;
            const ahead = along * pitchCos + y * pitchSin;
            const across = -x * fz + z * fx;
            if (ahead <= .10 || Math.abs(across) > ahead * horizontal ||
                Math.abs(y * pitchCos - along * pitchSin) > ahead * vertical) continue;
            const hit = firstHit(box, x, y, z);
            if (!Number.isFinite(hit)) continue;
            if (blockers.some(blocker => blocker !== box && firstHit(blocker, x, y, z) < hit - .001)) continue;
            const side = across < -ahead * horizontal * .23 ? '左侧' : across > ahead * horizontal * .23 ? '右侧' : '前方';
            const prominence = Math.max(width * height, depth * height, width * depth) / Math.max(.6, ahead) ** 2;
            return [{ item, side, prominence } as const];
        }
        return [];
    }).sort((a, b) => b.prominence - a.prominence);
}

export function sceneView(room: SpaceRoom, focus: string, seatedAt?: SpaceItem) {
    const door = sceneDoor(room);
    const item = room.items.find(entry => entry.id === focus);
    if (!item) {
        const outside = focus === 'door';
        const target = outside ? [door.x, 1.28, door.z] as const : sceneRoomOverview(room).target;
        const pose: ScenePose = { eye: outside ? [door.x, 1.58, door.z + 1.35] : [door.x, 1.58, door.z - .45], target };
        return { pose, ignored: new Set<string>(), via: [] as Point[] };
    }

    const parent = room.items.find(entry => entry.id === item.parentId);
    const angle = item.rotation + (item.camera?.angle ?? 0);
    const variant = itemVariant(item);
    const near = nearObjects.has(item.kind) || Boolean(item.parentId && variant && !variant.solid);
    const sitting = ['desk', 'table', 'chair', 'sofa'].includes(item.kind);
    const device = ['laptop', 'monitor'].includes(item.kind);
    const stand = parent ?? item;
    const [width, depth, height] = itemDimensions(item);
    const reach = depth * item.scale / 2 + .41;
    const defaultDistance = near ? .50 : sitting ? (item.kind === 'chair' || item.kind === 'sofa' ? .1 : .72) : device ? .8 : Math.max(.66, reach);
    const clearance = variant?.solid && !item.parentId ? Math.max(defaultDistance, reach) : defaultDistance;
    const behind = item.camera?.distance ?? clearance;
    const eyeHeight = item.camera ? item.y + item.camera.height : near ? item.y + .63 : device ? item.y + .60 : sitting ? 1.17 : 1.56;
    const targetHeight = item.y + (near ? height * .67 : device ? height * .58 : sitting ? height * (item.kind === 'desk' || item.kind === 'table' ? 1.27 : 1.05) : height * .57) * item.scale;
    const ignored = new Set<string>();
    if (!variant?.solid || item.parentId) ignored.add(item.id);
    // The seat can receive the viewpoint after the approach. The walk keeps the table solid.
    const seatAnchor = seatedAt ?? stand;
    const seat = room.items.find(entry => entry.kind === 'chair' && !entry.parentId && distance(entry, seatAnchor) < 1.25);
    if (seat && (near || sitting || device)) ignored.add(seat.id);
    const candidates = wallObjects.has(item.kind) ? [0, -.35, .35] : [0, -.42, .42, -.85, .85, 1.25, -1.25];
    const poseFor = (side: number): ScenePose => {
        const eye = scenePoint(item, angle, side * Math.max(.65, variant ? width * item.scale : width), behind + Math.abs(side) * .14);
        const target = item.kind === 'book' ? scenePoint(item, item.rotation, -width * item.scale / 2, 0) : item;
        return { eye: [eye.x, eyeHeight, eye.z], target: [target.x, targetHeight, target.z] };
    };
    return { pose: poseFor(0), alternatives: candidates.slice(1).map(poseFor), ignored, via: item.camera?.via ?? [] };
}

export function sceneMoveProblem(room: SpaceRoom, id: string, x: number, z: number, doorStyle?: string) {
    const moving = room.items.find(item => item.id === id);
    if (!moving) return '找不到要移动的物件。';
    const moved = sceneShiftItems(room.items, id, x, z);
    if (moved.some((item, index) => item !== room.items[index] && !inside(room, item, 0))) return '物件越过了墙面。';
    if (moved.some((item, index) => item !== room.items[index] && item.variant && !sceneItemFits(room, item))) return '物件越过了房间边界。';
    if (solidFurniture(moving) && !moving.parentId) {
        const next = { ...moving, x, z };
        const corners = footprintCorners(next, 0);
        if (corners.some(corner => !inside(room, corner, .015))) return '家具碰到了墙面。';
        const overlaps = (a: SpaceItem, b: SpaceItem) => {
            const sides = footprintCorners(a, -.012);
            return sides.some((point, i) => !clearsItem(point, sides[(i + 1) % sides.length], b, -.012)) || !clearsItem(b, b, a, -.012);
        };
        const sameHeight = (item: SpaceItem) => item.variant || moving.variant
            ? item.y < next.y + itemDimensions(next)[2] * next.scale - .012 &&
                next.y < item.y + itemDimensions(item)[2] * item.scale - .012
            : Math.abs(item.y - moving.y) < .35;
        const overlapping = room.items.find(item => item.id !== id && !item.parentId && solidFurniture(item) && sameHeight(item) && overlaps(next, item) && !overlaps(moving, item));
        if (overlapping) return `这件家具会碰到「${overlapping.name}」。`;
        const changedRoom = { ...room, items: moved };
        const entrance = sceneView(changedRoom, 'door').pose.eye;
        const overview = sceneView(changedRoom, 'room').pose.eye;
        const start = { x: entrance[0], z: entrance[2] }, end = { x: overview[0], z: overview[2] };
        if (!sceneRoute(changedRoom, start, end, new Set())) return '这件家具会挡住门口。';
        if (doorStyle !== 'paper') {
            const door = sceneDoor(room);
            const hingeX = door.x + (door.swing === 'right' ? 1 : -1) * door.width / 2;
            for (let i = 0; i <= 8; i++) {
                const angle = i * Math.PI / 16;
                const tip = { x: hingeX + (door.x - hingeX) * 2 * Math.cos(angle), z: door.z - door.width * Math.sin(angle) };
                if (!clearsItem({ x: hingeX, z: door.z }, tip, next, .06)) return '这件家具会挡住门扇。';
            }
        }
        for (const item of moved) {
            if (!item.variant && (item.kind === 'rug' || item.kind === 'custom')) continue;
            const view = sceneView(changedRoom, item.id);
            const reachable = [view.pose, ...view.alternatives ?? []].some(({ eye }) => sceneRoute(changedRoom, end, { x: eye[0], z: eye[2] }, view.ignored, view.via));
            if (!reachable) {
                const oldView = sceneView(room, item.id);
                const wasReachable = [oldView.pose, ...oldView.alternatives ?? []].some(({ eye }) => sceneRoute(room, end, { x: eye[0], z: eye[2] }, oldView.ignored, oldView.via));
                if (wasReachable) return `这次移动会挡住通往「${item.name}」的路线。`;
            }
        }
    }
}
