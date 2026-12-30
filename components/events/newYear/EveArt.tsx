import React, { memo, useEffect, useId, useRef, useState } from 'react';
import { EveArtDefs } from './EveArtDefs';
import './EveArt.css';

type Point = [number, number];
type DumplingShape = 'odd' | 'fat' | 'nice';
type ReplyDrawing = 'heart' | 'star' | 'flower' | 'chopsticks' | 'wave';
type Verse = { upper: string; lower: string; heading: string };
type Show = { title: string; cast: 'birds' | 'dumplings' };

export interface EveArtProps {
  step: number;
  digit: number;
  guest: string;
  verse?: Verse;
  extra: boolean;
  give?: boolean;
  actorShape?: DumplingShape;
  show?: Show;
  ink: Point[];
  onInk?: (points: Point[]) => void;
  drawing?: 'moon' | 'dumpling';
  replyDrawing?: ReplyDrawing;
  onAdvance?: () => void;
}

const sceneDescriptions = [
  '雪落在红门上，两只灯笼照着门环。', '院门左右铺好了红纸。',
  '门两侧贴着你们共同写的春联。', '案板上摊开饺子皮，放好一勺馅。',
  '饺子馅放在面皮中央。', '刚包好的两只饺子挨在一起。',
  '青花碗里的饺子冒着热气。', '年夜饭桌上，你捏的饺子就在碗里。',
  '旧电视机上出现一档特别节目。', '剪纸小剧场开演。', '电视里的小演员谢幕。',
  '在雪夜的院子里，用呲花画一道光。', '夜空里两道光添成了一幅画。',
  '鞭炮挂在屋檐下，等着零点。', '院子上空的烟花和漫天红纸。',
  '电视片尾，出现今晚的演职员表。',
];

const dumplings: Record<DumplingShape, string> = { odd: 'ekOdd', fat: 'ekFat', nice: 'ekNice' };
const playerDrawingPaths = {
  moon: 'M134 153C104 219 164 251 200 219C165 300 59 215 134 153Z',
  dumpling: 'M59 241Q87 194 105 200L115 192L126 199L138 192L151 200L167 194L175 206Q198 219 206 247Q130 281 59 241ZM80 243Q140 209 185 244',
};
const replyDrawingPaths: Record<ReplyDrawing, string> = {
  heart: 'M238 233Q207 207 225 189Q242 173 258 198Q270 174 290 192Q314 214 256 249L238 233Z',
  star: 'M241 144L252 172L283 178L259 198L265 230L240 212L211 227L220 195L198 175L229 173ZM221 225Q203 270 147 275',
  flower: 'M253 207Q232 168 252 162Q268 160 265 194Q288 163 300 182Q308 200 277 207Q312 219 295 236Q279 249 266 221Q250 251 233 234Q216 218 253 207ZM266 215Q259 245 253 269Q265 253 280 257M253 269Q239 249 227 255',
  chopsticks: 'M184 215L333 147L337 152L184 218ZM191 248L341 170L343 176L191 251Z',
  wave: 'M191 207Q205 174 223 203T260 206T295 201T336 205M196 242Q212 220 229 240T267 240T305 237T340 242',
};

function fraction(n: number) {
  const x = Math.sin(n * 177.19 + 97.41) * 3019;
  return x - Math.floor(x);
}

const paint = (namespace: string, name: string) => `url(#${namespace}${name})`;

function ArtUse({ namespace, name, x = 0, y = 0, scale = 1, rotate = 0, color }: {
  namespace: string; name: string; x?: number; y?: number; scale?: number; rotate?: number; color?: string;
}) {
  return <use href={`#${namespace}${name}`} transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} color={color} />;
}

function ArtWord({ x, y, size, children, color = '#ffebbd', maxWidth }: {
  x: number; y: number; size: number; children: string; color?: string; maxWidth?: number;
}) {
  const length = Array.from(children).length;
  const textLength = maxWidth && length * size > maxWidth ? maxWidth : undefined;
  return (
    <text className="eve-art-word" x={x} y={y} fontSize={size} fill={color} textAnchor="middle"
      textLength={textLength} lengthAdjust={textLength ? 'spacingAndGlyphs' : undefined}>
      {children}
    </text>
  );
}

const Snow = memo(function Snow() {
  return <g>{Array.from({ length: 55 }, (_, i) => (
    <g key={i} className="eve-art-snow" style={{ animationDelay: `-${(fraction(i) * 10).toFixed(1)}s`, animationDuration: `${7 + i % 6}s` }}>
      <circle cx={(i * 83) % 408 - 8} cy={(i * 157) % 509 - 54} r={.45 + fraction(i + 51) * 1.45} fill="#fff9e9" opacity={.25 + .49 * fraction(i + 19)} />
    </g>
  ))}</g>;
});

function Couplets({ namespace, verse }: { namespace: string; verse: Verse }) {
  function writing(line: string, x: number) {
    const characters = Array.from(line);
    const lineSize = Math.min(14, 108 / Math.max(1, characters.length));
    const spacing = Math.min(17, 108 / Math.max(1, characters.length - 1));
    return characters.map((character, i) => (
      <ArtWord key={i} x={x} y={305 + i * spacing} size={lineSize} color="#ffda96">{character}</ArtWord>
    ));
  }
  return <g className="eve-art-enter">
    <ArtUse namespace={namespace} name="egPair" />
    {writing(verse.upper, 298.5)}
    {writing(verse.lower, 101.5)}
    <ArtWord x={200} y={262} size={13} maxWidth={80}>{verse.heading}</ArtWord>
  </g>;
}

function Gate({ namespace, step, verse }: Pick<EveArtProps, 'step' | 'verse'> & { namespace: string }) {
  return <g>
    <ArtUse namespace={namespace} name="egGate" />
    {step > 0 && <>
      <g clipPath={paint(namespace, 'enDoor')}>
        <rect x="119" y="271" width="162" height="168" fill={paint(namespace, 'enNight')} />
        <path fill="#9cafce" d="M114 367Q195 359 283 376V440H114Z" />
        <ArtUse namespace={namespace} name="enHouse" x={141} y={314} scale={.73} />
        <path fill="#c1d1df" d="M117 375Q185 365 245 379L281 374V445H117Z" />
        <path fill="#ffe2a8" opacity=".63" d="M181 373h39l48 70h-131z" />
        <circle cx="200" cy="368" r="103" fill={paint(namespace, 'enGlow')} opacity=".86" />
        <ArtUse namespace={namespace} name="egLamp" x={167} y={327} scale={.48} />
        <ArtUse namespace={namespace} name="egLamp" x={228} y={327} scale={.48} />
        {Array.from({ length: 7 }, (_, i) => <ellipse key={i} cx={193 + (i % 2 ? 8 : -5)} cy={385 + i * 9} rx={2 + i * .28} ry="4.2" fill="#7d7680" fillOpacity=".44" />)}
      </g>
      {(['Left', 'Right'] as const).map(edge => (
        <g key={edge} className={`eve-art-door${step === 2 ? ' eve-art-shut' : ''}`} style={{ transformOrigin: `${edge === 'Left' ? 119 : 281}px 350px` }}>
          <g clipPath={paint(namespace, `en${edge}`)}><ArtUse namespace={namespace} name="egGate" /></g>
        </g>
      ))}
    </>}
    {step === 1 && <ArtUse namespace={namespace} name="egPair" />}
    {step === 2 && (verse ? <Couplets namespace={namespace} verse={verse} /> : <ArtUse namespace={namespace} name="egPair" />)}
    <Snow />
  </g>;
}

function LiftedDumpling({ namespace, dumpling, give }: { namespace: string; dumpling: string; give: boolean }) {
  const sticks = give ? 'M402 101 252 181M411 114 269 198' : 'M-5 474 141 390M-1 488 156 402';
  const bands = give ? 'M370 119l-20 11m27-1-20 12' : 'M32 454l21-12m-17 26 21-12';
  return <g className={give ? 'eve-art-give-bite' : 'eve-art-taste-bite'}>
    <g fill="none" strokeLinecap="round">
      <path d={sticks} stroke="#37262d" strokeWidth="8.2" opacity=".32" transform="translate(2 4)" />
      <path d={sticks} stroke="#8f3031" strokeWidth="6.5" />
      <path d={sticks} stroke="#d85d44" strokeWidth="1.5" />
      <path d={bands} stroke="#e5b876" strokeWidth="5" />
      <path d={bands} stroke="#fff0b2" strokeWidth="1" />
    </g>
    <ArtUse namespace={namespace} name={dumpling} x={give ? 258 : 143} y={give ? 183 : 397} scale={.59} rotate={give ? -18 : 10} />
  </g>;
}

function Kitchen({ namespace, step, extra, actorShape = 'odd', give }: Pick<EveArtProps, 'step' | 'extra' | 'actorShape' | 'give'> & { namespace: string }) {
  const dumpling = extra ? dumplings.odd : dumplings.fat;
  const actorDumpling = dumplings[actorShape] || dumplings.odd;
  const filling = <>
    <ArtUse namespace={namespace} name="ekSkin" x={200} y={291} scale={1.14} />
    <g className="eve-art-fold">
      <ArtUse namespace={namespace} name="ekFilling" x={200} y={286} scale={step === 3 ? .74 : extra ? 1.4 : .93} />
    </g>
  </>;
  if (step <= 4) return <><ArtUse namespace={namespace} name="ekBoard" />{filling}</>;
  if (step === 5) return <>
    <ArtUse namespace={namespace} name="ekBoard" />
    <g className="eve-art-fold-up">{filling}</g>
    <g className="eve-art-join">
      <ArtUse namespace={namespace} name={dumpling} x={164} y={249} scale={.88} rotate={-13} />
      <ArtUse namespace={namespace} name={actorDumpling} x={236} y={342} scale={.82} rotate={11} />
    </g>
  </>;
  return <>
    <ArtUse namespace={namespace} name="ekBowl" />
    {step === 6 || give === undefined ? <ArtUse namespace={namespace} name={dumpling} x={179} y={272} scale={.59} rotate={-14} /> : null}
    <ArtUse namespace={namespace} name={actorDumpling} x={224} y={319} scale={.51} rotate={13} />
    {step === 7 && give !== undefined && <LiftedDumpling namespace={namespace} dumpling={dumpling} give={give} />}
    {Array.from({ length: 4 }, (_, i) => <g key={i} className="eve-art-wisp" style={{ animationDelay: `-${i * .92}s` }}>
      <path d={`M${145 + i * 35} 260q-22-28-2-60t-1-44`} stroke="#fffbde" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".75" />
    </g>)}
  </>;
}

function Television({ namespace, step, guest, verse, extra, show }: Pick<EveArtProps, 'step' | 'guest' | 'verse' | 'extra' | 'show'> & { namespace: string }) {
  const birds = show?.cast === 'birds';
  const title = show?.title || (birds ? '头一场雪' : '就尝一个');
  const set = birds ? 'etDuet' : 'etDuo';
  return <>
    <ArtUse namespace={namespace} name="etTV" />
    {(step === 8 || step === 15) ? (
      <g clipPath={paint(namespace, 'etScreen')}>
        <rect x="31" y="157" width="300" height="209" fill={paint(namespace, 'enDusk')} />
        {step === 8 ? <>
          <g className="eve-art-glow"><circle cx="181" cy="260" r="137" fill={paint(namespace, 'enGlow')} opacity=".26" /></g>
          <ArtWord x={181} y={218} size={14} color="#f2c08c">除 夕 特 别 频 道</ArtWord>
          <ArtWord x={181} y={268} size={29} maxWidth={247}>{`《${title}》`}</ArtWord>
          <ArtWord x={181} y={316} size={15} maxWidth={240}>{`特邀观众　你和${guest}`}</ArtWord>
        </> : <>
          <path d="M69 193H293M69 331H293" stroke="#c59a62" strokeWidth=".8" />
          <ArtWord x={181} y={226} size={22}>今 夜 鸣 谢</ArtWord>
          <ArtWord x={181} y={258} size={15} maxWidth={240}>{`门楣题字　　${verse?.heading || '春满人间'}`}</ArtWord>
          <ArtWord x={181} y={284} size={15}>{`特约出演　　${extra ? '歪耳朵' : '胖元宝'}`}</ArtWord>
          <ArtWord x={181} y={310} size={15} maxWidth={240}>{`守岁的人　　你和${guest}`}</ArtWord>
        </>}
        <rect x="31" y="157" width="300" height="209" fill={paint(namespace, 'etScan')} opacity=".72" />
        <rect x="31" y="157" width="300" height="209" fill={paint(namespace, 'etGlass')} />
      </g>
    ) : <>
      <g className="eve-art-on-station" clipPath={paint(namespace, 'etScreen')}>
        <ellipse cx="130" cy="322" rx={birds ? 38 : 39} ry={birds ? 5 : 4.4} fill="#88452d" opacity=".28" />
        <ellipse cx={birds ? 234 : 228} cy="324" rx={birds ? 38 : 34} ry="4.7" fill="#88452d" opacity=".28" />
        <g style={{ transformOrigin: '130px 320px' }} className="eve-art-act">
          <ArtUse namespace={namespace} name={`${set}${birds ? 'Left' : 'Large'}`} />
        </g>
        <g style={{ transformOrigin: '230px 320px', animationDelay: '-.74s' }} className="eve-art-act">
          <ArtUse namespace={namespace} name={`${set}${birds ? 'Right' : 'Small'}`} />
        </g>
        {birds && <>
          <path d="M181 233v82m-10 0h20" fill="none" stroke="#783e2d" strokeWidth="2.5" />
          <rect x="176" y="226" width="10" height="15" rx="5" fill="#693124" stroke="#efb467" />
        </>}
        <ArtWord x={181} y={215} size={17} color="#852b21" maxWidth={210}>{title}</ArtWord>
        <rect x="31" y="157" width="300" height="209" fill={paint(namespace, 'etScan')} opacity=".42" pointerEvents="none" />
      </g>
      {step === 9 && <rect className="eve-art-signal" x="31" y="157" width="300" height="209" rx="30" fill="#fff1bf" />}
    </>}
  </>;
}

function pathFromPoints(points: Point[]) {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
}

function Trail({ path, color, animate = false }: { path: string; color: string; animate?: boolean }) {
  return <g fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round">
    {[[13, .08], [6, .22], [2, .96]].map(([width, opacity]) => (
      <path key={width} d={path} pathLength="1" strokeWidth={width} opacity={opacity} className={animate ? 'eve-art-tail' : undefined} />
    ))}
  </g>;
}

function Burst({ namespace, x, y, size, color, delay }: {
  namespace: string; x: number; y: number; size: number; color: string; delay: number;
}) {
  return <g transform={`translate(${x} ${y})`}>
    <g className="eve-art-sparks" style={{ animationDelay: `${delay}s` }}>
      <circle r={size * .7} fill={paint(namespace, 'enGlow')} opacity=".68" />
      {Array.from({ length: 33 }, (_, i) => {
        const angle = i * Math.PI * 2 / 33;
        const magnitude = size * (.55 + fraction(i + x) * .46);
        const a = Math.round(Math.cos(angle) * magnitude);
        const b = Math.round(Math.sin(angle) * magnitude);
        return <g key={i}>
          <path d={`M${a * .17} ${b * .17}Q${a * .82} ${b * .78} ${a} ${b + size * .14}`} stroke={color}
            strokeWidth={i % 2 ? 1.3 : .9} strokeDasharray="1 3 12 2 2 3" strokeLinecap="round" fill="none" />
          <circle cx={a} cy={b + size * .14} r={i % 2 ? 1.1 : 1.6} fill="#fff4d8" />
        </g>;
      })}
      <circle r="3" fill="#fff1bc" />
    </g>
  </g>;
}

function Crackers({ namespace, blast }: { namespace: string; blast: boolean }) {
  return <g transform="translate(36 148)">
    <path d="M0-148V-22" stroke="#936744" strokeWidth="1.8" />
    <g transform="rotate(45)">
      <rect x="-17" y="-17" width="34" height="34" rx="2" fill="#ba3532" stroke="#efba69" />
      <rect x="-14" y="-14" width="28" height="28" fill="none" stroke="#efbf67" />
    </g>
    <ArtWord x={0} y={7} size={20}>春</ArtWord>
    {Array.from({ length: 26 }, (_, i) => <g key={i} transform={`translate(0 ${i * 5.5 + 22}) rotate(${i % 2 ? 44 : -44})`}>
      <g className={blast ? 'eve-art-string' : undefined} style={blast ? { animationDelay: `${(25 - i) * .044}s` } : undefined}>
        <ArtUse namespace={namespace} name="enCracker" />
        {blast && <circle cx="0" cy="18" r="24" fill={paint(namespace, 'enGlow')} opacity=".69" />}
      </g>
    </g>)}
  </g>;
}

const NightBackdrop = memo(function NightBackdrop({ namespace, fireworks }: { namespace: string; fireworks: boolean }) {
  return <>
    <rect width="400" height="500" fill={paint(namespace, 'enNight')} />
    <ellipse cx="124" cy="246" rx="218" ry="265" fill={paint(namespace, 'enSkyGlow')} />
    {Array.from({ length: 134 }, (_, i) => <circle key={i} cx={(i * 173) % 397} cy={(i * 79) % 381} r={.26 + fraction(i) * .92}
      fill={i % 2 ? '#ffeec4' : '#c9dbff'} opacity={.16 + .7 * fraction(i + 8)} />)}
    {fireworks && <>
      <Burst namespace={namespace} x={65} y={148} size={85} color="#ff9b71" delay={-.42} />
      <Burst namespace={namespace} x={324} y={171} size={108} color="#ffda8b" delay={.18} />
      <Burst namespace={namespace} x={158} y={241} size={97} color="#ffcc89" delay={.72} />
      <Burst namespace={namespace} x={236} y={106} size={75} color="#ffc5dc" delay={1.65} />
      <Burst namespace={namespace} x={282} y={295} size={58} color="#a2c6ff" delay={-.6} />
    </>}
    <ArtUse namespace={namespace} name="enFront" />
    {[[71, 324, .64], [150, 350, .36], [260, 335, .48], [314, 316, .6]].map(([x, y, scale], i) => (
      <g key={i} transform={`translate(${x} ${y}) scale(${scale})`}>
        <g className="eve-art-sway" style={{ animationDelay: `-${i}s` }}><ArtUse namespace={namespace} name="egLamp" /></g>
      </g>
    ))}
  </>;
});

function Night({ namespace, step, digit, ink, drawing = 'dumpling', replyDrawing, liveTip }: {
  namespace: string; step: number; digit: number; ink: Point[]; drawing: EveArtProps['drawing'];
  replyDrawing?: ReplyDrawing; liveTip?: Point;
}) {
  const ownPath = ink.length ? pathFromPoints(ink) : playerDrawingPaths[drawing];
  const answer = replyDrawing || (drawing === 'moon' ? 'star' : ink.length ? 'heart' : 'chopsticks');
  return <>
    <NightBackdrop namespace={namespace} fireworks={step === 14} />
    {(step === 11 || step === 12) && <>
      {(ink.length > 1 || step === 12) && <Trail path={ownPath} color="#ffd37d" animate={step === 12 && !ink.length} />}
      {liveTip && <>
        <circle cx={liveTip[0]} cy={liveTip[1]} r="23" fill={paint(namespace, 'enGlow')} />
        <ArtUse namespace={namespace} name="enTwinkle" x={liveTip[0]} y={liveTip[1]} scale={1.18} color="#fff4cb" />
      </>}
      {step === 11 && !ink.length && !liveTip && <g className="eve-art-glow">
        <circle cx="196" cy="221" r="45" fill={paint(namespace, 'enGlow')} />
        <ArtUse namespace={namespace} name="enTwinkle" x={196} y={221} scale={2} color="#fff4cb" />
      </g>}
      {step === 12 && <Trail path={replyDrawingPaths[answer]} color="#ffb59c" animate />}
    </>}
    {(step === 13 || step === 14) && <>
      <Crackers namespace={namespace} blast={step === 14} />
      {digit > 0 && <g key={digit} className="eve-art-count">
        <circle cx="200" cy="212" r="111" fill={paint(namespace, 'enGlow')} opacity=".29" />
        <circle cx="200" cy="214" r="83" fill="none" stroke="#ffdfad" strokeDasharray="2 5" strokeWidth="1.4" />
        {Array.from({ length: 38 }, (_, i) => (
          <circle key={i} cx={200 + Math.sin(i * 2.5) * (81 + fraction(i) * 13)} cy={214 + Math.cos(i * 2.5) * (81 + fraction(i) * 13)} r="1.3" fill="#fff0bb" />
        ))}
        <text x="200" y="263" textAnchor="middle" fill="#ffe4af" fontSize="148" fontFamily="Georgia,serif">{digit}</text>
      </g>}
    </>}
    {step === 14 && Array.from({ length: 63 }, (_, i) => (
      <g key={i} className="eve-art-snow" style={{ animationDelay: `-${i * .111}s`, animationDuration: `${2.4 + fraction(i) * 2}s` }}>
        <path d="M0 0l5-2 1.6 5-5 2Z" fill={i % 3 ? '#dd3d34' : '#f8b467'} transform={`translate(${i * 43 % 397} ${(i * 151 % 379) + 70}) rotate(${i * 75})`} />
      </g>
    ))}
  </>;
}

const advanceAreas: Partial<Record<number, { label: string; x: number; y: number; width: number; height: number; generate?: boolean }>> = {
  2: { label: '进屋包饺子', x: 116, y: 271, width: 168, height: 174 },
  4: { label: '捏紧两边', x: 110, y: 190, width: 180, height: 205, generate: true },
  5: { label: '端上年夜饭', x: 102, y: 200, width: 196, height: 200 },
  7: { label: '去看春晚', x: 55, y: 175, width: 290, height: 225, generate: true },
  8: { label: '拧一下旋钮', x: 327, y: 269, width: 52, height: 70 },
};

function Hotspot({ area, onAdvance }: { area: NonNullable<typeof advanceAreas[number]>; onAdvance: () => void }) {
  return <g className="eve-art-hotspot" role="button" tabIndex={0} aria-label={area.label} onClick={onAdvance}
    data-manual-relay-action={area.generate ? 'generate' : undefined}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onAdvance();
      }
    }}>
    <rect x={area.x} y={area.y} width={area.width} height={area.height} rx="7" fill="transparent" />
  </g>;
}

function pointFromEvent(event: React.PointerEvent<SVGSVGElement>): Point | null {
  const svg = event.currentTarget;
  const transform = svg.getScreenCTM();
  if (!transform) return null;
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const local = point.matrixTransform(transform.inverse());
  const x = Math.round(local.x);
  const y = Math.round(local.y);
  return x >= 6 && x <= 394 && y >= 118 && y <= 350 ? [x, y] : null;
}

export function EveArt({ step, digit, guest, verse, extra, give, actorShape, show, ink, onInk, drawing, replyDrawing, onAdvance }: EveArtProps) {
  const namespace = `eve-art-${useId().replace(/:/g, '')}-`;
  const svgRef = useRef<SVGSVGElement>(null);
  const activePointer = useRef<number | null>(null);
  const draftPoints = useRef<Point[]>([]);
  const [draft, setDraft] = useState<Point[] | null>(null);
  const [motionPaused, setMotionPaused] = useState(false);
  const canDraw = step === 11 && !!onInk;
  const hotspot = onAdvance ? advanceAreas[step] : undefined;

  useEffect(() => {
    if (!canDraw) {
      activePointer.current = null;
      draftPoints.current = [];
      setDraft(null);
    }
  }, [canDraw]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    let inViewport = true;
    const updateMotion = () => setMotionPaused(document.hidden || !inViewport);
    updateMotion();
    document.addEventListener('visibilitychange', updateMotion);
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      inViewport = !!entry?.isIntersecting;
      updateMotion();
    });
    observer?.observe(svg);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', updateMotion);
    };
  }, []);

  function begin(event: React.PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || activePointer.current !== null) return;
    const point = pointFromEvent(event);
    if (!point) return;
    activePointer.current = event.pointerId;
    draftPoints.current = [point];
    setDraft(draftPoints.current);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch (error) {
      // The pointer may have lifted while the touch gesture began. Retain the ordinary SVG pointer-up path.
      console.warn('[EveArt] spark pointer capture unavailable', error);
    }
  }

  function extend(event: React.PointerEvent<SVGSVGElement>) {
    if (activePointer.current !== event.pointerId) return;
    const point = pointFromEvent(event);
    if (!point) return;
    const previous = draftPoints.current;
    const last = previous[previous.length - 1];
    if (last && Math.hypot(last[0] - point[0], last[1] - point[1]) < 2.7) return;
    const retained = previous.length >= 140 ? previous.filter((_, i) => i % 2 === 0) : previous;
    draftPoints.current = [...retained, point];
    setDraft(draftPoints.current);
  }

  function finish(event: React.PointerEvent<SVGSVGElement>) {
    if (activePointer.current !== event.pointerId) return;
    extend(event);
    activePointer.current = null;
    const result = draftPoints.current;
    draftPoints.current = [];
    setDraft(null);
    if (result.length > 1) onInk?.(result);
  }

  function cancel(event: React.PointerEvent<SVGSVGElement>) {
    if (activePointer.current !== event.pointerId) return;
    activePointer.current = null;
    draftPoints.current = [];
    setDraft(null);
  }

  function leave(event: React.PointerEvent<SVGSVGElement>) {
    if (!event.currentTarget.hasPointerCapture?.(event.pointerId)) finish(event);
  }

  return (
    <svg ref={svgRef} className={`eve-art${canDraw ? ' eve-art-drawing' : ''}${motionPaused ? ' eve-art-paused' : ''}`} viewBox="0 0 400 500" width="400" height="500"
      preserveAspectRatio="xMidYMid meet" role={hotspot || canDraw ? 'group' : 'img'}
      xmlns="http://www.w3.org/2000/svg" aria-label={sceneDescriptions[step] || sceneDescriptions[0]}
      onPointerDown={canDraw ? begin : undefined} onPointerMove={canDraw ? extend : undefined}
      onPointerLeave={canDraw ? leave : undefined}
      onPointerUp={canDraw ? finish : undefined} onPointerCancel={canDraw ? cancel : undefined}
      onLostPointerCapture={canDraw ? cancel : undefined}>
      <EveArtDefs namespace={namespace} />
      <g key={step}>
        {step <= 2 ? <Gate namespace={namespace} step={step} verse={verse} />
          : step <= 7 ? <Kitchen namespace={namespace} step={step} extra={extra} give={give} actorShape={actorShape} />
          : step <= 10 || step === 15 ? <Television namespace={namespace} step={step} guest={guest} verse={verse} extra={extra} show={show} />
          : <Night namespace={namespace} step={step} digit={digit} ink={draft && draft.length > 1 ? draft : ink} drawing={drawing} replyDrawing={replyDrawing} liveTip={draft?.[draft.length - 1]} />}
      </g>
      <rect width="400" height="500" fill={paint(namespace, 'enShade')} opacity=".6" pointerEvents="none" />
      <rect width="400" height="500" fill={paint(namespace, 'enFade')} pointerEvents="none" />
      {hotspot && onAdvance && <Hotspot area={hotspot} onAdvance={onAdvance} />}
    </svg>
  );
}
