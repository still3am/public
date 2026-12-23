import {createFlowRenderer,flowChannels} from "@/lib/flowRenderer";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowRight,Check,GripHorizontal,Plus,Shuffle,Undo2,X} from "lucide-react";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import MotionGradient from "@/components/MotionGradient";
import ProfileColorWheel,{hexToHsv,hsvToHex} from "./ProfileColorWheel";
import "./profile-colors.css";

const PRESETS=[
 {
  "name": "Afterglow",
  "colors": [
   "#7d154c",
   "#ff682c",
   "#ffd09a"
  ]
 },
 {
  "name": "Glacier",
  "colors": [
   "#1740bf",
   "#86fff9",
   "#e6edff"
  ]
 },
 {
  "name": "Sour",
  "colors": [
   "#174c32",
   "#dfff43",
   "#00c891"
  ]
 },
 {
  "name": "Velvet",
  "colors": [
   "#31092d",
   "#fc145e",
   "#aa58ff"
  ]
 },
 {
  "name": "Eclipse",
  "colors": [
   "#10111c",
   "#535dff",
   "#fc6038"
  ]
 },
 {
  "name": "Opal",
  "colors": [
   "#756f9d",
   "#ffe5ec",
   "#99ffea"
  ]
 },
 {
  "name": "Heatwave",
  "colors": [
   "#43000a",
   "#ff091e",
   "#ff9823"
  ]
 },
 {
  "name": "Deep sea",
  "colors": [
   "#041c41",
   "#03b6c5",
   "#6330ea"
  ]
 },
 {
  "name": "Honey",
  "colors": [
   "#743400",
   "#fff49a",
   "#f39808"
  ]
 },
 {
  "name": "Orchid",
  "colors": [
   "#482370",
   "#e781ff",
   "#93bcff"
  ]
 },
 {
  "name": "Graphite",
  "colors": [
   "#131418",
   "#d0d6df",
   "#525768"
  ]
 },
 {
  "name": "Daybreak",
  "colors": [
   "#4955ca",
   "#ff8a9e",
   "#ffe694"
  ]
 }
];
// Broad color pools keep every palette legible at thumbnail size without extra WebGL canvases.
/** @param {string[]} colors */
const presetGradient=([a,b,c])=>
 `radial-gradient(ellipse at 12% 12%, ${b} 0%, ${b}00 64%),radial-gradient(ellipse at 90% 85%, ${c} 0%, ${c}00 68%),linear-gradient(135deg, ${a} 15%, ${a} 55%, ${c} 100%)`;
const MAX_COLORS=5;
const PALETTE_TONES=[[.76,.43],[.70,.86],[.37,.97],[.55,.69],[.43,.91]];
const valid=color=>/^#[0-9a-f]{6}$/i.test(color);
const normalize=text=>"#"+text.replace(/^#/,"").toLowerCase();

// One shared Flow surface for the visible swatches. Keep the CSS fallback underneath.
function FlowGrid({speed,children}){
 const grid=useRef(null),rate=useRef(speed);
 rate.current=speed;
 useEffect(()=>{
  const surface=document.createElement("canvas");
  surface.width=160;surface.height=100;
  let renderer;
  try{renderer=createFlowRenderer(surface);}catch{return;}
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const tiles=Array.from(grid.current.querySelectorAll("canvas")).map((node,i)=>({
   node,ctx:node.getContext("2d"),channels:flowChannels(PRESETS[i].colors),phase:4.6+i*2.3
  })).filter(tile=>tile.ctx);
  const visible=new Set();
  let frame=0,previous=0,stopped=false;
  function stop(){cancelAnimationFrame(frame);frame=0;previous=0;}
  function tick(now){
   frame=0;
   if(stopped||document.hidden||!visible.size)return;
   if(!previous||now-previous>=40){
    const elapsed=previous?Math.min(100,now-previous):0;
    previous=now;
    try{
     for(const tile of visible){
      tile.phase+=elapsed*.001*(Number(rate.current)||1);
      renderer.draw(tile.phase,3,tile.channels);
      tile.ctx.drawImage(surface,0,0);
      tile.node.style.opacity="1";
      tile.node.previousElementSibling.style.animationPlayState="paused";
     }
    }catch{lost();return;}
   }
   if(!reduced.matches)frame=requestAnimationFrame(tick);
  }
  function wake(){
   stop();
   if(!stopped&&!document.hidden&&visible.size)frame=requestAnimationFrame(tick);
  }
  function lost(){
   stopped=true;stop();
   for(const {node} of tiles){node.style.opacity="0";node.previousElementSibling.style.animationPlayState="";}
  }
  surface.addEventListener("webglcontextlost",lost);
  const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{
   for(const entry of entries){
    const tile=tiles.find(t=>t.node===entry.target);
    if(entry.isIntersecting)visible.add(tile);else visible.delete(tile);
   }
   wake();
  }):null;
  tiles.forEach(tile=>observer?observer.observe(tile.node):visible.add(tile));
  document.addEventListener("visibilitychange",wake);
  reduced.addEventListener("change",wake);
  wake();
  return ()=>{
   stopped=true;stop();observer?.disconnect();
   document.removeEventListener("visibilitychange",wake);
   reduced.removeEventListener("change",wake);
   surface.removeEventListener("webglcontextlost",lost);
   renderer.dispose();
  };
 },[]);
 return <div ref={grid} className="profile-color-presets">{children}</div>;
}

export default function ProfileColorPicker({coverUrl,colors,loading,value,onPreview,onSave,onClose,title="Your profile colors",description="Build your gradient with the color wheel, choose a palette, or follow your song.",availableModes=[["auto","Automatic"],["custom","Custom"],["off","No color"]],conversationMode=false}){
 const [draft,setDraft]=useState(()=>({mode:value.mode,colors:[...value.colors],motion:value.motion||"flow",speed:value.speed||1}));
 const [saving,setSaving]=useState(false),[error,setError]=useState("");
 const saveLock=useRef(false);
 const [beforeRandomize,setBeforeRandomize]=useState(null);
 const [activeColor,setActiveColor]=useState(0);
 const drag=useRef(null);
 const ignoreClick=useRef(false);
 const [dragIndex,setDragIndex]=useState(null);
 const [dropIndex,setDropIndex]=useState(null);
 const activeIndex=Math.min(activeColor,Math.max(0,draft.colors.length-1));
 const update=next=>{if(saveLock.current)return;setError("");setBeforeRandomize(null);setDraft(next);onPreview({...next,colors:next.colors.filter(valid)});};
 const customColors=draft.colors.length?draft.colors:colors.slice(0,3).length?colors.slice(0,3):PRESETS[0].colors;
 const setColors=next=>update({...draft,mode:"custom",colors:next.slice(0,MAX_COLORS)});
 const removeColor=index=>{
  if(saveLock.current||!draft.colors[index])return;
  const next=draft.colors.filter((_,i)=>i!==index);
  if(!next.length&&availableModes.some(([mode])=>mode==="off"))update({...draft,mode:"off",colors:[]});
  else setColors(next);
  setActiveColor(Math.max(0,Math.min(activeIndex-(index<activeIndex?1:0),next.length-1)));
  setBeforeRandomize({draft,activeIndex,removed:true});
 };
 const moveColor=(from,to)=>{
  if(saveLock.current||from===to||to<0||to>=draft.colors.length)return;
  const next=[...draft.colors];
  next.splice(to,0,next.splice(from,1)[0]);
  setActiveColor(to);
  setColors(next);
 };
 const targetAt=event=>{
  const slots=event.currentTarget.parentElement.parentElement.querySelectorAll("[data-profile-color-slot]");
  for(const slot of slots){
   const box=slot.getBoundingClientRect();
   if(event.clientX>=box.left-3&&event.clientX<=box.right+3&&event.clientY>=box.top-36&&event.clientY<=box.bottom+36)return Number(slot.dataset.profileColorSlot);
  }
  return null;
 };
 const endDrag=event=>{
  if(drag.current?.pointer!==event.pointerId)return;
  const from=drag.current.index;
  const to=event.type==="pointerup"&&drag.current.started?targetAt(event):null;
  drag.current.slot.style.removeProperty("--drag-x");
  drag.current=null;
  setDragIndex(null);
  setDropIndex(null);
  if(to!==null&&to!==from){ignoreClick.current=true;moveColor(from,to);}
 };
 const dragHandlers=index=>({
  onPointerDown:event=>{
   if(event.button!==0||drag.current||draft.colors.length<2)return;
   ignoreClick.current=false;
   drag.current={pointer:event.pointerId,index,x:event.clientX,slot:event.currentTarget.parentElement};
   event.currentTarget.setPointerCapture(event.pointerId);

  },
  onPointerMove:event=>{
   const d=drag.current;
   if(!d||d.pointer!==event.pointerId)return;
   const dx=event.clientX-d.x;
   if(!d.started&&Math.abs(dx)<5)return;
   d.started=true;
   d.slot.style.setProperty("--drag-x",dx+"px");
   setDragIndex(index);
   setDropIndex(targetAt(event));
  },
  onPointerUp:endDrag,
  onPointerCancel:endDrag,
  onLostPointerCapture:endDrag
 });
 const toggle=color=>setColors(draft.mode==="custom"&&draft.colors.includes(color)?draft.colors.filter(c=>c!==color):[...(draft.mode==="custom"?draft.colors:[]),color].slice(-MAX_COLORS));
 const addColor=()=>{
  const index=draft.colors.length;
  const base=draft.colors.find(valid)||PRESETS[0].colors[0];
  const {h}=hexToHsv(base);
  const tone=PALETTE_TONES[index];
  const color=[45,75,110,155,200,250].map(offset=>hsvToHex((h+offset+index*23)%360,...tone))
   .find(candidate=>!draft.colors.some(existing=>existing.toLowerCase()===candidate));
  setActiveColor(index);
  setColors([...draft.colors,color]);
 };
 const randomize=()=>{
  const count=draft.mode==="custom"?draft.colors.length||3:customColors.length;
  const next=new Set();
  while(next.size<count){
   next.add("#"+Math.floor(Math.random()*0x1000000).toString(16).padStart(6,"0"));
  }
  if(saveLock.current)return;
  setColors([...next]);
  setBeforeRandomize(beforeRandomize||{draft,activeIndex});
  setActiveColor(0);
 };
 const undoRandomize=()=>{
  if(!beforeRandomize||saveLock.current)return;
  update(beforeRandomize.draft);
  setActiveColor(beforeRandomize.activeIndex);
 };
 const preview=draft.mode==="off"?[]:draft.mode==="custom"?draft.colors.filter(valid):colors.slice(0,3);
 const invalid=draft.mode==="custom"&&(!draft.colors.length||draft.colors.some(color=>!valid(color)));
 const save=async()=>{
  if(saveLock.current||invalid)return;
  saveLock.current=true;setSaving(true);setError("");
  try{await onSave({...draft,colors:[...new Set(draft.colors.filter(valid).map(c=>c.toLowerCase()))]});onClose();}
  catch{setError("Your colors couldn’t save. Try again; your choices are still here.");}
  finally{saveLock.current=false;setSaving(false);}
 };
 return <Dialog open onOpenChange={open=>{if(!open&&!saveLock.current)onClose();}}>
  <DialogContent className="profile-palette-dialog profile-color-editor pm-color-studio" data-mode={draft.mode} data-public-dialog>
   <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="sr-only">{description}</DialogDescription></DialogHeader>
<div className="pm-color-workspace"><div className="pm-color-overview">
    <div className="profile-color-preview">
     {preview.length>0&&<MotionGradient colors={preview} motion={draft.motion} speed={draft.speed} className="absolute inset-0" style={{borderRadius:"inherit",zIndex:-2}}/>}
     {coverUrl&&<img src={coverUrl} alt="" onError={event=>{event.currentTarget.style.display="none";}}/>}
     <div className="pm-preview-caption"><strong>{conversationMode?"Conversation preview":"Profile preview"}</strong><span>{draft.mode==="off"?"Default background":draft.mode==="auto"?"From your song":draft.motion==="flow"?"Flow · Animated":"Custom gradient"}</span></div>
    </div>
    <div className="profile-color-modes" role="group" aria-label="Profile background mode">
     {availableModes.map(([mode,label])=><button type="button" key={mode} disabled={saving} aria-pressed={draft.mode===mode} onClick={()=>update({...draft,mode,colors:mode==="custom"?customColors:draft.colors})}>{label}</button>)}
    </div>
    <p className="profile-color-hint">{conversationMode?(draft.mode==="off"?"This conversation will use its default background.":"Your animated gradient will be shared with both people in this conversation."):draft.mode==="auto"?(coverUrl?"Colors update with your profile song.":"Add a profile song for automatic colors, or choose Custom now."):draft.mode==="off"?"Use the default background. Your custom palette is kept.":"Your colors stay the same when your song changes."}</p>
    {draft.mode!=="custom"&&<button type="button" className="profile-color-create" disabled={saving} onClick={()=>{setActiveColor(0);setColors(customColors);}}><Plus size={16}/>Create your own palette</button>}

    <div className="profile-color-random-actions">
     <button type="button" className="profile-color-create" disabled={saving} onClick={randomize}><Shuffle size={16}/>Shuffle colors</button>
     {beforeRandomize&&<button type="button" className="profile-color-create" disabled={saving} onClick={undoRandomize}><Undo2 size={16}/>Undo</button>}
    </div>
</div><div className="profile-color-body" key={draft.mode}>
    {draft.mode==="custom"&&<>
     <section className="profile-color-section">
      <h3>Palette <span>{draft.colors.length} / {MAX_COLORS}</span>
      {!!draft.colors.length&&<button type="button" className="pm-remove-stop" disabled={saving} onClick={()=>removeColor(activeIndex)} aria-label={`Remove selected color ${activeIndex+1}`}><X size={15}/>Remove</button>}</h3>
      {draft.colors.length>1&&<p className="profile-color-hint" id="profile-color-reorder">Tap to edit or drag to reorder.</p>}
      <div className="profile-color-quick-stops" role="group" aria-label="Gradient colors">
       {draft.colors.map((color,index)=><div className="profile-color-slot" data-profile-color-slot={index} data-shift={dropIndex!=null&&dragIndex!=null?(index>dragIndex&&index<=dropIndex?"left":index<dragIndex&&index>=dropIndex?"right":""):false} data-drag-source={dragIndex===index} data-drop-target={dropIndex===index&&dragIndex!==index} key={index}>
        <button type="button" disabled={saving} aria-label={`Edit gradient color ${index+1}`} aria-pressed={activeIndex===index} {...dragHandlers(index)} onClick={event=>{if(!event.detail||!ignoreClick.current)setActiveColor(index);ignoreClick.current=false;}}>
         <span style={{background:valid(color)?color:"#777777"}}>{activeIndex===index&&<Check size={16}/>}</span><small className="sr-only">Color {index+1}</small>
        </button>
        {draft.colors.length>1&&<button type="button" className="profile-color-grip" disabled={saving} aria-label={`Reorder color ${index+1}`} aria-describedby="profile-color-reorder"
         {...dragHandlers(index)}
         onKeyDown={event=>{
          if(event.key!=="ArrowLeft"&&event.key!=="ArrowRight")return;
          event.preventDefault();
          const to=index+(event.key==="ArrowLeft"?-1:1);
          const handle=event.currentTarget.parentElement.parentElement.children[to]?.querySelector(".profile-color-grip");
          if(handle instanceof HTMLElement){moveColor(index,to);handle.focus();}
         }}><GripHorizontal size={18}/></button>}
       </div>)}
       {draft.colors.length<MAX_COLORS&&<button type="button" disabled={saving} aria-label="Add gradient color" onClick={addColor}><span><Plus size={18}/></span><small className="sr-only">Add color</small></button>}
      </div>
      {draft.colors.length>1&&<div className="profile-color-order" role="group" aria-label="Move selected color">
       <button type="button" aria-label="Move selected color earlier" disabled={saving||activeIndex===0} onClick={()=>moveColor(activeIndex,activeIndex-1)}><ArrowLeft size={16}/></button>
       <span aria-live="polite">Color {activeIndex+1} · {valid(draft.colors[activeIndex])?draft.colors[activeIndex].toUpperCase():"Edit hex"}</span>
       <button type="button" aria-label="Move selected color later" disabled={saving||activeIndex===draft.colors.length-1} onClick={()=>moveColor(activeIndex,activeIndex+1)}><ArrowRight size={16}/></button>
      </div>}
     </section>
     {draft.colors.length>0&&<ProfileColorWheel key={activeIndex} colorNumber={activeIndex+1} value={valid(draft.colors[activeIndex])?draft.colors[activeIndex]:"#777777"} disabled={saving} onChange={color=>setColors(draft.colors.map((c,i)=>i===activeIndex?color:c))}/>}
     <details className="profile-color-section profile-color-details"><summary>Hex codes &amp; remove colors</summary>
      <div className="profile-color-stops">{draft.colors.map((color,index)=><div className="profile-color-stop" key={index}>
       <button type="button" className="profile-color-wheel profile-color-select" aria-label={`Edit color ${index+1} on the wheel`} aria-pressed={activeIndex===index} disabled={saving} style={{backgroundColor:valid(color)?color:"#777777"}} onClick={()=>setActiveColor(index)}>{activeIndex===index&&<Check size={16}/>}</button>
       <label className="profile-color-hex"><span>Color {index+1}</span><input aria-label={`Color ${index+1} hex code`} spellCheck={false} autoComplete="off" maxLength={7} value={color} disabled={saving} aria-invalid={!valid(color)} onChange={event=>setColors(draft.colors.map((c,i)=>i===index?normalize(event.target.value):c))}/></label>
       <button type="button" disabled={saving} aria-label={`Remove color ${index+1}`} onClick={()=>removeColor(index)}><X size={16}/></button>
      </div>)}</div>
      {draft.colors.some(c=>!valid(c))&&<p className="profile-color-hint" role="status">Use a six-digit hex color, such as #6948a6.</p>}
      {draft.colors.length<MAX_COLORS&&<button type="button" className="profile-color-add" disabled={saving} onClick={addColor}><Plus size={16}/>Add color</button>}
     </details>
     <section className="profile-color-section"><h3>Flow presets</h3><FlowGrid speed={draft.speed}>{PRESETS.map((preset,i)=><button type="button" key={preset.name} disabled={saving} aria-pressed={draft.colors.join(",").toLowerCase()===preset.colors.join(",")} onClick={()=>{setActiveColor(0);update({...draft,colors:[...preset.colors],motion:"flow"});}}><span className="profile-color-preset-art" style={{backgroundColor:preset.colors[0]}}><span aria-hidden="true" className="pm-flow-art" style={{backgroundImage:presetGradient(preset.colors),animationDelay:(-i*1.7)+"s"}}/><canvas aria-hidden="true" width={160} height={100} style={{position:"absolute",inset:0,width:"100%",height:"100%",opacity:0,pointerEvents:"none"}}/>{draft.colors.join(",").toLowerCase()===preset.colors.join(",")&&<span className="profile-color-preset-check"><Check size={14}/></span>}</span><span>{preset.name}</span></button>)}</FlowGrid></section>
     {(colors.length>0||loading)&&<section className="profile-color-section"><h3>From your song cover</h3>{loading?<p className="profile-color-hint">Reading cover colors…</p>:<div className="profile-color-cover-swatches">{colors.map(color=><button type="button" key={color} disabled={saving} aria-label={`Use cover color ${color}`} aria-pressed={draft.colors.includes(color)} onClick={()=>toggle(color)} style={{backgroundColor:color}}>{draft.colors.includes(color)&&<Check size={16}/>}</button>)}</div>}</section>}
    </>}
    {draft.mode!=="off"&&<details className="profile-color-section profile-color-details"><summary>Movement &amp; speed</summary>
     <div className="profile-color-modes profile-motion-modes" role="group" aria-label="Gradient movement">{[["still","Still"],["flow","Flowing"]].map(([motion,label])=><button key={motion} type="button" disabled={saving} aria-pressed={draft.motion===motion} onClick={()=>update({...draft,motion})}>{label}</button>)}</div>
     {draft.motion==="flow"&&<label className="profile-motion-speed"><span>Speed <span>{draft.speed<.75?"Slow":draft.speed>1.2?"Lively":"Gentle"}</span></span><input type="range" min=".35" max="1.6" step=".05" value={draft.speed} disabled={saving} aria-label="Gradient movement speed" onChange={event=>update({...draft,speed:Number(event.target.value)})}/></label>}
     <p className="profile-color-hint">Motion follows each viewer’s Reduce Motion setting.</p>
    </details>}
   </div></div>
   <footer className="profile-color-footer">
    {error&&<p role="alert">{error}</p>}
    {invalid&&<p role="status">Add at least one valid color. Check Hex codes for incomplete entries.</p>}
    <button type="button" disabled={saving} onClick={onClose} className="playlist-action">Cancel</button>
    <button type="button" disabled={saving||invalid} onClick={save} className="chrome-button">{saving?"Saving…":"Save colors"}</button>
   </footer>
  </DialogContent>
 </Dialog>;
}
