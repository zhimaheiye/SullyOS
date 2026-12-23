export const HALL_WIDTH = 420;
export const HALL_HEIGHT = 684;
export const DOOR_WIDTH = 128;
export const DOOR_HEIGHT = 307;

const vanishing = { x: 342, y: 332 };
const leftBackX = 247;
const rightBackX = 377;
const backScale = (vanishing.x - leftBackX) / vanishing.x;
const rightNearX = vanishing.x + (rightBackX - vanishing.x) / backScale;
type Side = 'left' | 'right';

function scaleAt(side: Side, x: number) {
    return side === 'left' ? (vanishing.x - x) / vanishing.x
        : (x - vanishing.x) / (rightNearX - vanishing.x);
}

// nearY is the height in the full-size cross section at the near end of the hall.
export function hallWallPoint(side: Side, x: number, nearY: number): [number, number] {
    return [x, vanishing.y + (nearY - vanishing.y) * scaleAt(side, x)];
}

export function hallFloorPoint(baseX: number, y: number): [number, number] {
    return [vanishing.x + (baseX - vanishing.x) * (y - vanishing.y) / (HALL_HEIGHT - vanishing.y), y];
}

export const hallCeilingY = 0;
export const hallFloorY = 660;
export const hallBackLeft = { x: leftBackX, ceiling: hallWallPoint('left', leftBackX, hallCeilingY)[1], floor: hallWallPoint('left', leftBackX, hallFloorY)[1] };
export const hallBackRight = { ...hallBackLeft, x: rightBackX };

function doorProjection(left: number, right: number, top: number, bottom: number, farTop: number, farDepth: number) {
    // A single projective map puts artwork, text and the native button on the same plane.
    // The homogeneous divisor goes from 1 at the near jamb to farDepth at the far jamb.
    return `matrix3d(${[
        (right * farDepth - left) / DOOR_WIDTH, (farTop * farDepth - top) / DOOR_WIDTH, 0, (farDepth - 1) / DOOR_WIDTH,
        0, (bottom - top) / DOOR_HEIGHT, 0, 0,
        0, 0, 1, 0,
        left, top, 0, 1,
    ].join(',')})`;
}

function sideDoor(left: number, right: number) {
    const [, top] = hallWallPoint('left', left, 100);
    const [, bottom] = hallWallPoint('left', left, hallFloorY);
    const [, farTop] = hallWallPoint('left', right, 100);
    return doorProjection(left, right, top, bottom, farTop, scaleAt('left', left) / scaleAt('left', right));
}

export const hallDoorTransforms = [
    sideDoor(14, 150),
    sideDoor(171, 232),
    doorProjection(277, 343, 270, hallBackLeft.floor, 270, 1),
];
