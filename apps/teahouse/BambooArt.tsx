import React, { useId } from 'react';

/** Original vector artwork: pale finished crafts and green structural bamboo. */
export default function BambooArt({ family, level }: { family: 'craft' | 'basket'; level: number }) {
  const id = useId().replace(/:/g, '');
  const fill = (name: string) => `url(#${id}-${name})`;
  const gold = fill('gold'), green = fill('green'), weave = fill('weave');
  return <svg className="tea-art-main tea-bamboo-art" viewBox="0 0 96 96" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-gold`} x1="0" x2="1" y2=".7"><stop stopColor="#fff0b1"/><stop offset=".35" stopColor="#edc66f"/><stop offset=".7" stopColor="#c88a37"/><stop offset="1" stopColor="#915520"/></linearGradient>
      <linearGradient id={`${id}-green`} x1="0" x2="1"><stop stopColor="#245e4b"/><stop offset=".25" stopColor="#54af75"/><stop offset=".48" stopColor="#b8dc84"/><stop offset=".7" stopColor="#5aa875"/><stop offset="1" stopColor="#225947"/></linearGradient>
      <pattern id={`${id}-weave`} width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 3H12M0 9H12" stroke="#fff0b0" strokeWidth="3"/><path d="M3 0V12M9 0V12" stroke="#8b5426" strokeWidth="2" opacity=".6"/><path d="M0 1H12" stroke="#fff8d4" opacity=".7"/></pattern>
    </defs>
    <ellipse cx="49" cy="82" rx="32" ry="6" fill="#55321c" opacity=".18"/>
    {family === 'craft' && level === 1 && <g stroke="#a96b2f" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M16 74L51 12L57 10L22 80Z" fill={gold}/><path d="M30 80L64 19L70 17L36 85Z" fill={gold}/><path d="M43 80L72 35L80 31L51 83Z" fill={gold}/>
      <path d="M20 73L53 15M34 77L66 22M49 77L75 38" stroke="#fff3bf" strokeWidth="2"/>
      <path d="M19 66L26 70M34 67L41 71M53 64L60 68" stroke="#c48a40"/>
    </g>}
    {family === 'craft' && level === 2 && <g transform="rotate(-13 48 48)">
      <path d="M14 29L67 19L83 68L28 80Z" fill="#9e6028" stroke="#774825" strokeWidth="3" strokeLinejoin="round"/>
      <path d="M17 27L70 17L82 64L29 76Z" fill={gold} stroke="#efd08c" strokeWidth="4" strokeLinejoin="round"/>
      <path d="M22 31L66 23L76 60L33 70Z" fill={weave}/><path d="M29 76L30 83M39 74L40 81M49 72L50 79M59 70L60 77M69 68L70 75" stroke="#edc77b" strokeWidth="3"/>
    </g>}
    {family === 'craft' && level === 3 && <>
      <path d="M26 47C22 7 72 7 70 47" fill="none" stroke="#8b5027" strokeWidth="9"/><path d="M27 45C25 10 70 10 69 45" fill="none" stroke="#f0c578" strokeWidth="5"/>
      <path d="M13 46Q48 35 83 46L72 76Q48 86 24 76Z" fill={gold} stroke="#955726" strokeWidth="3"/>
      <path d="M21 51Q48 45 76 51L68 72Q48 80 28 72Z" fill={weave}/><ellipse cx="48" cy="46" rx="34" ry="9" fill="#744827" stroke="#efc981" strokeWidth="5"/><path d="M18 45Q48 35 78 45" fill="none" stroke="#fff0b3" strokeWidth="2"/>
    </>}
    {family === 'basket' && level === 1 && <g transform="rotate(18 48 48)">
      <path d="M29 24H65V74Q48 86 29 74Z" fill={green} stroke="#275c42" strokeWidth="2"/>
      <path d="M30 49Q48 57 65 49M30 72Q48 80 65 72" fill="none" stroke="#d8eaa1" strokeWidth="5"/><path d="M30 52Q48 60 65 52" fill="none" stroke="#367a50" strokeWidth="2"/>
      <ellipse cx="47" cy="24" rx="19" ry="10" fill="#d8e9a1" stroke="#39734e" strokeWidth="2"/><ellipse cx="47" cy="24" rx="12" ry="6" fill="#244c38"/><path d="M36 30V44M36 60V68" stroke="#d9f1ad" strokeWidth="3" strokeLinecap="round"/>
    </g>}
    {family === 'basket' && level === 2 && <g transform="rotate(-10 48 48)" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 23H74V75H21Z" stroke="#25583d" strokeWidth="12"/><path d="M21 23H74V75H21Z" stroke="#74b979" strokeWidth="8"/><path d="M23 20H71M18 28V69M26 72H69" stroke="#cbe79b" strokeWidth="2"/>
      <path d="M17 33H25M17 63H25M70 34H78M70 63H78M33 19V27M62 19V27M33 71V79M62 71V79" stroke="#e6cc87" strokeWidth="4"/>
    </g>}
    {family === 'basket' && level >= 3 && <>
      <path d="M24 25Q48 16 72 25L68 77Q48 88 28 77Z" fill={green} stroke="#255d43" strokeWidth="3"/>
      <path d="M32 32L35 75M43 29L44 80M55 29L54 80M66 32L62 75" stroke="#c3df8b" strokeWidth="4" opacity=".7"/>
      <path d="M27 43Q48 52 70 43M28 65Q48 75 68 65M29 76Q48 85 67 76" fill="none" stroke={level >= 4 ? '#efc776' : '#91bc70'} strokeWidth="6"/>
      <ellipse cx="48" cy="25" rx="25" ry="10" fill="#254d37" stroke="#c4db88" strokeWidth="5"/><path d="M26 24Q48 13 70 24" fill="none" stroke="#ecedb1" strokeWidth="2"/>
      {level >= 4 && <path d="M23 18Q48 0 73 18L69 23Q48 11 27 23Z" fill={green} stroke="#d4df8b" strokeWidth="3"/>}
      {level === 5 && <><path d="M46 10V83" stroke="#e6b951" strokeWidth="5"/><path d="M48 42L59 54L48 68L37 54Z" fill="#f3d383" stroke="#ad7132" strokeWidth="2"/><path d="M48 47L53 54L48 61L43 54Z" fill="#3d9a79"/></>}
    </>}
  </svg>;
}
