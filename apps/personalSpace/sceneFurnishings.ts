import * as T from 'three';
import type { SpaceItem } from '../../utils/personalSpace/model';
import type { SpaceItemVariant } from '../../utils/personalSpace/itemVariants';
import { paintedTexture } from './sceneTextures';

type Style = string | T.Material;
type Point = [number, number, number];
type Profile = [number, number][];

interface FurnishingMeshes {
    box(node: T.Object3D, style: Style, x: number, y: number, z: number, width: number, height: number, depth: number, rounding?: number): T.Mesh;
    disk(node: T.Object3D, style: Style, x: number, y: number, z: number, top: number, bottom: number, height: number): T.Mesh;
    oval(node: T.Object3D, style: Style, x: number, y: number, z: number, width: number, height: number, depth: number): T.Mesh;
    rod(node: T.Object3D, style: Style, start: Point, end: Point, radius: number, tapered?: boolean): T.Mesh;
    plane(node: T.Object3D, style: Style, x: number, y: number, z: number, width: number, height: number, flat?: boolean): T.Mesh;
    group(node: T.Object3D, x?: number, y?: number, z?: number): T.Group;
    mesh(node: T.Object3D, geometry: T.BufferGeometry, style: Style, x: number, y: number, z: number): T.Mesh;
    timber(color: string): T.Material;
    finish(color: string, texture?: T.Texture): T.Material;
    material(settings: T.MeshStandardMaterialParameters): T.MeshStandardMaterial;
    paint(key: string, make: () => T.Texture): T.Texture;
    image(material: T.Material, source?: string): void;
    contact(node: T.Object3D, width: number, depth: number): void;
    lamp(node: T.Object3D, position: Point, intensity: number, distance: number, showFlames: (on: boolean) => void): void;
    woven: T.Texture;
}

const palette = {
    lacquer: '#343638', edge: '#56504b', black: '#252728', warmWood: '#90603d',
    brass: '#bd9355', brightBrass: '#d8b581', darkBrass: '#725535',
    straw: '#d3af76', paper: '#e4cba1', clay: '#a67442',
};

function tint(color: string, toward: string, strength: number) {
    return `#${new T.Color(color).lerp(new T.Color(toward), strength).getHexString()}`;
}

function rushTexture() {
    return paintedTexture(256, 256, context => {
        context.fillStyle = '#ddc9a7';
        context.fillRect(0, 0, 256, 256);
        context.lineWidth = 1.8;
        for (let radius = 4; radius < 130; radius += 3.8) {
            context.strokeStyle = radius % 2 < 1 ? '#ab9271' : '#c3a884';
            context.beginPath();
            context.arc(128, 128, radius, 0, Math.PI * 2);
            context.stroke();
            const stitches = Math.max(6, Math.floor(radius * 1.45));
            context.strokeStyle = '#f7e9ca';
            context.beginPath();
            for (let i = 0; i < stitches; i++) {
                const a = i * Math.PI * 2 / stitches + radius * .034;
                context.moveTo(128 + Math.cos(a) * (radius - 1.6), 128 + Math.sin(a) * (radius - 1.6));
                context.lineTo(128 + Math.cos(a + .014) * (radius + 1.3), 128 + Math.sin(a + .014) * (radius + 1.3));
            }
            context.stroke();
        }
    });
}

export function buildFurnishing(node: T.Group, item: SpaceItem, variant: SpaceItemVariant, dimensions: readonly [number, number, number], kit: FurnishingMeshes) {
    const { box, disk, oval, rod, plane, mesh, group, timber, finish, material, paint, image, contact, lamp, woven } = kit;
    const [w, d, h] = dimensions;
    const { lacquer, edge, black, warmWood, brass, brightBrass, darkBrass, straw, paper, clay } = palette;
    const main = (fallback: string) => item.color ?? fallback;

    function lathe(container: T.Object3D, style: Style, profile: Profile, x = 0, y = 0, z = 0, radialSteps = 24) {
        return mesh(container, new T.LatheGeometry(profile.map(([radius, height]) => new T.Vector2(radius, height)), radialSteps), style, x, y, z);
    }

    function torus(container: T.Object3D, style: Style, center: Point, radius: number, thickness: number, flat = true) {
        const ring = mesh(container, new T.TorusGeometry(radius, thickness, 6, 24), style, ...center);
        if (flat) ring.rotation.x = Math.PI / 2;
        return ring;
    }

    function bent(container: T.Object3D, style: Style, points: Point[], startRadius: number, endRadius = startRadius) {
        const path = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)));
        const segments = points.length * 3;
        const sides = 6;
        const curve = new T.TubeGeometry(path, segments, startRadius, sides);
        if (startRadius !== endRadius) {
            const vertices = curve.getAttribute('position');
            const position = new T.Vector3();
            for (let step = 0; step <= segments; step++) {
                const t = step / segments;
                const center = path.getPointAt(t);
                const width = 1 + t * (endRadius / startRadius - 1);
                for (let side = 0; side <= sides; side++) {
                    const index = step * (sides + 1) + side;
                    position.fromBufferAttribute(vertices, index).sub(center).multiplyScalar(width).add(center);
                    vertices.setXYZ(index, position.x, position.y, position.z);
                }
            }
        }
        return mesh(container, curve, style, 0, 0, 0);
    }

    function relief(container: T.Object3D, style: Style, outline: number[][], thickness: number, z: number) {
        const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
        const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 6 });
        return mesh(container, geometry, style, 0, 0, z);
    }

    function topImage(width: number, depth: number) {
        if (!item.image) return;
        const art = material({ color: '#ffffff' });
        image(art, item.image);
        plane(node, art, 0, h + .001, 0, width, depth, true);
    }

    function lampDish(x: number, y: number, z: number, tone: string, flames: T.Group, size: number) {
        const dish = lathe(node, tone, [[0, 0], [.024, 0], [.039, .014], [.064, .021], [.075, .033], [.074, .040],
            [.064, .040], [.054, .030], [.026, .021], [0, .021]], x, y, z);
        dish.scale.setScalar(size);
        torus(node, brightBrass, [x, y + .038 * size, z], .073 * size, .005 * size);
        oval(node, '#392d25', x + .008 * size, y + .045 * size, z, .026 * size, .011 * size, .014 * size);
        const amber = material({ color: '#ffb54e', emissive: '#e7660e', emissiveIntensity: 1.35, roughness: 1 });
        const core = material({ color: '#fff4c0', emissive: '#ffb53d', emissiveIntensity: 1.2, roughness: 1 });
        const flame = lathe(flames, amber, [[0, 0], [.012, .007], [.017, .021], [.012, .048], [0, .087]], x + .008 * size, y + .046 * size, z, 12);
        flame.rotation.z = -.16;
        flame.scale.setScalar(size);
        flame.castShadow = false;
        oval(flames, core, x + .01 * size, y + .069 * size, z + .010 * size, .015 * size, .038 * size, .013 * size).castShadow = false;
    }

    switch (variant) {
        case 'writingTable': {
            const frame = timber(main(lacquer));
            const rim = timber(tint(main(lacquer), edge, .25));
            box(node, frame, 0, h - .033, 0, w, .066, d, .016);
            box(node, rim, 0, h - .078, 0, w - .075, .028, d - .066, .008);
            for (const side of [-1, 1]) {
                const leg = box(node, frame, side * .728, .152, 0, .115, .288, d * .75, .014);
                leg.rotation.z = side * .27;
                box(node, rim, side * .755, .019, 0, .16, .038, d * .80, .010);
            }
            for (const z of [-d * .386, d * .386]) box(node, frame, 0, h - .135, z, w * .79, .086, .042, .007);
            topImage(w - .052, d - .052);
            contact(node, w + .24, d + .23);
            break;
        }
        case 'rushSeat': {
            const radius = w / 2;
            lathe(node, finish(tint(main(straw), '#49362c', .69), woven), [[0, 0], [.241, 0], [.273, .019], [radius, .040], [radius, .063], [.271, .079], [.222, .087], [0, .087]], 0, 0, 0, 40);
            lathe(node, finish(main(straw), woven), [[.247, .064], [.272, .068], [.269, .088], [.257, .100], [.238, h], [0, h]], 0, 0, 0, 40);
            mesh(node, new T.CircleGeometry(.239, 40).rotateX(-Math.PI / 2), finish(tint(main(straw), '#ffffff', .31), paint('rush-seat', rushTexture)), 0, h + .001, 0).castShadow = false;
            contact(node, w + .09, d + .09);
            break;
        }
        case 'oilLamp': {
            const tone = main(brass);
            lathe(node, tone, [[0, 0], [.105, 0], [.115, .012], [.111, .029], [.079, .045], [.066, .066], [.044, .080],
                [.030, .104], [.042, .128], [.039, .152], [.026, .179], [.029, .235], [.044, .256], [.051, .276], [.030, .297], [0, .297]]);
            torus(node, brightBrass, [0, .04, 0], .083, .004);
            torus(node, darkBrass, [0, .104, 0], .032, .004);
            const flames = group(node);
            lampDish(0, h - .134, 0, tone, flames, 1);
            lamp(node, [0, h - .005, .01], 3.8, 2.45, on => { flames.visible = on; });
            break;
        }
        case 'floorLamp': {
            const tone = main(brass);
            const feet: Point[] = [[-.208, .018, .17], [.208, .018, .17], [0, .018, -.211]];
            for (const [x, y, z] of feet) bent(node, tone, [[x, y, z], [x * .82, .11, z * .87], [x * .57, .224, z * .60], [0, .32, 0]], .022, .032);
            lathe(node, tone, [[0, .22], [.046, .22], [.050, .27], [.036, .31], [.034, .49], [.056, .51], [.063, .55],
                [.038, .59], [.034, .91], [.048, .932], [.045, .96], [.032, .993], [.029, 1.24], [.038, 1.27], [.039, 1.346], [0, 1.346]]);
            for (const y of [.32, .55, .925, 1.265]) torus(node, brightBrass, [0, y, 0], y === .55 ? .048 : .036, .006);
            const flames = group(node);
            for (const side of [-1, 1]) {
                const x = side * .218;
                bent(node, tone, [[0, .913, 0], [x * .61, .92, .025], [x * .89, .986, .04], [x, 1.136, .046]], .019, .012);
                bent(node, darkBrass, [[0, .99, 0], [x * .51, .992, .026], [x * .87, 1.019, .04]], .0105);
                lampDish(x, 1.128, .046, tone, flames, .83);
            }
            lampDish(0, h - .134, 0, tone, flames, 1);
            lamp(node, [0, h - .09, .09], 6, 3.4, on => { flames.visible = on; });
            contact(node, w + .14, d + .14);
            break;
        }
        case 'woodDaybed': {
            const frame = timber(main(lacquer));
            const rim = timber(tint(main(lacquer), edge, .31));
            const brocade = finish('#ceb286', woven);
            box(node, frame, 0, .366, 0, w, .157, d, .020);
            box(node, rim, 0, .445, .003, w - .026, .036, d - .024, .009);
            box(node, finish('#c8a270', woven), 0, .469, .032, w - .125, .029, d - .201, .008);
            for (const x of [-.929, .929]) for (const z of [-.408, .408]) {
                box(node, frame, x, .228, z, .126, .403, .123, .011);
                box(node, rim, x, .039, z, .168, .078, .16, .009);
            }
            for (const x of [-.67, 0, .67]) box(node, rim, x, .342, .509, .59, .067, .012, .006);
            // Set the carved back into the long rear rail. The flatter front remains open for a close approach.
            const outline = [[-1.025, .454], [-1.025, .664], [-.874, .664], [-.874, .754], [-.720, .754], [-.720, .94],
                [-.279, .94], [-.279, .783], [-.101, .783], [-.101, .688], [.113, .688], [.113, .772], [.283, .772],
                [.283, .89], [.724, .89], [.724, .742], [.865, .742], [.865, .665], [1.025, .665], [1.025, .454]];
            relief(node, frame, outline, .089, -d / 2);
            for (const [x, y] of [[-.495, .759], [.493, .721]]) {
                for (const direction of [-1, 1]) {
                    const z = -.422;
                    const motif = [[.159, .115], [.153, -.028], [.080, -.028], [.080, .039], [.027, .039], [.027, -.095], [.185, -.095]];
                    for (let n = 1; n < motif.length; n++) {
                        const [ax, ay] = motif[n - 1], [bx, by] = motif[n];
                        box(node, rim, x + direction * (ax + bx) / 2, y + (ay + by) / 2, z, Math.abs(ax - bx) + .018, Math.abs(ay - by) + .018, .014, .004);
                    }
                }
                oval(node, darkBrass, x, y + .083, -.418, .073, .073, .023);
                oval(node, brightBrass, x, y + .083, -.402, .052, .052, .016);
            }
            const bolster = group(node, -.853, .588, .019);
            bolster.rotation.x = Math.PI / 2;
            lathe(bolster, brocade, [[0, -.41], [.073, -.41], [.098, -.389], [.101, -.285], [.101, .287], [.095, .38], [.070, .411], [0, .411]]);
            for (const y of [-.371, .371]) {
                disk(bolster, finish(main(lacquer), woven), 0, y, 0, .103, .103, .069);
                torus(bolster, '#a78357', [0, y * .925, 0], .102, .006);
            }
            contact(node, w + .17, d + .19);
            break;
        }
        case 'robeStand': {
            const wood = timber(warmWood);
            const trim = timber('#b38253');
            for (const side of [-1, 1]) {
                const x = side * .323;
                box(node, wood, x, .042, 0, .146, .084, d, .013);
                box(node, wood, x, .824, -.056, .059, 1.568, .068, .009);
                box(node, trim, x + side * .025, h - .037, -.056, .115, .055, .083, .009);
                box(node, trim, x + side * .070, h - .019, -.056, .034, .038, .088, .008);
            }
            box(node, wood, 0, 1.474, -.058, .671, .071, .069, .009);
            box(node, wood, 0, .184, -.063, .669, .060, .058, .006);
            const fabric = main('#30394f');
            const body = [[-.234, .196], [-.254, .64], [-.208, 1.01], [-.277, 1.245], [-.209, 1.414], [-.088, 1.535],
                [.040, 1.55], [.137, 1.493], [.209, 1.384], [.234, 1.09], [.177, .83], [.234, .247], [.122, .17]];
            const folds = relief(node, finish(fabric, woven), body, .105, -.106);
            const vertices = folds.geometry.getAttribute('position');
            for (let i = 0; i < vertices.count; i++) {
                vertices.setZ(i, vertices.getZ(i) + Math.sin(vertices.getX(i) * 37 + vertices.getY(i) * 2) * .022);
            }
            folds.geometry.computeVertexNormals();
            for (const side of [-1, 1]) {
                const sleeve = [[side * .07, 1.494], [side * .194, 1.40], [side * .238, 1.194], [side * .284, .99],
                    [side * .260, .792], [side * .146, .769], [side * .093, .893], [side * .122, 1.095]];
                relief(node, finish(tint(fabric, side === 1 ? '#000000' : '#7890a8', .19), woven), sleeve, .052, .01);
            }
            const piping = finish(tint(fabric, '#9794a1', .29), woven);
            bent(node, piping, [[-.092, 1.52, .027], [-.057, 1.363, .073], [.105, 1.133, .084], [.072, .974, .083], [-.136, .79, .07]], .012, .010);
            bent(node, piping, [[.075, 1.526, .027], [.103, 1.422, .053], [.029, 1.23, .089], [-.054, 1.118, .072]], .010);
            bent(node, finish(tint(fabric, '#080b18', .51), woven), [[-.236, .889, .055], [-.104, .846, .100], [.076, .850, .091], [.214, .911, .063]], .025, .019);
            for (const x of [-.14, -.055, .026, .143]) bent(node, finish(tint(fabric, x < 0 ? '#697689' : '#0c1326', .17), woven),
                [[x * .57, .844, .06], [x * .84, .59, .053], [x * .91, .365, .046], [x, .215, .043]], .013, .018);
            contact(node, w + .19, d + .17);
            break;
        }
        case 'rootStand': {
            box(node, timber(black), 0, .048, 0, w, .096, d, .017);
            box(node, timber(lacquer), 0, .108, 0, w - .047, .044, d - .030, .012);
            box(node, timber(edge), 0, .146, -.012, w - .107, .034, d - .084, .011);
            const root = timber(main('#95653e'));
            const lightRoot = timber(tint(main('#95653e'), '#dda875', .26));
            bent(node, root, [[-.13, .165, .036], [.035, .26, .044], [.088, .424, .024], [-.05, .542, -.042],
                [-.077, .623, -.032], [.096, .718, -.057], [.029, .857, -.078], [-.142, .966, -.115], [-.284, 1.044, -.105], [-.459, .982, -.074]], .072, .019);
            bent(node, root, [[.059, .416, .02], [.239, .497, .058], [.278, .642, .112], [.234, .709, .09], [.332, .779, .079], [.513, .805, .048]], .055, .014);
            bent(node, lightRoot, [[-.038, .574, -.026], [-.202, .642, -.012], [-.25, .77, .035], [-.352, .805, .051], [-.476, .735, .09]], .038, .012);
            bent(node, lightRoot, [[.093, .727, -.055], [.208, .808, -.071], [.228, .951, -.096], [.356, .972, -.091], [.453, 1.032, -.044]], .032, .010);
            bent(node, root, [[-.282, 1.035, -.101], [-.34, 1.081, -.125], [-.383, 1.12, -.142]], .020, .009);
            bent(node, root, [[-.2, .643, -.012], [-.308, .541, .008], [-.395, .52, -.004]], .021, .008);
            bent(node, root, [[.275, .646, .112], [.38, .675, .144], [.409, .756, .155]], .026, .010);
            bent(node, lightRoot, [[.081, .446, .03], [.147, .311, -.022], [.234, .209, -.078], [.397, .172, -.123]], .047, .013);
            bent(node, root, [[-.028, .234, .035], [-.197, .204, .089], [-.357, .169, .134]], .048, .012);
            contact(node, w + .14, d + .14);
            break;
        }
        case 'bookStand': {
            const frame = timber(main(lacquer));
            disk(node, frame, 0, h - .032, 0, w / 2, w / 2 - .017, .064);
            disk(node, timber(tint(main(lacquer), edge, .27)), 0, h - .069, 0, w * .437, w * .396, .021);
            for (let j = 0; j < 4; j++) {
                const angle = (j + .5) * Math.PI / 2;
                const spoke = (r: number, y: number): Point => [Math.cos(angle) * r, y, Math.sin(angle) * r];
                bent(node, frame, [spoke(.178, .025), spoke(.165, .095), spoke(.116, .215), spoke(.168, .33), spoke(.173, .369)], .030, .036);
            }
            torus(node, frame, [0, .133, 0], .141, .016);
            topImage(w * .68, d * .68);
            contact(node, w + .16, d + .16);
            break;
        }
        case 'cornerChest': {
            const tone = main('#b47a3d');
            const frame = timber(tone);
            box(node, frame, 0, .162, 0, w - .024, .324, d - .021, .028);
            box(node, timber(tint(tone, '#1e1918', .32)), 0, .324, -.010, w - .018, .030, d - .020, .007);
            box(node, timber(tint(tone, '#d7aa70', .23)), 0, .398, -.010, w - .018, .124, d - .020, .034);
            for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [.048, .398]) {
                box(node, brightBrass, x * (w / 2 - .053), y, z * (d / 2 - .009), .102, .082, .018, .012);
                box(node, brass, x * (w / 2 - .010), y, z * (d / 2 - .045), .020, .082, .088, .009);
                oval(node, darkBrass, x * (w / 2 - .049), y, z * (d / 2 - .003), .013, .013, .009);
            }
            box(node, darkBrass, 0, .312, d / 2 - .026, .119, .097, .022, .010);
            box(node, brightBrass, 0, .327, d / 2 - .012, .047, .086, .023, .009);
            oval(node, darkBrass, 0, .304, d / 2 + .001, .013, .023, .009);
            break;
        }
        case 'brickHearth': {
            const stone = main('#96918a');
            const grout = tint(stone, '#363435', .40);
            box(node, grout, 0, .043, 0, w, .086, d, .013);
            box(node, stone, 0, .123, -.046, w - .055, .085, d - .110, .007);
            box(node, stone, 0, .310, -.134, w - .055, .38, d - .316, .010);
            box(node, tint(stone, '#e5ded2', .34), 0, h - .059, 0, w - .025, .118, d, .023);
            const face = d / 2 - .032;
            const fireboxes = [-.526, .49];
            const stoneFace = new T.Shape([new T.Vector2(-.942, .106), new T.Vector2(.942, .106), new T.Vector2(.942, .536), new T.Vector2(-.942, .536)]);
            for (const x of fireboxes) {
                const arch = new T.Shape();
                arch.moveTo(x - .14, .107);
                arch.lineTo(x - .14, .293);
                arch.quadraticCurveTo(x, .568, x + .14, .293);
                arch.lineTo(x + .14, .107);
                arch.closePath();
                stoneFace.holes.push(arch);
                mesh(node, new T.ShapeGeometry(arch, 7), '#423833', 0, 0, .056);
                for (const side of [-1, 1]) box(node, tint(stone, '#ded6c7', .12), x + side * .168, .202, face + .005, .054, .188, .018, .004);
                for (let block = 0; block < 7; block++) {
                    const start = (block + .019) * Math.PI / 7;
                    const end = (block + .974) * Math.PI / 7;
                    const coords = (a: number, radius: number) => [x + Math.cos(a) * radius, .292 + Math.sin(a) * radius];
                    relief(node, tint(stone, block % 2 ? '#ded6c7' : '#544c43', .16),
                        [coords(start, .139), coords(end, .139), coords(end, .201), coords(start, .201)], .016, face + .002);
                }
                for (let log = 0; log < 2; log++) rod(node, log ? '#563d30' : '#68483a', [x - .095, .142 + .022 * log, .107], [x + .101, .157 + .027 * log, .176], .017);
            }
            mesh(node, new T.ExtrudeGeometry(stoneFace, { depth: .18, bevelEnabled: false, curveSegments: 7 }), stone, 0, 0, face - .18);
            for (const [x, width] of [[-.851, .148], [-.017, .628], [.817, .215]]) {
                box(node, grout, x, .325, face + .004, width, .410, .012, .006);
                for (const y of [.177, .313, .450]) box(node, tint(stone, y > .4 ? '#ded6c7' : '#544c43', .1), x, y, face + .010, width - .013, .126, .014, .005);
            }
            for (const x of [-.935, .935]) box(node, stone, x, .295, 0, .045, .417, d - .047, .008);
            contact(node, w + .19, d + .15);
            break;
        }
        case 'steamer': {
            const tone = main('#c29560');
            const basket = timber(tone);
            const rim = timber(tint(tone, '#533925', .65));
            lathe(node, '#55433a', [[0, 0], [.114, 0], [.15, .015], [.188, .031], [.213, .053], [.21, .071], [.17, .05], [0, .049]]);
            for (const y of [.064, .153]) {
                lathe(node, basket, [[0, y], [.197, y], [.222, y + .016], [.223, y + .083], [.21, y + .095], [0, y + .095]]);
                for (const band of [y + .017, y + .083]) torus(node, rim, [0, band, 0], .222, .0065);
                for (const x of [-.082, .082]) box(node, '#d5b384', x, y + .05, .208, .014, .057, .011, .003);
            }
            lathe(node, basket, [[0, .246], [.212, .246], [.225, .26], [.202, .291], [.145, .308], [.055, .312], [0, .312]]);
            torus(node, rim, [0, .262, 0], .221, .006);
            box(node, rim, 0, h - .012, 0, .153, .024, .032, .009);
            break;
        }
        case 'earthenJar': {
            const tone = main(clay);
            const glaze = tint(tone, '#553822', .43);
            lathe(node, finish(tone, woven), [[0, 0], [.126, 0], [.155, .013], [.177, .049], [.203, .114], [.222, .222],
                [.219, .304], [.201, .370], [.173, .423], [.155, .449], [.163, .470], [.179, .482], [.180, .505],
                [.174, h], [.149, h], [.143, .50], [.144, .477], [.139, .45], [.154, .409], [.183, .361],
                [.199, .299], [.202, .220], [.171, .101], [.122, .052], [0, .052]], 0, 0, 0, 32);
            for (const [y, radius] of [[.443, .155], [.481, .177], [.505, .177]]) torus(node, glaze, [0, y, 0], radius, .006);
            disk(node, tint(tone, '#211711', .74), 0, .071, 0, .129, .129, .02);
            for (const side of [-1, 1]) bent(node, glaze, [[side * .157, .448, 0], [side * .188, .423, .01], [side * .215, .371, .015], [side * .22, .32, 0], [side * .207, .30, -.013]], .013, .010);
            contact(node, w + .11, d + .11);
            break;
        }
        case 'tripod': {
            const tone = main('#73624c');
            const lip = tint(tone, brightBrass, .37);
            lathe(node, tone, [[0, .168], [.138, .168], [.170, .196], [.179, .233], [.174, .574], [.183, .651],
                [.176, .692], [.142, .725], [.080, .746], [.067, .759], [0, .759]], 0, 0, 0, 28);
            for (const [y, radius] of [[.219, .173], [.636, .179], [.672, .176]]) torus(node, lip, [0, y, 0], radius, .009);
            for (let j = 0; j < 3; j++) {
                const angle = j * Math.PI * 2 / 3 + Math.PI / 2;
                const foot = (radius: number, y: number): Point => [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
                bent(node, tone, [foot(.116, .219), foot(.133, .143), foot(.145, .070), foot(.188, .027)], .027, .023);
            }
            for (const x of [-.077, .077]) box(node, lip, x, .826, 0, .026, .151, .038, .008);
            box(node, lip, 0, h - .014, 0, .177, .028, .039, .009);
            box(node, darkBrass, 0, .868, 0, .148, .016, .031, .005);
            contact(node, w + .10, d + .10);
            break;
        }
        case 'scrollRack': {
            const stand = timber(main('#57494a'));
            for (const x of [-.273, .273]) {
                box(node, stand, x, .021, 0, .123, .042, .26, .012);
                box(node, stand, x, .109, -.021, .061, .195, .054, .008).rotation.x = -.21;
                for (const [y, z] of [[.108, .053], [.212, -.060]]) box(node, stand, x, y, z, .071, .038, .140, .010);
            }
            box(node, stand, 0, .061, -.006, .59, .046, .039, .007);
            for (const [x, y, z, length] of [[.005, .134, .077, .842], [-.017, .248, -.076, .778]]) {
                const roll = group(node, x, y, z);
                roll.rotation.z = Math.PI / 2;
                disk(roll, finish(paper, woven), 0, 0, 0, .046, .046, length);
                for (const side of [-1, 1]) {
                    disk(roll, timber('#946b43'), 0, side * (length / 2 + .010), 0, .028, .028, .023);
                    for (const radius of [.018, .033, .044]) torus(roll, '#b59668', [0, side * length / 2, 0], radius, .0017);
                    disk(roll, '#695267', 0, side * (length / 2 - .078), 0, .047, .047, .020);
                }
            }
            break;
        }
        case 'snackPlate': {
            lathe(node, main('#d5b282'), [[0, 0], [.072, 0], [.091, .008], [.122, .021], [.134, .035], [.134, .040],
                [.125, .043], [.102, .032], [.071, .019], [0, .019]]).scale.z = d / w;
            for (const [i, [x, z]] of [[-.072, .008], [-.021, .048], [.041, .048], [.075, -.006], [.026, -.044], [-.040, -.040], [.004, .001]].entries()) {
                const y = i === 6 ? .069 : .053;
                oval(node, i % 2 ? '#dbc194' : '#d0a672', x, y, z, .060, .071, .053);
                oval(node, '#f0dcb3', x - .009, y + .029, z + .006, .022, .016, .020);
            }
            break;
        }
        case 'roundLid': {
            const tone = main('#b18854');
            const handle = timber(tint(tone, '#5b3e29', .48));
            lathe(node, timber(tone), [[0, 0], [.251, 0], [.27, .01], [.27, .025], [.256, .039], [.224, .043], [0, .043]], 0, 0, 0, 32);
            torus(node, handle, [0, .031, 0], .259, .0075);
            for (const z of [-.146, -.072, 0, .072, .146]) box(node, '#755237', 0, .0435, z, 2 * Math.sqrt(.237 ** 2 - z ** 2), .002, .003);
            for (const x of [-.093, .093]) box(node, handle, x, .051, 0, .040, .015, .463, .006);
            box(node, handle, 0, .059, 0, .266, .022, .053, .007);
            break;
        }
        case 'bowl': {
            const tone = main('#e5d2af');
            lathe(node, tone, [[0, 0], [.047, 0], [.052, .014], [.070, .023], [.084, .042], [.098, .079], [.10, .096], [.099, h],
                [.093, h], [.089, .091], [.078, .062], [.062, .043], [.042, .030], [0, .029]], 0, 0, 0, 28);
            torus(node, tint(tone, '#976b49', .56), [0, .092, 0], .098, .0024);
            break;
        }
    }
}
