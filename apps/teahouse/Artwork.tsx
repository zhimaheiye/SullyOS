import React, { useId } from 'react';
import type { Piece } from '../../utils/teahouse/core';
import BambooArt from './BambooArt';

// Locally bundled Microsoft Fluent Emoji 3D artwork, MIT; see assets/teahouse/fluent/SOURCE.md.
export type GameIconName = 'teapot' | 'teacup_without_handle' | 'leaf_fluttering_in_wind' | 'herb' | 'dumpling' | 'moon_cake' | 'rice_cracker' | 'basket' | 'wood' | 'folding_hand_fan' | 'red_paper_lantern' | 'gem_stone' | 'coin' | 'high_voltage' | 'wrapped_gift' | 'sparkles' | 'megaphone' | 'open_book' | 'house_with_garden' | 'locked' | 'magnifying_glass_tilted_left' | 'rabbit_face' | 'scroll' | 'cherry_blossom';
export function GameIcon({ name, className = '' }: { name: GameIconName; className?: string }) {
  return <img className={`tea-game-icon ${className}`} src={`${import.meta.env.BASE_URL}assets/teahouse/fluent/${name}_3d.png`} alt="" draggable={false} aria-hidden="true"/>;
}

function ResourceArt({ family, level }: { family: 'coin' | 'gem' | 'energy'; level: number }) {
  const id = useId().replace(/:/g, '');
  if (family === 'energy') {
    const color = ['#74b98f', '#269e88', '#8273c5', '#d49a38', '#cf606e'][level - 1];
    return <span className="tea-resource-bottle"><svg viewBox="0 0 96 96" aria-hidden="true"><defs><linearGradient id={id} x1="0" x2="1"><stop stopColor={color}/><stop offset=".36" stopColor="#e8ffe5"/><stop offset=".58" stopColor={color}/><stop offset="1" stopColor="#244e57"/></linearGradient></defs>
      <ellipse cx="48" cy="84" rx="25" ry="5" fill="#395545" opacity=".2"/><path d="M37 19H59V32L73 44V76Q48 91 23 76V44L37 32Z" fill={`url(#${id})`} stroke="#366660" strokeWidth="3" strokeLinejoin="round"/>
      <path d="M31 46V70Q34 76 37 76" fill="none" stroke="#f2ffe8" strokeWidth="4" opacity=".7" strokeLinecap="round"/><rect x="34" y="12" width="28" height="13" rx="4" fill="#c69852" stroke="#826236" strokeWidth="2"/><path d="M37 15H58" stroke="#f5d393" strokeWidth="3"/><path d="M37 29H59" stroke="#e9ce83" strokeWidth="4"/>
      <path d="M23 59Q48 68 73 59V73Q48 84 23 73Z" fill={color} stroke="#e6d89c" strokeWidth="2"/>
      {level >= 4 && <path d="M30 76L34 71L38 76L34 80ZM58 76L62 71L66 76L62 80Z" fill="#fff0a8"/>}
    </svg><GameIcon name="high_voltage"/></span>;
  }
  const positions = level === 1 ? [[18, 12, 66]] : level === 2 ? [[9, 12, 58], [35, 34, 58]] : level === 3 ? [[25, 2, 58], [3, 33, 58], [39, 34, 58]] : [[7, 7, 52], [42, 9, 52], [25, 26, 56], [1, 49, 52], [45, 47, 52]];
  return <span className={`tea-resource-pile ${family} tier-${level}`}>{level === 5 && <span className="tea-resource-platter"/>}{positions.map(([left, top, size], i) => <img key={i} src={`${import.meta.env.BASE_URL}assets/teahouse/fluent/${family === 'coin' ? 'coin' : 'gem_stone'}_3d.png`} alt="" draggable={false} style={{ left: `${left}%`, top: `${top}%`, width: `${size}%`, height: `${size}%` }}/>) }{level >= 4 && <span className="tea-art-glint">✧</span>}</span>;
}

export function ItemArt({ piece, className = '' }: { piece: Pick<Piece, 'family' | 'level'>; className?: string }): React.ReactElement {
  const { family, level } = piece;
  const baseMax = family === 'tea' || family === 'cake' || family === 'craft' ? 6 : 5;
  if (level > baseMax) {
    const rank = level - baseMax;
    return <span className={`tea-item-art tea-ascended-art ${className}`} style={{ '--tea-tier-hue': `${rank * 16}deg` } as React.CSSProperties} aria-hidden="true">
      <ItemArt piece={{ family, level: baseMax }} className="tea-ascended-base"/>
      <svg className="tea-tier-ornament" viewBox="0 0 96 96"><path d="M12 51Q1 83 39 88M84 51Q95 83 57 88" fill="none" stroke="#ad742c" strokeWidth="5"/><path d="M12 49Q3 81 39 86M84 49Q93 81 57 86" fill="none" stroke="#ffe9a1" strokeWidth="3"/>{Array.from({ length: rank }, (_, i) => <path key={i} d="M0 -5L3 -1L5 0L3 2L0 5L-3 2L-5 0L-3 -1Z" transform={`translate(${48 + (i - (rank - 1) / 2) * 12} 86)`} fill="#fff0a0" stroke="#a46b24" strokeWidth="1.5"/>)}</svg>
    </span>;
  }
  if (family === 'coin' || family === 'gem' || family === 'energy') return <span className={`tea-item-art tea-resource-art ${className}`} aria-hidden="true"><ResourceArt family={family} level={level}/></span>;
  if ((family === 'craft' && level <= 3) || family === 'basket') return <span className={`tea-item-art tea-original-bamboo ${className}`} aria-hidden="true"><BambooArt family={family} level={level}/></span>;
  let icon: GameIconName = 'basket', accent: GameIconName | undefined, pair = false;
  if (family === 'tea') {
    icon = level <= 2 ? 'herb' : 'teacup_without_handle';
    pair = level === 2 || level === 6;
    accent = level === 4 ? 'leaf_fluttering_in_wind' : level === 5 ? 'cherry_blossom' : level === 6 ? 'teapot' : undefined;
  } else if (family === 'cake') {
    icon = (['dumpling', 'rice_cracker', 'moon_cake', 'moon_cake', 'rabbit_face', 'wrapped_gift'] as GameIconName[])[level - 1];
    accent = level === 4 ? 'cherry_blossom' : level === 5 || level === 6 ? 'moon_cake' : undefined;
  } else if (family === 'craft') {
    icon = level === 5 ? 'red_paper_lantern' : 'folding_hand_fan';
    pair = level === 6;
    accent = level === 6 ? 'red_paper_lantern' : undefined;
  } else if (family === 'pot') {
    icon = level < 3 ? 'teacup_without_handle' : 'teapot';
    accent = level === 5 ? 'cherry_blossom' : undefined;
  } else if (family === 'oven') {
    icon = 'basket'; pair = level >= 4;
    accent = level >= 3 ? 'dumpling' : undefined;
  }
  return <span className={`tea-item-art tea-art-${family} tea-art-level-${level} ${pair ? 'tea-art-pair' : ''} ${className}`} aria-hidden="true">
    {pair && <GameIcon name={icon} className="tea-art-duplicate"/>}
    <GameIcon name={icon} className="tea-art-main"/>
    {accent && <GameIcon name={accent} className="tea-art-accent"/>}
    {level >= 5 && <span className="tea-art-glint">✧</span>}
  </span>;
}

export function TeaScene({ decor }: { decor: number }) {
  return <div className="tea-scene" role="img" aria-label={`听雨茶舍，已完成 ${decor} 项修缮`}>
    <img src={`${import.meta.env.BASE_URL}assets/teahouse/courtyard.png`} alt="" draggable={false}/>
    <div className="tea-scene-sign">听雨茶舍</div>
    {decor >= 1 && <GameIcon name="cherry_blossom" className="tea-scene-flower"/>}
    {decor >= 2 && <GameIcon name="teapot" className="tea-scene-pot"/>}
    {decor >= 3 && <GameIcon name="red_paper_lantern" className="tea-scene-lantern"/>}
    {decor >= 4 && <GameIcon name="folding_hand_fan" className="tea-scene-fan"/>}
  </div>;
}
