import {useEffect,useSyncExternalStore, useState, useRef} from "react";
import {Droplets} from "lucide-react";
import {useAuth} from "@/lib/AuthContext";
import "./navigation-glass.css";

const eventName="public:navigation-glass";
const fallback=new Map();
function subscribe(refresh){
 window.addEventListener(eventName,refresh);
 window.addEventListener("storage",refresh);
 return ()=>{window.removeEventListener(eventName,refresh);window.removeEventListener("storage",refresh)};
}
function read(key){
 if(fallback.has(key))return fallback.get(key);
 try{return localStorage.getItem(key)}catch{return null}
}
export function useNavigationGlass(){
 const {user}=useAuth();
 const key="public:glass:v1:"+(user?.id??"guest");
 const raw=useSyncExternalStore(subscribe,()=>read(key),()=>null);
 const [mode,value]=String(raw).split("/");
 const strength=Math.min(100,Math.max(0,Number.isFinite(Number(value))?Number(value):55));
 function update(on,level){
   const next=(on?"on":"off")+"/"+level;
   try{localStorage.setItem(key,next);fallback.delete(key)}catch{fallback.set(key,next)}
   window.dispatchEvent(new Event(eventName));
 }
 return {enabled:mode==="on",strength,update,temporary:fallback.has(key)};
}
export function glassStyle(strength){
 return {"--pm-glass-alpha":(0.90-strength*0.008).toFixed(3),"--pm-preview-ink":strength>=50?"var(--background)":"var(--foreground)"};
}
export function GlassControl({compact=false}){
 const {enabled,strength,update,temporary}=useNavigationGlass();
 const [notice,setNotice]=useState(false);
 const [draft,setDraft]=useState(null);
 const drag=useRef(null);
 const level=draft??strength;
 function change(event){
   const next=event.currentTarget.valueAsNumber;
   if(!drag.current){update(true,next);return}
   drag.current.value=next;
   setDraft(next);
   const sample=drag.current.sample;
   if(sample)for(const [name,value] of Object.entries(glassStyle(next)))sample.style.setProperty(name,value);
 }
 function finish(){
   const active=drag.current;
   drag.current=null;
   if(!active)return;
   if(active.value!==strength)update(true,active.value);
   setDraft(null);
 }
 return <div className={compact?"py-3":"px-4 py-3"}>
   <button type="button" role="switch" data-glass-toggle="" aria-label="Liquid Glass" aria-checked={enabled}
     onClick={()=>{update(!enabled,strength);setNotice(true)}}
     className="flex items-center gap-3 text-left w-full min-h-11">
     {!compact && <span className="w-9 h-9 shrink-0 rounded-xl grid place-items-center bg-foreground/[0.06]"><Droplets size={18}/></span>}
     <span className="flex-1"><span className="block text-sm font-semibold">Liquid Glass</span><span className="block text-xs text-muted-foreground mt-0.5">Navigation and mini-player</span>
     {!compact && <span className="block text-xs text-muted-foreground mt-0.5">Translucent navigation bar.</span>}</span>
     <span data-glass-track="" className={"motion-safe:transition-colors relative w-12 h-7 mx-1 rounded-full shrink-0 "+(enabled?"bg-foreground":"bg-foreground/20")}><span className={"absolute top-1 left-1 w-5 h-5 rounded-full bg-background motion-safe:transition-transform "+(enabled?"translate-x-5":"")}/></span>
   </button>
   <div className={compact?"pm-glass-expand":"pm-glass-expand pm-glass-inset"} data-open={enabled} aria-hidden={!enabled}><div><label className="block pt-1 text-xs font-medium">Transparency <span className="float-right tabular-nums">{level}%</span>
    <input disabled={!enabled} type="range" min="0" max="100" step="1" value={level}
     onPointerDown={e=>{
       if(!e.isPrimary||e.button!==0)return;
       drag.current={value:strength,sample:e.currentTarget.closest(".pm-nav-editor")?.querySelector(".glass-sample")};
       e.currentTarget.setPointerCapture?.(e.pointerId);
     }}
     onPointerUp={finish} onLostPointerCapture={finish} onPointerCancel={finish} onBlur={finish} aria-label="Navigation and mini-player transparency" aria-valuetext={level+" percent"} onChange={change} className="pm-clear-range" style={{"--level":"calc("+level+"% + 10.5px - "+(level*0.21).toFixed(2)+"px)"}}/>
    <span className="glass-limited text-muted-foreground">Your display settings or browser limit transparency.</span>
   </label></div></div>
   {(temporary||notice) && <p role="status" className={temporary?"text-xs text-muted-foreground":"sr-only"}>{temporary?"Storage unavailable. This change lasts until reload.":"Applied immediately on this device."}</p>}
 </div>
}

// One passive listener set for the dock, search, player and live preview.
export function useGlassReflections(){
 useEffect(()=>{
  const selector=".public-app[data-nav-glass=on] :is(.mobile-nav-pill,.mobile-nav-search,.mobile-search-home,.mobile-search-field,aside.public-mini-rail[data-edge],section.player-surface.player-dock.player-bar-mobile-bottom),.glass-sample";
  const reduced=matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)");
  let navigation=false,level=0;
  let surface,frame=0,x,y,pressed=false,fade,compression,rebound;
  function release(cancelled){
    if(!compression)return;
    const button=compression.effect?.target;
    const progress=compression.effect?.getComputedTiming().progress??0;
    compression.cancel();compression=null;
    if(cancelled || !button?.isConnected || reduced.matches)return;
    const depth=progress;
    rebound=button.animate?.([
      {scale:(1-.052*depth)+" "+(1-.085*depth)},
      {scale:(1+.014*depth)+" "+(1+.021*depth),offset:.42},
      {scale:(1-.002*depth)+" "+(1-.003*depth),offset:.74},
      {scale:"1"}
    ],{duration:270,easing:"cubic-bezier(.23,.65,.35,1)"});
  }
  function clear(event){
    if(event?.isPrimary===false)return;
    release(event?.type!=="pointerup");
    cancelAnimationFrame(frame);frame=0;pressed=false;
    if(!surface)return;
    const previous=surface;
    surface=null;
    lightX=lightY=lastPaint=undefined;
    level=0;
    const intensity=previous.style.getPropertyValue("--pm-glint");
    previous.style.removeProperty("--pm-glint");
    if(intensity && !reduced.matches && window.CSS?.registerProperty){
      fade=previous.animate?.([{"--pm-glint":intensity},{"--pm-glint":"0"}],{duration:navigation?490:390,easing:"cubic-bezier(.18,.64,.3,1)"});
    }
  }
  let lightX,lightY,lastPaint;
  
  function paint(){
    frame=0;
    if(!surface?.isConnected || !surface.matches(selector)){clear();return;}
    const rect=surface.getBoundingClientRect();
    const w=rect.width,h=rect.height;
    if(!w || !h)return;
    const tx=Math.max(0,Math.min(w,x-rect.left)),ty=Math.max(0,Math.min(h,y-rect.top));
    const now=performance.now();
    const dt=Math.min(64,Math.max(1,now-(lastPaint??now-16)));
    const blend=1-Math.exp(-dt/(navigation?(pressed?28:55):42));
    lastPaint=now;
    lightX=lightX==null?tx:lightX+(tx-lightX)*blend;
    lightY=lightY==null?ty:lightY+(ty-lightY)*blend;
    const vertical=h>w;
    const span=Math.min(112,Math.max(24,Math.max(w,h)*.30));
    const px=(key,v)=>{
      const name="--pm-"+key,value=v.toFixed(1)+"px";
      if(surface.style.getPropertyValue(name)!==value)surface.style.setProperty(name,value);
    };
    px("x",lightX);px("y",lightY);
    if(navigation){
      // The bright rim follows the pointer. A broader image drifts across the opposite edge.
      const length=vertical?h:w, depth=vertical?w:h;
      const along=vertical?lightY:lightX;
      const across=(vertical?lightX:lightY)/depth;
      const inset=Math.min(depth*.32,length*.18);
      const hit=inset+along*(1-2*inset/length);
      const echo=length*.5+(length*.5-hit)*.58;
      const radius=Math.min(span,depth*1.38);
      px("ray-w",vertical?5:radius);px("ray-h",vertical?radius:5);
      px("soft-w",vertical?12:radius*1.35);px("soft-h",vertical?radius*1.35:12);
      px("hit-x",vertical?0:hit);px("hit-y",vertical?hit:0);
      px("echo-x",vertical?w:echo);px("echo-y",vertical?echo:h);
      surface.style.setProperty("--pm-front",(1-.64*across).toFixed(3));
      surface.style.setProperty("--pm-back",(.24+.54*across).toFixed(3));
      const goal=pressed ? .48 : .31;
      level+=(goal-level)*(1-Math.exp(-dt/(pressed?22:70)));
      surface.style.setProperty("--pm-glint",level.toFixed(3));
      if(Math.abs(goal-level)>.003||Math.abs(tx-lightX)+Math.abs(ty-lightY)>.3)
        frame=requestAnimationFrame(paint);
      return;
    }
    px("ray-w",vertical?8:span);px("ray-h",vertical?span:8);
    // Follow the long edge with a softer, wider reflection opposite it.
    const ax=w*.11+lightX*.78,ay=h*.11+lightY*.78;
    px("hit-x",vertical?1:ax);px("hit-y",vertical?ay:1);
    px("echo-x",vertical?w+2:w-ax);px("echo-y",vertical?h-ay:h+2);
    surface.style.setProperty("--pm-glint",pressed?".18":".10");
    if(Math.abs(tx-lightX)+Math.abs(ty-lightY)>.45)frame=requestAnimationFrame(paint);
  }
  function point(e){
    if(!e.isPrimary || reduced.matches)return;
    if(e.type==="pointermove" && pressed && e.buttons===0){clear();return;}
    const next=e.target.closest?.(selector);
    if(surface!==next)clear();
    if(!next)return;
    surface=next;
    navigation=!next.matches("section.player-surface");
    if(fade?.effect?.target===next){
      if(navigation)level=parseFloat(getComputedStyle(next).getPropertyValue("--pm-glint"))||0;
      fade.cancel();fade=null;
    }
    x=e.clientX;y=e.clientY;
    if(e.type==="pointerdown" && e.button===0){
      pressed=true;
      const button=e.target.closest("button,a");
      if(button && next.contains(button) && !button.disabled){
        release(true);rebound?.cancel();
        compression=button.animate?.([{scale:"1"},{scale:".948 .915"}],{duration:125,fill:"forwards",easing:"cubic-bezier(.2,.75,.25,1)"});
      }
    }
    if(e.type==="pointerdown"){cancelAnimationFrame(frame);paint()}
    else if(!frame)frame=requestAnimationFrame(paint);
  }
  function stop(){clear();fade?.cancel();rebound?.cancel()}
  const events={pointerdown:point,pointermove:point,pointerup:clear,pointercancel:clear,blur:clear};
  for(const [type,fn] of Object.entries(events))window.addEventListener(type,fn,{passive:true,capture:true});
  document.documentElement.addEventListener("pointerleave",clear);
  reduced.addEventListener?.("change",stop);
  return ()=>{
    stop();
    for(const [type,fn] of Object.entries(events))window.removeEventListener(type,fn,true);
    document.documentElement.removeEventListener("pointerleave",clear);
    reduced.removeEventListener?.("change",stop);
  };
 },[]);
}
