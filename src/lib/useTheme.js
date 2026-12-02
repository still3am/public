import {useCallback,useEffect,useState} from "react";
import {readThemePalette,THEME_PALETTE_KEYS,THEME_PALETTES} from "./themePalettes";

const KEY="public-theme",EVENT="public-theme-change";
const systemTheme=()=>{try{return window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}catch{return "light";}};
const stored=()=>{try{const value=localStorage.getItem(KEY);return ["dark","light"].includes(value)?value:null;}catch{return null;}};
let current=stored()||systemTheme(),explicit=!!stored();
const getPalette=mode=>{try{return readThemePalette(mode,window.localStorage);}catch{return "Original";}};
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
export function useTheme(){
 const [theme,setState]=useState(current);
 const [palette,setPaletteState]=useState(()=>getPalette(current));
 useEffect(()=>{
  const update=event=>{const mode=event.detail?.theme||current;setState(mode);setPaletteState(getPalette(mode));};
  const storage=event=>{if(event.key!==KEY&&event.key!==null&&!Object.values(THEME_PALETTE_KEYS).includes(event.key))return;explicit=!!stored();apply(stored()||systemTheme());};
  const media=window.matchMedia?.("(prefers-color-scheme: dark)");
  const os=()=>{if(!explicit)apply(systemTheme());};
  window.addEventListener(EVENT,update);window.addEventListener("storage",storage);media?.addEventListener?.("change",os);
  document.documentElement.classList.toggle("dark",current==="dark");document.documentElement.style.colorScheme=current;applyPalette(current);
  return()=>{window.removeEventListener(EVENT,update);window.removeEventListener("storage",storage);media?.removeEventListener?.("change",os);};
 },[]);
 const setTheme=useCallback(value=>apply(value==="dark"?"dark":"light",true),[]);
 const toggle=useCallback(()=>apply(current==="dark"?"light":"dark",true),[]);
 const setPalette=useCallback(value=>{
  if(!THEME_PALETTES[current].includes(value))return;
  try{window.localStorage.setItem(THEME_PALETTE_KEYS[current],value);}catch{return;}
  apply(current);
 },[]);
 return {theme,setTheme,toggle,palette,setPalette,isDark:theme==="dark"};
}
