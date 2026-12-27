import {useCallback,useEffect,useLayoutEffect,useState} from "react";
import {customSets,customKey,flowKey,hexHsl,hslHex,readThemePalette,themePaletteKey,THEME_PALETTES,persistProfilePalette,profilePaletteMode} from "./themePalettes.js";

const KEY="public-theme",EVENT="public-theme-change";
const systemTheme=()=>{try{return window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}catch{return "light";}};
const stored=()=>{try{const value=localStorage.getItem(KEY);return ["dark","light"].includes(value)?value:null;}catch{return null;}};
let current=stored()||systemTheme(),explicit=!!stored();
let paletteAccountId = null;
let viewedPaletteScope = null;
let paletteSync = Promise.resolve(), paletteSyncVersion = 0;
function queueProfilePalette(owner, name, onlyIfUnset=false) {
 if(!owner||name?.startsWith("custom-"))return;
 const version=++paletteSyncVersion;
 const key="public-profile-palette-pending:"+owner;
 if(!onlyIfUnset)try{window.localStorage.setItem(key,name);}catch{}
 const current=()=>owner===paletteAccountId&&version===paletteSyncVersion;
 paletteSync=paletteSync.catch(()=>{}).then(async()=>{
  if(!current())return;
  try {
   const {base44}=await import("@/api/base44Client");
   if(await persistProfilePalette(base44,owner,name,{onlyIfUnset,current})&&current()){
    if(!onlyIfUnset)try{window.localStorage.removeItem(key);}catch{}
    window.dispatchEvent(new Event("profiles:changed"));
   }
  }catch{/* Local appearance stays applied; pending selection retries on login. */}
 });
}
export const getPersonalThemePalette=()=>getPalette(current);
const getPalette=mode=>{try{return readThemePalette(mode,window.localStorage,paletteAccountId);}catch{return "Original";}};
function applyPalette(mode) {
 const scope = viewedPaletteScope?.viewerId === paletteAccountId ? viewedPaletteScope : null;
 const palette = scope ? scope.name : getPalette(mode);
 const root = document.documentElement;
 const profileMode = scope && profilePaletteMode(palette);
 if (profileMode) root.dataset.profilePaletteMode = profileMode;
 else root.removeAttribute("data-profile-palette-mode");
 const custom=palette?.startsWith("custom-")?getCustomSets().find(p=>p.id===palette):null;
 if(root.dataset.pmCustom){
  for(const key of ["palette-hue","palette-saturation","palette-ink","tone-background","tone-card","tone-muted","tone-accent","tone-border"])root.style.removeProperty("--"+key);
  delete root.dataset.pmCustom;
 }
 if(custom){
  root.dataset.pmCustom="true";
  const [h,s]=hexHsl(custom.colors[0]);
  const [h2,s2]=hexHsl(custom.colors[1]);
  const [h3,s3]=hexHsl(custom.colors.at(-1));
  const dark=mode==="dark";
  const vars={"palette-hue":h,"palette-saturation":s+"%","palette-ink":custom.colors[0],
    "tone-background":h+" "+s*.76+"% "+(dark?9:96)+"%",
    "tone-card":h+" "+s*.56+"% "+(dark?15:90)+"%",
    "tone-muted":h2+" "+s2*.48+"% "+(dark?18:87)+"%",
    "tone-accent":h2+" "+s2*.68+"% "+(dark?25:82)+"%",
    "tone-border":h3+" "+s3*.62+"% "+(dark?35:72)+"%"};
  for(const [key,value] of Object.entries(vars))root.style.setProperty("--"+key,String(value));
 }
 if(palette==="Original")root.removeAttribute("data-public-palette");
 else root.dataset.publicPalette=palette;
}
if(typeof document!=="undefined")applyPalette(current);
// A temporary route presentation is never persisted and never changes useTheme's
// selected palette. Cleanup is token-safe for transition/StrictMode overlaps.
export function activateViewedProfilePalette(viewerId, name) {
 if(name === null)return () => {};
 const scope={viewerId:viewerId||null,name:profilePaletteMode(name)?name:"Original"};
 viewedPaletteScope=scope;
 applyPalette(current);
 return () => {
  if(viewedPaletteScope!==scope)return;
  viewedPaletteScope=null;
  applyPalette(current);
 };
}
export function useViewedProfilePalette(viewerId, name) {
 useLayoutEffect(() => activateViewedProfilePalette(viewerId,name),[viewerId,name]);
}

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
 paletteSyncVersion++;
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
 if(next){
  try{
   const pending=window.localStorage.getItem("public-profile-palette-pending:"+next);
   if(pending)queueProfilePalette(next,pending);
   else{
    const own=getPalette(current);
    const alternate=getPalette(current==="dark"?"light":"dark");
    const selected=own!=="Original"?own:alternate;
    if(selected!=="Original")queueProfilePalette(next,selected,true);
   }
  }catch{}
 }
}

export function applyDiscoveredPalette(accountId, mode, name) {
 const owner = accountId || null;
 if (owner !== paletteAccountId || !THEME_PALETTES[mode]?.includes(name)) return false;
 try {
  window.localStorage.setItem(themePaletteKey(mode, owner), name);
 } catch {
  return false;
 }
 apply(mode, mode !== current);
 queueProfilePalette(owner,name);
 return true;
}

export function useTheme(){
 const [theme,setState]=useState(current);
 const [palette,setPaletteState]=useState(()=>getPalette(current));
 useEffect(()=>{
  const update=event=>{const mode=event.detail?.theme||current;setState(mode);setPaletteState(getPalette(mode));};
  const storage=event=>{if(event.key!==KEY&&event.key!==customKey(paletteAccountId)&&event.key!==flowKey(paletteAccountId)&&event.key!==null&&!Object.keys(THEME_PALETTES).some(mode=>themePaletteKey(mode,paletteAccountId)===event.key))return;explicit=!!stored();apply(stored()||systemTheme());};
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
  if(!THEME_PALETTES[current].includes(value)&&!getCustomSets().some(p=>p.id===value))return;
  try{window.localStorage.setItem(themePaletteKey(current,paletteAccountId),value);}catch{return;}
  apply(current);
  queueProfilePalette(paletteAccountId,value);
 },[]);
 return {theme,setTheme,toggle,palette,setPalette,isDark:theme==="dark"};
}

export function getCustomSets(){
 try{return customSets(window.localStorage,paletteAccountId)}catch{return []}
}
export function saveCustomSets(sets,selected){
 const store=window.localStorage;
 store.setItem(customKey(paletteAccountId),JSON.stringify(sets));
 for(const mode of Object.keys(THEME_PALETTES)){
  const key=themePaletteKey(mode,paletteAccountId);
  const previous=store.getItem(key);
  if(previous?.startsWith("custom-")&&!sets.some(p=>p.id===previous))store.removeItem(key);
 }
 if(selected)store.setItem(themePaletteKey(current,paletteAccountId),selected);
 apply(current);
}
export function setFlowSource(source){
 window.localStorage.setItem(flowKey(paletteAccountId),source==="palette"?"palette":"cover");
 window.dispatchEvent(new CustomEvent(EVENT,{detail:{theme:current}}));
}
export function getFlowStyle(){
 let source="cover";
 try{if(window.localStorage.getItem(flowKey(paletteAccountId))==="palette")source="palette"}catch{}
 if(source==="cover")return {source,colors:null};
 const name=getPalette(current);
 const custom=getCustomSets().find(p=>p.id===name);
 if(custom)return {source,colors:custom.colors};
 if(name==="Original")return {source,colors:current==="dark"?["#101116","#363845","#626572"]:["#e5e6ec","#a4a7b0","#fafafa"]};
 // Resolve the listener's preset independently of a visited profile.
 const swatch=document.createElement("span");
 swatch.dataset.publicPalette=name;swatch.hidden=true;
 document.documentElement.appendChild(swatch);
 try{
  const css=getComputedStyle(swatch);
  const h=parseFloat(css.getPropertyValue("--palette-hue"))||0;
  const s=parseFloat(css.getPropertyValue("--palette-saturation"))||0;
  return {source,colors:[hslHex(h,s,19),hslHex(h,s,51),hslHex((h+343)%360,s,32),hslHex((h+12)%360,s,62)]};
 }finally{swatch.remove()}
}
