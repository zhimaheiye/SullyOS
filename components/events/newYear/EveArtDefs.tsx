// Original vector artwork for 来我家过年, ported from the approved illustrated preview.
// Each mounted scene has its own SVG ID namespace so gradients and clips remain local.
import React, { memo } from 'react';

export const EveArtDefs = memo(function EveArtDefs({ namespace }: { namespace: string }) {
  const id = (name: string) => `${namespace}${name}`;
  const href = (name: string) => `#${id(name)}`;
  const paint = (name: string) => `url(${href(name)})`;
  return (
    <defs>
    <linearGradient id={id("egSky")} x1="0" y1="0" x2="0" y2="1">
      <stop stopColor="#0b162e"/><stop offset=".42" stopColor="#182844"/><stop offset=".63" stopColor="#575a73"/><stop offset=".79" stopColor="#aa8585"/><stop offset="1" stopColor="#c49a8b"/>
    </linearGradient>
    <radialGradient id={id("egDusk")} cx=".49" cy=".79" r=".76"><stop stopColor="#efba97" stopOpacity=".44"/><stop offset=".58" stopColor="#b38a99" stopOpacity=".12"/><stop offset="1" stopColor="#15223b" stopOpacity="0"/></radialGradient>
    <linearGradient id={id("egSnow")} x2="0" y2="1"><stop stopColor="#e9e6dc"/><stop offset=".38" stopColor="#b7cce2"/><stop offset="1" stopColor="#566e96"/></linearGradient>
    <linearGradient id={id("egGround")} x2="0" y2="1"><stop stopColor="#d4d8e0"/><stop offset=".45" stopColor="#a1b5d1"/><stop offset="1" stopColor="#3b537d"/></linearGradient>
    <linearGradient id={id("egRoof")} x2="0" y2="1"><stop stopColor="#3c4b68"/><stop offset=".38" stopColor="#202e49"/><stop offset="1" stopColor="#111c32"/></linearGradient>
    <linearGradient id={id("egTile")} x2="1" y2="0"><stop stopColor="#101e32"/><stop offset=".26" stopColor="#647b99"/><stop offset=".39" stopColor="#91a2b8"/><stop offset=".56" stopColor="#4c5b74"/><stop offset="1" stopColor="#26354d"/></linearGradient>
    <linearGradient id={id("egBrickWall")} x2="0" y2="1"><stop stopColor="#8191a7"/><stop offset=".35" stopColor="#5d6d86"/><stop offset="1" stopColor="#3d4d69"/></linearGradient>
    <pattern id={id("egBricks")} width="30" height="20" patternUnits="userSpaceOnUse"><path d="M0 0h30M0 10h30M0 20h30M4 0v10M19 10v10" fill="none" stroke="#d0d8df" strokeOpacity=".25" strokeWidth=".8"/><path d="M5.5 .8h13M20.5 10.8h7.3M.6 19h17" fill="none" stroke="#182942" strokeOpacity=".4" strokeWidth=".65"/><path d="M23 4l2 1-1 1m-12 8 2-.5 3 .8" fill="none" stroke="#aab8ca" strokeOpacity=".14"/></pattern>
    <linearGradient id={id("egStone")} x2="1" y2="0"><stop stopColor="#31415e"/><stop offset=".16" stopColor="#596d89"/><stop offset=".75" stopColor="#425674"/><stop offset="1" stopColor="#26344a"/></linearGradient>
    <linearGradient id={id("egWood")} x2="0" y2="1"><stop stopColor="#71392e"/><stop offset=".22" stopColor="#a74534"/><stop offset=".65" stopColor="#7e302e"/><stop offset="1" stopColor="#48282f"/></linearGradient>
    <linearGradient id={id("egBoard")} x2="1" y2="0"><stop stopColor="#602a2a"/><stop offset=".05" stopColor="#9f4534"/><stop offset=".36" stopColor="#b7523b"/><stop offset=".61" stopColor="#9e4030"/><stop offset=".96" stopColor="#82312d"/><stop offset="1" stopColor="#592832"/></linearGradient>
    <linearGradient id={id("egPanel")} x2="1" y2="1"><stop stopColor="#85332e"/><stop offset=".35" stopColor="#b4553d"/><stop offset="1" stopColor="#652c2b"/></linearGradient>
    <pattern id={id("egGrain")} width="29" height="102" patternUnits="userSpaceOnUse"><path d="M1 0c4 20-3 35 1 56s3 26 0 46M8 0c-3 25 3 33 0 55s-2 27 1 47M14 0c.5 24-2 37 .5 56s-.5 30-1 46M26 0c-4 26 4 39 1 65s-1 27-2 37M19 0c1 16-1 22 1 40m0 14c-4 27 2 33 0 48" fill="none" stroke="#421f27" strokeWidth=".7" strokeOpacity=".33"/><path d="M17 32c-2 3-2 6 0 8s3-2 2-4-2 2-1 2m-9 38c-2 3-2 5 0 7s3-1 2-4-2 2-1 2" fill="none" stroke="#e7a16c" strokeOpacity=".23" strokeWidth=".7"/></pattern>
    <linearGradient id={id("egMetal")} x2="1" y2="1"><stop stopColor="#3d272b"/><stop offset=".21" stopColor="#966143"/><stop offset=".42" stopColor="#f6ca7b"/><stop offset=".64" stopColor="#b97a48"/><stop offset=".86" stopColor="#633c31"/><stop offset="1" stopColor="#dba364"/></linearGradient>
    <radialGradient id={id("egLampAura")}><stop stopColor="#ffb668" stopOpacity=".37"/><stop offset=".35" stopColor="#ee7e47" stopOpacity=".19"/><stop offset="1" stopColor="#e97a48" stopOpacity="0"/></radialGradient>
    <radialGradient id={id("egLampSilk")} cx=".49" cy=".42" r=".6"><stop stopColor="#ffe3a1"/><stop offset=".38" stopColor="#f6aa59"/><stop offset=".68" stopColor="#d96640"/><stop offset="1" stopColor="#9e332b"/></radialGradient>
    <linearGradient id={id("egPaper")} x2="0" y2="1"><stop stopColor="#dd6646"/><stop offset=".48" stopColor="#bc4936"/><stop offset="1" stopColor="#942e32"/></linearGradient>
    <radialGradient id={id("egPersimmon")} cx=".33" cy=".29" r=".8"><stop stopColor="#f7ae6a"/><stop offset=".45" stopColor="#dc7439"/><stop offset="1" stopColor="#8a332e"/></radialGradient>
    <radialGradient id={id("egThresholdGlow")} cx=".5" cy="0" r=".86"><stop stopColor="#ffe6a2" stopOpacity=".66"/><stop offset=".39" stopColor="#dca974" stopOpacity=".25"/><stop offset="1" stopColor="#d79b80" stopOpacity="0"/></radialGradient>
    <g id={id("egTwigs")} fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M0 106C-1 79 8 35 1 0M3 69C-5 44-19 36-26 16M2 82C19 66 24 48 24 30M5 51C15 40 12 25 21 10" stroke="currentColor" strokeWidth="1.8"/><path d="M-15 42l-3-16m8 25-15-8M22 48l12-9m-10-4-2-12M14 37l8-5M3 19l-7-8M-5 48l2-12m-20-12-9-7" stroke="currentColor" strokeWidth=".7"/></g>
    <g id={id("egLamp")}>
      <ellipse cy="31" rx="42" ry="48" fill={paint("egLampAura")}/>
      <path d="M0 0v8m-4 0h8" stroke="#a88559" strokeWidth="1.2" strokeLinecap="round"/>
      <path d="M-11 11q11-5 22 0l1 3h-24Z" fill={paint("egMetal")}/>
      <path d="M-10 14C-30 20-25 43-15 48q15 6 30 0c10-5 15-28-5-34Z" fill="#71352f" stroke="#2d2633" strokeWidth="1.6"/>
      <path d="M-10 15C-29 20-25 41-14 47q14 5 28 0c11-6 15-27-4-32Z" fill={paint("egLampSilk")}/>
      <path d="M-10 15c-12 10-14 23-2 33m6-33c-8 10-8 23-1 34M0 15v34m6-34c8 10 8 23 1 34m3-34c12 10 14 23 2 33" fill="none" stroke="#8e362c" strokeWidth=".8" strokeOpacity=".58"/>
      <path d="M-16 24q16-4 32 0M-19 40q19 4 38 0" fill="none" stroke="#fff0bc" strokeWidth=".8" strokeDasharray="1 2" strokeOpacity=".45"/>
      <path d="M-11 14H11M-12 49H12" stroke="#f4be67" strokeWidth="1.5"/><path d="M-12 14H12M-10 50h20l-2 3h-16Z" fill={paint("egMetal")}/>
      <path d="M0 52v6c-6 2-6 6 0 8 6-2 6-6 0-8m0 8v4" fill="none" stroke="#e5ad62" strokeWidth=".85"/>
      <path d="M-2 69c-4 4-4 6-3 12h10c1-6 1-8-3-12Z" fill="#b94c38"/><path d="M-2 71v10m2-11v12m2-11v10" stroke="#ecb46e" strokeWidth=".65"/>
    </g>
    <g id={id("egGate")}>
      <rect width="400" height="500" fill={paint("egSky")}/><rect width="400" height="500" fill={paint("egDusk")}/>
      <g fill="#dbe2e9" opacity=".55"><circle cx="27" cy="72" r=".8"/><circle cx="48" cy="122" r=".6"/><circle cx="26" cy="155" r=".55"/><circle cx="76" cy="177" r=".7"/><circle cx="291" cy="75" r=".6"/><circle cx="362" cy="125" r=".9"/><circle cx="384" cy="180" r=".6"/><circle cx="317" cy="196" r=".6"/><circle cx="14" cy="216" r=".7"/></g>
      <path d="M0 239c35-9 48-2 70 5 35-17 61-13 85 0 26-10 48-7 75 0 48-21 81-13 115 4 26-11 39-8 55-3v99H0Z" fill="#6f7387" opacity=".48"/>
      <path d="M0 264c32-8 55-32 82-23s42 27 68 26c22-2 52-4 80-16s65-8 103 6 54-1 67-4v93H0Z" fill="#6a6e84"/>
      <g color="#414c65" opacity=".79"><use href={href("egTwigs")} transform="translate(31 179) rotate(-7) scale(.92)"/><use href={href("egTwigs")} transform="translate(6 211) rotate(-9) scale(.64)"/><use href={href("egTwigs")} transform="translate(62 205) rotate(9) scale(.62)"/><use href={href("egTwigs")} transform="translate(377 175) rotate(3) scale(.98)"/><use href={href("egTwigs")} transform="translate(349 205) rotate(-5) scale(.62)"/><use href={href("egTwigs")} transform="translate(398 218) rotate(13) scale(.63)"/></g>
      <g opacity=".72"><path d="M0 299v-16l12-14 17 13v17m1-5v-12l18-21 22 21v12m264 8v-16l20-16 23 16 1 16m-3-4v-15l13-14 12 10v19Z" fill="#414d65"/><path d="M0 282l12-15 18 14m0 2 18-23 22 22m264 4 20-17 24 16m-2-3 12-15 12 10" fill="none" stroke="#bac6d6" strokeWidth="2" strokeLinecap="round"/><path d="M12 286h5v6h-5m42-6h5v7h-5m297-4h7v7h-7" fill="#e7ae77"/></g>
      {/* 墙与覆雪的檐帽 */}
      <path d="M0 310l87-5 7 150L0 447Zm400 0-87-5-7 150 94-8Z" fill={paint("egBrickWall")}/><path d="M0 310l87-5 7 150L0 447Zm400 0-87-5-7 150 94-8Z" fill={paint("egBricks")}/>
      <path d="M0 298l79-4 14 11-4 12L0 312Zm400 0-79-4-14 11 4 12 89-5Z" fill="#293c53"/>
      <path d="M0 303l83-3M0 309l86-3m314-3-83-3m83 9-86-3" stroke="#768da9" strokeOpacity=".74" strokeWidth="1.5"/>
      <path d="M-5 296c12-4 23 0 39-2 19-2 32-4 47-1l7 5c-9 5-19 4-27 2-19 4-31 1-43 4-8 1-15 0-23 0Zm410 0c-12-4-23 0-39-2-19-2-32-4-47-1l-7 5c9 5 19 4 27 2 19 4 31 1 43 4 8 1 15 0 23 0Z" fill={paint("egSnow")}/>
      <path d="M0 331l13-4m-6 36 15-3m-15 51 19-3m346-72 22-4m-33 36 14-2m-3 41 26-4" fill="none" stroke="#abbcd0" strokeWidth="1" strokeOpacity=".28"/>
      {/* 前庭、门基与影子 */}
      <path d="M0 437c32-5 57 7 92 1 36-7 82-6 108-9 61 9 89 4 119 9 37 6 58-5 81-1v63H0Z" fill={paint("egGround")}/>
      <path d="M0 446c28 1 47 9 74 3 14-3 45-9 57-8m269 6c-28 1-47 9-74 3-14-3-45-9-57-8m-243 20c27-6 45-6 64-4m220 0c18-4 37-5 64 2" fill="none" stroke="#e3e5e6" strokeLinecap="round" strokeWidth="1.4" strokeOpacity=".7"/>
      <path d="M114 442h174l22 22-11 7H104l-15-7Z" fill="#394b69"/><path d="M114 441h174l22 21H90Z" fill="#889cb6"/><path d="M109 448h182m-194 13h208m-186-7-2 7m102-12v13m53-11 7 7" stroke="#485d7c" strokeWidth=".85"/>
      <path d="M92 466q108 8 217 0m-230 15 30-5m196 0 20 6" stroke="#bdd1e4" strokeOpacity=".52" fill="none" strokeWidth="1.2" strokeLinecap="round"/>
      <path d="M195 449h9l76 51H111Z" fill={paint("egThresholdGlow")}/>
      {/* 门楼与双开门 */}
      <path d="M80 247h240l-4 194H84Z" fill="#30405a"/><rect x="113" y="260" width="174" height="187" rx="1" fill="#201d2f"/>
      <path d="M116 265h168v180H116Z" fill="#4a2b30" stroke="#281f30" strokeWidth="3"/>
      <path d="M119 270h80v175h-80Z" fill={paint("egWood")} stroke="#43272d" strokeWidth="1.2"/><path d="M201 270h80v175h-80Z" fill={paint("egWood")} stroke="#43272d" strokeWidth="1.2"/>
      <path d="M125 273h24v167h-24Zm25 0h23v167h-23Zm24 0h22v167h-22Zm30 0h23v167h-23Zm24 0h23v167h-23Zm24 0h23v167h-23Z" fill={paint("egBoard")}/>
      <path d="M127 279h65v65h-65Zm0 86h65v67h-65Zm81-86h65v65h-65Zm0 86h65v67h-65Z" fill={paint("egPanel")} stroke="#5f302d" strokeWidth="1.2"/>
      <path d="M131 283h57v57h-57Zm0 86h57v59h-57Zm81-86h57v57h-57Zm0 86h57v59h-57Z" fill="none" stroke="#ce7651" strokeWidth=".7" opacity=".76"/>
      <path d="M123 270h73v170h-73Zm80 0h74v170h-74Z" fill={paint("egGrain")} opacity=".85"/>
      <path d="M120 349h76v14h-76Zm84 0h76v14h-76Z" fill="#9c4032" stroke="#5f292b" strokeWidth=".8"/><path d="M122 351h72m13 0h71M126 435h70m8 0h70" stroke="#e2a267" strokeWidth=".7" strokeOpacity=".54"/>
      <path d="M116 265h168v9H116Zm0 174h168v9H116Z" fill={paint("egWood")} stroke="#48232a" strokeWidth="1"/><path d="M119 266h162m-159 175h156" stroke="#c88a56" strokeOpacity=".65" strokeWidth=".7"/>
      <path d="M197 272h6v167h-6Z" fill="#d17648" opacity=".52"/><path d="M199 273v166" stroke="#fbc777" strokeWidth="3" opacity=".8"/><path d="M199.5 273v169" stroke="#ffedbb" strokeWidth="1.2"/><path d="M125 438h70m8 0h73" stroke="#f2b26c" strokeWidth=".7" opacity=".64"/>
      <g fill={paint("egMetal")} stroke="#542d2b" strokeWidth=".6"><path d="M122 293h10l2 3-2 3h-10ZM122 405h10l2 3-2 3h-10ZM278 293h-10l-2 3 2 3h10Zm0 112h-10l-2 3 2 3h10Z"/><circle cx="127" cy="296" r="1.3"/><circle cx="127" cy="408" r="1.3"/><circle cx="273" cy="296" r="1.3"/><circle cx="273" cy="408" r="1.3"/></g>
      <g transform="translate(181 353)"><path d="M0-9 6-6 7 0 4 6 0 8-4 6-7 0-6-6Z" fill={paint("egMetal")} stroke="#513130" strokeWidth=".9"/><path d="m0-6 4 4v4L0 5l-4-3v-4Z" fill="#77472e" stroke="#e4b16b" strokeWidth=".65"/><circle cy="-1" r="2" fill="#dcb073"/><circle cy="7" r="6.7" fill="none" stroke="#41282b" strokeWidth="3.3"/><circle cy="6.7" r="6.6" fill="none" stroke={paint("egMetal")} strokeWidth="2.2"/><path d="M-5.5 5.5q.5 6 7 6.5" fill="none" stroke="#ffdfa2" strokeWidth=".6"/></g>
      <g transform="translate(219 353)"><path d="M0-9 6-6 7 0 4 6 0 8-4 6-7 0-6-6Z" fill={paint("egMetal")} stroke="#513130" strokeWidth=".9"/><path d="m0-6 4 4v4L0 5l-4-3v-4Z" fill="#77472e" stroke="#e4b16b" strokeWidth=".65"/><circle cy="-1" r="2" fill="#dcb073"/><circle cy="7" r="6.7" fill="none" stroke="#41282b" strokeWidth="3.3"/><circle cy="6.7" r="6.6" fill="none" stroke={paint("egMetal")} strokeWidth="2.2"/><path d="M-5.5 5.5q.5 6 7 6.5" fill="none" stroke="#ffdfa2" strokeWidth=".6"/></g>
      <g transform="translate(159.5 311) rotate(45)"><rect x="-13" y="-13" width="26" height="26" rx=".5" fill="#c74836" stroke="#8c342f"/><rect x="-11" y="-11" width="22" height="22" fill="none" stroke="#f1b66e" strokeWidth=".6"/><path d="M-9 -9h4l-4 4Zm18 0v4L5-9Zm0 18H5l4-4Zm-18 0V5l4 4Z" fill="#e6ae6a"/><text x="0" y="0" dy=".34em" transform="rotate(-45)" textAnchor="middle" fontSize="16" fill="#f8d69a" fontFamily="KaiTi,STKaiti,serif">福</text></g>
      <g transform="translate(240.5 311) rotate(45)"><rect x="-13" y="-13" width="26" height="26" rx=".5" fill="#c74836" stroke="#8c342f"/><rect x="-11" y="-11" width="22" height="22" fill="none" stroke="#f1b66e" strokeWidth=".6"/><path d="M-9 -9h4l-4 4Zm18 0v4L5-9Zm0 18H5l4-4Zm-18 0V5l4 4Z" fill="#e6ae6a"/><text x="0" y="0" dy=".34em" transform="rotate(-45)" textAnchor="middle" fontSize="16" fill="#f8d69a" fontFamily="KaiTi,STKaiti,serif">福</text></g>
      {/* 门柱、照壁和额枋 */}
      <path d="M85 255h31v183H85Zm199 0h31v183h-31Z" fill={paint("egStone")} stroke="#28364c" strokeWidth="1.1"/><path d="M89 261h24v174H89Zm198 0h24v174h-24Z" fill="none" stroke="#8a99ac" strokeOpacity=".48" strokeWidth=".85"/>
      <path d="M85 284h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m168-135h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31m-31 15h31" fill="none" stroke="#a4b0c0" strokeOpacity=".31" strokeWidth=".75"/>
      <path d="M79 248h43v14H79Zm199 0h43v14h-43Z" fill="#3d4d68" stroke="#28344b" strokeWidth="1.2"/><path d="M82 253h36m163 0h37m-235 6h34m164 0h36" stroke="#7e91ab" strokeWidth="1.2"/><path d="M77 432h44v11l-5 8H82l-5-8Zm202 0h44v11l-5 8h-34l-5-8Z" fill="#7184a0" stroke="#3e506b" strokeWidth="1.1"/><path d="M76 442h46m157 0h45" stroke="#bac7d6" strokeOpacity=".67" strokeWidth="1"/>
      <path d="M115 248h170v20H115Z" fill="#3b3037" stroke="#25243a" strokeWidth="1.4"/><path d="M119 250h162v14H119Z" fill="#754332" stroke="#bb8155" strokeOpacity=".67" strokeWidth=".85"/>
      <path d="M130 256l4 4 4-4-4-3Zm140 0-4 4-4-4 4-3Z" fill="#c39160" opacity=".8"/>
      {/* 歇山式小门楼，瓦垄与雪 */}
      <path d="M107 210h186c6 10 15 18 25 22 14 5 29 9 49 12-4 7-12 9-20 10H53c-8-1-16-3-20-10 20-3 35-7 49-12 10-4 19-12 25-22Z" fill={paint("egRoof")} stroke="#1d263b" strokeWidth="1.7"/>
      <path d="M112 210c-9 12-23 22-45 36m60-36c-8 15-17 24-30 37m45-37c-6 14-11 24-20 37m35-37c-4 15-7 25-12 37m27-37-7 37m23-37-3 37m12-37v37m12-37 3 37m13-37 7 37m8-37c4 15 7 25 12 37m3-37c6 14 11 24 20 37m-5-37c8 15 17 24 30 37m-15-37c9 12 23 22 45 36" fill="none" stroke="#101b30" strokeWidth="6" strokeLinecap="round"/>
      <path d="M112 209c-9 12-23 22-45 36m60-36c-8 15-17 24-30 37m45-37c-6 14-11 24-20 37m35-37c-4 15-7 25-12 37m27-37-7 37m23-37-3 37m12-37v37m12-37 3 37m13-37 7 37m8-37c4 15 7 25 12 37m3-37c6 14 11 24 20 37m-5-37c8 15 17 24 30 37m-15-37c9 12 23 22 45 36" fill="none" stroke={paint("egTile")} strokeWidth="4.5" strokeLinecap="round"/>
      <path d="M94 222q106 1 212 0M70 236q130 3 260 0" fill="none" stroke="#19243a" strokeWidth="1.4"/><path d="M92 221q108 1 216 0M68 235q132 3 264 0" fill="none" stroke="#a2b1c5" strokeOpacity=".31" strokeWidth=".75"/>
      <path d="M106 210c-7-4-10-7-13-13 5 2 10 5 14 6 15 2 41-1 52 1 20 1 31-1 43-1 11 1 22 2 39 1 14-2 37 1 52-1 4-1 9-4 14-6-3 6-6 9-13 13Z" fill="#475a75" stroke="#24354b" strokeWidth="1.3"/>
      <path d="M109 203q21-3 45-1t45-1q27 3 48 1t44 1m-179 4h180" fill="none" stroke="#acbfd6" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M111 208c15 0 23-6 40-3 12 1 21 3 29 1s19-2 29-1c13 3 24-3 36-1s25 3 38 2l9 2c-7 4-13 4-18 6-8 2-10-3-15-3-10 0-12 2-19 4-7 1-11-3-17-4-10-2-15 2-23 4-5 1-8-5-15-5-8-1-14 6-19 5-7-2-12-5-20-3-7 1-9 4-17 2-9-2-17 2-22-2Z" fill={paint("egSnow")}/>
      <path d="M91 227c9-2 8 4 17 5 6 1 10-3 17-3 9 0 12 5 19 5 10 0 17-4 27-2 8 2 14-4 23-3 15 1 23 4 33 2 8-3 17 0 25 2 12 0 20-5 27-4 11 3 16-2 24-1l15 5-4 4c-12 0-16 4-24 3-9-2-10-1-16 1-5 2-8 1-14-1-7-3-19 4-28 2-9 0-16-3-21-2-7 0-12 4-22 2-6-3-11-1-18 0s-10-2-18-3c-11-2-14 3-25 1-7-2-10 1-16 0l-18-4-10 2-16-2Z" fill={paint("egSnow")} opacity=".96"/>
      <path d="M40 242c13 2 28 5 47 5h226c19 0 34-3 47-5l-9 10c-25 4-47 4-68 4H117c-21 0-43 0-68-4Z" fill="#1b293e" stroke="#0f1c2e" strokeWidth="1.3"/>
      <path d="M55 247q8 11 16 0m6 1q8 11 16 0m6 1q8 11 16 0m6 0q8 11 16 0m6 1q8 11 16 0m6 0q8 11 16 0m6 0q8 11 16 0m6 0q8 11 16 0m6-1q8 11 16 0m6 0q8 11 16 0m6 0q8 11 16 0m6-1q8 11 16 0m6-1q8 11 16 0" fill="#34455d" stroke="#8596ac" strokeOpacity=".56" strokeWidth=".9"/>
      <path d="M38 244q17 5 34 5l-5 3c-7 0-10 3-17 2Zm324 0q-17 5-34 5l5 3c7 0 10 3 17 2Z" fill="#becadb" opacity=".93"/>
      <path d="M48 257h304l-11 6H59Z" fill="#2e2632"/>
      <path d="M75 257v8m250-8v8" stroke="#bf9e78" strokeWidth="1.7"/>
      <use href={href("egLamp")} transform="translate(75 263) scale(.85)"/><use href={href("egLamp")} transform="translate(325 263) scale(.85)"/>
      {/* 腊月柿枝 */}
      <g strokeLinecap="round" strokeLinejoin="round" fill="none"><path d="M408 64c-21 16-38 25-57 34-12 6-24 9-43 20m69-32c-8-11-12-21-17-33m6 25-14-9m14 8 1-17m-18 40 10 17m-32-9c-4-4-13-4-19-7m28 3c-5-15-16-21-22-27m77 1c-4 12-2 18-4 32m-3-29 12-3m-25 22-1 10" stroke="#302d39" strokeWidth="2.8"/><path d="M407 63c-24 18-33 24-56 35m26-12-16-33m-40 36-8-11" stroke="#8c706a" strokeOpacity=".55" strokeWidth=".95"/></g>
      <g transform="translate(358 119)"><path d="M0-5v-5" stroke="#5e483b" strokeWidth="1.1"/><path d="M0-5c-11-4-11 10-1 11 11 1 12-14 1-11Z" fill={paint("egPersimmon")}/><path d="M-5-5 0-3l5-2-3 4h-4Z" fill="#63503e"/><path d="M-4-4q3-2 5-1" stroke="#f5a36b" strokeWidth=".5" fill="none"/></g>
      <g transform="translate(326 110) scale(.7)"><path d="M0-5v-5" stroke="#5e483b" strokeWidth="1.1"/><path d="M0-5c-11-4-11 10-1 11 11 1 12-14 1-11Z" fill={paint("egPersimmon")}/><path d="M-5-5 0-3l5-2-3 4h-4Z" fill="#63503e"/></g>
      <g transform="translate(382 109) scale(.83)"><path d="M0-5v-5" stroke="#5e483b" strokeWidth="1.1"/><path d="M0-5c-11-4-11 10-1 11 11 1 12-14 1-11Z" fill={paint("egPersimmon")}/><path d="M-5-5 0-3l5-2-3 4h-4Z" fill="#63503e"/></g>
      <path d="M399 68q-17 13-28 17m-12-31 7 15m-31 37-12 4" fill="none" stroke="#bac9db" strokeWidth="1.6" strokeOpacity=".8" strokeLinecap="round"/>
      <g fill="#ede7dc" opacity=".75"><circle cx="24" cy="252" r="1"/><circle cx="41" cy="370" r="1.05"/><circle cx="35" cy="430" r=".6"/><circle cx="376" cy="327" r="1"/><circle cx="349" cy="407" r=".8"/><circle cx="27" cy="474" r="1"/><circle cx="361" cy="459" r="1.15"/><circle cx="316" cy="202" r=".7"/><circle cx="86" cy="192" r=".8"/></g>
    </g>
    <g id={id("egPair")}>
      <g transform="translate(92 278)"><path d="M.5 1H20V149L.5 151Z" fill="#45272e" opacity=".72"/><path d="M0 0H19V148l-9.5.5L0 148Z" fill={paint("egPaper")} stroke="#8f3b32" strokeWidth=".65"/><path d="M1.5 2h16v144h-16Z" fill="none" stroke="#f1bf75" strokeWidth=".68"/><path d="m2.5 4 3 2-3 2m14-4-3 2 3 2M2.5 144l3-2-3-2m14 4-3-2 3-2" fill="none" stroke="#ecb36a" strokeWidth=".75"/><path d="M3 14h13m-13 120h13" stroke="#f3c17c" strokeOpacity=".64" strokeWidth=".5"/></g>
      <g transform="translate(289 278)"><path d="M.5 1H20V149L.5 151Z" fill="#45272e" opacity=".72"/><path d="M0 0H19V148l-9.5.5L0 148Z" fill={paint("egPaper")} stroke="#8f3b32" strokeWidth=".65"/><path d="M1.5 2h16v144h-16Z" fill="none" stroke="#f1bf75" strokeWidth=".68"/><path d="m2.5 4 3 2-3 2m14-4-3 2 3 2M2.5 144l3-2-3-2m14 4-3-2 3-2" fill="none" stroke="#ecb36a" strokeWidth=".75"/><path d="M3 14h13m-13 120h13" stroke="#f3c17c" strokeOpacity=".64" strokeWidth=".5"/></g>
      <g transform="translate(147 250)"><path d="M1 1h105v17H1Z" fill="#45272e" opacity=".7"/><path d="M0 0h106v16H0Z" fill={paint("egPaper")} stroke="#883631" strokeWidth=".65"/><path d="M1.5 1.5h103v13h-103Z" fill="none" stroke="#f5c27a" strokeWidth=".6"/><path d="M4 8l4-3 4 3-4 3Zm98 0-4-3-4 3 4 3Z" fill="none" stroke="#ebae68" strokeWidth=".7"/></g>
    </g>
    <linearGradient id={id("ekWood")} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#362e30"/><stop offset=".38" stopColor="#795044"/><stop offset=".72" stopColor="#654034"/><stop offset="1" stopColor="#482e2c"/>
    </linearGradient>
    <linearGradient id={id("ekBoardLight")} x1="0" y1="0" x2=".7" y2="1">
      <stop offset="0" stopColor="#edd3a6"/><stop offset=".37" stopColor="#dcb587"/><stop offset=".72" stopColor="#d6ac7e"/><stop offset="1" stopColor="#c28b63"/>
    </linearGradient>
    <linearGradient id={id("ekEdge")} x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stopColor="#a16c4b"/><stop offset=".7" stopColor="#956443"/><stop offset="1" stopColor="#734b3c"/>
    </linearGradient>
    <linearGradient id={id("ekLitTop")} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#101c36" stopOpacity=".86"/><stop offset=".48" stopColor="#101c36" stopOpacity=".54"/><stop offset="1" stopColor="#101c36" stopOpacity="0"/>
    </linearGradient>
    <linearGradient id={id("ekCloth")} x1="0" y1="0" x2="1" y2=".8">
      <stop offset="0" stopColor="#d64e3b"/><stop offset=".53" stopColor="#b94235"/><stop offset="1" stopColor="#852e32"/>
    </linearGradient>
    <radialGradient id={id("ekPorcelain")} cx=".4" cy=".36" r=".7">
      <stop offset="0" stopColor="#fff9de"/><stop offset=".76" stopColor="#f3e8cd"/><stop offset="1" stopColor="#bdc6b6"/>
    </radialGradient>
    <radialGradient id={id("ekDough")} cx=".35" cy=".26" r=".91">
      <stop offset="0" stopColor="#fff9e6"/><stop offset=".4" stopColor="#f7e9cd"/><stop offset=".78" stopColor="#e8d2aa"/><stop offset="1" stopColor="#d2ac82"/>
    </radialGradient>
    <linearGradient id={id("ekSeam")} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#fffbe8"/><stop offset=".52" stopColor="#ead0a8"/><stop offset="1" stopColor="#c8a077"/>
    </linearGradient>
    <radialGradient id={id("ekSkinFill")} cx=".39" cy=".32" r=".76">
      <stop offset="0" stopColor="#fff7e3"/><stop offset=".73" stopColor="#eddbb9"/><stop offset="1" stopColor="#f8e8cb"/>
    </radialGradient>
    <radialGradient id={id("ekMeat")} cx=".37" cy=".3" r=".76">
      <stop offset="0" stopColor="#dc9678"/><stop offset=".69" stopColor="#b36a58"/><stop offset="1" stopColor="#905343"/>
    </radialGradient>
    <linearGradient id={id("ekRoll")} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#b5764b"/><stop offset=".33" stopColor="#f5ce91"/><stop offset=".66" stopColor="#db9f61"/><stop offset="1" stopColor="#97603b"/>
    </linearGradient>
    <radialGradient id={id("ekBroth")} cx=".43" cy=".4" r=".66">
      <stop offset="0" stopColor="#f8deb0"/><stop offset=".7" stopColor="#ebc18b"/><stop offset=".94" stopColor="#cda166"/><stop offset="1" stopColor="#ab8e68"/>
    </radialGradient>
    <radialGradient id={id("ekVinegar")} cx=".33" cy=".24" r=".8">
      <stop offset="0" stopColor="#aa6545"/><stop offset=".58" stopColor="#713c36"/><stop offset="1" stopColor="#4c2c32"/>
    </radialGradient>
    <pattern id={id("ekTableGrain")} width="400" height="82" patternUnits="userSpaceOnUse" fill="none">
      <path d="M-20 3Q70 9 162 4T420 4" stroke="#35232b" strokeWidth="1.8" opacity=".66"/>
      <path d="M-15 9Q88 13 173 10T412 7M-20 27Q54 23 108 32T230 31T410 28M-12 56Q62 42 120 51T277 58T419 58" stroke="#3f2a2c" opacity=".45" strokeWidth=".85"/>
      <path d="M-10 16Q86 24 124 18T307 22T410 18M-10 38Q52 31 127 40T279 39T414 38M-4 68Q69 77 150 71T320 72T408 70" stroke="#dea87b" opacity=".24" strokeWidth=".8"/>
      <path d="M41 41Q77 34 97 39Q108 42 128 43M35 44Q58 49 88 43Q101 41 114 43M260 15Q297 10 312 16Q323 20 347 17" stroke="#493033" opacity=".45"/>
    </pattern>
    <pattern id={id("ekBoardGrain")} width="90" height="370" patternUnits="userSpaceOnUse" fill="none">
      <path d="M8-20Q4 72 10 144T11 382M26-8Q20 86 25 123T23 242T28 376M54-6Q48 72 51 135T55 264T51 382M79-10Q79 91 74 134T78 255T79 380" stroke="#9f7049" strokeWidth=".6" opacity=".22"/>
      <path d="M16-10Q18 82 15 121T18 235T16 378M39-5Q41 66 38 112T40 215T37 376M60-5Q68 112 61 168T63 248T64 377" stroke="#fff4d5" strokeWidth=".78" opacity=".38"/>
      <path d="M29 63Q25 100 32 124T32 189M32 69Q34 105 36 125T35 184M78 228Q69 266 75 290T78 352" stroke="#a67853" opacity=".18" strokeWidth=".9"/>
    </pattern>
    <pattern id={id("ekWeave")} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(9)">
      <rect width="9" height="9" fill="#c19461"/><path d="M0 1.5H9M0 6H9" stroke="#9b713f" strokeWidth="1.2"/><path d="M2 0V9M6.5 0V9" stroke="#f3d59c" strokeOpacity=".8" strokeWidth="1.7"/><path d="M0 3H4M5 8H9" stroke="#6e543d" strokeOpacity=".55" strokeWidth=".6"/>
    </pattern>
    <pattern id={id("ekClothPattern")} width="45" height="45" patternUnits="userSpaceOnUse" patternTransform="rotate(-4)" fill="none" stroke="#e7b27c" opacity=".62">
      <path d="M22.5 7Q28 17 38 22.5Q28 28 22.5 38Q17 27 7 22.5Q17 17 22.5 7Z" strokeWidth=".9"/><path d="M22.5 15L29.5 22.5 22.5 30 15 22.5Z" strokeWidth=".7"/>
      <circle cx="22.5" cy="22.5" r="2.1" fill="#e7b27c" stroke="none"/>
      <path d="M0 7Q7 0 0-7M0 38Q7 45 0 52M45 7Q38 0 45-7M45 38Q38 45 45 52" strokeWidth=".9"/>
    </pattern>
    <g id={id("ekFlower")} fill="none" stroke="#365b81" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M0 4Q-2-2-7-5M0 4Q5 1 8-6M0 4Q0 10-5 12M0 4Q1 9 6 11"/>
      <path d="M-7-5Q-15-5-11-12Q-7-14-5-9Q-6-19 1-16Q6-15 2-8Q10-15 12-8Q13-3 8-4Q10 2 4 2Q1 0 0-3Q-1 2-5 0Q-8 0-7-5Z" fill="#416d91" fillOpacity=".8" strokeWidth=".7"/>
      <path d="M-3-7 0-6 3-8M-9-10l2 3M1-13l-1 5M8-9l-4 2" stroke="#d4e0dc" strokeWidth=".9"/><circle cx="0" cy="-5" r="1.45" fill="#2b527a" stroke="none"/>
      <path d="M-2 8Q-11 4-13 10Q-8 14-2 8M2 8Q9 4 13 9Q7 14 2 8" fill="#7191a0" strokeWidth=".6"/>
    </g>
    <g id={id("ekSkin")}>
      <ellipse cx="1" cy="6" rx="78" ry="63" fill="#81533d" opacity=".3"/>
      <path d="M-79-3C-80-39-47-57-13-62 24-65 57-54 73-32 94-6 78 29 60 44 31 68-10 66-45 54-68 47-82 20-79-3Z" fill="#bd9467" opacity=".66"/>
      <path d="M-79-5C-78-35-49-59-12-62 24-64 57-55 74-32 92-6 77 27 59 43 32 65-10 64-45 52-68 45-82 19-79-5Z" fill={paint("ekSkinFill")} stroke="#f9ebd3" strokeWidth="1.5"/>
      <path d="M-67-23C-46-51-6-55 27-47S73-12 65 9C58 34 31 51-8 54S-75 35-74 6" fill="none" stroke="#dabe99" opacity=".65" strokeWidth="1.2" strokeDasharray="70 5 48 7 100 5"/>
      <path d="M-60-23Q-40-45-7-47M-45 38Q-18 51 10 46M29-48Q49-40 59-25M66 9Q60 28 46 35" fill="none" stroke="#fff9e8" strokeLinecap="round" strokeWidth="2" opacity=".83"/>
      <path d="M-22-30Q-3-35 20-30M-39 9Q-14 21 7 17M27 26l15-9M35-13l13 4" fill="none" stroke="#d4bf9b" strokeOpacity=".44" strokeLinecap="round" strokeWidth=".8"/>
      <g fill="#fff9e4" opacity=".9"><circle cx="-53" cy="-10" r="2"/><circle cx="-39" cy="-20" r="1.2"/><circle cx="-48" cy="17" r="1.8"/><circle cx="-17" cy="-39" r="1.4"/><circle cx="8" cy="35" r="1.7"/><circle cx="35" cy="-33" r="1.2"/><circle cx="49" cy="24" r="1.1"/></g>
    </g>
    <g id={id("ekFilling")}>
      <path d="M-47 5Q-52-9-43-19Q-37-28-29-28Q-23-36-10-35Q-3-40 7-33Q17-37 22-29Q38-32 42-18Q55-13 52 0Q58 11 45 17Q44 28 30 28Q22 34 10 30Q-4 39-18 31Q-31 33-36 24Q-51 24-47 5Z" fill="#70483d" opacity=".23" transform="translate(1 3)"/>
      <path d="M-47 3Q-51-9-42-18Q-38-27-29-27Q-23-35-10-34Q-3-39 7-32Q17-36 22-28Q38-31 42-17Q54-12 51 0Q56 9 45 16Q44 27 30 27Q22 33 10 29Q-4 38-18 30Q-31 32-36 23Q-50 23-47 3Z" fill={paint("ekMeat")} stroke="#9a5847" strokeWidth="1.3"/>
      <g fill="#e9af88" stroke="#b2705b" strokeWidth=".6">
        <path d="M-37-12Q-32-24-24-18T-21-8Q-31-4-37-12Z"/><path d="M-14-24Q-5-32 4-25L2-16Q-7-13-14-24Z"/><path d="M12-21Q16-27 27-24L31-16 24-11 15-14Z"/><path d="M34-10Q43-10 45-3L38 4 31-1Z"/><path d="M-39 8Q-42 2-31 0L-25 5-27 14Z"/><path d="M-16-4Q-8-13 0-8L3 2-8 6Z"/><path d="M8 2Q13-8 20-5L23 5 16 11Z"/><path d="M-23 19Q-20 9-11 12L-7 23-17 27Z"/><path d="M6 19 15 15 22 23 12 28 2 25Z"/><path d="M26 12Q35 5 42 12L40 20 29 22Z"/>
      </g>
      <g fill="#5d7550" stroke="#486445" strokeWidth=".45">
        <path d="M-32-17l7-7 6 2-7 8zM-5-30l8 2-3 5-7-2zM21-23l3-4 9 7-4 4zM-40-3l12 2 2 6-8-1zM-19-9l8-7 5 4-5 8zM6-13l11-2 3 5-9 2zM33-4l10 1-3 7-5-1zM-32 13l6 1 5 5-6 3zM-6 7l8 4-3 7-8-4zM17 8l8 3 4 5-7 4zM-11 27l7-6 5 4-7 5zM31 20l10-3-4 7-6 1z"/>
      </g>
      <g stroke="#c4c583" strokeWidth="2.3" strokeLinecap="round"><path d="M-32-6l4-2M-10-21l3 2M14-22l3 2M28-6l-4 4M37 8l3 1M-22 7l3 2M-1-4l5-2M4 18l-3 3M-22 25l4 1M21 24l3-2"/></g>
      <g fill="#f2c7a0" opacity=".9"><circle cx="-32" cy="-13" r="2.2"/><circle cx="-8" cy="-25" r="1.6"/><circle cx="25" cy="-18" r="1.6"/><circle cx="-10" cy="2" r="2"/><circle cx="14" cy="0" r="1.8"/><circle cx="-34" cy="15" r="1.7"/><circle cx="17" cy="20" r="2"/><circle cx="39" cy="-3" r="1.5"/></g>
    </g>
    <g id={id("ekFat")}>
      <ellipse cx="0" cy="39" rx="76" ry="17" fill="#513831" opacity=".24"/>
      <path d="M-77 18Q-72-7-51-33-34-51-9-43Q4-53 25-43 57-40 70-12 80 6 75 24C60 49 28 58-1 58S-65 48-77 18Z" fill={paint("ekDough")} stroke="#b98e67" strokeWidth="1.35"/>
      <path d="M-72 17Q-61-14-40-32Q-17-41 9-31 37-43 56-18 69-2 71 17 60 45 23 49S-39 50-60 32Z" fill={paint("ekDough")}/>
      <path d="M-77 18Q-75-6-52-34-38-52-10-43Q3-53 26-43 55-41 70-13L75 10Q53-13 44-21T14-26Q-9-36-28-27T-58-9Z" fill={paint("ekSeam")} stroke="#c49b73" strokeWidth="1.25"/>
      <path d="M-65 0Q-58-15-51-19M-52-25Q-49-27-40-25L-45-38M-29-31Q-30-36-24-42M-13-32Q-15-40-10-43M3-31Q1-39 2-46M18-30Q25-35 25-42M33-25Q41-29 39-37M48-18Q52-22 52-30M61-7Q64-10 63-19" fill="none" stroke="#b88d66" strokeWidth="1.6" strokeLinecap="round"/>
      <path d="M-56 20Q-52 42-22 47M-44-3Q-24-21 2-10 21-17 39-5" fill="none" stroke="#fff9e7" strokeLinecap="round" strokeWidth="2.2" opacity=".67"/>
      <path d="M41 34 50 29M-8 48Q16 49 28 44" fill="none" stroke="#c9a67e" strokeWidth="1.1" strokeLinecap="round" opacity=".72"/>
    </g>
    <g id={id("ekOdd")}>
      <ellipse cx="1" cy="37" rx="75" ry="17" fill="#513831" opacity=".25"/>
      <path d="M-76 19Q-82 1-63-14L-49-30Q-47-46-25-37-16-54 2-37 10-33 15-29L31-42Q49-35 59-18L69-14Q85-2 75 20Q86 29 61 39 43 51 13 43Q-8 57-36 42-59 45-76 19Z" fill={paint("ekDough")} stroke="#bc926b" strokeWidth="1.4"/>
      <path d="M-78 16Q-68-4-47-17L-41-31Q-24-21-14-29L2-36 17-28 31-41 45-25Q49-15 60-13L69-5 75 19Q63 12 51 4L42-9 22-14Q-5-25-28-12L-54-6Z" fill={paint("ekSeam")} stroke="#c49b73" strokeWidth="1.35"/>
      <path d="M-25-12Q-13-27 7-24 22-21 28-12Q3-18-10-9Z" fill="#ad6956" stroke="#b48764" strokeWidth=".7"/>
      <path d="M-9-16l5-3 5 2-2 4zM15-16l5-5 5 5-3 3z" fill="#68805a"/>
      <path d="M-51-17Q-43-17-39-28M-34-15Q-32-25-24-24M-20-20Q-14-27-14-31M28-17 31-38M46-10Q48-15 45-25M59-1l9-11M-55 29Q-50 36-35 33M50 22Q60 22 67 17" stroke="#b48a66" fill="none" strokeWidth="1.55" strokeLinecap="round"/>
      <path d="M-53 12Q-37-7-26 2M-7 9Q18-8 33 5M-22 39Q-8 44 4 36" fill="none" stroke="#fff8e7" strokeWidth="2" strokeLinecap="round" opacity=".8"/>
    </g>
    <g id={id("ekNice")}>
      <path d="M-77 15Q-43 43-3 48T77 15Q57 63 0 62T-77 15Z" fill="#513831" opacity=".22"/>
      <path d="M-78 10Q-49-35-6-37 38-43 78 10 73 30 59 38 31 55 0 54-45 52-66 29Z" fill={paint("ekDough")} stroke="#bc936c" strokeWidth="1.4"/>
      <path d="M-76 10Q-51-32-20-38Q-5-41 0-37 9-41 20-38 51-32 76 10L76 15Q49-17 20-26 8-29 0-24-13-30-24-24-53-16-76 15Z" fill={paint("ekSeam")} stroke="#c59f77" strokeWidth="1.2"/>
      <g fill="none" stroke="#b88e68" strokeLinecap="round" strokeWidth="1.45"><path d="M-67 2Q-59-2-58-11M-57-9Q-46-11-47-21M-46-17Q-35-20-35-30M-33-23Q-24-26-23-35M-20-25Q-9-29-10-38M-7-27Q-1-31 0-37M7-27Q12-33 11-38M20-26Q25-31 24-36M33-22Q38-26 36-30M46-15Q50-20 48-21M57-9Q59-13 58-12M66 0Q69-2 67-6"/></g>
      <path d="M-56 13Q-36-21-1-13 35-21 55 13M-56 24Q-40 43-19 43M-4 45Q19 46 44 31" fill="none" stroke="#fff9e8" strokeLinecap="round" strokeWidth="2.25" opacity=".77"/>
      <path d="M-65 19Q-55 35-40 41M33 43Q50 37 60 25" stroke="#d0ae86" strokeWidth="1" fill="none" strokeLinecap="round"/>
    </g>
    <g id={id("ekDoughFlour")} fill="#fff1d6">
      <path d="M-29-10Q-20-24 7-20 35-17 43 5 33 24 8 21-21 24-38 9Z" opacity=".36"/>
      <path d="M-18-12Q-2-19 16-13L32-2 15 8-9 14-26 6Z" opacity=".25"/>
      <g opacity=".75"><circle cx="-40" cy="-9" r="1.8"/><circle cx="-31" cy="-25" r="1.3"/><circle cx="-20" cy="17" r="2"/><circle cx="-5" cy="-26" r="2.1"/><circle cx="-5" cy="27" r="1.4"/><circle cx="12" cy="-19" r="1.65"/><circle cx="27" cy="14" r="2.1"/><circle cx="34" cy="-17" r="1.1"/><circle cx="47" cy="-8" r="1.25"/><circle cx="44" cy="20" r=".9"/><circle cx="-45" cy="17" r="1.2"/><circle cx="18" cy="31" r="1.4"/></g>
    </g>
    <g id={id("ekMeatBowl")}>
      <ellipse cy="7" rx="61" ry="52" fill="#35292b" opacity=".35"/>
      <ellipse rx="61" ry="51" fill={paint("ekPorcelain")} stroke="#ede2ca" strokeWidth="1.3"/>
      <ellipse rx="57" ry="47.5" stroke="#456988" strokeWidth="1.6" fill="none"/>
      <ellipse rx="49.5" ry="40.5" fill="#d6d4b5" stroke="#456988" strokeWidth="1.6"/>
      <g transform="scale(1 .82)" fill="none" stroke="#416d91" strokeWidth="1.1"><path d="M-51-19Q-63-13-55-5M51-19Q63-13 55-5M-51 19Q-63 13-55 5M51 19Q63 13 55 5M-11-54Q0-47 11-54M-11 54Q0 47 11 54"/></g>
      <use href={href("ekFilling")} transform="scale(.87 .87) rotate(-7)"/>
      <path d="M-45-24Q-36-36-17-43M34 38Q50 30 54 15" stroke="#fff9e7" strokeWidth="1.7" strokeLinecap="round" fill="none"/>
    </g>
    <g id={id("ekBoard")}>
      <rect width="400" height="500" fill={paint("ekWood")}/><rect width="400" height="500" fill={paint("ekTableGrain")}/>
      <path d="M-10 16L85 9 155 91 116 226 8 241-10 213Z" fill="#39282a" opacity=".22" transform="translate(5 6)"/>
      <path d="M-10 12L85 4 152 88 111 222 7 236-10 209Z" fill={paint("ekCloth")} stroke="#c5644c" strokeWidth="1.6"/>
      <path d="M-10 12L85 4 152 88 111 222 7 236-10 209Z" fill={paint("ekClothPattern")} opacity=".6"/>
      <path d="M-6 25L78 16 139 90 99 211 8 221M-6 32L75 24 132 92 94 204 5 215" fill="none" stroke="#e6ae78" strokeWidth="1.3" opacity=".7"/>
      <path d="M42 22Q24 101 27 139M74 29Q78 104 108 136M9 172Q30 185 36 226" stroke="#842e32" strokeWidth="2" opacity=".46" fill="none"/>
      <path d="M54 119Q49 119 49 137L49 442Q49 473 71 474L360 474Q383 472 383 449L383 146Q383 124 363 121Z" fill="#28252a" opacity=".42" transform="translate(2 6)"/>
      <rect x="39" y="115" width="344" height="359" rx="24" fill={paint("ekEdge")}/>
      <rect x="39" y="111" width="341" height="355" rx="23" fill={paint("ekBoardLight")} stroke="#f1d5ab" strokeWidth="1.5"/>
      <rect x="40" y="112" width="339" height="353" rx="22" fill={paint("ekBoardGrain")}/>
      <rect x="46" y="119" width="327" height="339" rx="18" fill="none" stroke="#b5885f" strokeWidth="1.15" strokeOpacity=".65"/>
      <path d="M52 437Q47 450 62 456M357 126Q370 130 371 146M53 168V147Q53 131 64 126" fill="none" stroke="#ffe8ba" strokeOpacity=".7" strokeWidth="1.2" strokeLinecap="round"/>
      <use href={href("ekDoughFlour")} transform="translate(85 211) scale(.72 .61) rotate(6)"/><use href={href("ekDoughFlour")} transform="translate(114 136) scale(.9 .37)"/><use href={href("ekDoughFlour")} transform="translate(340 356) scale(.65 .73) rotate(93)"/><use href={href("ekDoughFlour")} transform="translate(225 409) scale(.48 .28)"/>
      <g stroke="#c18e62" strokeWidth=".75" opacity=".38" strokeLinecap="round"><path d="M110 173l7 8M89 191l12 8M305 413l26-20M311 420l21-17M146 438l20-9M149 444l18-11M342 205l8 17M346 201l9 17"/></g>
      <g transform="translate(122 153) rotate(-16)">
        <ellipse cx="0" cy="7" rx="84" ry="16" fill="#654332" opacity=".28"/>
        <path d="M-82-5H-61Q-58-5-58 0T-62 6H-82Q-89 6-89 0T-82-5M62-5H82Q89-5 89 0T82 6H61Q58 6 58 0T62-5Z" fill={paint("ekRoll")} stroke="#9c6945" strokeWidth="1"/>
        <rect x="-62" y="-13" width="124" height="26" rx="11" fill={paint("ekRoll")} stroke="#bc8958" strokeWidth="1.1"/>
        <path d="M-49-7Q-16-10 15-7T51-7M-43 6Q-13 8 9 5T50 6M-4-2Q9-5 37-2" fill="none" stroke="#9f6e4a" strokeWidth=".85" strokeOpacity=".53" strokeLinecap="round"/>
        <path d="M-45-10H41M-83-2h14M66-2h15" stroke="#ffdfa1" strokeWidth="1.35" strokeLinecap="round" opacity=".72"/>
        <path d="M-58-9Q-54 0-58 10M57-9Q61 0 57 9" stroke="#a16b42" fill="none" strokeWidth=".9"/>
      </g>
      <use href={href("ekMeatBowl")} transform="translate(340 159) rotate(12) scale(.97)"/>
      <g transform="translate(328 139) rotate(-39)">
        <path d="M4 6Q19 3 30-3L80-19" fill="none" stroke="#5f4534" opacity=".42" strokeWidth="7" strokeLinecap="round"/>
        <path d="M7 3Q24-1 36-9L82-25" fill="none" stroke="#d7ad78" strokeWidth="5" strokeLinecap="round"/>
        <path d="M13 1Q1-13-11-2T-9 20Q5 21 13 1Z" fill="#dfb483" stroke="#a57150" strokeWidth="1"/>
        <path d="M8 0Q0-9-7-2M-5 16Q4 15 8 7M36-10l42-15" fill="none" stroke="#f4d4a2" strokeLinecap="round" strokeWidth="1.1"/>
      </g>
      <g transform="translate(39 415) rotate(-13)">
        <ellipse cx="3" cy="10" rx="96" ry="83" fill="#35292a" opacity=".37"/>
        <ellipse rx="96" ry="83" fill="#9d733f" stroke="#6d4b37" strokeWidth="2.3"/>
        <ellipse rx="87" ry="75" fill={paint("ekWeave")} stroke="#f1cd90" strokeWidth="2"/>
        <ellipse rx="91" ry="79" stroke="#e7bb7e" strokeWidth="5" fill="none" strokeDasharray="4 2.7"/>
        <ellipse rx="94" ry="81" stroke="#815936" strokeWidth="1.5" fill="none"/>
        <path d="M-81-33Q-63-72-15-79M35 72Q66 62 81 37" stroke="#ffe1a4" strokeWidth="1.9" fill="none" strokeLinecap="round"/>
        <use href={href("ekNice")} transform="translate(-38 -24) rotate(-11) scale(.48)"/><use href={href("ekFat")} transform="translate(31 -29) rotate(16) scale(.46)"/><use href={href("ekNice")} transform="translate(-10 35) rotate(14) scale(.52)"/>
      </g>
      <g transform="translate(314 439) rotate(14)">
        <path d="M-30 14Q7 10 37-10M-28 15Q-7 7 28-21M-24 12Q8 11 37 1" stroke="#72926c" strokeWidth="1.6" strokeLinecap="round" fill="none"/>
        <path d="M-8 10Q-12-2-2-6-2 5-8 10Z M6 4Q3-9 17-11 13-1 6 4Z M22-5Q23-19 36-20 36-14 22-5Z M9 7Q18 15 30 7 26 2 9 7Z M-8 11Q2 20 13 13 7 9-8 11Z M25 0Q36 8 46 0 39-4 25 0Z" fill="#64865d" stroke="#4c7155" strokeWidth=".6"/>
        <path d="M11 12l3 4 7-2-2-4zM-22 3l7-4 6 3-4 4z" fill="#91a86c"/>
      </g>
      <rect width="400" height="158" fill={paint("ekLitTop")}/>
    </g>
    <g id={id("ekDishFloralRing")}>
      <circle r="145" stroke="#45658b" strokeWidth="1.5" fill="none"/><circle r="128" stroke="#45658b" strokeWidth="1.2" fill="none"/><circle r="131" stroke="#7795a4" strokeWidth=".65" fill="none"/>
      <g><use href={href("ekFlower")} transform="translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(30) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(60) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(90) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(120) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(150) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(180) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(210) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(240) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(270) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(300) translate(0 -137) scale(.63)"/><use href={href("ekFlower")} transform="rotate(330) translate(0 -137) scale(.63)"/></g>
      <g fill="#53748e"><circle cy="-138" cx="36" r="1.9"/><circle transform="rotate(30)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(60)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(90)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(120)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(150)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(180)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(210)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(240)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(270)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(300)" cy="-138" cx="36" r="1.9"/><circle transform="rotate(330)" cy="-138" cx="36" r="1.9"/></g>
    </g>
    <g id={id("ekBowl")}>
      <rect width="400" height="500" fill={paint("ekWood")}/><rect width="400" height="500" fill={paint("ekTableGrain")}/>
      <path d="M-8 33L201 75 234 228 122 369-8 349Z" fill="#42282b" opacity=".35" transform="translate(2 8)"/>
      <path d="M-8 27L200 69 229 225 120 362-8 344Z" fill={paint("ekCloth")} stroke="#cf6346" strokeWidth="1.3"/>
      <path d="M-8 27L200 69 229 225 120 362-8 344Z" fill={paint("ekClothPattern")} opacity=".66"/>
      <path d="M-8 39L190 81 216 221 116 348-8 332M-8 48L183 88 208 221 111 340-8 324" stroke="#efb582" strokeWidth="1.5" opacity=".65" fill="none"/>
      <path d="M15 79Q-2 210 18 306M83 58Q108 93 80 149" fill="none" stroke="#852e32" strokeWidth="2" opacity=".42"/>
      <g transform="translate(328 139) rotate(-6)">
        <ellipse cy="6" rx="48" ry="39" fill="#39272b" opacity=".5"/>
        <ellipse rx="48" ry="39" fill={paint("ekPorcelain")} stroke="#eee1c5" strokeWidth="1.65"/>
        <ellipse rx="44" ry="35" fill="none" stroke="#406387" strokeWidth="1.65"/>
        <ellipse rx="36" ry="28" fill={paint("ekVinegar")} stroke="#a8926f" strokeWidth="1.2"/>
        <path d="M-29-8Q-20-21-5-22M-32-4l.5 5" fill="none" stroke="#dfac7e" strokeWidth="1.5" strokeLinecap="round" opacity=".7"/>
        <g fill="#e0b09a"><path d="M-10 2l7-2 3 4-7 2zM18 8l5-5 3 4-4 5zM7-11l5-1 3 4-6 1z"/></g>
        <g fill="#bb5642"><path d="M-21 5l7-2-2 7-5 1zM16-2l11 1-3 5-6-1zM-2 12l4-2 5 5-5 2z"/></g>
      </g>
      <g transform="translate(201 290)">
        <circle cy="9" r="151" fill="#30272b" opacity=".49"/><circle cy="4" r="151" fill="#a1aca1"/>
        <circle r="151" fill={paint("ekPorcelain")} stroke="#fff0cf" strokeWidth="1.8"/>
        <use href={href("ekDishFloralRing")}/>
        <circle r="123" fill="#c0c4aa" stroke="#5c798b" strokeWidth="1"/><circle r="119" fill={paint("ekBroth")} stroke="#d8d5ab" strokeWidth="2"/>
        <circle r="115" stroke="#f9e6b5" strokeWidth="1.15" fill="none" opacity=".72"/>
        <path d="M-95-39Q-105-65-79-83M73 79Q101 57 109 25M-79 77Q-93 62-97 42M-25-107Q-1-113 20-109" fill="none" stroke="#fff2cb" strokeWidth="1.8" strokeLinecap="round" opacity=".67"/>
        <g fill="#819369" stroke="#6a8159" strokeWidth=".4"><path d="M-82-86l8-2 4 5-7 4zM-100-41l9-3 6 5-4 6zM83-59l8 3-3 7-7-2zM93 55l7 2-4 7-7-3zM53 95l5-2 4 6-7 3zM-43 103l9-5 3 7-8 2zM-99 40l7 1 1 5-7 2zM-16-96l7-5 3 5-5 5z"/></g>
        <g opacity=".87" fill="#f6e3a8"><circle cx="-92" cy="-14" r="2.8"/><circle cx="-42" cy="-88" r="1.7"/><circle cx="55" cy="-94" r="2.2"/><circle cx="102" cy="17" r="2.1"/><circle cx="99" cy="31" r="1.7"/><circle cx="-68" cy="89" r="3"/><circle cx="23" cy="104" r="2.3"/></g>
        <use href={href("ekNice")} transform="translate(-66 -65) rotate(22) scale(.48)"/>
        <use href={href("ekFat")} transform="translate(22 -77) rotate(-17) scale(.43)"/>
        <use href={href("ekNice")} transform="translate(79 -39) rotate(74) scale(.46)"/>
        <use href={href("ekNice")} transform="translate(81 48) rotate(107) scale(.45)"/>
        <use href={href("ekFat")} transform="translate(9 85) rotate(15) scale(.46)"/>
        <use href={href("ekNice")} transform="translate(-66 64) rotate(-22) scale(.45)"/>
        <use href={href("ekNice")} transform="translate(-88 0) rotate(-76) scale(.43)"/>
        <g fill="#7c9567" stroke="#698259" strokeWidth=".4"><path d="M-10-57l6-5 4 6-4 5zM57-63l5 5-4 5-5-5zM-67-31l5 3-3 5-6-2zM67 7l7-3 3 5-7 4zM-68 34l5-3 3 4-5 5zM-29 67l5-4 4 5-6 4zM39 66l7-3 2 5-5 4z"/></g>
        <path d="M-124-71A143 143 0 0 1-65-125M82 118A143 143 0 0 0 122 73" stroke="#fff8dd" strokeLinecap="round" fill="none" strokeWidth="2.2"/>
      </g>
      <g fill="none" strokeLinecap="round">
        <path d="M294 443 397 338M305 452 407 349" stroke="#34272c" strokeWidth="7" opacity=".28"/>
        <path d="M291 438 394 333M302 447 404 344" stroke="#8f3031" strokeWidth="7.2"/>
        <path d="M291 436 394 331M301 445 404 342" stroke="#d85d44" strokeWidth="2.2"/>
        <path d="M308 419l19-20M319 429l19-20" stroke="#e1b679" strokeWidth="5.2"/>
        <path d="M308 418l19-20M319 428l19-20" stroke="#fff0b2" strokeWidth="1.2"/>
      </g>
      <g transform="translate(80 432) rotate(-18)">
        <path d="M-30 6Q3 0 29-17M-25 8Q0 7 33-2" stroke="#77966c" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
        <path d="M-12 3Q-14-10-2-12-2-4-12 3Z M2-3Q4-17 15-19 17-8 2-3Z M19-11Q18-26 30-28 33-19 19-11Z M-5 5Q7 12 17 4 12 0-5 5Z M16 1Q26 9 36 3 33-2 16 1Z" fill="#6d905f" stroke="#516e53" strokeWidth=".65"/>
        <path d="M-27-5l8-3 2 5-7 3zM36-9l6 1-2 5-6-1z" fill="#a7b37c"/>
      </g>
      <g fill="none" stroke="#fff1d6" strokeLinecap="round">
        <path d="M146 235C124 218 142 202 145 188S131 152 144 141" strokeWidth="6" opacity=".18"/><path d="M147 228C134 216 148 202 149 190S133 164 145 150" strokeWidth="2" opacity=".42"/>
        <path d="M208 204C190 188 214 174 206 156S196 130 212 114" strokeWidth="5" opacity=".16"/><path d="M208 198C197 186 218 172 210 155S201 130 211 119" strokeWidth="1.8" opacity=".38"/>
        <path d="M267 232C284 216 264 204 271 188S286 163 277 145" strokeWidth="5" opacity=".14"/><path d="M267 227C278 214 270 204 275 190S285 169 278 154" strokeWidth="1.5" opacity=".38"/>
      </g>
      <rect width="400" height="143" fill={paint("ekLitTop")}/>
    </g>
    <linearGradient id={id("etNight")} x2=".25" y2="1"><stop stopColor="#101c36"/><stop offset=".44" stopColor="#292237"/><stop offset="1" stopColor="#753b2b"/></linearGradient>
    <radialGradient id={id("etWallGlow")} cx=".87" cy=".57" r=".69"><stop stopColor="#dc8550" stopOpacity=".68"/><stop offset=".58" stopColor="#8c4d33" stopOpacity=".23"/><stop offset="1" stopColor="#101c36" stopOpacity="0"/></radialGradient>
    <linearGradient id={id("etWin")} x2=".15" y2="1"><stop stopColor="#162746"/><stop offset="1" stopColor="#586578"/></linearGradient>
    <linearGradient id={id("etWood")} x1="0" y1="0" x2=".91" y2=".72"><stop stopColor="#b56e43"/><stop offset=".16" stopColor="#985133"/><stop offset=".53" stopColor="#743c29"/><stop offset=".81" stopColor="#8b4b32"/><stop offset="1" stopColor="#472639"/></linearGradient>
    <linearGradient id={id("etWoodSide")} x2="1" y2=".54"><stop stopColor="#68372b"/><stop offset="1" stopColor="#332234"/></linearGradient>
    <linearGradient id={id("etBezel")} x1="0" y1="0" x2=".7" y2="1"><stop stopColor="#d79b63"/><stop offset=".17" stopColor="#855437"/><stop offset=".64" stopColor="#482d2a"/><stop offset="1" stopColor="#c08754"/></linearGradient>
    <linearGradient id={id("etMetal")} x2=".6" y2="1"><stop stopColor="#edc981"/><stop offset=".36" stopColor="#ba7950"/><stop offset=".7" stopColor="#725046"/><stop offset="1" stopColor="#e0ad72"/></linearGradient>
    <linearGradient id={id("etTable")} x1="0" y1="0" x2=".11" y2="1"><stop stopColor="#714533"/><stop offset=".38" stopColor="#a5653e"/><stop offset="1" stopColor="#452733"/></linearGradient>
    <radialGradient id={id("etStage")} cx=".48" cy=".43" r=".72"><stop stopColor="#fff1bb"/><stop offset=".57" stopColor="#f2ce80"/><stop offset="1" stopColor="#ad5d35"/></radialGradient>
    <linearGradient id={id("etCurtain")} x1="0" y1="0" x2="1" y2="0"><stop stopColor="#601f28"/><stop offset=".3" stopColor="#ad3d2c"/><stop offset=".5" stopColor="#d65b36"/><stop offset=".69" stopColor="#913028"/><stop offset="1" stopColor="#711f29"/></linearGradient>
    <linearGradient id={id("etGlass")} x1="0" y1="0" x2=".89" y2="1"><stop stopColor="#fff5d2" stopOpacity=".39"/><stop offset=".2" stopColor="#fff7d7" stopOpacity=".06"/><stop offset=".65" stopColor="#62482d" stopOpacity="0"/><stop offset="1" stopColor="#502327" stopOpacity=".41"/></linearGradient>
    <radialGradient id={id("etOrange")} cx=".27" cy=".26" r=".85"><stop stopColor="#ffd67b"/><stop offset=".44" stopColor="#f8a23c"/><stop offset="1" stopColor="#ce5c29"/></radialGradient>
    <linearGradient id={id("etTea")} x2=".05" y2="1"><stop stopColor="#e9cc9a"/><stop offset=".42" stopColor="#fff0c4"/><stop offset="1" stopColor="#b87c55"/></linearGradient>
    <pattern id={id("etGrain")} patternUnits="userSpaceOnUse" width="104" height="68"><path d="M-28 12Q22 4 48 13T121 8M-21 18Q19 11 36 20T121 15M-23 43Q12 27 53 39T129 31M-16 47Q18 33 55 44T124 41M-12 57Q43 44 69 54T130 50M-9 63Q40 50 71 60T128 55" fill="none" stroke="#f9c083" strokeWidth=".63" opacity=".34"/><path d="M-19 11Q25 1 52 10T115 7M-18 33Q18 18 54 29T125 22M-8 62Q26 49 58 58T114 53" fill="none" stroke="#381f26" strokeWidth="1.2" opacity=".25"/></pattern>
    <pattern id={id("etScan")} patternUnits="userSpaceOnUse" width="3" height="3"><path d="M0 0H3" stroke="#403029" strokeOpacity=".075" strokeWidth=".6"/></pattern>
    <clipPath id={id("etWindowClip")}><rect x="18" y="20" width="125" height="134" rx="1"/></clipPath>
    <clipPath id={id("etScreen")}><rect x="31" y="157" width="300" height="209" rx="30"/></clipPath>
    <g id={id("etFlower")}><path d="M0-30c8 10 8 16 4 22 8-4 14-6 24-1-2 8-11 13-19 13 7 7 7 14 3 25-10-3-14-9-14-18-7 8-15 10-23 5 3-8 9-12 17-15-9-1-15-6-17-17 10-3 18 0 23 7-1-9-2-15 2-21Z" fill="currentColor"/><circle r="7" fill="#536079"/><path d="M0-20 2-11M19-5 11-2M8 17 4 9M-16 9-10 4M-16-12-9-6" stroke="#536079" strokeWidth="2.4" strokeLinecap="round"/></g>
    <g id={id("etSnow")}><path d="M-3.8 0H3.8M0-3.8V3.8M-2.5-2.5l5 5m0-5-5 5" fill="none" stroke="#edf0e6" strokeWidth=".66" strokeLinecap="round"/><circle r="1.25" fill="#fff3da"/></g>
    <g id={id("etKnob")}><circle r="13" fill="#2c2530" stroke="#d8975c" strokeWidth=".9"/><circle r="10.7" fill={paint("etMetal")}/><circle r="7.2" fill="#865641" stroke="#f6d498" strokeWidth=".6"/><g stroke="#e7b379" strokeWidth=".8"><path d="M0-9.5v2M6.7-6.7 5.2-5.2M9.5 0h-2M6.7 6.7 5.2 5.2M0 9.5v-2m-6.7-6.7-1.5-1.5M-9.5 0h2m.8-6.7 1.4 1.4"/></g><path d="M-2.9-5Q0-7 3-5L3 5Q0 7-3 5Z" fill="#ecc485" stroke="#51392e" strokeWidth=".7"/></g>
    <g id={id("etSeed")}><path d="M0-5C4-1 4.4 3 0 6-4 3-4.6-.4 0-5Z" fill="#302530" stroke="#d49d67" strokeWidth=".62"/><path d="M0-3C-1.6.5-1.3 2.5 0 4.4" fill="none" stroke="#e6c18d" strokeWidth=".65"/></g>
    <g id={id("etPetal")}><path d="M0-7C8-10 10-1 2 0 11 1 7 10 0 4-5 11-12 4-5 0-13-4-6-12 0-7Z" fill="currentColor"/><circle r="1.7" fill="#f8d28d"/></g>
    <g id={id("etTV")}>
      <path d="M0 0H400V500H0Z" fill={paint("etNight")}/><path d="M0 0H400V426H0Z" fill={paint("etWallGlow")}/>
      <path d="M0 16Q61 6 163 18L171 0H0ZM383 0Q368 72 368 128L400 136V0Z" fill="#151b30" opacity=".58"/><path d="M160 0 164 177M365 0 363 179" stroke="#e0a56d" strokeOpacity=".12" strokeWidth="2"/>
      <rect x="9" y="12" width="143" height="149" rx="3" fill="#191a2b" stroke="#96684c" strokeWidth="2"/><rect x="14" y="16" width="133" height="140" fill="#906145"/><rect x="18" y="20" width="125" height="134" fill={paint("etWin")}/>
      <g clipPath={paint("etWindowClip")}>
        <circle cx="46" cy="53" r="18" fill="#f5e8b8" opacity=".53"/><path d="M9 93 44 73 66 88 100 56 123 77 151 61V156H9Z" fill="#20364f" opacity=".68"/><path d="M10 126Q32 106 51 122T110 108Q128 96 150 117V159H10Z" fill="#a6aabb" opacity=".43"/>
        <path d="M41 146Q38 123 42 99 41 82 34 67M42 111Q27 106 24 92m17 10q21-7 27-16M120 132Q115 101 121 78m-2 34q-17-10-19-20m21 11q13-4 18-15" stroke="#263449" strokeLinecap="round" strokeWidth="3" fill="none"/>
        <g color="#bc543e" opacity=".86"><use href={href("etFlower")} transform="translate(45 59)scale(.73)"/><use href={href("etFlower")} transform="translate(118 99)scale(.65)rotate(17)"/><path d="M22 36Q48 24 69 37m-38 47Q58 91 73 76m18-21Q103 47 136 55M92 126q18 13 41 4" stroke="#bf624d" fill="none" strokeWidth="1.2"/><path d="M32 105 36 97 40 105 36 111ZM118 41 122 33 127 41 122 49ZM64 106 69 98 74 106 69 113Z" fill="#c8614c"/></g>
        <g opacity=".8"><use href={href("etSnow")} transform="translate(32 29)scale(.65)"/><use href={href("etSnow")} transform="translate(62 87)scale(.6)"/><use href={href("etSnow")} transform="translate(101 29)scale(.82)"/><use href={href("etSnow")} transform="translate(131 70)scale(.53)"/><use href={href("etSnow")} transform="translate(27 123)scale(.9)"/><use href={href("etSnow")} transform="translate(98 135)scale(.68)"/><path d="M23 70h1m34-39h1m6 95h1m28-69h1m32-17h1m-16 82h1m21 19h1m-38-45h1" stroke="#fff3da" strokeWidth="2.5" strokeLinecap="round"/></g>
        <path d="M20 86h123M80 17v140" stroke="#432d36" strokeWidth="8"/><path d="M21 83h122M77 19v135" stroke="#b4835b" strokeWidth="1.5" opacity=".75"/>
        <path d="M18 20h125v134H18z" fill="none" stroke="#aa7e5e" strokeWidth="2"/>
      </g>
      <path d="M6 160H155L149 166H12Z" fill="#b67b53" stroke="#633a33" strokeWidth="1"/>
      <g opacity=".74"><path d="M352 43H396V132H352Z" fill="#312737" stroke="#9a6849" strokeWidth="1.4"/><path d="M359 51H390V125H359Z" fill="#b07b4e" opacity=".6"/><path d="M362 54H387V122H362Z" fill="#442d35"/><path d="M364 107q11-13 21-4v16h-21Z" fill="#bd6340"/><path d="M374 107q-5-19 7-44m-10 29q-7-2-8-11m11-3q5-9 11-10" stroke="#d4b378" fill="none" strokeWidth="1.4"/><g color="#c94f44"><use href={href("etPetal")} transform="translate(382 64)scale(.54)"/><use href={href("etPetal")} transform="translate(365 80)scale(.4)"/><use href={href("etPetal")} transform="translate(380 89)scale(.45)"/></g></g>
      <path d="M0 375Q200 369 400 377V500H0Z" fill="#4e2e2d"/><path d="M0 386Q185 374 400 388V500H0Z" fill={paint("etTable")}/><path d="M0 391Q185 381 400 392M0 402Q195 391 400 405M0 495Q190 476 400 490" fill="none" stroke="#e5a675" strokeWidth="1" opacity=".42"/><path d="M0 386H400V500H0Z" fill={paint("etGrain")} opacity=".42"/><ellipse cx="197" cy="400" rx="176" ry="15" fill="#1c2130" opacity=".49"/>
      <path d="M51 382 47 402Q49 406 62 405L82 384ZM321 384l15 19q10 3 15-1l-5-20Z" fill="#3b2930" stroke="#b67748" strokeWidth=".8"/>
      <path d="M173 140 170 119q0-5 5-5h33q5 0 6 5l4 23" fill="#6b4337" stroke="#bd8056" strokeWidth="1.5"/><path d="M180 116 152 65m54 51 33-62" stroke="#b5a097" strokeLinecap="round" strokeWidth="2.5"/><path d="M152 65 145 54m94 0 6-12" stroke="#e4c59b" strokeWidth="1.4" strokeLinecap="round"/><circle cx="145" cy="54" r="2.3" fill="#d4ad83"/><circle cx="245" cy="42" r="2.3" fill="#d4ad83"/>
      <path d="M41 138 349 137Q386 138 387 174V359Q386 389 363 391L43 391Q13 390 11 364V169Q11 143 41 138Z" fill="#362834" stroke="#d69d68" strokeWidth="1.7"/><path d="M346 138Q375 139 387 156L389 361Q388 382 374 386L364 389V169Z" fill={paint("etWoodSide")}/><path d="M41 141 349 140Q371 141 373 166L372 359Q371 386 348 387L40 387Q15 385 15 363V169Q15 144 41 141Z" fill={paint("etWood")} stroke="#6c3d31" strokeWidth="1"/>
      <path d="M41 141 349 140Q371 141 373 166L372 359Q371 386 348 387L40 387Q15 385 15 363V169Q15 144 41 141Z" fill={paint("etGrain")}/><path d="M44 145H347Q367 146 368 166V358Q368 381 347 382H42Q20 381 20 360V170Q20 146 44 145Z" fill="none" stroke="#d89b67" strokeOpacity=".77" strokeWidth="1.2"/><path d="M43 148Q23 148 23 177V357Q24 376 37 378M347 148q18 1 18 19v190q0 17-11 20" fill="none" stroke="#2f2730" strokeOpacity=".54" strokeWidth="1"/>
      <rect x="24" y="149" width="314" height="226" rx="40" fill="#352b2d" stroke="#dbac7d" strokeWidth="1.2"/><rect x="27" y="152" width="308" height="220" rx="34" fill={paint("etBezel")} stroke="#352b2d" strokeWidth="1.55"/><rect x="31" y="157" width="300" height="209" rx="30" fill={paint("etStage")}/>
      <g clipPath={paint("etScreen")}>
        <rect x="31" y="157" width="300" height="209" fill={paint("etStage")}/>
        <path d="M181 178 277 313H91Z" fill="#fff6bf" opacity=".33"/>
        <path d="M57 279q29-18 48 0 9-23 32-27 20-6 35 10 16-20 40-13 17 6 23 25 24-8 40 9l19 30H55Z" fill="#b45b38" opacity=".13"/><path d="M65 291Q114 277 154 289T233 285Q270 270 302 287L305 316H64Z" fill="#c27d42" opacity=".23"/>
        <circle cx="181" cy="248" r="73" fill="none" stroke="#d6954d" strokeWidth="1.3" strokeDasharray="1.4 4.5" opacity=".52"/><circle cx="181" cy="248" r="66" fill="none" stroke="#b65c38" strokeWidth=".68" opacity=".29"/>
        <g fill="none" stroke="#a9633b" strokeWidth="1.15" opacity=".55"><path d="M65 278q22-10 28-42m-6 13q12-11 26-10m-39 24q9-4 14-1M294 278q-22-10-28-42m6 13q-12-11-26-10m39 24q-9-4-14-1"/><path d="M112 201q8-8 17 0 12-5 15 4h-32m129 0h-32q3-9 15-4 9-8 17 0M119 300q11-5 18 2m93-1q12-6 21 1"/></g>
        <g color="#d69250" opacity=".74"><use href={href("etPetal")} transform="translate(89 249)scale(.48)"/><use href={href("etPetal")} transform="translate(108 238)scale(.37)"/><use href={href("etPetal")} transform="translate(269 247)scale(.48)"/><use href={href("etPetal")} transform="translate(250 238)scale(.37)"/><use href={href("etPetal")} transform="translate(123 216)scale(.28)"/><use href={href("etPetal")} transform="translate(239 216)scale(.28)"/></g>
        <g stroke="#a75a37" strokeWidth=".9"><path d="M109 179v28m143-28v28"/><path d="M105 204v-2q4-2 8 0v2m135 0v-2q4-2 8 0v2" fill="#9f5533"/><path d="M99 216q0-10 10-11 10 1 10 11t-10 13q-10-3-10-13Zm143 0q0-10 10-11 10 1 10 11t-10 13q-10-3-10-13Z" fill="#c5693a"/><path d="M107 206q-7 11 0 21m4-21q7 11 0 21m139-21q-7 11 0 21m4-21q7 11 0 21" fill="none" stroke="#f8c470"/><path d="M104 229h10m133 0h10M109 229v8m143-8v8" stroke="#954b32"/></g>
        <path d="M31 161H331V183Q305 190 281 178 247 196 221 178 181 202 141 178 114 196 81 178 59 190 31 181Z" fill="#792e2a"/><path d="M31 157H331V178Q308 187 281 175 249 191 221 175 181 195 141 175 115 191 81 175 56 187 31 178Z" fill={paint("etCurtain")} stroke="#e8a761" strokeWidth="1"/><path d="M42 160q15 18 39 15m13-15q20 22 47 15m17-15q23 25 46 7m32-7q19 19 45 15m12-15q13 19 28 15" stroke="#e99561" strokeOpacity=".49" strokeWidth="2.3" fill="none"/>
        <path d="M31 171Q57 178 79 170 76 217 65 243l5 10-5 9q3 29 19 58L31 338ZM331 171q-26 7-48-1 3 47 14 73l-5 10 5 9q-3 29-19 58l53 18Z" fill="#72252c"/><path d="M31 162Q51 172 75 165 71 214 61 244L67 255Q64 287 78 317L31 328ZM331 162q-20 10-44 3 4 49 14 79l-6 11q3 32-11 62l47 11Z" fill={paint("etCurtain")} stroke="#ac5839" strokeWidth=".9"/>
        <path d="M45 171q9 38 8 76-9 36-6 78m12-154q6 38-3 75 0 40 13 74m248-149q-9 38-8 76 9 36 6 78m-12-154q-6 38 3 75 0 40-13 74" fill="none" stroke="#d77b47" strokeWidth="2.6" opacity=".7"/><path d="M37 243q14 6 28 0l2 7q-13 7-30 0Zm288 0q-14 6-28 0l-2 7q13 7 30 0Z" fill="#e2a65d"/><path d="M60 251q10 13 1 26m241-26q-10 13-1 26" stroke="#f3c374" strokeWidth="1.5" fill="none"/><circle cx="61" cy="279" r="2.6" fill="#f2c477"/><circle cx="301" cy="279" r="2.6" fill="#f2c477"/>
        <path d="M63 314Q180 304 299 314l32 18v36H31v-36Z" fill="#a55335"/><path d="M64 315Q181 306 298 315l33 20H31Z" fill="#e3b164" stroke="#f4cd87" strokeWidth="1.3"/><path d="M57 328q124-13 248 0m-209-12-13 14m70-17-3 14m58-14 3 14m55-11 14 14" fill="none" stroke="#b77644" strokeOpacity=".65" strokeWidth=".8"/><path d="M31 338h300v8H31Z" fill="#77352e"/><path d="M31 339h300" stroke="#f1bb73" strokeWidth="1.6"/><path d="M38 355q13-12 26 0t26 0 26 0 26 0 26 0 26 0 26 0 26 0 26 0 26 0 26 0" stroke="#de9860" strokeWidth="1.4" fill="none"/>
        <rect x="31" y="157" width="300" height="209" fill={paint("etScan")}/><rect x="31" y="157" width="300" height="209" rx="30" fill={paint("etGlass")}/><path d="M44 201Q43 177 59 171Q100 166 144 168L103 175Q62 180 44 201Z" fill="#fff2cb" opacity=".34"/><path d="M292 356Q322 347 325 330" stroke="#f6ce8a" strokeOpacity=".39" strokeWidth="2" fill="none" strokeLinecap="round"/>
      </g>
      <rect x="31" y="157" width="300" height="209" rx="30" fill="none" stroke="#2f292d" strokeWidth="2.6"/><path d="M39 173Q44 161 64 160H295Q317 160 325 181" stroke="#efc292" strokeWidth="1" strokeOpacity=".85" fill="none" strokeLinecap="round"/>
      <rect x="340" y="156" width="23" height="118" rx="9" fill="#472d2c" stroke="#d99d60" strokeWidth="1"/><rect x="343" y="159" width="17" height="112" rx="6" fill="#5e4439" stroke="#382a2c" strokeWidth=".9"/>
      <g stroke="#211f2b" strokeWidth="1.5" strokeLinecap="round"><path d="M348 164v102M352 163v104m4-102v100"/></g><g stroke="#c7925e" strokeWidth=".7" opacity=".8"><path d="M345 168h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13m-13 7h13"/></g>
      <use href={href("etKnob")} transform="translate(352 294)rotate(-25)"/><use href={href("etKnob")} transform="translate(352 325)scale(.83)rotate(20)"/><circle cx="352" cy="348" r="3.3" fill="#442f30" stroke="#dda065" strokeWidth=".8"/><circle cx="352" cy="348" r="1.8" fill="#f1b461"/><path d="M345 361h14" stroke="#d0a16c" strokeWidth="1.15" strokeLinecap="round"/>
      <path d="M46 377H324" stroke="#edb57d" strokeWidth="1" opacity=".7"/><g fill="#d49760" stroke="#49302d" strokeWidth=".8"><circle cx="28" cy="153" r="2"/><circle cx="358" cy="149" r="2"/><circle cx="29" cy="373" r="2"/><circle cx="360" cy="375" r="2"/></g><g stroke="#62412a" strokeWidth=".7"><path d="m27 152 2 2m328-6 2 2m-331 222 2 2m329 0 2 2"/></g>
      <g transform="translate(51 437)"><ellipse cy="3" rx="49" ry="17" fill="#342630" opacity=".52"/><ellipse rx="46" ry="15" fill="#bc8360" stroke="#deb884" strokeWidth="1"/><ellipse cy="-2" rx="39" ry="11.8" fill="#dcad78" stroke="#6f4436" strokeWidth=".9"/><path d="M-29 0Q0 9 29 0" stroke="#f5c78c" fill="none" strokeWidth=".8"/>
        <path d="M-25-6q-6-26 15-29 21-1 22 24-4 14-21 14-10-1-16-9Z" fill={paint("etOrange")} stroke="#be602e" strokeWidth="1"/><path d="M-13-32q4 3 8-2" stroke="#74523d" strokeWidth="1.9" fill="none" strokeLinecap="round"/><path d="M-9-33q-3-7 4-10 9-2 11 4-4 6-15 6Z" fill="#7b794b" stroke="#dfb366" strokeWidth=".6"/><g fill="#e58e38" opacity=".8"><circle cx="-19" cy="-21" r=".85"/><circle cx="-12" cy="-24" r=".7"/><circle cx="-6" cy="-19" r=".85"/><circle cx="2" cy="-22" r=".65"/><circle cx="5" cy="-13" r=".75"/><circle cx="-15" cy="-9" r=".7"/><circle cx="-3" cy="-8" r=".66"/></g>
        <path d="M12-3Q20-7 18-21 30-18 32-7 26 5 12-3Z" fill="#f3a950" stroke="#d07136" strokeWidth="1.1"/><path d="M15-4Q23-7 22-18 29-14 29-7 25 0 15-4Z" fill="#f8d27f"/><path d="M24-1q14-7 9-18 6 3 7 10-2 11-10 15Z" fill="#bf652f" stroke="#efa45a" strokeWidth="1"/><path d="M25-1q9-6 8-14" fill="none" stroke="#ffe2a3" strokeWidth="1.65"/>
        <g transform="translate(8 -7) rotate(16)"><path d="M0 1Q-6-13 3-21q14 4 13 16C13 1 6 5 0 1Z" fill="#fff0a7" stroke="#e0b367" strokeWidth=".8"/><path d="M1 0Q-4-12 3-18q12 4 10 13Q8 2 1 0Z" fill={paint("etOrange")}/><path d="M2-16Q4-7 2-1m3-14 4 7" stroke="#fbe098" strokeWidth="1" fill="none"/></g>
      </g>
      <g transform="translate(148 447)"><ellipse cy="3" rx="39" ry="12" fill="#342630" opacity=".42"/><ellipse rx="36" ry="11" fill="#ae6e4e" stroke="#efbd81" strokeWidth="1.1"/><ellipse cy="-1" rx="30" ry="8" fill="#764632"/><g><use href={href("etSeed")} transform="translate(-22 -1)rotate(-43)scale(.73)"/><use href={href("etSeed")} transform="translate(-15 -3)rotate(21)scale(.78)"/><use href={href("etSeed")} transform="translate(-6 1)rotate(68)scale(.8)"/><use href={href("etSeed")} transform="translate(2 -5)rotate(-29)scale(.79)"/><use href={href("etSeed")} transform="translate(12 0)rotate(37)scale(.81)"/><use href={href("etSeed")} transform="translate(21 -2)rotate(-15)scale(.75)"/><use href={href("etSeed")} transform="translate(-19 2)rotate(50)scale(.65)"/><use href={href("etSeed")} transform="translate(-8 -5)rotate(-23)scale(.72)"/><use href={href("etSeed")} transform="translate(1 3)rotate(83)scale(.63)"/><use href={href("etSeed")} transform="translate(18 4)rotate(-68)scale(.68)"/></g></g>
      <use href={href("etSeed")} transform="translate(118 460)rotate(79)scale(.66)"/><use href={href("etSeed")} transform="translate(177 464)rotate(-62)scale(.84)"/><path d="M180 435q3-7 6-3-6 10-8 5Z" fill="#ddb98d" stroke="#5b3833" strokeWidth=".9"/><path d="M103 464q4-5 8-3m54 11q5-5 9-2" fill="none" stroke="#dba16b" strokeWidth="1.2" strokeLinecap="round"/>
      <g transform="translate(235 440)"><ellipse cy="4" rx="43" ry="15" fill="#342630" opacity=".46"/><ellipse rx="37" ry="12.5" fill="#d1aa78" stroke="#f3d8a4" strokeWidth="1"/><ellipse cy="-2" rx="29" ry="8.2" fill="none" stroke="#966744" strokeWidth="1"/><path d="M19-29q16-8 18 4 5 12-17 17l-1-5q15-4 12-12-1-6-11 0" fill={paint("etTea")} stroke="#bd8054" strokeWidth="1.1"/><path d="M-24-32q1 20 8 27 16 9 32 0 7-7 8-27Z" fill={paint("etTea")} stroke="#8e5c47" strokeWidth="1.1"/><path d="M-23-24Q0-14 23-24M-18-8Q0 3 17-8" stroke="#ae674c" fill="none" strokeWidth="1.1"/><ellipse cy="-32" rx="24" ry="8.2" fill="#f5d9a8" stroke="#6c463b" strokeWidth=".9"/><ellipse cy="-31" rx="21" ry="5.2" fill="#8d5131"/><path d="M-12-32q11-3 23 0" fill="none" stroke="#f3bc73" strokeWidth="1.25" strokeLinecap="round"/><use href={href("etPetal")} transform="translate(0 -14)scale(.65)" color="#a84e40"/><path d="M-10-47q-6-8 1-15 6-6 0-13m13 30q9-8 2-16-6-8 1-16" fill="none" stroke="#fff0bf" strokeOpacity=".44" strokeWidth="1.5" strokeLinecap="round"/></g>
      <g transform="translate(317 444)rotate(21)"><rect x="-14" y="-32" width="40" height="80" rx="7" fill="#332831" opacity=".65"/><rect x="-16" y="-34" width="38" height="77" rx="6" fill="#413b41" stroke="#c1a084" strokeWidth=".9"/><rect x="-13" y="-31" width="32" height="70" rx="5" fill="#51454a" stroke="#251f2b" strokeWidth=".8"/><circle cx="3" cy="-23" r="5" fill="#a94436" stroke="#dc9d71" strokeWidth=".8"/><path d="M3-26v3m-2-2q-2 4 2 4t2-4" fill="none" stroke="#ebc09a" strokeWidth=".75" strokeLinecap="round"/><circle cx="3" cy="-6" r="11" fill="#302f39" stroke="#8c7571" strokeWidth="1"/><circle cx="3" cy="-6" r="4.2" fill="#91817a"/><path d="M3-14 1-12h4Zm8 8-2-2v4Zm-8 8 2-2H1Zm-8-8 2 2v-4Z" fill="#d8baa2"/><g fill="#b8a091" stroke="#2d292e" strokeWidth=".7"><rect x="-8" y="10" width="9" height="4" rx="1.8"/><rect x="5" y="10" width="9" height="4" rx="1.8"/><rect x="-8" y="18" width="9" height="4" rx="1.8"/><rect x="5" y="18" width="9" height="4" rx="1.8"/><rect x="-8" y="26" width="9" height="4" rx="1.8"/><rect x="5" y="26" width="9" height="4" rx="1.8"/></g></g>
      <path d="M0 482 400 469V500H0Z" fill="#472a32" opacity=".2"/>
    </g>
    <g id={id("etDuo")} clipPath={paint("etScreen")}>
      <ellipse cx="130" cy="322" rx="39" ry="4.4" fill="#88452d" opacity=".28"/><ellipse cx="228" cy="324" rx="34" ry="4.7" fill="#88452d" opacity=".28"/>
      <g id={id("etDuoLarge")} transform="translate(132 275)">
        <path d="M-28 12Q-45 12-51 3q-7-7-4-11 5-3 8 6 11 5 18 1m56 13q13 1 20-8 5-8 10-4 2 7-6 14-12 11-27 9" fill="#ac362a" stroke="#88362b" strokeWidth="1.25" strokeLinejoin="round"/>
        <path d="M-19 31Q-22 41-25 42L-35 44q-3 5 4 5l15-2q5-3 5-12M16 31q4 10 5 12l10 3q4 6-6 5l-13-4q-6-5-8-12" fill="#a8322c" stroke="#7c342d" strokeWidth=".9"/>
        <path d="M-39 9Q-41-11-26-25L-31-31q-1-4 4-5l11 5q-6-10 0-13 4-1 11 10-1-12 6-14 6 0 8 13 7-11 13-8 5 3-1 13 11-7 15-3 3 4-4 10Q45-8 43 10 41 34 16 40L-17 38Q-37 32-39 9Z" fill="#bc3d30" stroke="#7e312b" strokeWidth="1.3"/>
        <path d="M-27-24Q-5-38 23-26M-20-33l5 8m9-12 1 10M9-35l-4 8m17-7-8 10" fill="none" stroke="#f3bd70" strokeLinecap="round" strokeWidth="2"/><path d="M-33 1Q-35 26-14 32M34 0q6 27-20 33" fill="none" stroke="#e88051" strokeWidth="1.4"/>
        <path d="M-24-6q5-5 10-3m38 3q-5-5-10-3" stroke="#691f24" strokeWidth="1.7" fill="none" strokeLinecap="round"/><path d="M-23-1q5 7 11 0m24 0q5 7 11 0" stroke="#ffe1a0" strokeWidth="2" fill="none" strokeLinecap="round"/>
        <ellipse cx="-25" cy="11" rx="5" ry="2.8" fill="#f3a469"/><ellipse cx="25" cy="11" rx="5" ry="2.8" fill="#f3a469"/><path d="M-9 8Q0 14 9 8 7 22 0 22-7 21-9 8Z" fill="#67262a" stroke="#f4b46c" strokeWidth=".6"/><path d="M-4 18Q0 14 4 18L0 20Z" fill="#e9906a"/>
        <path d="M-13 31Q-7 28 0 30 7 27 14 31L0 36Z" fill="#f3b96c"/><g color="#f2c077"><use href={href("etPetal")} transform="translate(-29 20)scale(.37)"/><use href={href("etPetal")} transform="translate(29 20)scale(.37)"/></g>
        <path d="M-46 2l-5-2m101 4 4-3" fill="none" stroke="#f0b76d" strokeWidth=".9" strokeLinecap="round"/>
      </g>
      <g id={id("etDuoSmall")} transform="translate(232 284)rotate(8)">
        <path d="M-18 14Q-34 15-43 6q-6-1-7 4 9 19 32 15M18 14q10-1 16-8 4-7 7-4 3 5-2 11-9 11-20 13" fill="#c44130" stroke="#8e352c" strokeWidth="1.13"/>
        <path d="M-15 29l-2 13-9 4q-4 6 4 6l12-6 2-16m16-1 3 13 11 3q6 5-4 6l-14-4-3-17" fill="#a7312a" stroke="#81332a" strokeWidth=".9"/>
        <path d="M-29 6Q-26-13-11-20q-12-6-8-13 7-3 18 10-3-18 4-18 5 1 6 15 11-14 15-8 3 6-6 16 14 4 13 19 10 9 2 24-6 11-19 13-15 5-28-4-25-6-15-28Z" fill="#d04d36" stroke="#82332c" strokeWidth="1.25"/>
        <path d="M-12-20Q4-27 18-18M-7-28-2-20m7-12 1 10m13-4-7 6" stroke="#ffd183" strokeWidth="1.7" strokeLinecap="round" fill="none"/><path d="M-23 14q-2 12 16 16m26 0q9-3 10-12" fill="none" stroke="#f09459" strokeWidth="1.2"/>
        <path d="M-19-4q5-6 10-2m29-4q-5-3-9 2" stroke="#75282a" strokeWidth="1.55" fill="none" strokeLinecap="round"/><path d="M-15 1q3-3 5 2m23-5q3-4 5 1" stroke="#ffe8a1" strokeWidth="2.2" fill="none" strokeLinecap="round"/>
        <ellipse cx="-18" cy="10" rx="4" ry="2.7" fill="#f7a365"/><ellipse cx="22" cy="8" rx="4" ry="2.7" fill="#f7a365"/><path d="M-3 8Q2 5 5 8l1 6q-6 5-9-1Z" fill="#742829" stroke="#efaa65" strokeWidth=".7"/><path d="M-7 25q8-3 16 0l-6 5Z" fill="#fac477"/><g color="#fac477"><use href={href("etPetal")} transform="translate(-16 19)scale(.27)"/><use href={href("etPetal")} transform="translate(22 18)scale(.27)"/></g>
      </g>
    </g>
    <g id={id("etDuet")} clipPath={paint("etScreen")}>
      <ellipse cx="130" cy="322" rx="38" ry="5" fill="#85422e" opacity=".29"/><ellipse cx="234" cy="323" rx="38" ry="5" fill="#85422e" opacity=".29"/>
      <g id={id("etDuetLeft")} transform="translate(135 275)">
        <path d="M-14 33q-5 11-8 12h-10q-4 4 1 5h16l9-14m9 0 2 12 13 3q6-4 0-5l-7-1-1-10" fill="#aa3d2e" stroke="#753329" strokeWidth=".9"/><path d="M-19 21Q-37 24-50 7l13 3-7-14 17 9-2-15 19 21Z" fill="#bb4630" stroke="#86332b" strokeWidth="1.1"/><path d="M-43 7 0 22M-35 2l9 12" stroke="#f3b96b" strokeWidth="1.3" fill="none"/>
        <path d="M-20 1Q-29-11-18-23q8-9 17-10l-6-6q-2-7 3-7 8 3 12 13 2-12 7-10 4 4-1 12 16 1 21 14 6 12-5 22l-6 8q1 26-21 26-28 0-33-17-3-8 10-21Z" fill="#bc4431" stroke="#813029" strokeWidth="1.25"/><path d="M26-17 43-9l-16 6-6-5Z" fill="#f3b64e" stroke="#974b2d" strokeWidth=".85"/><path d="m29-9 14 0-11 5-3 4-3-6Z" fill="#d37b38"/><path d="M-13-23q16-9 28-5" stroke="#f4bf70" strokeWidth="1.5" fill="none" strokeLinecap="round"/><ellipse cx="14" cy="-13" rx="4.7" ry="6" fill="#ffe3a0"/><ellipse cx="15" cy="-12" rx="2.2" ry="3.2" fill="#68272b"/><circle cx="16" cy="-13" r=".9" fill="#faf0b3"/><ellipse cx="12" cy="-1" rx="5.3" ry="3.1" fill="#ef9266"/>
        <path d="M-20 11Q-12-1 5 8L20 16Q8 28-8 27-20 24-20 11Z" fill="#a5322e" stroke="#f1ab68" strokeWidth="1.2"/><path d="M-14 12q13-2 24 6m-19-9q5 10 2 15m6-14q6 10 0 13" stroke="#f5bd74" fill="none" strokeWidth="1.4" strokeLinecap="round"/><path d="M24 14q14 8 19-3m-2 4 7-4" stroke="#a13a2d" strokeWidth="5" strokeLinecap="round" fill="none"/>
        <path d="M-9 3 1 6 12 1 11 15 1 11-8 15Z" fill="#f0c374" stroke="#8b3b2c" strokeWidth=".9"/><circle cx="1" cy="8" r="2.5" fill="#a03b2c"/>
      </g>
      <g id={id("etDuetRight")} transform="translate(230 278)scale(-1 1)">
        <path d="M-11 30q-5 13-7 15l-10 2q-4 4 2 5l15-2 7-15m11-1 2 11 14 4q6-4 0-6l-8-1-2-10" fill="#a93b2b" stroke="#77362b" strokeWidth=".9"/><path d="M-16 15q-20 5-35-10l16 2-8-16 16 9-1-12 20 23Z" fill="#c15036" stroke="#913b2b" strokeWidth="1"/><path d="m-44 5 35 14m-25-18 12 12" stroke="#f4ac64" fill="none" strokeWidth="1.3"/>
        <path d="M-16-2Q-27-9-22-20q6-15 20-15-7-9-2-13 7 0 13 14 7-13 12-8 4 3-2 13 15 6 16 18 1 12-10 18 3 27-18 30-25 5-33-14-2-13 10-25Z" fill="#c34b36" stroke="#83332b" strokeWidth="1.25"/><path d="M27-16 43-9l-16 3 5 6-11-6Z" fill="#f5bd56" stroke="#9e4c2d" strokeWidth=".85"/><path d="M27-9 43-9" stroke="#ae5333" strokeWidth=".9"/><path d="M-14-25q17-9 29-4" stroke="#f8c47b" strokeWidth="1.5" fill="none" strokeLinecap="round"/><path d="M9-12q4-5 9 0" stroke="#ffdf99" strokeWidth="2.2" fill="none" strokeLinecap="round"/><ellipse cx="14" cy="-1" rx="4.8" ry="3" fill="#f59f68"/>
        <path d="M-20 10q13-13 26-3l13 9q-10 15-24 13-16-4-15-19Z" fill="#a93b30" stroke="#f3b875" strokeWidth="1.2"/><path d="M-15 13q13-3 27 5m-20-9q5 11 1 15m6-13q6 10 0 13" fill="none" stroke="#f5c078" strokeWidth="1.35" strokeLinecap="round"/>
        <path d="M17 11q18 6 26-4m-1 1 4-7" stroke="#b23d31" strokeWidth="4.9" strokeLinecap="round" fill="none"/><path d="M-9 2Q0 7 12 3L9 13q-8-2-18-1Z" fill="#f5c373" stroke="#90382d" strokeWidth=".9"/><use href={href("etPetal")} transform="translate(2 8)scale(.35)" color="#bb4934"/>
      </g>
      <path d="M179 240l1 74m-1-28q6-4 11 0l1 2m-21 28h18" fill="none" stroke="#815335" strokeWidth="2" strokeLinecap="round"/><ellipse cx="179" cy="238" rx="4.6" ry="7.7" fill="#744833" stroke="#f7cb7c" strokeWidth=".9"/><path d="M177 234h5m-5 3h5m-5 3h5" stroke="#dfa96b" strokeWidth=".7"/><path d="M161 222q-7-6-11 0 4 6 9 1v-15l10 4v4l-8-2Zm49-5q-6-4-10 1 3 5 8 1v-11l8-2v4l-6 2Z" fill="#ae573c" opacity=".8"/>
    </g>
    <clipPath id={id("enDoor")}><rect x="119" y="271" width="162" height="168"/></clipPath>
    <clipPath id={id("enLeft")}><rect x="119" y="271" width="81" height="168"/></clipPath>
    <clipPath id={id("enRight")}><rect x="200" y="271" width="81" height="168"/></clipPath>
    <linearGradient id={id("enNight")} x2="0" y2="1">
      <stop stopColor="#090e27"/><stop offset=".4" stopColor="#122446"/><stop offset=".75" stopColor="#35466a"/><stop offset="1" stopColor="#b77267"/>
    </linearGradient>
    <linearGradient id={id("enDusk")} x2="0" y2="1">
      <stop stopColor="#131e39"/><stop offset="1" stopColor="#040c20"/>
    </linearGradient>
    <linearGradient id={id("enWindow")} x2=".15" y2="1">
      <stop stopColor="#b44234"/><stop offset=".56" stopColor="#ffab56"/><stop offset="1" stopColor="#fbda93"/>
    </linearGradient>
    <radialGradient id={id("enGlow")}>
      <stop stopColor="#fff9e4"/><stop offset=".12" stopColor="#ffcf94" stopOpacity=".85"/><stop offset=".44" stopColor="#ff8c49" stopOpacity=".26"/><stop offset="1" stopColor="#ff622d" stopOpacity="0"/>
    </radialGradient>
    <radialGradient id={id("enSkyGlow")}>
      <stop stopColor="#abb9e4" stopOpacity=".23"/><stop offset="1" stopColor="#a4aff0" stopOpacity="0"/>
    </radialGradient>
    <radialGradient id={id("enShade")}>
      <stop offset=".62" stopColor="#140f22" stopOpacity="0"/><stop offset="1" stopColor="#07081b" stopOpacity=".4"/>
    </radialGradient>
    <linearGradient id={id("enFade")} x2="0" y2="1">
      <stop stopColor="#070d21" stopOpacity=".66"/><stop offset=".26" stopColor="#080b21" stopOpacity="0"/><stop offset=".84" stopColor="#0d142c" stopOpacity="0"/><stop offset="1" stopColor="#10172c"/>
    </linearGradient>
    <g id={id("enHouse")}>
      <rect width="151" height="79" y="2" fill="#241f2b"/>
      <path fill="#502e2d" d="M4 15h144v80H4z"/>
      <path fill="#1b1a28" d="M13 23h123v55H13z"/>
      <path fill={paint("enWindow")} d="M19 28h49v48H19zM80 28h49v48H80z"/>
      <path fill="none" stroke="#4d2420" strokeWidth="2.8" d="M19 39H68M19 48H68M30 28V76M56 28V76M43 28V48M80 39H129M80 48H129M91 28V76M117 28V76M104 28V48"/>
      <path fill="#94182b" d="m43 53 9 9-9 9-9-9zm61 0 9 9-9 9-9-9z"/>
      <path fill="#091123" d="M-19 7Q2 2 22-24h107Q146-1 170 7l-8 9Q77 25-13 16Z"/>
      <path fill="#364563" d="M-19 5Q-2 1 21-25h109Q146-1 170 6Q81 19-19 5Z"/>
      <path fill="none" stroke="#8192b0" strokeWidth="2" d="M10 4 30-21M29 5 45-21M49 6 59-21M68 7 73-21M86 7 85-21M108 5 99-21M128 5 113-21M147 4 123-21"/>
      <path fill="#b2c4dc" d="M-17 4Q0 3 20-26L18-31Q34-37 52-32Q65-31 79-34T112-33L133-31L129-24Q140-8 158 1Q142-1 121-12Q108-9 97-14C79-6 62-17 47-9L28-10Q11 4-17 4Z"/>
      <path d="M-18 5Q71 15 169 6" stroke="#c6d1de" strokeWidth="2" fill="none"/>
      <ellipse cx="74" cy="62" rx="109" ry="74" fill={paint("enGlow")} opacity=".32"/>
    </g>
    <path id={id("enTwinkle")} d="M0-6Q.4-.4 4 0Q.4.4 0 6Q-.4.4-4 0Q-.4-.4 0-6Z" fill="currentColor"/>
    <g id={id("enFront")}>
      <path fill="#1b2841" d="M0 388 37 370 60 367 77 355 116 364 135 369 172 365 217 395 259 375 277 376 345 336 389 351 400 347V500H0Z"/>
      <path fill="#566985" opacity=".8" d="m73 383 53-2 9-9 43 3 15 12 24 4 44-11 55-1 84-11v49H0v-46z"/>
      <g transform="translate(101 393) scale(.57)"><use href={href("enHouse")}/></g>
      <g transform="translate(246 383) scale(.49)"><use href={href("enHouse")}/></g>
      <path fill="#8394ae" d="M0 424Q131 403 206 415T400 413V500H0Z"/>
      <path fill="#516180" d="M0 431Q173 423 211 417L165 438L251 433L400 452V500H0Z"/>
      <g transform="translate(-34 347) scale(1.08)"><use href={href("enHouse")}/></g>
      <g transform="translate(279 359) scale(.97)"><use href={href("enHouse")}/></g>
      <path fill="#adbed8" d="M-3 432Q21 416 61 428Q105 417 173 447Q55 457 0 466ZM405 424Q374 412 340 432Q295 428 249 452L405 469Z"/>
      <path fill="#0d142a" d="M345 432 352 384 347 340 332 302 315 284 297 265 288 244 301 263 323 283 342 299 354 325 363 275 357 241 362 212 363 242 370 275 367 325 376 306 400 283V296L374 329 367 366 369 401 375 436Z"/>
      <path fill="none" stroke="#0d142a" strokeWidth="2.8" strokeLinecap="round" d="m363 255-18-16-11-19-13-8m18 18-16-6m36 18 15-25 4-23m-7 29 17-13 10-18m-31 90 23-29 11-37m-13 40 17-8m-77 42-31-1-23-16m30 15-19 6m30-7-9-26-14-10m13 15 7-20m15 46-33-6-17-12"/>
      <path d="M354 310Q367 296 372 304M296 274 326 278M331 229 346 234" stroke="#b4c3da" strokeLinecap="round" strokeWidth="2" opacity=".7"/>
      <g fill="#dd5537"><circle cx="332" cy="235" r="5"/><circle cx="339" cy="241" r="4"/><circle cx="287" cy="283" r="3.9"/><circle cx="370" cy="232" r="4.5"/></g>
      <path fill="none" stroke="#131424" strokeWidth="2" d="M-10 248Q83 372 185 352T356 301"/>
      <path fill="none" stroke="#131424" strokeWidth="4" d="M0 283Q45 311 76 323"/>
      <g fill="#ffd395">
        <circle cx="29" cy="292" r="2"/><circle cx="71" cy="325" r="2"/><circle cx="123" cy="347" r="2"/><circle cx="148" cy="352" r="1.5"/><circle cx="200" cy="350" r="1.5"/><circle cx="259" cy="338" r="1.5"/><circle cx="315" cy="317" r="2"/>
      </g>
    </g>
    <g id={id("enCracker")}>
      <path fill="#9c2330" d="M-5-2H5V19Q1 21-5 19Z"/>
      <path fill="#e4492d" d="M-3-2H2V19H-3Z"/>
      <path stroke="#ffcd70" strokeWidth="2" d="M-5 1H5M-5 15H5"/>
      <ellipse rx="5" ry="1.6" cy="-2" fill="#552135"/>
    </g>
    </defs>
  );
});
