import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SceneProps, SpaceItem, SpaceRoom } from '../../utils/personalSpace/model';
import { readSpaceImageUrl } from '../../utils/personalSpace/designMedia';
import { getSpaceItemVariant } from '../../utils/personalSpace/itemVariants';
import { itemDimensions, sceneDimensions, sceneDoor } from './sceneLayout';
import { buildFurnishing } from './sceneFurnishings';
import { bookTexture, clothTexture, outdoorsTexture, paintedTexture, roomRandom, screenTexture, woodTexture } from './sceneTextures';

type Material = T.Material;
type Group = T.Object3D;

const wood = '#ba8c65';
const darkWood = '#906c54';
const brass = '#bb9557';
const ink = '#3b4240';
const cream = '#f5e5c7';
const green = '#64754a';
const steel = '#a8a9a7';
const books = ['#7a634c', '#8f685a', '#777b60', '#8b927d', '#d4bc90', '#b18e69', '#5c726f', '#8d946b', '#9c6d61'];

function palette(theme: SceneProps['theme']) {
    if (theme === 'ancient') return { wall: '#dfd4b8', floor: '#b28d64', trim: '#82674e', ambient: '#eae8d5', space: '#b3aa90' };
    if (theme === 'office') return { wall: '#dfdfd3', floor: '#ad9c85', trim: '#9c8b72', ambient: '#edf0e8', space: '#b4bdb2' };
    if (theme === 'fantasy') return { wall: '#535c6c', floor: '#656379', trim: '#535564', ambient: '#c2d4f1', space: '#535d72' };
    return { wall: '#ecdfca', floor: '#bd946f', trim: '#a7886c', ambient: '#ede6d2', space: '#beb29e' };
}

export function meshRoom(room: SpaceRoom, theme: SceneProps['theme'], doorStyle: SceneProps['door'], edited: boolean, refresh: () => void, locked = false) {
    const root = new T.Scene();
    const paints = new Map<string, T.Texture>();
    const pendingImages = new Map<string, Set<T.MeshStandardMaterial>>();
    const materials = new Map<string, Material>();
    const geometries = new Set<T.BufferGeometry>();
    const objects = new Map<string, T.Group>();
    const bookCovers = new Map<string, { hinge: T.Group; paper: T.Group; pages: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>[]; turn: T.Group; turningPaper: T.MeshStandardMaterial }>();
    const lamps = new Map<string, { light: T.PointLight; intensity: number; showGlow: (on: boolean) => void }>();
    const boxGeometry = new T.BoxGeometry();
    const ballGeometry = new T.SphereGeometry(1, 18, 12);
    const planeGeometry = new T.PlaneGeometry();
    geometries.add(boxGeometry).add(ballGeometry).add(planeGeometry);
    let alive = true;

    function paint(key: string, make: () => T.Texture) {
        const existing = paints.get(key);
        if (existing) return existing;
        const texture = make();
        paints.set(key, texture);
        return texture;
    }

    function finish(color: string, texture?: T.Texture) {
        const key = `${color}:${texture?.uuid ?? ''}`;
        let material = materials.get(key);
        if (!material) {
            material = new T.MeshStandardMaterial({ color, map: texture, roughness: .85 });
            materials.set(key, material);
        }
        return material;
    }
    function furnishingMaterial(settings: T.MeshStandardMaterialParameters) {
        const material = new T.MeshStandardMaterial(settings);
        materials.set(material.uuid, material);
        return material;
    }

    const grain = paint('grain', () => woodTexture());
    const woven = paint('woven', () => clothTexture());
    const timber = (color = wood) => finish(color, grain);
    const mat = (input: string | Material) => typeof input === 'string' ? finish(input) : input;
    function volume(container: Group, geometry: T.BufferGeometry, style: string | Material, x: number, y: number, z: number) {
        const mesh = new T.Mesh(geometry, mat(style));
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        container.add(mesh);
        return mesh;
    }
    function box(container: Group, style: string | Material, x: number, y: number, z: number, w: number, h: number, d: number, round = 0) {
        if (round > 0) {
            const geometry = new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2, h / 2, d / 2));
            geometries.add(geometry);
            return volume(container, geometry, style, x, y, z);
        }
        const mesh = volume(container, boxGeometry, style, x, y, z);
        mesh.scale.set(w, h, d);
        return mesh;
    }
    function disk(container: Group, style: string | Material, x: number, y: number, z: number, r1: number, r2: number, height: number, hollow = false) {
        const geometry = new T.CylinderGeometry(r1, r2, height, 20, 1, hollow);
        geometries.add(geometry);
        return volume(container, geometry, style, x, y, z);
    }
    function oval(container: Group, style: string | Material, x: number, y: number, z: number, w: number, h: number, d: number) {
        const mesh = volume(container, ballGeometry, style, x, y, z);
        mesh.scale.set(w / 2, h / 2, d / 2);
        return mesh;
    }
    function rod(container: Group, style: string | Material, start: number[], end: number[], radius: number, tapered = false) {
        const a = new T.Vector3(start[0], start[1], start[2]), b = new T.Vector3(end[0], end[1], end[2]), delta = b.clone().sub(a);
        const center = a.lerp(b, .5);
        const mesh = disk(container, style, center.x, center.y, center.z, radius, tapered ? radius * .58 : radius, delta.length());
        mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
        return mesh;
    }
    function plane(container: Group, style: string | Material, x: number, y: number, z: number, w: number, h: number, flat = false) {
        const mesh = volume(container, planeGeometry, style, x, y, z);
        mesh.castShadow = false;
        mesh.scale.set(w, h, 1);
        if (flat) mesh.rotation.x = -Math.PI / 2;
        return mesh;
    }
    function group(container: Group, x = 0, y = 0, z = 0) {
        const node = new T.Group();
        node.position.set(x, y, z);
        container.add(node);
        return node;
    }
    function image(style: Material, source: string | undefined) {
        const url = readSpaceImageUrl(source);
        if (!url || !(style instanceof T.MeshStandardMaterial)) return;
        const current = paints.get(url);
        if (current) { style.map = current; style.needsUpdate = true; return; }
        const waiting = pendingImages.get(url);
        if (waiting) { waiting.add(style); return; }
        const listeners = new Set([style]);
        pendingImages.set(url, listeners);
        new T.TextureLoader().load(url, texture => {
            if (!alive) { texture.dispose(); return; }
            pendingImages.delete(url);
            texture.colorSpace = T.SRGBColorSpace;
            const source = texture.image as HTMLImageElement;
            const width = source.naturalWidth || source.width, height = source.naturalHeight || source.height;
            const ratio = Math.min(1, 1024 / Math.max(width, height));
            const map = ratio < 1 ? paintedTexture(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)), context => {
                context.drawImage(source, 0, 0, context.canvas.width, context.canvas.height);
            }) : texture;
            if (map !== texture) texture.dispose();
            paints.set(url, map);
            for (const material of listeners) { material.map = map; material.needsUpdate = true; }
            refresh();
        }, undefined, () => { pendingImages.delete(url); });
    }

    const color = palette(theme);
    const wall = room.wall ?? color.wall;
    const height = room.height ?? 3.1;
    const halfW = room.width / 2, halfD = room.depth / 2;
    const door = sceneDoor(room);
    const doorHeight = Math.min(2.38, height - .17);
    const night = room.light === 'night' || (!room.light && theme === 'fantasy');
    const sunset = room.light === 'sunset';
    root.background = new T.Color(color.space);

    root.add(new T.HemisphereLight(night ? '#a6bae3' : color.ambient, '#c7ac95', night ? 1.10 : 1.43));
    const cameraFill = new T.DirectionalLight('#e9f0f4', night ? .31 : .58);
    cameraFill.position.set(1.7, 4, 4);
    root.add(cameraFill);
    const windowItem = room.items.find(item => item.kind === 'window');
    const lightThroughDoor = !windowItem && room.items.some(item => getSpaceItemVariant(item.kind, item.variant));
    if (windowItem || lightThroughDoor) {
        const sun = new T.DirectionalLight(night ? '#9baacc' : sunset || lightThroughDoor ? '#ffd19b' : '#fff0ce', night ? .80 : 2.06);
        if (windowItem) {
            const rotation = windowItem.rotation * Math.PI / 180;
            const normal = new T.Vector3(Math.sin(rotation), 0, Math.cos(rotation));
            const center = new T.Vector3(windowItem.x, windowItem.y + .88 * windowItem.scale, windowItem.z);
            sun.position.copy(center).addScaledVector(normal, -4.9).add(new T.Vector3(1.8, 3.7, .3));
            sun.target.position.copy(center).addScaledVector(normal, 2.2).add(new T.Vector3(-1.4, -1.38, 0));
        } else {
            const center = new T.Vector3(door.x, doorHeight * .68, halfD);
            const direction = new T.Vector3(door.x > 0 ? 2.35 : -2.35, 1.92, 3.45);
            sun.position.copy(center).addScaledVector(direction, 1.45);
            sun.target.position.copy(center).addScaledVector(direction, -.73);
        }
        const shadowBound = Math.max(room.width, room.depth) * .64;
        Object.assign(sun.shadow.camera, { left: -shadowBound, right: shadowBound, bottom: -shadowBound, top: shadowBound, near: .15, far: 28 });
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.normalBias = .021;
        sun.shadow.bias = -.00035;
        sun.shadow.radius = 2.5;
        sun.castShadow = true;
        root.add(sun, sun.target);
    }

    function contact(node: Group, w: number, d: number) {
        const map = paint('contact', () => paintedTexture(128, 128, c => {
            const spread = c.createRadialGradient(64, 64, 4, 64, 64, 62);
            spread.addColorStop(0, 'rgba(46,33,26,.37)');
            spread.addColorStop(.65, 'rgba(46,33,26,.15)');
            spread.addColorStop(1, 'rgba(46,33,26,0)');
            c.fillStyle = spread;
            c.fillRect(0, 0, 128, 128);
        }));
        const shadow = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
        materials.set(`contact-${shadow.uuid}`, shadow);
        const mesh = plane(node, shadow, 0, .004, 0, w, d, true);
        mesh.raycast = () => undefined;
    }

    const finishWall = finish(wall, woven);
    const floor = plane(root, finish(room.floor ?? color.floor, paint('floor', () => woodTexture(true))), 0, 0, 0, room.width + .04, room.depth + .02, true);
    floor.position.y = -.002;
    plane(root, finish(color.floor, paint('floor', () => woodTexture(true))), 0, -.003, halfD + 1.68, room.width + 2.5, 3.38, true);

    function wallPanel(yaw: number, x: number, z: number, length: number, openings: { left: number; right: number; bottom: number; top: number }[], closed: boolean) {
        const node = group(root, x, 0, z);
        node.rotation.y = yaw;
        const boundaries = [...new Set([-length / 2, length / 2, ...openings.flatMap(opening => [opening.left, opening.right])])].sort((a, b) => a - b);
        for (let i = 1; i < boundaries.length; i++) {
            const a = boundaries[i - 1], b = boundaries[i], mid = (a + b) / 2;
            const holes = openings.filter(opening => opening.left < mid && mid < opening.right).sort((p, q) => p.bottom - q.bottom);
            let bottom = 0;
            for (const { bottom: top, top: next } of [...holes, { bottom: height, top: height }]) {
                if (top > bottom) {
                    box(node, finishWall, mid, (bottom + top) / 2, 0, b - a, top - bottom, .14);
                    if (bottom === 0) box(node, timber(color.trim), mid, .052, closed ? 0 : .082, b - a, .104, closed ? .19 : .035);
                }
                bottom = Math.max(bottom, next);
            }
        }
        box(node, timber(color.trim), 0, height - .065, .083, length, .10, .041);
        return node;
    }
    function windowHoles(yaw: number, x: number, z: number, length: number) {
        return room.items.filter(item => item.kind === 'window').flatMap(item => {
            const dx = item.x - x, dz = item.z - z;
            if (Math.abs(Math.sin(yaw) * dx + Math.cos(yaw) * dz) > .40) return [];
            const local = dx * Math.cos(yaw) - dz * Math.sin(yaw);
            const [w, , h] = sceneDimensions.window;
            const left = Math.max(-length / 2, local - w * item.scale * .49), right = Math.min(length / 2, local + w * item.scale * .49);
            if (right <= left || item.y >= height) return [];
            return [{ left, right, bottom: Math.max(0, item.y + .04 * item.scale), top: Math.min(height, item.y + h * item.scale - .04) }];
        });
    }
    wallPanel(0, 0, -halfD, room.width + .14, windowHoles(0, 0, -halfD, room.width + .14), false);
    wallPanel(Math.PI / 2, -halfW, 0, room.depth, windowHoles(Math.PI / 2, -halfW, 0, room.depth), false);
    wallPanel(-Math.PI / 2, halfW, 0, room.depth, windowHoles(-Math.PI / 2, halfW, 0, room.depth), false);
    const front = group(root, 0, 0, halfD);
    if (!edited) wallPanel(0, 0, halfD, room.width + .28, [{ left: door.x - door.width / 2, right: door.x + door.width / 2, bottom: 0, top: doorHeight }], true);
    const ceiling = box(root, '#e5dccb', 0, height + .045, 0, room.width, .087, room.depth);
    ceiling.castShadow = false;
    ceiling.visible = !edited;
    const doorTimber = timber(doorStyle === 'wood' ? '#bd8b5d' : theme === 'office' ? '#6c7972' : '#9b7956');
    for (const direction of [-1, 1]) box(front, doorTimber, door.x + direction * (door.width / 2 + .035), doorHeight / 2, 0, .078, doorHeight, .26, .012);
    box(front, doorTimber, door.x, doorHeight + .03, 0, door.width + .15, .081, .26, .013);
    box(front, timber('#b78c64'), door.x, .019, .014, door.width + .035, .038, .23, .007);
    const hingeSide = door.swing === 'right' ? 1 : -1;
    const pivot = group(front, door.x + hingeSide * door.width / 2);
    const leaf = group(pivot, -hingeSide * door.width / 2);
    leaf.userData.target = 'room';
    const dw = door.width - .035, dh = doorHeight - .06;
    if (doorStyle === 'wood') {
        box(leaf, doorTimber, 0, dh / 2 + .03, 0, dw, dh, .074, .009);
        for (const [center, panelHeight] of [[dh * .25, dh * .39], [dh * .74, dh * .41]]) {
            for (const side of [-1, 1]) {
                box(leaf, timber('#a77551'), 0, center, side * .036, dw - .20, panelHeight, .018, .016);
                box(leaf, timber('#c08c5f'), 0, center, side * .047, dw - .25, panelHeight - .052, .018, .013);
            }
        }
    } else {
        const transparent = doorStyle === 'glass' && !locked;
        const glass = new T.MeshStandardMaterial({ color: doorStyle === 'glass' ? '#b4cec6' : '#f5e2bb', transparent, opacity: transparent ? .54 : 1, roughness: .65, side: T.DoubleSide });
        materials.set('door-glass', glass);
        const glazed = box(leaf, glass, 0, dh / 2 + .03, 0, dw, dh, .024);
        glazed.castShadow = doorStyle === 'paper';
        for (const x of [-dw / 2 + .023, 0, dw / 2 - .023]) box(leaf, doorTimber, x, dh / 2 + .03, 0, .04, dh, .068, .006);
        for (let y = .044; y <= dh + .025; y += dh / (doorStyle === 'paper' ? 8 : 2)) box(leaf, doorTimber, 0, y, 0, dw, .042, .068, .006);
    }
    for (const side of [-1, 1]) {
        const handleX = -hingeSide * (dw / 2 - .143);
        box(leaf, brass, handleX, 1.045, side * .05, .076, .22, .026, .015);
        oval(leaf, '#cdb17b', handleX, 1.10, side * .088, .083, .078, .061);
        box(leaf, '#cfad70', handleX + hingeSide * .07, 1.102, side * .103, .18, .035, .041, .016);
    }
    if (doorStyle === 'wood') {
        const x = -hingeSide * (dw / 2 - .14);
        rod(leaf, '#675948', [x, 1.04, .10], [x + .01, .795, .09], .007);
        oval(leaf, brass, x + .01, .795, .091, .034, .04, .028);
        for (let i = 0; i < 5; i++) oval(leaf, i % 2 ? '#89956b' : '#657750', x - .038 + .019 * i, .711 + Math.abs(i - 2) * .011, .092, .023, .155, .022).rotation.z = (i - 2) * .18;
    }

    function plant(node: Group, color?: string, small = false) {
        const foliage = color ?? green;
        disk(node, small ? '#b28264' : '#b68c72', 0, .086, 0, .124, .088, .172);
        disk(node, '#ccaa8c', 0, .167, 0, .13, .125, .024);
        disk(node, '#72604f', 0, .181, 0, .105, .106, .009);
        const rng = roomRandom(539);
        for (let stem = 0; stem < (small ? 6 : 10); stem++) {
            const angle = stem * 2.40;
            const x = Math.cos(angle) * (.08 + rng() * .155), z = Math.sin(angle) * (.08 + rng() * .155), y = .35 + rng() * .31;
            rod(node, '#687c4c', [0, .18, 0], [x, y, z], .006);
            for (let i = 0; i < 3; i++) {
                const side = i % 2 ? -1 : 1;
                const f = .55 + .22 * i;
                const blade = oval(node, [foliage, '#889562', '#9c9f70'][i], x * f + side * .044, .18 + (y - .18) * f, z * f + side * .028, .145 - i * .017, .032, .075);
                blade.rotation.set(.20 + i * .38, angle, side * .4);
            }
        }
    }

    function window(node: Group, item: SpaceItem) {
        const [w, , h] = sceneDimensions.window;
        const frame = timber(item.color ?? (theme === 'ancient' ? darkWood : '#a38972'));
        const backdrop = new T.MeshBasicMaterial({ map: paint('window', () => outdoorsTexture(theme, night)) });
        materials.set(`window-${item.id}`, backdrop);
        plane(node, backdrop, 0, h / 2, -.36, w * 1.51, h * 1.47);
        if (item.image) {
            const override = new T.MeshStandardMaterial({ emissive: '#b9d4d5', emissiveIntensity: .32 });
            materials.set(`window-image-${item.id}`, override);
            image(override, item.image);
            plane(node, override, 0, h / 2, -.096, w, h);
        }
        const divisions = theme === 'ancient' ? 5 : 3;
        for (let i = 0; i <= divisions; i++) box(node, frame, w * (i / divisions - .5), h / 2, .015, i === 0 || i === divisions ? .084 : .044, h, .115, .006);
        for (let i = 0; i <= divisions; i++) box(node, frame, 0, h * i / divisions, .022, w + .086, i === 0 || i === divisions ? .082 : .041, .116, .005);
        box(node, timber('#bba088'), 0, -.021, .105, w + .215, .058, .29, .012);
        if (theme === 'home') {
            rod(node, brass, [-w / 2 - .15, h + .09, .16], [w / 2 + .15, h + .09, .16], .019);
            for (const side of [-1, 1]) {
                const vertices: number[] = [], uvs: number[] = [], indices: number[] = [];
                const folds = 32;
                for (let j = 0; j <= 3; j++) for (let i = 0; i <= folds; i++) {
                    const u = i / folds, v = j / 3;
                    const bunch = 1 - .34 * Math.sin(v * Math.PI);
                    vertices.push(side * (w / 2 - .28 * u * bunch + .05), h + .07 - v * (h + .22) + v * Math.sin(u * 26) * .021, .14 + Math.sin(u * 33 + v * .8) * .039);
                    uvs.push(u, v);
                    if (j && i) {
                        const q = j * (folds + 1) + i;
                        indices.push(q, q - 1, q - folds - 2, q, q - folds - 2, q - folds - 1);
                    }
                }
                const shape = new T.BufferGeometry();
                shape.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
                shape.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
                shape.setIndex(indices);
                shape.computeVertexNormals();
                geometries.add(shape);
                const linen = new T.MeshStandardMaterial({ color: '#f3e5cd', map: woven, side: T.DoubleSide, roughness: 1 });
                materials.set(`curtain-${item.id}-${side}`, linen);
                volume(node, shape, linen, 0, 0, 0);
            }
        }
    }

    function desk(node: Group, item: SpaceItem, w: number, d: number, h: number) {
        const frame = timber(item.color ?? (theme === 'ancient' ? darkWood : wood));
        box(node, frame, 0, h - .033, 0, w, .066, d, .022);
        for (const side of [-1, 1]) {
            for (const edge of [-1, 1]) box(node, frame, side * (w / 2 - .095), (h - .065) / 2, edge * (d / 2 - .078), .070, h - .067, .070, .008);
            box(node, frame, side * (w / 2 - .091), h - .109, 0, .063, .091, d - .09, .008);
        }
        box(node, frame, 0, h - .12, -d / 2 + .059, w - .17, .13, .06, .01);
        if (item.kind === 'desk') {
            box(node, frame, 0, h - .112, d / 2 - .039, w - .12, .098, .096, .008);
            for (const x of [-w * .32, 0, w * .32]) {
                box(node, timber('#b68563'), x, h - .109, d / 2 + .014, w * .29, .08, .032, .009);
                box(node, brass, x, h - .109, d / 2 + .04, .067, .016, .016, .008);
            }
        }
        const art = item.image && new T.MeshStandardMaterial({ color: '#ffffff' });
        if (art) {
            materials.set(`art-${item.id}`, art);
            image(art, item.image);
            plane(node, art, 0, h + .001, 0, w - .04, d - .04, true);
        }
        contact(node, w + .34, d + .37);
    }

    function shelf(node: Group, item: SpaceItem, w: number, d: number, h: number) {
        const frame = timber(item.color ?? '#937152');
        box(node, timber('#8c6a51'), 0, h / 2, -d / 2 + .036, w, h, .07, .009);
        for (const x of [-w / 2, w / 2]) box(node, frame, x, h / 2, 0, .065, h, d + .045, .009);
        const rng = roomRandom(105);
        for (const [row, y] of [.17, .56, .95, 1.34, 1.73, 2.064].entries()) {
            box(node, frame, 0, y - .021, 0, w + .035, .043, d + .055, .009);
            if (row === 5) continue;
            let x = -w / 2 + .09;
            for (let i = 0; i < 14 && x < w / 2 - .14; i++) {
                const bw = .046 + rng() * .059, bh = .158 + rng() * .148, bd = .11 + rng() * .09;
                const spine = group(node, x + bw / 2, y + bh / 2, .11 - bd / 2 + rng() * .06);
                const color = books[Math.floor(rng() * books.length)];
                box(spine, color, 0, 0, 0, bw, bh, bd, .005);
                for (const yy of [-bh * .34, bh * .35]) box(spine, '#bdac88', 0, yy, bd / 2 + .0005, bw * .78, .007, .002);
                if (i % 4 === 0) box(spine, '#c4b291', 0, bh * .10, bd / 2 + .002, bw * .54, .035, .003);
                x += bw + .009 + (i % 5 === 0 ? rng() * .069 : 0);
            }
        }
        contact(node, w + .28, d + .28);
    }

    function seating(node: Group, item: SpaceItem, w: number, d: number) {
        const upholstered = item.kind === 'sofa';
        const frame = timber(item.color && !upholstered ? item.color : darkWood);
        for (const x of [-w * .37, w * .37]) for (const z of [-d * .31, d * .31]) {
            rod(node, frame, [x * 1.14, .01, z * 1.25], [x, upholstered ? .34 : .45, z], upholstered ? .036 : .028, true);
        }
        if (!upholstered) {
            box(node, frame, 0, .443, 0, w * .86, .074, d * .79, .040);
            box(node, frame, 0, .94, d * .32, w * .92, .102, .063, .025);
            for (let i = -3; i <= 3; i++) rod(node, frame, [i * w * .109, .47, d * .31], [i * w * .134, .92, d * .32], i === -3 || i === 3 ? .026 : .013);
            for (const z of [-d * .31, d * .31]) rod(node, frame, [-w * .37, .196, z], [w * .37, .196, z], .017);
        } else {
            const fabric = finish(item.color ?? '#758057', woven);
            box(node, fabric, 0, .35, 0, w, .25, d, .10);
            box(node, finish('#8a936b', woven), 0, .452, -.01, w * .71, .136, d * .73, .055);
            box(node, fabric, 0, .685, -d * .34, w * .86, .46, .23, .10).rotation.x = -.13;
            for (const x of [-w * .42, w * .42]) box(node, fabric, x, .515, -.02, w * .22, .20, d * .90, .09);
            const throwColor = finish('#f1dfbe', woven);
            box(node, throwColor, w * .43, .626, -.10, .26, .031, .39, .012);
            const tuck = box(node, throwColor, w * .46, .49, -.29, .24, .26, .038, .014);
            tuck.rotation.x = -.18;
            for (let i = 0; i < 12; i++) rod(node, '#e8d4b1', [w * .355 + i * .018, .37, -.294], [w * .355 + i * .018, .31 + .016 * (i % 3), -.313], .0042);
        }
        contact(node, w + .3, d + .2);
    }

    function book(node: Group, item: SpaceItem, w: number, d: number, h: number) {
        const leather = item.color ?? '#516048';
        const spine = group(node);
        const cover = group(spine, -w / 2, h * .57);
        const paper = group(spine, -w / 2, h * .52);
        const pages: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>[] = [];
        box(node, leather, 0, h * .11, 0, w + .024, h * .22, d + .027, .004);
        box(node, '#ddc9a7', 0, h * .46, 0, w - .018, h * .63, d - .016, .003);
        for (let index = 0; index < 5; index++) box(node, index % 2 ? '#ead7ba' : '#cdb795', .003, h * (.22 + .114 * index), 0, w - .016, .0015, d - .015);
        box(node, leather, -w / 2, h * .50, 0, .027, h * .89, d + .018, .008);
        box(cover, leather, w / 2, h * .25, 0, w + .020, h * .21, d + .024, .003);
        const title = new T.MeshStandardMaterial({ map: paint(`cover-${leather}`, () => bookTexture(leather)) });
        materials.set(`title-${item.id}`, title);
        image(title, item.image);
        plane(cover, title, w / 2, h * .37, 0, w, d, true);
        const curve = (container: Group, side: number) => {
            const pageMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .95, side: T.DoubleSide });
            materials.set(`page-${item.id}-${side}`, pageMat);
            const mesh = plane(container, pageMat, side * w / 2, h * .48, 0, w - .01, d - .012, true);
            mesh.geometry = new T.PlaneGeometry(1, 1, 14, 1);
            geometries.add(mesh.geometry);
            for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
                const x = mesh.geometry.attributes.position.getX(i);
                mesh.geometry.attributes.position.setZ(i, Math.cos((x * side + .5) * Math.PI) * .014 + .015);
            }
            mesh.geometry.computeVertexNormals();
            pages.push(mesh as typeof pages[number]);
        };
        curve(paper, 1);
        curve(paper, -1);
        paper.visible = false;
        const turn = group(spine, -w / 2, h * .52 + .026);
        const turningPaper = new T.MeshStandardMaterial({ color: '#fff9e8', roughness: .95, side: T.DoubleSide });
        materials.set(`turning-${item.id}`, turningPaper);
        plane(turn, turningPaper, w / 2, 0, 0, w - .01, d - .014, true);
        turn.visible = false;
        bookCovers.set(item.id, { hinge: cover, paper, pages, turn, turningPaper });
    }

    function tabletop(node: Group, item: SpaceItem, w: number, d: number, h: number) {
        if (item.kind === 'laptop' || item.kind === 'monitor' || item.kind === 'phone') {
            const casing = item.color ?? (item.kind === 'phone' ? '#747d69' : steel);
            const screen = new T.MeshStandardMaterial({ map: paint(`screen-${item.app}-${theme}`, () => screenTexture(item.app, theme)), emissive: '#725b43', emissiveIntensity: .17, roughness: .71 });
            materials.set(`screen-${item.id}`, screen);
            image(screen, item.image);
            if (item.kind === 'phone') {
                box(node, casing, 0, h / 2, 0, w, h, d, .009);
                box(node, ink, 0, h - .003, 0, w * .94, .008, d * .97, .004);
                plane(node, screen, 0, h + .003, 0, w * .85, d * .86, true);
                return;
            }
            const laptop = item.kind === 'laptop';
            const screenH = h * (laptop ? .79 : .68);
            if (laptop) {
                box(node, casing, 0, .017, 0, w, .034, d, .011);
                box(node, '#898780', 0, .036, .106, .21, .004, .098, .002);
                for (let row = 0; row < 5; row++) for (let col = 0; col < 14; col++) box(node, ink, (col - 6.5) * .030, .037, -.124 + row * .031, .0255, .004, .024, .002);
            } else {
                box(node, casing, 0, .02, 0, w * .47, .038, d, .009);
                box(node, casing, 0, h * .20, -.01, .053, h * .37, .043, .009);
            }
            const display = group(node, 0, laptop ? .038 + screenH / 2 : h - screenH / 2, laptop ? -d * .444 : -.028);
            if (laptop) display.rotation.x = -.17;
            box(display, casing, 0, 0, 0, w, screenH, .028, .012);
            box(display, ink, 0, 0, .017, w - .021, screenH - .017, .009, .007);
            plane(display, screen, 0, 0, .023, w - .046, screenH - .039);
            return;
        }
        if (item.kind === 'cup') {
            const ceramic = item.color ?? '#f0e6cc';
            const ceramicShell = new T.MeshStandardMaterial({ color: ceramic, side: T.DoubleSide, roughness: .58 });
            materials.set(`cup-${item.id}`, ceramicShell);
            disk(node, ceramicShell, 0, h / 2, 0, w * .47, w * .34, h, true);
            disk(node, '#95754e', 0, h * .80, 0, w * .41, w * .41, .007);
            const rim = new T.TorusGeometry(w * .466, .0045, 7, 25);
            const handle = new T.TorusGeometry(w * .28, .009, 8, 19, Math.PI * 1.56);
            geometries.add(rim).add(handle);
            volume(node, rim, ceramic, 0, h, 0).rotation.x = Math.PI / 2;
            volume(node, handle, ceramic, w * .54, h * .49, 0).rotation.z = -.75 * Math.PI;
            for (let i = 0; i < 7; i++) {
                const turn = i * .65;
                oval(node, '#87906c', Math.sin(turn) * w * .429, .05 + .012 * (i % 3), Math.cos(turn) * w * .429, .031, .013, .004).rotation.set(.14, turn, .9);
            }
            return;
        }
        if (item.kind === 'lamp') {
            disk(node, brass, 0, .023, 0, w * .41, w * .44, .041);
            disk(node, '#d6ba79', 0, .048, 0, w * .30, w * .36, .024);
            rod(node, brass, [0, .055, 0], [0, h * .72, 0], .024);
            oval(node, '#c9a66a', 0, h * .66, 0, .069, .075, .071);
            const shade = new T.MeshStandardMaterial({ color: item.color ?? '#637a47', roughness: .40 });
            materials.set(`shade-${item.id}`, shade);
            const geometry = new T.SphereGeometry(w / 2, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2 - .04);
            geometry.scale(1, .60, .83);
            geometries.add(geometry);
            volume(node, geometry, shade, 0, h * .72, 0);
            const bulb = disk(node, '#f9e4ae', 0, h * .728, 0, w * .45, w * .44, .014);
            bulb.castShadow = false;
            const light = new T.PointLight('#ffe0a7', 0, 2.6, 2);
            light.position.set(0, h * .68, 0);
            node.add(light);
            lamps.set(item.id, { light, intensity: 4.5, showGlow: on => shade.emissive.set(on ? '#343a14' : '#000000') });
            return;
        }
        if (item.kind === 'scroll') {
            box(node, '#d8bf8d', 0, .01, 0, w, .021, d, .007);
            const paper = new T.MeshStandardMaterial({ map: paint('scroll', () => bookTexture('#6a704e', 0)), roughness: 1 });
            materials.set(`scroll-${item.id}`, paper);
            image(paper, item.image);
            plane(node, paper, 0, .022, 0, w, d, true);
            for (const side of [-1, 1]) rod(node, timber('#907252'), [side * w / 2, .032, -d * .58], [side * w / 2, .032, d * .58], .023);
            return;
        }
        const crystal = new T.MeshStandardMaterial({ color: '#96b7ba', emissive: '#587c89', emissiveIntensity: .55, roughness: .23 });
        materials.set(`crystal-${item.id}`, crystal);
        image(crystal, item.image);
        disk(node, brass, 0, .041, 0, .125, .156, .073);
        for (const side of [-1, 1]) rod(node, brass, [side * .081, .042, .007], [side * .153, .228, .019], .014);
        oval(node, brass, 0, h * .59, 0, w, h * .73, .067);
        oval(node, crystal, 0, h * .59, .039, w * .88, h * .63, .059);
    }

    function cabinet(node: Group, item: SpaceItem, w: number, d: number, h: number) {
        const frame = timber(item.color ?? (item.kind === 'cabinet' ? '#a1a381' : '#c8c5b3'));
        box(node, frame, 0, h / 2, 0, w, h, d, .023);
        for (const x of [-w / 4, w / 4]) {
            box(node, frame, x, h * .50, d / 2, w * .46, h * .89, .045, .017);
            box(node, brass, x, h * .70, d / 2 + .03, w * .14, .019, .024, .009);
        }
        if (item.kind === 'stove') {
            box(node, '#626b64', 0, h + .014, 0, w, .03, d, .013);
            for (const x of [-w * .25, w * .25]) for (const z of [-d * .24, d * .24]) disk(node, '#343632', x, h + .037, z, .111, .116, .033);
        }
        contact(node, w + .22, d + .31);
    }

    function wallArt(node: Group, item: SpaceItem, w: number, d: number, h: number) {
        box(node, timber(item.color ?? '#aa835d'), 0, h / 2, 0, w, h, d, .007);
        box(node, '#d9c4a1', 0, h / 2, d / 2 + .001, w - .05, h - .05, .005);
        const art = new T.MeshStandardMaterial({ map: paint('landscape', () => outdoorsTexture('ancient', false)), roughness: 1 });
        materials.set(`picture-${item.id}`, art);
        image(art, item.image);
        plane(node, art, 0, h / 2, d / 2 + .005, w - .091, h - .091);
    }

    for (const item of room.items) {
        const node = group(root, item.x, item.y, item.z);
        node.rotation.y = item.rotation * Math.PI / 180;
        node.scale.setScalar(item.scale);
        node.userData.target = item.id;
        objects.set(item.id, node);
        const dimensions = itemDimensions(item);
        if (item.variant && getSpaceItemVariant(item.kind, item.variant)) {
            buildFurnishing(node, item, item.variant, dimensions, {
                box, disk, oval, rod, plane, group, timber, finish, woven, paint, image, contact,
                material: furnishingMaterial,
                mesh(container, geometry, style, x, y, z) {
                    geometries.add(geometry);
                    return volume(container, geometry, style, x, y, z);
                },
                lamp(container, position, intensity, distance, showGlow) {
                    const light = new T.PointLight('#ffe0a7', 0, distance * item.scale, 2);
                    light.position.set(...position);
                    container.add(light);
                    lamps.set(item.id, { light, intensity, showGlow });
                },
            });
            continue;
        }
        const [w, d, h] = dimensions;
        switch (item.kind) {
            case 'window': window(node, item); break;
            case 'desk': case 'table': desk(node, item, w, d, h); break;
            case 'shelf': shelf(node, item, w, d, h); break;
            case 'sofa': case 'chair': seating(node, item, w, d); break;
            case 'plant': plant(node, item.color); break;
            case 'book': book(node, item, w, d, h); break;
            case 'monitor': case 'laptop': case 'phone': case 'lamp': case 'cup': case 'mirror': case 'scroll': tabletop(node, item, w, d, h); break;
            case 'cabinet': case 'fridge': case 'stove': cabinet(node, item, w, d, h); break;
            case 'picture': case 'board': wallArt(node, item, w, d, h); break;
            case 'bed': {
                box(node, timber(item.color), 0, .222, 0, w, .265, d, .048);
                box(node, timber(item.color), 0, .415, -d / 2, w, .82, .084, .046);
                box(node, finish('#eee4cc', woven), 0, .429, .02, w * .96, .176, d - .065, .073);
                box(node, finish('#72816a', woven), 0, .507, .27, w * .98, .13, d * .72, .059);
                box(node, finish('#d9c7ab', woven), -.34, .554, -.63, .54, .167, .35, .073);
                box(node, finish('#e9dec5', woven), .32, .554, -.63, .54, .159, .36, .067);
                contact(node, w + .22, d + .31);
                break;
            }
            case 'rug': {
                const rug = finish(item.color ?? '#d9c3a1', paint('rug', () => clothTexture(true)));
                box(node, rug, 0, .012, 0, w, .017, d, .006);
                for (const side of [-1, 1]) for (let i = 0; i <= 36; i++) box(node, rug, (i / 36 - .5) * (w - .02), .0065, side * (d / 2 + .019), .008, .005, .038 + .009 * (i % 4));
                break;
            }
            default: {
                const material = new T.MeshStandardMaterial({ color: item.color ?? '#ba9674' });
                materials.set(`custom-${item.id}`, material);
                image(material, item.image);
                box(node, material, 0, h / 2, 0, w, h, d, .023);
                break;
            }
        }
    }

    const outline = new T.BoxHelper(new T.Object3D(), 0xffead0);
    outline.material.transparent = true;
    outline.material.opacity = .78;
    outline.material.depthTest = false;
    outline.visible = false;
    outline.renderOrder = 10;
    outline.raycast = () => undefined;
    root.add(outline);
    const routeLine = new T.Line(new T.BufferGeometry(), new T.LineDashedMaterial({ color: '#f9e7ad', transparent: true, opacity: .86, dashSize: .112, gapSize: .073, depthTest: false }));
    routeLine.visible = false;
    routeLine.renderOrder = 10;
    routeLine.raycast = () => undefined;
    root.add(routeLine);

    function setDoor(amount: number) {
        if (locked) amount = 0;
        if (doorStyle === 'paper') pivot.position.x = door.x + hingeSide * door.width * (.5 + amount);
        else pivot.rotation.y = -hingeSide * 1.56 * amount;
        pivot.visible = !edited;
    }
    function setBook(id: string, amount: number, page: number, note: boolean, turning?: { from: number; progress: number }) {
        const book = bookCovers.get(id);
        if (!book) return;
        book.hinge.rotation.z = amount * Math.PI * .96;
        book.paper.visible = amount > .49;
        book.turn.visible = amount > .95 && Boolean(turning);
        if (turning) {
            book.turn.rotation.z = (turning.from < page ? turning.progress : 1 - turning.progress) * Math.PI;
            const map = paint(`spread-${turning.from}-false-0`, () => bookTexture('', turning.from));
            if (book.turningPaper.map !== map) { book.turningPaper.map = map; book.turningPaper.needsUpdate = true; }
        }
        if (amount > .49) book.pages.forEach((mesh, index) => {
            const map = paint(`spread-${page}-${note}-${index}`, () => bookTexture('', page, note && index === 0));
            if (mesh.material.map !== map) { mesh.material.map = map; mesh.material.needsUpdate = true; }
        });
        const currentMaps = new Set([book.turningPaper.map, ...book.pages.map(mesh => mesh.material.map)]);
        for (const [name, texture] of paints) {
            if (name.startsWith('spread-') && !currentMaps.has(texture)) { texture.dispose(); paints.delete(name); }
        }
    }
    function setLights(lights: SceneProps['lights']) {
        let active = 0;
        for (const [id, { light, intensity, showGlow }] of lamps) {
            const on = lights?.[id] ?? true;
            // Shader light counts stay bounded for large imported rooms. Each lamp still shows its own state.
            if (on) active += 1;
            light.visible = on && active <= 6;
            light.intensity = on ? intensity : 0;
            showGlow(on);
        }
    }
    function setOutline(id?: string) {
        const object = id && objects.get(id);
        if (object) outline.setFromObject(object);
        outline.visible = Boolean(object);
    }
    function showRoute(points: T.Vector3[]) {
        routeLine.geometry.dispose();
        routeLine.geometry = new T.BufferGeometry().setFromPoints(points);
        routeLine.computeLineDistances();
        routeLine.visible = points.length > 1;
    }
    function dispose() {
        alive = false;
        root.traverse(object => {
            if (object instanceof T.DirectionalLight) object.shadow.dispose();
        });
        for (const geometry of geometries) geometry.dispose();
        for (const material of materials.values()) material.dispose();
        for (const texture of paints.values()) texture.dispose();
        pendingImages.clear();
        outline.dispose();
        routeLine.geometry.dispose();
        routeLine.material.dispose();
    }

    return { root, objects, setDoor, setBook, setLights, setOutline, showRoute, dispose };
}
