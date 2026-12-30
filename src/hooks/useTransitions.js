import { useEffect, useState } from "react";
import {getTransitionSettings,getPreferredTransitionMode,setTransitionSettings,TRANSITION_MODES} from "@/lib/transitions";
const read=()=>({...getTransitionSettings(),preferredMode:getPreferredTransitionMode()});
export function useTransitions() {
 const [settings,setSettings]=useState(read);
 useEffect(()=>{
  const reread=()=>setSettings(read());
  const onStorage=e=>{if(e.key==="public:transitions"||e.key===null)reread();};
  window.addEventListener("transitions:change",reread);
  window.addEventListener("storage",onStorage);
  window.addEventListener("pageshow",reread);
  return()=>{
   window.removeEventListener("transitions:change",reread);
   window.removeEventListener("storage",onStorage);
   window.removeEventListener("pageshow",reread);
  };
 },[]);
 const update=next=>{setTransitionSettings(next);setSettings(read());};
 return {
  mode:settings.mode,crossfadeSeconds:settings.crossfadeSeconds,preferredMode:settings.preferredMode,
  setMode:mode=>update({mode}),setCrossfadeSeconds:crossfadeSeconds=>update({crossfadeSeconds}),
  isCrossfade:settings.mode===TRANSITION_MODES.CROSSFADE,isGapless:settings.mode===TRANSITION_MODES.GAPLESS
 };
}
