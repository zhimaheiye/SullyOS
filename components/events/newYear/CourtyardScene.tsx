import React from 'react';
import { STAGES, courtyardDumplings, type Area, type CourtyardSession } from '../../../utils/newYearCourtyard';

const routes: Record<Area, [Area, string][]> = {
  '门口': [['厨房', '推门进厨房'], ['堂屋', '进堂屋坐坐'], ['院子', '穿过小院']],
  '厨房': [['堂屋', '去堂屋端菜'], ['院子', '出门到院里'], ['门口', '回门口看看']],
  '堂屋': [['厨房', '进厨房帮忙'], ['院子', '出门到院里'], ['门口', '去门口迎人']],
  '院子': [['厨房', '进厨房暖和'], ['堂屋', '回堂屋'], ['门口', '走到院门口']],
};
const descriptions: Record<Area, string> = {
  '门口': '屋檐遮着风，门边留着贴春联的位置。进门就是一院子年味。',
  '厨房': '案板撒着面粉，馅盆摆在手边。灶上冒着热气，空盘等着新饺子。',
  '堂屋': '饭桌挨着热炕，电视里是一台虚构的除夕晚会。瓜子橘子随手就能拿到。',
  '院子': '屋里透出暖光，夜风把人吹得清醒。抬头能看远处礼花，身边留着画呲花的地方。',
};

export function CourtyardScene({ session, onGo, effect }: { session: CourtyardSession; onGo: (area: Area) => void; effect?: { id: number; kind: 'fireworks' | 'crackers' } }) {
  const { area, lantern, coupletPair: pair, blessing } = session;
  const count = courtyardDumplings(session).filter(record => area === '厨房' ? !record.served : record.served).length;
  return <section className={`cy-scene cy-scene-${area}`} aria-label={`${area}场景`}>
    <div className="cy-scene-art" key={area}>
      <svg viewBox="0 0 360 230" role="img" aria-label={`${area}的春节大院`}>
        {area === '门口' && <>
          <rect width="360" height="230" fill="#e5bc91"/><path d="M0 170 Q180 153 360 170 V230 H0" fill="#d4a77c"/>
          <path d="M15 58 L180 8 345 58 L330 70 H30 Z" fill="#714d44"/><path d="M30 59 H330 M57 52 H303 M90 42 H270" stroke="#9a7160" strokeWidth="3"/>
          <path d="M50 70 H310 V195 H50 Z" fill="#ecce9f"/><path d="M114 85 H246 V195 H114Z" fill="#b44733"/>
          <path d="M180 85 V195 M120 92 H174 V184 H120Z M186 92 H240 V184 H186Z" fill="none" stroke="#823b2c" strokeWidth="3"/>
          <circle cx="171" cy="146" r="3" fill="#f1c36c"/><circle cx="189" cy="146" r="3" fill="#f1c36c"/>
          <path d="M104 196 H256 L267 209 H94 Z" fill="#aa927c"/>
          {(pair || session.couplet) && <g fill="#b92f26"><rect x="91" y="88" width="18" height="106"/><rect x="251" y="88" width="18" height="106"/><rect x="113" y="68" width="134" height="16"/></g>}
          {pair && <g fill="#ffe9b2" fontSize="11" textAnchor="middle"><text x="100" y="100" style={{ writingMode: 'vertical-rl' }}>{pair.upper}</text><text x="260" y="100" style={{ writingMode: 'vertical-rl' }}>{pair.lower}</text><text x="180" y="80">{pair.heading}</text></g>}
          {blessing && <g><path d="M180 110 l23 23 -23 23 -23 -23Z" fill="#e7b658"/><text x="180" y="140" fill="#912f21" fontSize="21" textAnchor="middle">福</text></g>}
          {lantern && <g stroke="#e9b35c" strokeWidth="2" fill="#c33b2d"><path d="M66 63 V89 M294 63 V89"/><ellipse cx="66" cy="102" rx="16" ry="21"/><ellipse cx="294" cy="102" rx="16" ry="21"/><path d="M66 123 v12 M294 123 v12"/></g>}
        </>}
        {area === '厨房' && <>
          <rect width="360" height="230" fill="#dec29c"/><rect y="166" width="360" height="64" fill="#b88c69"/>
          <path d="M0 20 H360 M50 0 V30 M300 0 V30" stroke="#745044" strokeWidth="13"/>
          <rect x="20" y="48" width="90" height="66" rx="5" fill="#e7dfc4" stroke="#8f6b53" strokeWidth="6"/><path d="M65 49 V114 M20 81 H110" stroke="#8f6b53" strokeWidth="4"/>
          <rect x="264" y="94" width="80" height="82" rx="5" fill="#8a6f5b"/><ellipse cx="304" cy="91" rx="33" ry="12" fill="#3b4640"/><path d="M281 82 Q290 64 283 52 M307 80 Q320 62 307 48" fill="none" stroke="#fff5de" strokeWidth="4" strokeLinecap="round"/>
          <path d="M26 160 H267 L294 195 H9Z" fill="#8c573d"/><path d="M33 194 V230 M260 194 V230" stroke="#74432d" strokeWidth="10"/>
          <rect x="48" y="143" width="150" height="39" rx="5" fill="#d2a46b" transform="rotate(-4 120 160)"/>
          <ellipse cx="109" cy="161" rx="25" ry="12" fill="#f6e3bd"/><path d="M73 144 l78 17" stroke="#98613d" strokeWidth="10" strokeLinecap="round"/>
          <path d="M197 144 Q225 197 255 144Z" fill="#688a80"/><ellipse cx="226" cy="145" rx="30" ry="9" fill="#ac8350"/>
          <ellipse cx="223" cy="198" rx="49" ry="15" fill="#e8e6d5" stroke="#bfc6b6" strokeWidth="3"/>
          {Array.from({ length: Math.min(count, 6) }, (_, i) => <path key={i} d="M0 7 Q8 -5 16 7 Q8 14 0 7" transform={`translate(${190 + (i % 3) * 23} ${185 + Math.floor(i / 3) * 10})`} fill="#fff0cd" stroke="#c5a573"/>)}
        </>}
        {area === '堂屋' && <>
          <rect width="360" height="230" fill="#f0d5ac"/><path d="M0 174 H360 V230 H0" fill="#b18c70"/>
          <rect x="249" y="45" width="88" height="70" rx="6" fill="#654e43"/><rect x="256" y="52" width="74" height="53" rx="3" fill="#b26a67"/>
          <path d="M278 87 Q289 59 300 87 M292 87 Q303 59 315 87" fill="#f5c68c"/><path d="M293 115 V128 M273 129 H315" stroke="#654e43" strokeWidth="5"/>
          <rect x="20" y="109" width="123" height="65" rx="9" fill="#a47c5e"/><path d="M28 119 H137 V160 H28Z" fill="#e1a07b"/><path d="M33 120 v40 M55 120 v40 M77 120 v40 M99 120 v40 M121 120 v40" stroke="#f7cc9d" strokeWidth="3"/>
          <ellipse cx="190" cy="177" rx="103" ry="36" fill="#8b5437"/><path d="M126 199 V230 M251 199 V230" stroke="#6e432f" strokeWidth="11"/>
          <ellipse cx="168" cy="172" rx="36" ry="13" fill="#f4ead6"/>{count > 0 && <path d="M143 172 Q152 156 162 172 M166 174 Q177 157 187 174" fill="#f8ddae" stroke="#d0b184"/>}
          <ellipse cx="227" cy="177" rx="23" ry="10" fill="#c7d1bc"/><g fill="#ecaa49"><circle cx="224" cy="172" r="8"/><circle cx="235" cy="171" r="7"/></g>
          <path d="M128 174 l4 -7 4 7 -4 4Z M119 179 l4 -7 4 7 -4 4Z" fill="#dbc194"/>
          <rect x="33" y="34" width="45" height="48" fill="#b73f30"/><text x="55" y="66" textAnchor="middle" fontSize="27" fill="#f7d48f">春</text>
        </>}
        {area === '院子' && <>
          <rect width="360" height="230" fill="#252b3c"/><circle cx="282" cy="37" r="15" fill="#f7e1b5"/>
          <path d="M0 126 L74 104 139 126 V180 H0 M232 141 L291 113 360 140 V180 H232" fill="#6c4c48"/>
          <path d="M0 124 L74 96 143 125 M228 140 L291 105 360 135" fill="none" stroke="#9b7562" strokeWidth="9"/>
          <path d="M0 180 Q170 151 360 183 V230 H0" fill="#86746c"/><path d="M56 145 H89 V177 H56Z M278 151 H304 V179 H278Z" fill="#edc17f"/>
          {[37, 132, 209, 318].map((x, i) => <circle key={x} cx={x} cy={26 + i * 17} r="1.5" fill="#e7d3a9"/>)}
          <path d="M25 204 H92 M277 210 H329" stroke="#c9b49a" strokeWidth="3" strokeLinecap="round"/>
        </>}
      </svg>
      {effect && <svg key={effect.id} viewBox="0 0 360 230" className={`cy-yard-effect cy-effect-${effect.kind}`} aria-label={effect.kind === 'fireworks' ? '屏幕礼花' : '屏幕鞭炮'}>
        {effect.kind === 'fireworks' ? [85, 182, 278].map((x, n) => <g key={x} className="cy-burst" style={{ transformOrigin: `${x}px ${60 + n * 16}px`, animationDelay: `${n * .18}s` }}>
          {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${x} ${60 + n * 16} l${Math.cos(i * Math.PI / 6) * 39} ${Math.sin(i * Math.PI / 6) * 39}`} stroke={n % 2 ? '#f1a78b' : '#f5ce7c'} strokeWidth="2"/>)}
        </g>) : <g className="cy-crackers"><path d="M180 28 V180" stroke="#e2b474" strokeWidth="3"/>{Array.from({ length: 9 }, (_, i) => <g key={i}><rect x={i % 2 ? 162 : 179} y={42 + i * 15} width="18" height="11" rx="2" fill="#df5943"/><path d={`M${i % 2 ? 158 : 202} ${43 + i * 15} l${i % 2 ? -12 : 12} -7`} stroke="#ffdc8c" strokeWidth="3"/></g>)}</g>}
      </svg>}
    </div>
    <div className="cy-scene-caption"><h2 id="courtyard-area-title" tabIndex={-1}>{area}</h2><span>{STAGES[session.stage]}</span><p>{descriptions[area]}</p></div>
    <nav className="cy-doorways" aria-label="从这里出发">{routes[area].map(([target, label]) => <button key={target} onClick={() => onGo(target)}><span aria-hidden="true">▯</span>{label}<span aria-hidden="true">↗</span></button>)}</nav>
  </section>;
}
