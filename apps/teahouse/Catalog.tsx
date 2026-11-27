import React from 'react';
import { LINES, RESOURCES, resourceValue, productionDrops, pieceName, samePiece, type Family, type Piece, type TeaGame } from '../../utils/teahouse/core';
import { ItemArt } from './Artwork';

export default function Catalog({ game, family, level, choose, locate, locateProducer, back }: {
  game?: TeaGame; family: Family; level: number;
  choose: (family: Family, level: number) => void;
  locate: (piece: Pick<Piece, 'family' | 'level'>, storage: boolean) => void;
  locateProducer: () => void; back?: () => void;
}) {
  const target = { family, level };
  const count = (p: typeof target, storage = false) => storage
    ? game?.storage.filter(item => samePiece(item, p)).length || 0
    : game?.board.filter(item => item?.lock === 'open' && samePiece(item, p)).length || 0;
  const locked = game?.board.filter(p => p?.lock === 'web' && samePiece(p, target)).length || 0;
  const producer = (Object.keys(LINES) as Family[]).find(f => LINES[f].product === family);
  const resource = RESOURCES[family];
  const drops = productionDrops(target), product = LINES[family].product;
  return <>
    {back && <button className="tea-catalog-back" onClick={back}>‹ 返回客人订单</button>}
    <div className="tea-family-picker">{(Object.keys(LINES) as Family[]).map(f => <button key={f} className={family === f ? 'chosen' : ''} onClick={() => choose(f, 1)}>{LINES[f].label}</button>)}</div>
    <div className="tea-recipe-hero"><ItemArt piece={target}/><div><h3>{pieceName(target)}</h3><span>{level}级 · {level === LINES[family].names.length ? '最高等级' : `${LINES[family].names.length}级合成链`}</span></div></div>
    <div className="tea-catalog tea-recipe-route">{LINES[family].names.map((name, i) => {
      const p = { family, level: i + 1 }, owned = count(p) + count(p, true);
      return <button key={name} className={level === i + 1 ? 'chosen' : ''} aria-pressed={level === i + 1} aria-label={`${name}，${i + 1}级，已解锁持有${owned}件`} onClick={() => choose(family, i + 1)}>
        <ItemArt piece={p}/><span>{name}</span><small>{i + 1}级{resource ? ` · 提取 ${resourceValue(p)}` : ''}</small>{owned > 0 && <b className="tea-owned-count">{owned}</b>}
      </button>;
    })}</div>
    <div className="tea-source-card">
      {level > 1 ? <button className="tea-recipe-ingredient" onClick={() => choose(family, level - 1)}><ItemArt piece={{ family, level: level - 1 }}/><span>两件{LINES[family].names[level - 2]}<br/><small>合成{pieceName(target)}</small></span></button> : <p>{resource ? '合成时有机会掉落在棋盘空格' : LINES[family].product ? '从合成奖励与封板旧物中收集零件' : '由下方器具制作'}</p>}
      {game && <><div className="tea-stock-actions"><button disabled={!count(target)} onClick={() => locate(target, false)}>棋盘 {count(target)} · 定位</button><button disabled={!count(target, true)} onClick={() => locate(target, true)}>藏物柜 {count(target, true)} · 查看</button></div>{locked > 0 && <p>另有 {locked} 件待配对解锁</p>}</>}
      {product && drops.length > 0 && <div className="tea-production-chances"><strong>每次制作 · 体力 −1</strong><div>{drops.map(drop => <span key={drop.level}><ItemArt piece={{ family: product, level: drop.level }}/><small>{drop.level}级 · {Number((drop.chance * 100).toFixed(1))}%</small></span>)}</div></div>}
      {resource ? <div className="tea-resource-yield"><strong>提取可得 {resourceValue(target)} {resource.label}</strong><p>{level < resource.values.length ? `两件合成后可提取 ${resource.values[level]} ${resource.label}，比单独提取多 ${resource.values[level] - resourceValue(target) * 2}。` : '已达满级，可以取用了。'}<br/>棋盘上选中后再点一次，或点底栏提取；提取会消耗这件物品。</p></div> : producer ? <div className="tea-recipe-source"><span>产自</span><ItemArt piece={{ family: producer, level: 3 }}/><strong>{LINES[producer].names[2]}及以上</strong>{game && <button className="tea-primary" onClick={locateProducer}>去找器具</button>}</div> : <><p>合成到三级可生产{LINES[LINES[family].product!].label}；器具零件来自合成奖励与封板。</p>{game && <button className="tea-primary" onClick={locateProducer}>定位可用器具</button>}</>}
    </div>
    <p className="tea-note">角标为棋盘与藏物柜中已解锁的数量。</p>
  </>;
}
