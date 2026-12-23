import * as T from 'three';
import type { SpaceRoom } from '../../utils/personalSpace/model';
import { sceneClear, sceneDoor, sceneRoute, sceneSightClear, sceneSurfaceHeight, sceneView, sceneWalkAnchors, type ScenePose } from './sceneLayout';

const horizontal = (v: T.Vector3) => ({ x: v.x, z: v.z });

export function cameraPose(pose: ScenePose) {
    return { eye: new T.Vector3(...pose.eye), target: new T.Vector3(...pose.target) };
}

function nearbyCameraFurniture(room: SpaceRoom, id: string, height: number) {
    const ignored = sceneView(room, id).ignored;
    const visited = new Set<string>();
    let item = room.items.find(piece => piece.id === id);
    while (item && !visited.has(item.id)) {
        visited.add(item.id);
        const parentId: string | undefined = item.parentId;
        const parent = room.items.find(piece => piece.id === parentId);
        if (!parent || height <= sceneSurfaceHeight(parent) + .08) break;
        ignored.add(parent.id);
        item = parent;
    }
    return ignored;
}

export function sceneCamera(room: SpaceRoom, from: string, to: string, position: T.Vector3, lastClear?: T.Vector3) {
    const previous = room.items.find(item => item.id === from);
    const item = room.items.find(entry => entry.id === to);
    const parent = room.items.find(entry => entry.id === item?.parentId);
    const lastParent = room.items.find(entry => entry.id === previous?.parentId);
    const view = sceneView(room, to);
    const origin = horizontal(position);
    const starts = sceneWalkAnchors(room, origin, undefined, lastClear && horizontal(lastClear));

    for (const candidate of [view.pose, ...view.alternatives ?? []]) {
        if (item && !sceneSightClear(room, candidate, item.id)) continue;
        const pose = cameraPose(candidate);
        const end = horizontal(pose.eye);
        const sameStation = parent && (parent.id === from || lastParent?.id === parent.id) || lastParent?.id === to;
        const station = parent ?? lastParent;
        if (sameStation && station && Math.min(position.y, pose.eye.y) > sceneSurfaceHeight(station) + .17 &&
            position.distanceTo(pose.eye) < 1.45 && sceneClear(room, origin, end, new Set([station.id]))) {
            return { ...pose, path: [position.clone(), pose.eye], close: true };
        }
        const ends = sceneWalkAnchors(room, end, nearbyCameraFurniture(room, to, pose.eye.y));
        for (const start of starts) for (const anchor of ends) {
            const route = sceneRoute(room, start, anchor, new Set(), view.via);
            if (!route) continue;
            const points = [position.clone()];
            if (start !== origin) points.push(new T.Vector3(start.x, Math.max(1.45, position.y), start.z));
            const walking = route.slice(0, -1).map(point => new T.Vector3(point.x, 1.58, point.z));
            points.push(...walking);
            if (anchor !== end) points.push(new T.Vector3(anchor.x, Math.max(1.45, pose.eye.y), anchor.z));
            else if (!walking.length && Math.hypot(pose.eye.x - position.x, pose.eye.z - position.z) > 1.35 && pose.eye.y < 1.41) {
                points.push(new T.Vector3(start.x, 1.58, start.z).lerp(new T.Vector3(end.x, 1.58, end.z), .72));
            }
            points.push(pose.eye);
            return { ...pose, path: points, close: position.distanceTo(pose.eye) < .9 };
        }
    }
    // If a refurnished room no longer leads to the doorway overview, a visitor
    // can still put the object down and return to a free standing spot nearby.
    if (to === 'room' && from !== 'door' && starts.length) {
        const anchor = starts[0];
        const eye = new T.Vector3(anchor.x, 1.58, anchor.z);
        const { target } = cameraPose(view.pose);
        return { eye, target, path: [position.clone(), eye], close: true };
    }
}

export function cameraPath(room: SpaceRoom, points: T.Vector3[]) {
    const total = points.slice(1).reduce((length, point, i) => length + point.distanceTo(points[i]), 0);
    if (total < .0002) return () => points[points.length - 1];
    if (points.length > 2) {
        const curve = new T.CatmullRomCurve3(points, false, 'centripetal');
        const samples = curve.getSpacedPoints(44);
        if (samples.slice(1).every((point, i) => sceneClear(room, horizontal(samples[i]), horizontal(point)))) return (t: number) => curve.getPointAt(t);
    }
    return (t: number) => {
        let distance = total * t;
        for (let i = 1; i < points.length; i++) {
            const length = points[i - 1].distanceTo(points[i]);
            if (distance <= length && length > 0) return points[i - 1].clone().lerp(points[i], Math.max(0, distance / length));
            distance -= length;
        }
        return points[points.length - 1];
    };
}

export function editorPose(room: SpaceRoom, aspect: number) {
    const span = Math.max(room.width, room.depth);
    const z = sceneDoor(room).z;
    return cameraPose({ eye: [span * .32, span * (aspect < .85 ? 1.37 : .96), z + span * .51], target: [0, .48, -.2] });
}
