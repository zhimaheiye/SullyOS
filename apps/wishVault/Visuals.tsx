import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import { readWishMedia } from '../../utils/wishVaultStore';
import { sanitizeWishVaultSvg } from '../../utils/wishVaultSvg';
import type { Ornament, Wish } from '../../utils/wishVaultTypes';

const sparks = [[31, 74], [51, 61], [65, 79], [42, 91], [59, 43], [35, 49], [63, 98], [32, 103], [48, 33], [50, 107], [72, 58], [25, 86]];
export function FireflyJar({ counts, size = 'lg' }: { counts: { resisted: number; rested: number; lapsed: number }; size?: 'lg' | 'sm' }) {
  const id = useId();
  const { resisted, rested, lapsed } = counts;
  const ratio = resisted + lapsed ? resisted / (resisted + lapsed) : 0;
  const mode = resisted ? 'lit' : lapsed ? 'ember' : rested ? 'rest' : 'empty';
  const ink = mode === 'lit' ? '#ffd878' : mode === 'rest' ? '#cabcf6' : '#da9a78';
  const liquid = 78 * ratio;
  return <svg className={`wv-jar wv-jar-${size} wv-jar-${mode}`} viewBox="0 0 100 135" role="img"
    aria-label={`继续学习 ${resisted} 次，放空休息 ${rested} 次，去玩了 ${lapsed} 次${resisted + lapsed ? `，蓄光 ${Math.round(ratio * 100)}%` : ''}`}>
    <defs>
      <clipPath id={`${id}-glass`}><path d="M35 28h30v8c10 7 16 13 16 28v39q0 14-16 14H35q-16 0-16-14V64c0-15 6-21 16-28z" /></clipPath>
      <linearGradient id={`${id}-body`} x1="0" x2="1" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#c7e5cf" stopOpacity=".34"/><stop offset=".55" stopColor="#83ac9f" stopOpacity=".05"/><stop offset="1" stopColor="#89bda9" stopOpacity=".29"/></linearGradient>
      <linearGradient id={`${id}-light`} x1="0" x2="0" y1="0" y2="1"><stop stopColor={ink} stopOpacity=".57"/><stop offset="1" stopColor={ink} stopOpacity=".19"/></linearGradient>
      <linearGradient id={`${id}-cap`}><stop stopColor="#88674c"/><stop offset=".52" stopColor="#e6be82"/><stop offset="1" stopColor="#92704d"/></linearGradient>
    </defs>
    <ellipse cx="50" cy="121" rx="35" ry="6" fill="#07150f" opacity=".33" />
    <path d="M35 28h30v8c10 7 16 13 16 28v39q0 14-16 14H35q-16 0-16-14V64c0-15 6-21 16-28z" fill={`url(#${id}-body)`} stroke="#c7e5cf" strokeOpacity=".57" strokeWidth="1.7" />
    <g clipPath={`url(#${id}-glass)`}>
      {ratio > 0 && <><rect x="19" y={117 - liquid} width="62" height={liquid} fill={`url(#${id}-light)`} />
        <ellipse cx="50" cy={117 - liquid} rx="31" ry="2.3" fill={ink} opacity=".55" /></>}
      {mode !== 'empty' && sparks.slice(0, mode === 'lit' ? 12 : mode === 'rest' ? 5 : 2).map(([x, y], index) => <g key={index}
        transform={`translate(${x} ${mode === 'ember' ? 108 - index * 5 : y})`} opacity={mode === 'lit' ? .14 + ratio * .86 : mode === 'rest' ? .6 : .35}>
        <g className="wv-spark" style={{ '--delay': `${index * -0.29}s` } as CSSProperties}>
          <circle r={size === 'sm' ? 4 : 5.7} fill={ink} opacity=".21"/><circle r={index % 3 ? 1.7 : 2.5} fill={ink}/>
        </g>
      </g>)}
    </g>
    <path d="M30 51q-6 7-6 20v21M26 101q1 10 12 10m31-62q7 7 7 18" fill="none" stroke="#ebfff5" strokeWidth="2.5" strokeLinecap="round" opacity=".44" />
    <rect x="32" y="18" width="36" height="13" rx="4" fill={`url(#${id}-cap)`} stroke="#f8da9b" strokeOpacity=".75" />
    <path d="M36 23h28m-26 4h23" stroke="#785638" strokeOpacity=".55" strokeLinecap="round"/>
  </svg>;
}

export function useBlobUrl(blob?: Blob) {
  const [asset, setAsset] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!blob) { setAsset(undefined); return; }
    const url = URL.createObjectURL(blob);
    setAsset({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return asset?.blob === blob ? asset?.url : undefined;
}

export function svgSource(svg?: string) {
  if (!svg) return undefined;
  try { return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitizeWishVaultSvg(svg))}`; }
  catch { return undefined; }
}

export function WishArt({ wish, ornament, preview }: { wish?: Wish; ornament: Ornament; preview?: string }) {
  const [asset, setAsset] = useState<{ id: string; blob: Blob }>();
  const [failedSource, setFailedSource] = useState<string>();
  useEffect(() => {
    if (!wish?.media) return;
    let live = true;
    const id = wish.media.assetId;
    void readWishMedia(wish).then(blob => { if (live && blob) setAsset({ id, blob }); }).catch(() => {});
    return () => { live = false; };
  }, [wish?.id, wish?.media]);
  const url = useBlobUrl(asset?.id === wish?.media?.assetId ? asset?.blob : undefined);
  const savedSvg = useMemo(() => svgSource(wish?.svg), [wish?.svg]);
  const src = preview || url || savedSvg;
  return <div className="wv-art">{src && failedSource !== src
    ? <img src={src} alt="" draggable={false} onError={() => setFailedSource(src)} /> : <DefaultOrnament ornament={ornament} />}</div>;
}
function DefaultOrnament({ ornament }: { ornament: Ornament }) {
  const id = useId();
  const palette: Record<Ornament, [string, string]> = {
    film: ['#92b8ae', '#345b61'], game: ['#dfafc8', '#935f91'], food: ['#fdbd8c', '#b9674e'], outdoor: ['#eac78e', '#9d713e'], other: ['#e8cc89', '#a55d45'],
  };
  const [light, dark] = palette[ornament];
  const fill = `url(#${id})`;
  return <svg viewBox="0 0 110 99" aria-hidden="true">
    <defs><linearGradient id={id} x2=".8" y2="1"><stop stopColor={light}/><stop offset="1" stopColor={dark}/></linearGradient></defs>
    <ellipse cx="55" cy="87" rx="35" ry="6" fill="#361e16" opacity=".2"/>
    {ornament === 'film' && <>
      <rect x="20" y="39" width="68" height="44" rx="8" fill={dark}/><rect x="20" y="36" width="63" height="43" rx="6" fill={fill}/>
      <path d="M24 49h55M29 69h13m4 0h8m-25 5h24" stroke="#e1e9d1" strokeWidth="2" strokeLinecap="round"/>
      <g transform="rotate(-14 22 38)"><rect x="19" y="27" width="65" height="13" rx="4" fill="#223c45"/><path d="m27 28 8 11m6-11 8 11m6-11 8 11m6-11 8 11" stroke="#cfe2c0" strokeWidth="4"/></g>
      <path d="m60 54 12 6-12 6z" fill="#fbe5a1"/>
    </>}
    {ornament === 'game' && <>
      <path d="M39 34h32q16 0 20 18l5 17q2 13-9 14-7 0-17-14H39q-11 14-18 14-11-1-9-14l5-17q4-18 22-18" fill={dark}/>
      <path d="M38 31h33q15 0 19 17l5 17q2 12-8 13-7 0-17-14H39q-10 14-18 14-10-1-8-13l5-17q4-17 20-17" fill={fill}/>
      <path d="M31 44v16m-8-8h16" stroke="#634567" strokeWidth="5" strokeLinecap="round"/>
      <circle cx="74" cy="44" r="3.7" fill="#fceaa5"/><circle cx="82" cy="52" r="3.7" fill="#f7dfea"/><circle cx="74" cy="60" r="3.7" fill="#edf2b5"/><circle cx="66" cy="52" r="3.7" fill="#faf2dd"/>
      <path d="M47 56h5m5 0h5" stroke="#7a537e" strokeWidth="2" strokeLinecap="round"/>
    </>}
    {ornament === 'food' && <>
      <ellipse cx="55" cy="80" rx="38" ry="8" fill="#9f9584"/><ellipse cx="55" cy="77" rx="38" ry="8" fill="#e6e3c8"/>
      <path d="M31 55h44l-8 24H40z" fill={fill}/><path d="m43 61 4 15m7-16v17m10-16-4 15" stroke="#f9dfab" strokeWidth="2"/>
      <path d="M29 55q-5-9 7-13 0-8 12-9 3-8 13-5 7 2 10 9 10 1 11 10 5 10-7 12H39q-8 0-10-4" fill="#ffdfc0"/>
      <path d="M37 47q9 4 17 0t17-1" fill="none" stroke="#e89484" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="55" cy="29" r="7" fill="#bc5263"/><path d="M55 26q1-8 7-10" fill="none" stroke="#697749" strokeWidth="2"/>
    </>}
    {ornament === 'outdoor' && <>
      <path d="M47 31v-6q0-6 9-6t9 6v6" fill="none" stroke={dark} strokeWidth="5"/>
      <rect x="32" y="30" width="48" height="54" rx="12" fill={dark}/><rect x="27" y="29" width="48" height="51" rx="12" fill={fill}/>
      <path d="M33 52q18 8 36 0v15q0 8-8 8H41q-8 0-8-8z" fill="#bc724d"/><path d="M33 57q17 6 36 0" fill="none" stroke="#f4d5a0" strokeWidth="2"/>
      <path d="M36 40q14-8 30 0" fill="none" stroke="#f8deb0" strokeLinecap="round" strokeWidth="2"/><path d="m41 68 8-6 7 5 6-6" fill="none" stroke="#f3c58e" strokeWidth="2"/>
    </>}
    {ornament === 'other' && <>
      <path d="M27 50h56v27q0 5-5 5H32q-5 0-5-5z" fill={fill}/><rect x="23" y="41" width="64" height="14" rx="4" fill="#bd7658"/>
      <path d="M51 41c-26 0-26-21-13-18 9 2 14 11 17 18m3 0c26 0 26-21 13-18-9 2-14 11-17 18" fill="none" stroke="#e6b86c" strokeWidth="5" strokeLinecap="round"/>
      <path d="M54 44v36" stroke="#f4d48a" strokeWidth="8"/><path d="M25 45h60" stroke="#f6bd88" strokeWidth="2"/>
    </>}
  </svg>;
}
