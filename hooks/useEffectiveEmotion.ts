import {useEffect,useState} from 'react';
import type {CharacterProfile} from '../types';
import {useProjectedInteractionMode} from '../components/os/MetaInteractionScope';
import {applyMetaCharacterState,readActiveMeta} from '../utils/metaExperience';
import {getActiveBuffsAt} from '../utils/emotionLifecycle';

/** A desktop or profile may receive the ordinary role before the experience projection loads. */
export function useScopedEmotionCharacter(character:CharacterProfile|null|undefined,preview=false){
    const mode=useProjectedInteractionMode();
    const key=JSON.stringify([character?.id,mode.token,mode.metaExperienceId]);
    const [loaded,setLoaded]=useState<{key:string;char:CharacterProfile|null}>();
    useEffect(()=>{
        if(preview||mode.playMode!=='meta'||!character||mode.metaCharacterId!==character.id)return;
        let live=true,sequence=0;
        const read=async()=>{const ticket=++sequence;try{const source=await readActiveMeta(character.id);const char=source&&source.mode.token===mode.token&&!source.experience.closingLetter&&!source.experience.endedAt?applyMetaCharacterState(character,source.experience):null;
            if(live&&sequence===ticket)setLoaded({key,char});
        }catch{if(live&&sequence===ticket)setLoaded({key,char:null});}};
        void read();
        window.addEventListener('meta-emotion-updated',read);window.addEventListener('story-social-updated',read);
        return()=>{live=false;window.removeEventListener('meta-emotion-updated',read);window.removeEventListener('story-social-updated',read);};
    },[key,character,preview,mode.playMode,mode.metaCharacterId]);
    return {mode,character:preview?character:mode.playMode==='meta'?(loaded?.key===key?loaded.char:null):mode.playMode==='normal'?character:null};
}
/** Wake once at the next natural expiration, and refresh on foreground. Never calls a model. */
export function useEffectiveBuffs(character:CharacterProfile|null|undefined,preview=false){
    const [now,setNow]=useState(Date.now);
    const raw=character?.activeBuffs;
    useEffect(()=>{if(preview)return;const refresh=()=>setNow(Date.now());refresh();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[character?.id,raw,preview]);
    useEffect(()=>{
        if(preview)return;
        const next=getActiveBuffsAt(raw,now).reduce((min,buff)=>Math.min(min,buff.expiresAt!),Infinity);
        if(!Number.isFinite(next))return;
        const timer=window.setTimeout(()=>setNow(Date.now()),Math.max(1,next-Date.now()+1));return()=>window.clearTimeout(timer);
    },[raw,now,preview]);
    return preview?(raw??[]):getActiveBuffsAt(raw,now);
}
