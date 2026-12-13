import {useCallback,useEffect,useState} from "react";
import {hasPaletteDiscovery,readThemePalette,themePaletteKey,THEME_PALETTES} from "./themePalettes.js";

const KEY="public-theme",EVENT="public-theme-change";
const systemTheme=()=>{try{return window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}catch{return "light";}};
const stored=()=>{try{const value=localStorage.getItem(KEY);return ["dark","light"].includes(value)?value:null;}catch{return null;}};
let current=stored()||systemTheme(),explicit=!!stored();
let paletteAccountId = null;
const getPalette=mode=>{try{return readThemePalette(mode,window.localStorage,paletteAccountId);}catch{return "Original";}};
function applyPalette(mode) {
 const palette=getPalette(mode);
 if(palette==="Original")document.documentElement.removeAttribute("data-public-palette");
 else document.documentElement.dataset.publicPalette=palette;
}
if(typeof document!=="undefined")applyPalette(current);
function apply(next,persist=false){
 current=next;
 if(persist){explicit=true;try{localStorage.setItem(KEY,next);}catch{}}
 document.documentElement.classList.toggle("dark",next==="dark");
 document.documentElement.style.colorScheme=next;
 applyPalette(next);
 window.dispatchEvent(new CustomEvent(EVENT,{detail:{theme:next}}));
}
export function setThemePaletteAccount(accountId) {
 const next = accountId || null;
 if (next === paletteAccountId) return;
 paletteAccountId = next;
 if (next) {
  try {
   const storage = window.localStorage;
   const migrationKey = "public-theme-palettes-migrated";
   if (!storage.getItem(migrationKey)) {
    for (const mode of Object.keys(THEME_PALETTES)) {
     const key = themePaletteKey(mode, next);
     if (storage.getItem(key) === null) storage.setItem(key, readThemePalette(mode, storage));
    }
    storage.setItem(migrationKey, "1");
   }
  } catch {
   // Appearance can still fall back to Original when browser storage is unavailable.
  }
 }
 apply(current);
}

export function applyDiscoveredPalette(accountId, mode, name) {
 const owner = accountId || null;
 if (owner !== paletteAccountId || !hasPaletteDiscovery(owner) || !THEME_PALETTES[mode]?.includes(name)) return false;
 try {
  window.localStorage.setItem(themePaletteKey(mode, owner), name);
 } catch {
  return false;
 }
 apply(mode, mode !== current);
 return true;
}

export function useTheme(){
 const [theme,setState]=useState(current);
 const [palette,setPaletteState]=useState(()=>getPalette(current));
 useEffect(()=>{
  const update=event=>{const mode=event.detail?.theme||current;setState(mode);setPaletteState(getPalette(mode));};
  const storage=event=>{if(event.key!==KEY&&event.key!==null&&!Object.keys(THEME_PALETTES).some(mode=>themePaletteKey(mode,paletteAccountId)===event.key))return;explicit=!!stored();apply(stored()||systemTheme());};
  const media=window.matchMedia?.("(prefers-color-scheme: dark)");
  const os=()=>{if(!explicit)apply(systemTheme());};
  window.addEventListener(EVENT,update);window.addEventListener("storage",storage);media?.addEventListener?.("change",os);
  document.documentElement.classList.toggle("dark",current==="dark");document.documentElement.style.colorScheme=current;applyPalette(current);
  setState(current);setPaletteState(getPalette(current));
  return()=>{window.removeEventListener(EVENT,update);window.removeEventListener("storage",storage);media?.removeEventListener?.("change",os);};
 },[]);
 const setTheme=useCallback(value=>apply(value==="dark"?"dark":"light",true),[]);
 const toggle=useCallback(()=>apply(current==="dark"?"light":"dark",true),[]);
 const setPalette=useCallback(value=>{
  if(!THEME_PALETTES[current].includes(value))return;
  try{window.localStorage.setItem(themePaletteKey(current,paletteAccountId),value);}catch{return;}
  apply(current);
 },[]);
 return {theme,setTheme,toggle,palette,setPalette,isDark:theme==="dark"};
}
