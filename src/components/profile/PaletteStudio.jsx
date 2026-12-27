import {useState,useEffect} from "react";
import {getCustomSets,saveCustomSets,useTheme} from "@/lib/useTheme";
export default function PaletteStudio({appearance}){
 const [error,warn]=useState("");
 return <div className="space-y-5 pb-4 text-sm">
  <section className="space-y-2">
   <h3 className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Flow source</h3>
   <div className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
    {["cover","palette"].map(source=><button type="button" key={source} aria-pressed={appearance.source===source} className="min-h-11 rounded-xl px-1 text-xs font-semibold aria-pressed:bg-foreground aria-pressed:text-background" onClick={()=>{try{appearance.setSource(source);warn("")}catch{warn("Couldn’t save the Flow source.")}}}>{source==="cover"?"Song Cover Flow":"Palette Flow"}</button>)}
   </div>
   <p className="px-2 text-xs text-muted-foreground">{!appearance.wanted?"Turn on Flow to see this effect. ": ""}{appearance.source==="cover"?"Colors follow each song’s artwork, even with a custom theme.":"Colors follow your active theme palette across songs."}</p>
  </section>
  {error&&<p role="alert">{error}</p>}
 </div>
}

export function CustomColors(){
 const {palette}=useTheme();
 const [sets,list]=useState(getCustomSets);
 const [error,warn]=useState("");
 useEffect(()=>{
  const refresh=()=>list(getCustomSets());
  window.addEventListener("public-theme-change",refresh);
  return ()=>window.removeEventListener("public-theme-change",refresh);
 },[]);
 function commit(fn){
  try{fn();warn("")}catch{warn("Couldn’t save on this device. Check browser storage.")}
 }
 if(!sets.length)return null;
 return <div className="col-span-full py-2 text-sm">
  <section className="space-y-3">
    {sets.map(p=><div key={p.id} className="flex items-center gap-3">
     <button type="button" aria-pressed={palette===p.id} onClick={()=>commit(()=>saveCustomSets(getCustomSets(),p.id))} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
      <span className="h-8 w-12 shrink-0 rounded-lg" style={{background:"linear-gradient(110deg,"+p.colors.join(",")+")"}}/><span className="truncate">{palette===p.id?"✓ ":""}{p.name}</span>
     </button>
     <button type="button" className="min-h-11 text-xs" onClick={()=>{if(window.confirm("Delete "+p.name+"?"))commit(()=>saveCustomSets(getCustomSets().filter(v=>v.id!==p.id),palette===p.id?"Original":null))}}>Delete</button>
    </div>)}
  </section>
  {error&&<p role="alert">{error}</p>}
 </div>
}
