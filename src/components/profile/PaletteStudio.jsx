import {useState,useEffect} from "react";
import {getCustomSets,saveCustomSets,useTheme} from "@/lib/useTheme";
import {hexHsl,hslHex} from "@/lib/themePalettes";

function Editor({initial,save,close}){
 const [name,rename]=useState(initial.name);
 const [colors,paint]=useState(initial.colors);
 const [index,select]=useState(0);
 const [hsl,set]=useState(()=>hexHsl(colors[0]));
 const [h,s,l]=hsl,angle=h*Math.PI/180;
 function pick(i,list=colors){select(i);set(hexHsl(list[i]))}
 function update(next){
  set(next);
  paint(colors.map((color,i)=>i===index?hslHex(...next):color));
 }
 function drag(e){
  const el=e.currentTarget;
  if(e.type==="pointerdown")el.setPointerCapture(e.pointerId);
  if(!el.hasPointerCapture(e.pointerId))return;
  const box=el.getBoundingClientRect(),x=(e.clientX-box.left)/box.width-.5,y=(e.clientY-box.top)/box.height-.5;
  update([(360+Math.atan2(y,x)*180/Math.PI)%360,Math.min(100,200*Math.hypot(x,y)),l]);
 }
 return <div className="space-y-4">
  <input aria-label="Palette name" placeholder="Palette name" maxLength={32} value={name} onChange={e=>rename(e.target.value)} className="w-full rounded-xl bg-muted p-3 text-base"/>
  <div className="h-16 rounded-xl" style={{background:"linear-gradient(110deg,"+colors.join(",")+")"}}/>
  <div className="flex gap-2">
   {colors.map((color,i)=><button type="button" key={i} aria-label={"Color "+(i+1)+" "+color} aria-pressed={index===i} onClick={()=>pick(i)} className="h-11 flex-1 rounded-xl aria-pressed:ring-2 ring-foreground ring-offset-2 ring-offset-background" style={{backgroundColor:color}}/>)}
   {colors.length<5&&<button type="button" aria-label="Add color" className="w-10 rounded-xl bg-muted text-xl" onClick={()=>{const list=[...colors,hslHex((h+55)%360,75,55)];paint(list);pick(list.length-1,list)}}>+</button>}
  </div>
  <div className="flex items-center justify-between"><span className="font-mono">{colors[index].toUpperCase()}</span>
   {colors.length>2&&<button type="button" onClick={()=>{const list=colors.filter((_,i)=>i!==index);paint(list);pick(Math.min(index,list.length-1),list)}}>Remove color</button>}
  </div>
  <div className="relative mx-auto aspect-square w-44 touch-none rounded-full" aria-hidden="true" onPointerDown={drag} onPointerMove={drag}
   style={{background:"radial-gradient(circle,#fff,rgba(255,255,255,0) 70.71%),conic-gradient(from 90deg,red,yellow,lime,cyan,blue,magenta,red)"}}>
    <span className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/50" style={{left:50+Math.cos(angle)*s/2+"%",top:50+Math.sin(angle)*s/2+"%",background:colors[index]}}/>
  </div>
  {["Hue","Saturation","Lightness"].map((label,i)=><label key={label} className="flex items-center gap-3 text-xs"><span className="w-16">{label}</span>
   <input type="range" className="min-w-0 flex-1" style={{accentColor:colors[index]}} max={i?100:360} value={Math.round(hsl[i])} onChange={e=>update(hsl.map((v,j)=>j===i?Number(e.target.value):v))}/>
   <span className="w-10 text-right">{Math.round(hsl[i])}{i?"%":"°"}</span></label>)}
  <div className="flex justify-between gap-3"><button type="button" onClick={close}>Cancel</button>
   <button type="button" disabled={!name.trim()} className="min-h-11 rounded-full bg-foreground px-5 font-semibold text-background disabled:opacity-40" onClick={()=>save({id:initial.id,name:name.trim(),colors})}>Save &amp; apply</button>
  </div>
 </div>
}

export default function PaletteStudio({appearance}){
 const {palette}=useTheme();
 const [sets,list]=useState(getCustomSets);
 const [draft,edit]=useState(null);
 const [error,warn]=useState("");
 useEffect(()=>{
  const refresh=()=>list(getCustomSets());
  window.addEventListener("public-theme-change",refresh);
  return ()=>window.removeEventListener("public-theme-change",refresh);
 },[]);
 function commit(fn){
  try{fn();warn("");edit(null)}catch{warn("Couldn’t save on this device. Check browser storage.")}
 }
 return <div className="space-y-5 pb-4 text-sm">
  <section className="space-y-2">
   <h3 className="px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Flow source</h3>
   <div className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
    {["cover","palette"].map(source=><button type="button" key={source} aria-pressed={appearance.source===source} className="min-h-11 rounded-xl px-1 text-xs font-semibold aria-pressed:bg-foreground aria-pressed:text-background" onClick={()=>{try{appearance.setSource(source);warn("")}catch{warn("Couldn’t save the Flow source.")}}}>{source==="cover"?"Song Cover Flow":"Palette Flow"}</button>)}
   </div>
   <p className="px-2 text-xs text-muted-foreground">{!appearance.wanted?"Turn on Flow to see this effect. ": ""}{appearance.source==="cover"?"Colors follow each song’s artwork, even with a custom theme.":"Colors follow your active theme palette across songs."}</p>
  </section>
  <section className="pm-settings-card space-y-3 rounded-2xl p-4">
   <h3 className="font-semibold">My palettes</h3>
   <p className="text-xs text-muted-foreground">Saved for your account on this device.</p>
   {draft?<Editor initial={draft} close={()=>edit(null)} save={p=>commit(()=>saveCustomSets([...getCustomSets().filter(v=>v.id!==p.id),p],p.id))}/>:<>
    {sets.map(p=><div key={p.id} className="flex items-center gap-3">
     <button type="button" aria-pressed={palette===p.id} onClick={()=>commit(()=>saveCustomSets(getCustomSets(),p.id))} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
      <span className="h-8 w-12 shrink-0 rounded-lg" style={{background:"linear-gradient(110deg,"+p.colors.join(",")+")"}}/><span className="truncate">{palette===p.id?"✓ ":""}{p.name}</span>
     </button>
     <button type="button" className="min-h-11 text-xs" onClick={()=>edit(p)}>Edit</button>
     <button type="button" className="min-h-11 text-xs" onClick={()=>{if(window.confirm("Delete "+p.name+"?"))commit(()=>saveCustomSets(getCustomSets().filter(v=>v.id!==p.id),palette===p.id?"Original":null))}}>Delete</button>
    </div>)}
    <button type="button" className="min-h-11 w-full rounded-xl bg-foreground font-semibold text-background" onClick={()=>edit({name:"",id:"custom-"+Date.now().toString(36),colors:["#274cad","#a557eb","#ff9471"]})}>+ Create palette</button>
   </>}
  </section>
  {error&&<p role="alert">{error}</p>}
 </div>
}
