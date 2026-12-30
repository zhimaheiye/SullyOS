import {useEffect,useRef} from 'react';
import type {APIConfig,CharacterProfile} from '../../types';
import {emotionMaterial,homeEmotionEnabled,type TimedHomeEmotion} from '../../utils/homeEmotion';
import {useScopedEmotionCharacter,useEffectiveBuffs} from '../../hooks/useEffectiveEmotion';
import {DB} from '../../utils/db';
import {loadHomeEmotion} from '../../utils/homeEmotionLoader';
export function useHomeEmotion(char:CharacterProfile|undefined,api:APIConfig|undefined,enabled:boolean){
 const scoped=useScopedEmotionCharacter(char),effectiveChar=scoped.character??undefined;
 const buffs=useEffectiveBuffs(effectiveChar);
 const state=useRef<TimedHomeEmotion>(),latest=useRef({char:effectiveChar,api});latest.current={char:effectiveChar,api};
 const key=JSON.stringify([scoped.mode.token,scoped.mode.playMode,effectiveChar?.id]),previousScope=useRef(key);
 if(previousScope.current!==key){state.current=undefined;previousScope.current=key;}
 const material=effectiveChar?JSON.stringify([emotionMaterial({...effectiveChar,activeBuffs:buffs}),buffs.map(b=>[b.homeBehavior,b.homeBehaviorAt])]):'';
 const on=!!effectiveChar&&homeEmotionEnabled(effectiveChar);
 useEffect(()=>{
  state.current=undefined;if(!effectiveChar||!enabled||!on)return;
  let controller:AbortController|undefined,disposed=false;
  const refresh=async(value:CharacterProfile)=>{
   controller?.abort();state.current=undefined;const current=new AbortController();controller=current;
   const timer=setTimeout(()=>current.abort(),20000);
   try{const next=await loadHomeEmotion(value,latest.current.api,current.signal,true,scoped.mode.playMode==='meta');if(!disposed&&!current.signal.aborted)state.current=next;}catch{/* Ordinary behavior on failure; no polling model requests. */}finally{clearTimeout(timer);}
  };
  const changed=(event:Event)=>{const id=(event as CustomEvent).detail?.charId;if(scoped.mode.playMode!=='normal'||id!==effectiveChar.id)return;void DB.getCharacter(id).then(saved=>{if(!disposed&&saved&&latest.current.char?.id===id)void refresh(saved);}).catch(()=>{});};
  void refresh(latest.current.char!);window.addEventListener('emotion-updated',changed);
  return()=>{disposed=true;controller?.abort();state.current=undefined;window.removeEventListener('emotion-updated',changed);};
 },[effectiveChar?.id,material,on,enabled,api?.baseUrl,api?.model,scoped.mode.token,scoped.mode.playMode]);
 return state;
}
