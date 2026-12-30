// Shared device-local song transition preferences (Crossfade / Gapless).
// The last enabled style is stored independently so OFF remembers it.
const KEY = "public:transitions";

export const TRANSITION_MODES = { OFF: "off", CROSSFADE: "crossfade", GAPLESS: "gapless" };
export const CROSSFADE_MIN = 1;
export const CROSSFADE_MAX = 12;

const DEFAULTS = { mode: TRANSITION_MODES.CROSSFADE, crossfadeSeconds: 4 };
const activeMode = mode => mode === TRANSITION_MODES.CROSSFADE || mode === TRANSITION_MODES.GAPLESS;
let memory={...DEFAULTS},preferred=DEFAULTS.mode,volatile=false,lastRaw;
if(typeof window!=="undefined")window.addEventListener("account:cleared",()=>{memory={...DEFAULTS};preferred=DEFAULTS.mode;volatile=false;lastRaw=undefined;});
const normalize=v=>{
 const seconds=typeof v?.crossfadeSeconds==="number" || (typeof v?.crossfadeSeconds==="string" && v.crossfadeSeconds.trim()!=="") ? Number(v.crossfadeSeconds) : NaN;
 return {
  mode:v?.mode==="automix"?TRANSITION_MODES.CROSSFADE:Object.values(TRANSITION_MODES).includes(v?.mode)?v.mode:DEFAULTS.mode,
  crossfadeSeconds:Number.isFinite(seconds)?Math.min(CROSSFADE_MAX,Math.max(CROSSFADE_MIN,Math.round(seconds))):DEFAULTS.crossfadeSeconds
 };
};
export function getTransitionSettings(){
 if(volatile)return {...memory};
 try{
  const raw=localStorage.getItem(KEY);
  // The player reads this on frame/time updates; do not parse unchanged JSON.
  if(raw!==lastRaw){
   let stored=null;
   try{stored=raw?JSON.parse(raw):null;}catch{ /* Corrupt storage falls back to defaults. */ }
   memory=normalize(stored);
   preferred=activeMode(memory.mode)?memory.mode:activeMode(stored?.preferredMode)?stored.preferredMode:DEFAULTS.mode;
   lastRaw=raw;
  }
 }catch{ /* Keep the current session choice if storage cannot be read. */ }
 return {...memory};
}
export function getPreferredTransitionMode(){
 getTransitionSettings();return preferred;
}
export function setTransitionSettings(next){
 const current=getTransitionSettings();
 const merged=normalize({...current,...next});
 const desired=activeMode(merged.mode)?merged.mode:preferred;
 // A no-op must not cancel active crossfade or restart preloading.
 if(current.mode===merged.mode&&current.crossfadeSeconds===merged.crossfadeSeconds&&desired===preferred)return {...current};
 memory=merged;preferred=desired;
 const raw=JSON.stringify({...merged,preferredMode:preferred});
 try{localStorage.setItem(KEY,raw);lastRaw=raw;volatile=false;}catch{volatile=true;}
 if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent('transitions:change',{detail:{...merged,preferredMode:preferred}}));
 return {...merged};
}
export function resetTransitionSettings(){return setTransitionSettings(DEFAULTS);}

// True only for crossfade; gapless deliberately avoids overlapping audio.
export function isTransitionActive(settings = getTransitionSettings()) {
 return settings.mode===TRANSITION_MODES.CROSSFADE;
}
export function isGapless(settings = getTransitionSettings()) {
 return settings.mode===TRANSITION_MODES.GAPLESS;
}
export function shouldUseGapless(settings){
 return settings.mode===TRANSITION_MODES.GAPLESS;
}
