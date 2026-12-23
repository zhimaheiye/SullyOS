import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { SELF, type Space } from '../../utils/personalSpace/model';
import {
    DOOR_HEIGHT, DOOR_WIDTH, HALL_HEIGHT, HALL_WIDTH, hallBackLeft, hallBackRight, hallCeilingY, hallDoorTransforms,
    hallFloorPoint, hallFloorY, hallWallPoint,
} from './corridorProjection';
import './corridor.css';

type DoorVariant = 'cream' | 'wood' | 'glass' | 'paper' | 'night';
const DOORS_PER_PAGE = 3;

function doorVariant(space: Space): DoorVariant {
    if (space.door === 'glass' || space.door === 'paper') return space.door;
    if (space.theme === 'fantasy') return 'night';
    return space.ownerId === SELF && space.theme === 'home' ? 'cream' : 'wood';
}

function ArtDefs({ id }: { id: string }) {
    return <defs>
        <linearGradient id={`${id}-wall`} x1="0" x2="1" y1="0" y2=".6" gradientUnits="objectBoundingBox"><stop stopColor="#f0dfc3"/><stop offset=".61" stopColor="#d8bb97"/><stop offset="1" stopColor="#9e805f"/></linearGradient>
        <linearGradient id={`${id}-wall-card`} x1="0" x2="1" y1="0" y2=".6" gradientUnits="objectBoundingBox"><stop stopColor="#ceaf87"/><stop offset=".42" stopColor="#e8d3b1"/><stop offset="1" stopColor="#a8845d"/></linearGradient>
        <linearGradient id={`${id}-ceiling`} x1="0" x2=".7" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#ead2b1"/><stop offset=".75" stopColor="#b69672"/><stop offset="1" stopColor="#ab8966"/></linearGradient>
        <linearGradient id={`${id}-floor`} x1=".9" x2=".17" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#99745a"/><stop offset=".4" stopColor="#c09468"/><stop offset=".79" stopColor="#d5b18a"/><stop offset="1" stopColor="#a98766"/></linearGradient>
        <linearGradient id={`${id}-cream`} x1="0" x2="1" y1=".2" y2=".7" gradientUnits="objectBoundingBox"><stop stopColor="#dfc8a7"/><stop offset=".27" stopColor="#f4e6c8"/><stop offset=".62" stopColor="#e0c9a6"/><stop offset="1" stopColor="#c1a784"/></linearGradient>
        <linearGradient id={`${id}-wood`} x1="0" x2="1" y1=".1" y2=".78" gradientUnits="objectBoundingBox"><stop stopColor="#8a5837"/><stop offset=".18" stopColor="#a36b3e"/><stop offset=".58" stopColor="#ce9658"/><stop offset=".87" stopColor="#95623d"/><stop offset="1" stopColor="#75472f"/></linearGradient>
        <linearGradient id={`${id}-night`} x1="0" x2="1" y1=".1" y2=".9" gradientUnits="objectBoundingBox"><stop stopColor="#3d494b"/><stop offset=".45" stopColor="#6c7c73"/><stop offset="1" stopColor="#3c4b4c"/></linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" x2="1" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#8e9486"/><stop offset=".36" stopColor="#b8b5a0"/><stop offset=".58" stopColor="#e2c697"/><stop offset="1" stopColor="#827d6a"/></linearGradient>
        <linearGradient id={`${id}-paper`} x1="0" x2="1" y1="0" y2=".8" gradientUnits="objectBoundingBox"><stop stopColor="#e7d3a9"/><stop offset=".59" stopColor="#f7e5bb"/><stop offset="1" stopColor="#bda475"/></linearGradient>
        <linearGradient id={`${id}-brass`} x1="0" x2=".7" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#e7bf7c"/><stop offset=".21" stopColor="#ffdf9d"/><stop offset=".54" stopColor="#bb884a"/><stop offset=".8" stopColor="#885731"/><stop offset="1" stopColor="#ad8655"/></linearGradient>
        <linearGradient id={`${id}-pot`} x1="0" x2="1" y1="0" y2=".2" gradientUnits="objectBoundingBox"><stop stopColor="#9e8063"/><stop offset=".3" stopColor="#d1b698"/><stop offset=".65" stopColor="#e7d1ae"/><stop offset="1" stopColor="#ad9072"/></linearGradient>
        <linearGradient id={`${id}-sky`} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#a9c5c4"/><stop offset="1" stopColor="#e9dfad"/></linearGradient>
        <radialGradient id={`${id}-glow`}><stop stopColor="#fff6c6" stopOpacity=".94"/><stop offset="1" stopColor="#ffe8b2" stopOpacity="0"/></radialGradient>
        <radialGradient id={`${id}-shade`}><stop offset=".48" stopColor="#42332c" stopOpacity="0"/><stop offset="1" stopColor="#513b2a" stopOpacity=".2"/></radialGradient>
        <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".72" numOctaves="3" seed="12"/><feColorMatrix type="saturate" values="0"/></filter>
        <filter id={`${id}-blur`} x="-.2" y="-.2" width="1.4" height="1.4"><feGaussianBlur stdDeviation="2.4"/></filter>
        <filter id={`${id}-glass-blur`} x="-.2" y="-.2" width="1.4" height="1.4"><feGaussianBlur stdDeviation="1.7"/></filter>
    </defs>;
}

function fraction(index: number) {
    const value = Math.sin((index + 3.14) * 32.917) * 12087.113;
    return value - Math.floor(value);
}

function DoorArt({ id, space, shadow = true }: { id: string; space: Space; shadow?: boolean }) {
    const variant = doorVariant(space);
    const rail = { cream: '#aa8f6b', wood: '#6d452f', glass: '#4e5246', paper: '#796143', night: '#364442' }[variant];
    const trim = { cream: '#f2ddbb', wood: '#ca945c', glass: '#969582', paper: '#bd9c6e', night: '#778780' }[variant];
    const handle = space.rooms[0]?.doorSwing === 'left' ? 102 : 25;
    const point = (x: number, y: number) => `${x.toFixed(2)},${y.toFixed(2)}`;
    const panel = (x: number, y: number, w: number, h: number) => [point(x, y), point(x + w, y), point(x + w, y + h), point(x, y + h)].join(' ');
    const molded = variant === 'wood' || variant === 'cream' || variant === 'night';
    return <g>
        {shadow && <polygon points={panel(-5, -4, 138, 313)} fill="#61503b" opacity=".25" transform="translate(4 5)"/>}
        <polygon points={panel(0, 0, 128, 307)} fill={rail}/>
        <polygon points={panel(3, 3, 122, 301)} fill={trim}/>
        <polygon points={panel(7, 7, 114, 297)} fill={rail}/>
        <polygon points={panel(10, 9, 108, 294)} fill={`url(#${id}-${variant})`}/>
        {molded && <>
            {Array.from({ length: 29 }, (_, index) => {
                const x = 11 + 105 * fraction(index), y = 12 + 191 * fraction(index + 103);
                return <path key={index} d={`M${point(x, y)} Q${point(x + 5 * (fraction(index + 25) - .5), y + 38)} ${point(x - 1, Math.min(300, y + 38 + 100 * fraction(index + 53)))}`} fill="none" stroke={index % 3 ? rail : '#fbeccf'} strokeWidth={.33 + fraction(index + 77) * .56} opacity={variant === 'cream' ? .17 : .22}/>;
            })}
            {variant !== 'cream' && <>
                <polygon points={panel(25, 28, 78, 117)} fill="none" stroke={rail} strokeWidth="2.2"/>
                <polygon points={panel(28, 31, 71, 111)} fill="none" stroke={trim} strokeWidth="1" opacity=".92"/>
            </>}
            <polygon points={panel(25, 177, 78, 106)} fill="none" stroke={rail} strokeWidth="2.4"/>
            <polygon points={panel(28, 180, 71, 100)} fill="none" stroke={trim} strokeWidth="1.1"/>
            {variant === 'cream' && <g transform="translate(65 93)">
                <ellipse rx="29" ry="39" fill={rail}/><ellipse rx="26" ry="36" fill={`url(#${id}-brass)`}/><ellipse rx="23.4" ry="33.4" fill={`url(#${id}-glass)`}/>
                <path d="m-21 3 35-28 6 11-35 28z" fill="#e9edcb" opacity=".37"/>
                <path d="M0-34v68M-23 0h46" stroke="#ead1a7" strokeWidth="3.7"/><path d="M2-33v66M-22 2h43" stroke="#987d5e" strokeWidth="1"/>
            </g>}
        </>}
        {variant === 'glass' && <>
            <g opacity=".54" filter={`url(#${id}-glass-blur)`}>
                <ellipse cx="77" cy="107" rx="34" ry="30" fill={`url(#${id}-glow)`}/>
                <ellipse cx="77" cy="104" rx="14" ry="6" fill="#f7ddaf"/>
                <path d={`M${point(40, 178)}L${point(101, 182)}L${point(103, 189)}L${point(41, 188)}Z M${point(46, 186)}L${point(50, 186)}L${point(48, 249)}L${point(43, 249)}Z`} fill="#72583e"/>
                <path d={`M${point(73, 155)}L${point(95, 152)}L${point(95, 177)}L${point(73, 181)}Z M${point(80, 196)}L${point(103, 193)}L${point(106, 260)}L${point(82, 259)}Z`} fill="#5f6655"/>
                <path d={`M${point(31, 191)}Q${point(28, 138)} ${point(31, 132)}Q${point(49, 145)} ${point(31, 191)}Z`} fill="#667454"/>
            </g>
            {Array.from({ length: 35 }, (_, index) => <path key={index} d={`M${point(11 + index * 3.05, 10)}L${point(11 + index * 3.05, 301)}`} stroke={index % 2 ? '#e0d2ad' : '#626456'} strokeWidth={index % 2 ? 1 : .65} opacity=".38"/>)}
            <polygon points={panel(61.5, 7, 4.5, 297)} fill={rail}/>
        </>}
        {variant === 'paper' && <>
            {[9, 39, 64, 89, 117].map(x => <polygon key={x} points={panel(x, 7, 2.7, 298)} fill={rail}/>)}
            {Array.from({ length: 11 }, (_, index) => <polygon key={index} points={panel(9, 9 + 29.27 * index, 110, 2.7)} fill={rail}/>)}
            <path d={`M${point(16, 86)}Q${point(44, 195)} ${point(72, 235)} M${point(41, 144)}Q${point(59, 117)} ${point(79, 119)} M${point(49, 155)}Q${point(61, 196)} ${point(90, 199)}`} stroke="#777553" strokeWidth="5" opacity=".16" fill="none"/>
        </>}
        <g transform={`translate(${handle} 156) scale(${handle < 64 ? 1 : -1} 1)`}>
            <path d="M-3-13Q0-18 3-15L5-12V13Q2 18-3 15L-5 11V-10Z" fill="#3b2b21" opacity=".35" transform="translate(2 2)"/>
            <path d="M-3-13Q0-18 3-15L5-12V13Q2 18-3 15L-5 11V-10Z" fill={`url(#${id}-brass)`} stroke="#785230" strokeWidth=".65"/>
            <circle cy="-12" r=".9" fill="#67492e"/><circle cy="10" r=".8" fill="#67492e"/>
            <circle r="4.4" fill={`url(#${id}-brass)`} stroke="#956335" strokeWidth=".6"/>
            <path d="M0-.3Q9-2.8 16-1.7L19-1Q21 0 18.4 1.8Q11 1.5 2.3 2.8Z" fill={`url(#${id}-brass)`} stroke="#8e6139" strokeWidth=".65"/>
            {variant === 'wood' && <>
                <path d="M-2 4Q-6 15 0 24" fill="none" stroke="#5f6641" strokeWidth="1.7"/>
                <circle cy="24" r="2.4" fill={`url(#${id}-brass)`}/>
                <path d="M-2 26Q0 23 2 26L6 50Q2 54-5 51Z" fill="#64734f" stroke="#46543d" strokeWidth=".6"/>
                <path d="M-1 28-3 50M1 28l2 23m0-23 2 21" stroke="#b6ad72" opacity=".64" strokeWidth=".6"/>
            </>}
        </g>
    </g>;
}

const greens = ['#69784e', '#818b53', '#5b6d46', '#a0a269', '#8d965c', '#525e40', '#72845b'];

function Leaf({ x, y, angle, size, color }: { x: number; y: number; angle: number; size: number; color: string }) {
    return <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`}>
        <path d="M0 0 Q7-12 23-8Q22 6 5 7Q1 5 0 0Z" fill={color}/>
        <path d="M0 1Q9-1 21-7M7 0l6 3M11-2l4-4" fill="none" stroke="#d8c48c" strokeWidth=".45" opacity=".66"/>
    </g>;
}

function Vine({ x, y, scale, mirrors = false }: { x: number; y: number; scale: number; mirrors?: boolean }) {
    const points = [[0, 71], [19, 51], [36, 37], [61, 22], [89, 19], [113, 21], [146, 28], [165, 40], [181, 55], [196, 62], [221, 74], [245, 93]];
    return <g transform={`translate(${x} ${y}) scale(${mirrors ? -scale : scale} ${scale})`}>
        <path d="M-7 117Q-10 83 24 53Q54 22 98 20Q148 12 186 53Q207 74 245 93 M41 54Q45 79 64 108 M84 22Q108 48 115 70 M168 38Q178 74 152 90" fill="none" stroke="#66563f" strokeWidth="2.7" strokeLinecap="round"/>
        {points.flatMap(([px, py], index) => [-1, 1, 0].map((side, variant) => <Leaf key={`${index}-${side}`} x={px + side * (variant + 3)} y={py + 3 * side} angle={side * (64 + 20 * fraction(index)) + index * 4} size={.62 + fraction(index * 4 + variant) * .48} color={greens[(index + 2 * variant) % greens.length]}/>))}
        {[[49, 70, 49], [57, 87, 62], [63, 104, 74], [98, 43, 35], [111, 61, 61], [159, 72, 111], [151, 84, 131]].map(([px, py, angle], index) => <Leaf key={index} x={px} y={py} angle={angle} size={.97} color={greens[index]}/>)}
    </g>;
}

function Planter({ id, x, y, scale }: { id: string; x: number; y: number; scale: number }) {
    const stems = [[-53, -159], [-52, -130], [-29, -179], [-28, -116], [-12, -164], [12, -180], [37, -150], [53, -120], [47, -100], [11, -112], [-54, -100], [-13, -146], [25, -128]];
    return <g transform={`translate(${x} ${y}) scale(${scale})`}>
        <ellipse cy="3" rx="47" ry="12" fill="#4b4034" opacity=".2" filter={`url(#${id}-blur)`}/>
        <path d="M-37-68Q-34-25-26-4Q0 17 26-4Q34-28 37-68Z" fill={`url(#${id}-pot)`} stroke="#ad8f6d" strokeWidth="1.2"/>
        <ellipse cy="-68" rx="37" ry="12" fill={`url(#${id}-pot)`} stroke="#dcca9e" strokeWidth="1.3"/>
        <ellipse cy="-68" rx="30" ry="7.1" fill="#776044"/>
        <path d="M-29-61Q0-52 29-61M-29-19Q0-9 27-19M-27-11Q0 0 25-11" fill="none" stroke="#a88d6d" opacity=".6"/>
        <path d="M-2-68Q-5-116 6-165M-3-69Q-7-105-24-147M-3-69Q-1-100 25-136" fill="none" stroke="#7a6348" strokeWidth="2.7"/>
        {stems.map(([px, py], index) => <g key={index}>
            <path d={`M-2-80 Q${px * .33},${py * .84} ${px * .78},${py}`} stroke="#7f704e" strokeWidth="1.3" fill="none"/>
            <Leaf x={px * .78} y={py} angle={px < 0 ? 165 + index * 3 : -28 + index * 3} size={1.34 + .65 * fraction(index * 9)} color={greens[index % greens.length]}/>
        </g>)}
    </g>;
}

function Dapple({ id, card = false, wall = false }: { id: string; card?: boolean; wall?: boolean }) {
    const spots = Array.from({ length: card ? 90 : 142 }, (_, index) => {
        const u = fraction(index * 3), v = fraction(index * 3 + 1), r = fraction(index * 3 + 2);
        const x = card ? -10 + u * 455 : wall ? u * 307 : 120 + u * 298 - v * 146;
        const y = card ? 2 + v * 236 : wall ? 121 + u * 84 + v * 362 : 392 + v * 276;
        return <ellipse key={index} cx={x} cy={y} rx={2 + r * (card ? 13 : 20)} ry={1.1 + r * 5.2} transform={`rotate(${card ? 38 : 21} ${x} ${y})`} fill={index % 3 ? '#fff1c7' : '#655740'} opacity={index % 3 ? .17 + r * .15 : .11 + r * .11}/>;
    });
    return <g filter={`url(#${id}-blur)`} pointerEvents="none">{spots}</g>;
}

const points = (...vertices: [number, number][]) => vertices.map(vertex => vertex.join(',')).join(' ');
const viewBox = `0 0 ${HALL_WIDTH} ${HALL_HEIGHT}`;
const left = (x: number, y: number) => hallWallPoint('left', x, y);
const right = (x: number, y: number) => hallWallPoint('right', x, y);
const corridorFloor = points(left(0, hallFloorY), [hallBackLeft.x, hallBackLeft.floor],
    [hallBackRight.x, hallBackRight.floor], right(HALL_WIDTH, hallFloorY), [HALL_WIDTH, HALL_HEIGHT], [0, HALL_HEIGHT]);
const windowTop = 24;
const corridorWindow = points(right(381, windowTop), right(HALL_WIDTH, windowTop), right(HALL_WIDTH, 632), right(381, 632));

function Hall({ id }: { id: string }) {
    const floorRays = [-224, -154, -84, -8, 62, 120, 185, 250, 318, 390, 465, 533];
    return <svg className="ps-hall-art" viewBox={viewBox} aria-hidden="true">
        <ArtDefs id={id}/>
        <defs>
            <clipPath id={`${id}-hall-floor`}><polygon points={corridorFloor}/></clipPath>
            <clipPath id={`${id}-hall-window`}><polygon points={corridorWindow}/></clipPath>
        </defs>
        <rect width={HALL_WIDTH} height={HALL_HEIGHT} fill={`url(#${id}-ceiling)`}/>
        <rect x={hallBackLeft.x} y={hallBackLeft.ceiling} width={hallBackRight.x - hallBackLeft.x}
            height={hallBackLeft.floor - hallBackLeft.ceiling} fill="#bea07f"/>
        <path d={`M254 ${hallBackLeft.floor}V272Q312 221 370 272V${hallBackLeft.floor}Z`} fill="#b69a79"/>
        <path d={`M254 ${hallBackLeft.floor}V272Q312 221 370 272V${hallBackLeft.floor}`} fill="none" stroke="#d6bb95" strokeWidth="5" opacity=".75"/>
        <polygon points={points(left(0, hallCeilingY), [hallBackLeft.x, hallBackLeft.ceiling], [hallBackLeft.x, hallBackLeft.floor], left(0, hallFloorY))} fill={`url(#${id}-wall)`}/>
        <polygon points={points(right(HALL_WIDTH, hallCeilingY), [hallBackRight.x, hallBackRight.ceiling], [hallBackRight.x, hallBackRight.floor], right(HALL_WIDTH, hallFloorY))} fill="#c2a586"/>
        <polygon points={points(left(0, 48), left(hallBackLeft.x, 48), left(hallBackLeft.x, 72), left(0, 72))} fill="#d1b493" opacity=".7"/>
        {[54, 77].map(y => <polyline key={y} points={points(left(0, y), left(hallBackLeft.x, y))} stroke="#ad8c6a" strokeWidth="1.4" opacity=".32" fill="none"/>)}
        <polygon points={corridorFloor} fill={`url(#${id}-floor)`}/>
        <g clipPath={`url(#${id}-hall-floor)`}>
            {floorRays.map((x, index) => <g key={x}>
                <polyline points={points(hallFloorPoint(x, hallBackLeft.floor), hallFloorPoint(x, HALL_HEIGHT))} stroke="#76573f" strokeWidth={.85 + index * .09} opacity=".53"/>
                <polyline points={points(hallFloorPoint(x + 3, hallBackLeft.floor), hallFloorPoint(x + 3, HALL_HEIGHT))} stroke="#f2d7ac" strokeWidth="1" opacity=".38"/>
            </g>)}
            {[445, 472, 506, 549, 604, 673].map(y => <path key={y} d={`M0 ${y}h${HALL_WIDTH}`} stroke="#79563a" strokeWidth=".85" opacity=".39" fill="none"/>)}
            {Array.from({ length: 56 }, (_, index) => {
                const x = -220 + fraction(index) * 740, y = 436 + fraction(index + 73) * 245;
                return <polyline key={index} points={points(hallFloorPoint(x, y), hallFloorPoint(x, y + 10 + fraction(index + 10) * 32))}
                    stroke={index % 2 ? '#e3c79a' : '#9c7854'} fill="none" opacity=".23" strokeWidth=".7"/>;
            })}
            <path d="M370 439l13 21L91 684H18ZM389 467l13 23-192 194h-77ZM410 501l13 28-66 155H249Z" fill="#ffe7ad" opacity=".41"/>
            <path d="M370 443 45 684m311-236L0 668m396-190L153 684m268-159L291 684M77 624l222 60m-158-111 245 63m-187-103 232 46m-166-97 167 43" fill="none" stroke="#735a46" opacity=".30" strokeWidth="5.4"/>
            <Dapple id={id}/>
        </g>
        <polygon points={points(left(0, 637), left(hallBackLeft.x, 637), [hallBackLeft.x, hallBackLeft.floor], left(0, hallFloorY))} fill="#a17d5d"/>
        <polygon points={points(right(HALL_WIDTH, 637), right(hallBackRight.x, 637), [hallBackRight.x, hallBackRight.floor], right(HALL_WIDTH, hallFloorY))} fill="#b08b68"/>
        <polyline points={points(left(0, 640), left(hallBackLeft.x, 640))} stroke="#d0ad83" fill="none" strokeWidth="2.6"/>
        <polygon points={corridorWindow} fill={`url(#${id}-sky)`} stroke="#9e8163" strokeWidth="4"/>
        <g clipPath={`url(#${id}-hall-window)`}>
            {Array.from({ length: 45 }, (_, index) => {
                const [x, y] = right(381 + 46 * fraction(index + 29), windowTop + 608 * fraction(index + 62));
                return <ellipse key={index} cx={x} cy={y} rx={4 + 12 * fraction(index)} ry={2.5 + 7 * fraction(index + 103)} fill={greens[index % greens.length]} opacity=".74"/>;
            })}
            {[228, 387, 547].map(y => <g key={y}>
                <polyline points={points(right(381, y), right(HALL_WIDTH, y))} fill="none" stroke="#926b48" strokeWidth="5.2"/>
                <polyline points={points(right(381, y - 4), right(HALL_WIDTH, y - 4))} fill="none" stroke="#edce9e" strokeWidth="1.7"/>
            </g>)}
            {[393, 412].map(x => <polyline key={x} points={points(right(x, windowTop), right(x, 632))} fill="none" stroke="#926b48" strokeWidth="4.1"/>)}
        </g>
        <polygon points={points(right(379, 632), right(HALL_WIDTH, 632), right(HALL_WIDTH, 646), right(379, 646))} fill="#e3c5a0"/>
        <polyline points={points(right(379, windowTop), right(379, hallFloorY))} stroke="#f4e4c9" strokeWidth="3" opacity=".6" fill="none"/>
        <path d="M5 35Q87 114 153 114Q196 117 222 128" fill="none" stroke="#9d8668" strokeWidth="18" opacity=".15" filter={`url(#${id}-blur)`}/>
        <path d="M244 38v61" stroke="#745639" strokeWidth="2.3"/>
        <ellipse cx="244" cy="37" rx="9" ry="3.8" fill={`url(#${id}-brass)`}/>
        <ellipse cx="244" cy="121" rx="53" ry="48" fill={`url(#${id}-glow)`} opacity=".45"/>
        <ellipse cx="244" cy="122" rx="20" ry="19" fill="#f6d59d" stroke="#ad835b" strokeWidth="1.2"/>
        {[-12, -8, -4, 0, 4, 8, 12].map(x => <path key={x} d={`M${244 + x * .40} 105Q${244 + x * 2.05} 122 ${244 + x * .4} 140`} fill="none" stroke={x % 3 ? '#f8e8bf' : '#c8a16a'} strokeWidth="1.12"/>)}
        <path d="M239 103q0-12 5-12t5 12Zm-1 36h12l-2 4h-8Z" fill={`url(#${id}-brass)`}/>
    </svg>;
}

function HallForeground({ id, hasDoor }: { id: string; hasDoor: boolean }) {
    const mat = (leftX: number, rightX: number, nearY: number, farY: number) => points(
        hallFloorPoint(leftX, nearY), hallFloorPoint(leftX, farY),
        hallFloorPoint(rightX, farY), hallFloorPoint(rightX, nearY),
    );
    return <svg className="ps-hall-art ps-hall-foreground" viewBox={viewBox} aria-hidden="true">
        <path d="M380 247l-20 16L36 319 2 294ZM380 320l-27 23L0 470v-36Zm0 71-20 26L0 594v-35Z" fill="#ffedbf" opacity=".16"/>
        <Dapple id={id} wall/>
        {hasDoor && <>
            <polygon points={mat(-2, 77, 652, 555)} fill="#a6875d" opacity=".64" transform="translate(0 3)"/>
            <polygon points={mat(-2, 77, 652, 555)} fill="#c8a776" stroke="#a88558" strokeWidth="1.7"/>
            <polygon points={mat(5, 70, 644, 562)} fill="none" stroke="#e6c790" strokeWidth="1.8" strokeDasharray="2 1.7"/>
        </>}
        <Planter id={id} x={12} y={669} scale={.89}/>
        <Planter id={id} x={361} y={455} scale={.29}/>
        <Vine x={-34} y={-14} scale={1.07}/>
        <Vine x={406} y={208} scale={.37} mirrors/>
        <g transform="translate(384 478)">
            <path d="M-14 16-19 104m53-86 6 87m-29-86 2 66" stroke="#896747" strokeWidth="5.5" fill="none"/>
            <ellipse cy="15" rx="36" ry="11" fill="#b38c60" stroke="#805b41" strokeWidth="1.1"/>
            <path d="M-25 12l42-4 5 4-43 6Z" fill="#656b53"/><path d="M-22 8l40-4 2 5-41 6Z" fill="#d5c4a2"/>
            <path d="M-2-22q8 13 2 27h19q-7-15-1-26Z" fill="#a8b5a2" stroke="#d7d6ba" strokeWidth="1.5"/>
            <path d="M9-3 4-43m7 43 14-52m-13 51 4-40" stroke="#8d9562" strokeWidth="1.4"/>
            {Array.from({ length: 19 }, (_, i) => <circle key={i} cx={-7 + 38 * fraction(i + 18)} cy={-46 + 19 * fraction(i + 72)} r={2 + fraction(i + 14) * 3.2} fill={i % 3 ? '#fcf0cf' : '#dfd39d'}/>)}
        </g>
        <rect width={HALL_WIDTH} height={HALL_HEIGHT} fill={`url(#${id}-shade)`}/>
        <rect width={HALL_WIDTH} height={HALL_HEIGHT} filter={`url(#${id}-grain)`} opacity=".11" style={{ mixBlendMode: 'multiply' }}/>
    </svg>;
}

export default function Corridor({ spaces, onChoose }: { spaces: Space[]; onChoose: (space: Space) => void }) {
    const id = useId().replace(/[^\w-]/g, '');
    const corridor = useRef<HTMLElement>(null);
    const stage = useRef<HTMLDivElement>(null);
    const [page, setPage] = useState(0);
    const start = useRef<{ x: number; y: number }>();
    const skipClick = useRef(false);
    const pageCount = Math.max(1, Math.ceil(spaces.length / DOORS_PER_PAGE));
    const current = Math.min(page, pageCount - 1);
    const move = (amount: number) => setPage(Math.min(pageCount - 1, Math.max(0, current + amount)));
    const shown = spaces.slice(current * DOORS_PER_PAGE, (current + 1) * DOORS_PER_PAGE);

    useLayoutEffect(() => {
        const container = corridor.current;
        const scene = stage.current;
        if (!container || !scene) return;
        const fit = (width: number, height: number) => {
            const sx = width / HALL_WIDTH;
            const sy = height / HALL_HEIGHT;
            scene.style.transform = `scale(${sx},${sy})`;
            // Keep the plaque legible when the available hall is short.
            scene.style.setProperty('--ps-hall-plaque-height', String(Math.min(1.5, 1 / Math.min(1, sy))));
        };
        const resize = () => fit(container.clientWidth, container.clientHeight);
        resize();
        if (typeof ResizeObserver !== 'undefined') {
            const observer = new ResizeObserver(([entry]) => fit(entry.contentRect.width, entry.contentRect.height));
            observer.observe(container);
            return () => observer.disconnect();
        }
        window.addEventListener('resize', resize);
        return () => window.removeEventListener('resize', resize);
    }, []);

    return <section ref={corridor} className="ps-corridor" aria-label="全部空间走廊" onPointerDown={event => {
        skipClick.current = false;
        start.current = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : undefined;
    }} onPointerUp={event => {
        const initial = start.current;
        start.current = undefined;
        if (!initial) return;
        const dx = event.clientX - initial.x, dy = event.clientY - initial.y;
        if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { skipClick.current = true; move(dx > 0 ? -1 : 1); }
    }} onPointerCancel={() => { start.current = undefined; }}>
        <div ref={stage} className="ps-hall-stage" style={{ width: HALL_WIDTH, height: HALL_HEIGHT }}>
            <Hall id={id}/>
            {shown.map((space, index) => <button type="button" key={space.id} className="ps-hall-door"
                aria-label={`到${space.name}门口`} title={space.name} data-door-position={index}
                style={{ width: DOOR_WIDTH, height: DOOR_HEIGHT, transform: hallDoorTransforms[index] }}
                onClick={event => { if (!skipClick.current || event.detail === 0) onChoose(space); }}>
                <svg viewBox={`0 0 ${DOOR_WIDTH} ${DOOR_HEIGHT}`} aria-hidden="true"><DoorArt id={id} space={space} shadow={false}/></svg>
                <span className="ps-door-plaque"><span>{space.name}</span></span>
            </button>)}
            <HallForeground id={id} hasDoor={shown.length > 0}/>
        </div>
        {pageCount > 1 && <nav className="ps-hall-pagination" aria-label="走廊翻页">
            <button type="button" aria-label="上一段走廊" disabled={current === 0} onClick={() => move(-1)}><Arrow direction="left"/></button>
            <span aria-live="polite">{current + 1} / {pageCount}</span>
            <button type="button" aria-label="下一段走廊" disabled={current + 1 === pageCount} onClick={() => move(1)}><Arrow direction="right"/></button>
        </nav>}
    </section>;
}

function Arrow({ direction }: { direction: 'left' | 'right' }) {
    return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={direction === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}/>
    </svg>;
}

export function DoorCard({ space, onChoose }: { space: Space; onChoose: (space: Space) => void }) {
    const id = useId().replace(/[^\w-]/g, '');
    const variant = doorVariant(space);
    const artStyle = { '--ps-door-tone': variant === 'night' ? '#77857a' : '#d7bc94' } as CSSProperties;
    return <button type="button" className="ps-door-card" style={artStyle} aria-label={`到${space.name}门口`} title={space.name} onClick={() => onChoose(space)}>
        <svg viewBox="0 0 440 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <ArtDefs id={id}/>
            <path d="M0 0h440v240H0Z" fill={`url(#${id}-wall-card)`}/>
            <path d="M0 0h440v24L0 128Z" fill="#e8cfaa" opacity=".42"/>
            <path d="M214 0h14v240h-15q-6-106 1-240Z" fill="#89674a" opacity=".4" filter={`url(#${id}-blur)`}/>
            <g transform="translate(222 -57) scale(1.52 1.11)"><DoorArt id={id} space={space}/></g>
            <path d="M-6 32 77-2 440 186v39ZM-12 97 13 68l323 172h-75Z" fill="#fff0c6" opacity=".22"/>
            <Dapple id={id} card/>
            <Vine x={-26} y={-40} scale={1.12}/>
            <Vine x={-12} y={170} scale={.82}/>
            <path d="M0 0h440v240H0Z" fill={`url(#${id}-shade)`}/>
            <rect width="440" height="240" filter={`url(#${id}-grain)`} opacity=".13" style={{ mixBlendMode: 'multiply' }}/>
        </svg>
        <span className="ps-door-plaque"><span>{space.name}</span></span>
    </button>;
}
