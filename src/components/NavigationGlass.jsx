import {createHaloActivity} from "@/lib/haloActivity";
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
// CSS raises density to the fourth power; retain the existing 55% look,
// while making the lower endpoint genuinely solid and tracking real opacity.
export function glassDensity(strength){
 const value=Number(strength);
 const level=Number.isFinite(value)?Math.max(0,Math.min(100,value)):55;
 return Math.max(.1,Math.min(1,.90-level*.008+.10*Math.max(0,1-level/55)**2));
}
export function glassOpacity(density){
 const value=Number(density);
 return Math.max(0,Math.min(1,Number.isFinite(value)?value:.46))**4;
}
export function glassStyle(strength){
 const density=glassDensity(strength);
 return {"--pm-glass-alpha":density.toFixed(3),"--pm-preview-ink":glassOpacity(density)<.48?"var(--background)":"var(--foreground)"};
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
   <button type="button" role="switch" data-glass-toggle="" aria-label="Liquid Glass with Halo" aria-checked={enabled}
     onClick={()=>{update(!enabled,strength);setNotice(true)}}
     className="flex items-center gap-3 text-left w-full min-h-11">
     {!compact && <span className="w-9 h-9 shrink-0 rounded-xl grid place-items-center bg-foreground/[0.06]"><Droplets size={18}/></span>}
     <span className="flex-1"><span className="block text-sm font-semibold">Liquid Glass <span className="inline-flex items-center gap-1 rounded-full bg-foreground/10 px-2 py-0.5 text-xs font-medium align-middle"><span aria-hidden="true" className="pm-halo-mark"/>Halo</span></span><span className="block text-xs text-muted-foreground mt-0.5">Navigation and mini-player</span>
     {!compact && <span className="block text-xs text-muted-foreground mt-0.5">White, baby blue and silver light follows the navigation edge.</span>}</span>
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
  const selector=".public-app[data-nav-glass=on] :is(.mobile-nav-pill,.mobile-nav-search,.mobile-search-home,.mobile-search-field,.desktop-page-search,.mobile-dock-reveal-rim,aside.public-mini-rail[data-edge],section.player-surface.player-dock.player-bar-mobile-bottom),.glass-sample";
  const reduced=matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)");
  const rimSelector=".glass-sample,.mobile-nav-pill,.mobile-nav-search,.mobile-search-home,.mobile-search-field,.desktop-page-search,.mobile-dock-reveal-rim,aside.public-mini-rail[data-edge]";
  const halo=createHaloActivity({allowed:()=>!document.hidden&&!reduced.matches});
  const isGrip=el=>el.matches(".mobile-dock-reveal-rim");
  const gripIsCollapsed=el=>el.closest(".mobile-tab-bar")?.dataset.collapsed==="true";
  const isMobilePane=el=>el.matches(".mobile-nav-pill,.mobile-nav-search");
  const rimIsVisible=el=>{
    const mobile=el.closest(".mobile-tab-bar");
    if(isGrip(el)&&!gripIsCollapsed(el))return false;
    if(isMobilePane(el)&&gripIsCollapsed(el)&&!mobile?.hasAttribute("data-dock-revealing"))return false;
    if(el.getClientRects?.().length===0)return false;
    return getComputedStyle(el).visibility!=="hidden";
  };
  const wakeRim=(el,measure=true)=>{
    if(!el?.matches(rimSelector)||!el.matches(selector))return;
    if(!rimIsVisible(el))return;
    if(measure){const box=el.getBoundingClientRect();if(!box.width||!box.height)return;}
    halo.pulse(el,isGrip(el)?4800:undefined);
  };
  let corner=0,navigation=false,level=0,echoX,echoY,settling=false;
  // Map the final radius at either end onto a quarter circle. Both coordinates
  // meet the straight section tangentially, even on a square search button.
  function rimPoint(along,length,r){
    const over=along-Math.min(length-r,Math.max(r,along));
    const angle=over/r*Math.PI/2;
    return [along-over+r*Math.sin(angle),r*(1-Math.cos(angle))];
  }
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
    ],{duration:navigation?215:270,easing:"cubic-bezier(.23,.65,.35,1)"});
  }
  function clear(event){
    if(event?.isPrimary===false)return;
    release(event?.type!=="pointerup");
    cancelAnimationFrame(frame);frame=0;pressed=false;
    if(!surface)return;
    const previous=surface;
    surface=null;
    lightX=lightY=echoX=echoY=lastPaint=undefined;
    settling=false;
    level=0;
    const intensity=previous.style.getPropertyValue("--pm-glint");
    previous.style.removeProperty("--pm-glint");
    if(intensity && !reduced.matches && window.CSS?.registerProperty){
      fade=previous.animate?.([{"--pm-glint":intensity},{"--pm-glint":"0"}],{duration:navigation?370:390,easing:"cubic-bezier(.18,.64,.3,1)"});
    }
  }
  let lightX,lightY,lastPaint;
  
  function paint(){
    frame=0;
    if(!surface?.isConnected || !surface.matches(selector)){clear();return;}
    const rect=surface.getBoundingClientRect();
    const w=rect.width,h=rect.height;
    if(!w || !h){clear();return;}
    const tx=Math.max(0,Math.min(w,x-rect.left)),ty=Math.max(0,Math.min(h,y-rect.top));
    const now=performance.now();
    const dt=Math.min(64,Math.max(1,now-(lastPaint??now-16)));
    const blend=1-Math.exp(-dt/(navigation?(pressed?18:36):42));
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
    {
      const length=vertical?h:w, depth=vertical?w:h;
      const along=vertical?lightY:lightX, across=(vertical?lightX:lightY)/depth;
      const lag=1-Math.exp(-dt/58);
      echoX=echoX==null?lightX:echoX+(lightX-echoX)*lag;
      echoY=echoY==null?lightY:echoY+(lightY-echoY)*lag;
      const trail=vertical?echoY:echoX;
      const [hit,inset]=rimPoint(along,length,Math.min(corner||depth/2,depth/2));
      const [echo,returnInset]=rimPoint(length-trail,length,Math.min(corner||depth/2,depth/2));
      const radius=Math.min(span,depth*1.42);
      px("ray-w",vertical?8:radius);px("ray-h",vertical?radius:8);
      px("soft-w",vertical?15:radius*1.35);px("soft-h",vertical?radius*1.35:15);
      px("hit-x",vertical?inset:hit);px("hit-y",vertical?hit:inset);
      px("echo-x",vertical?w-returnInset:echo);px("echo-y",vertical?echo:h-returnInset);
      px("rim-span",radius);
      surface.style.setProperty("--pm-front",(1-.72*across).toFixed(3));
      surface.style.setProperty("--pm-back",(.18+.72*across).toFixed(3));
      const goal=settling?0:pressed ? .46 : .28;
      level+=(goal-level)*(1-Math.exp(-dt/(settling?100:pressed?16:48)));
      if(settling&&level<.006){surface.style.removeProperty("--pm-glint");clear();return;}
      surface.style.setProperty("--pm-glint",level.toFixed(3));
      if(Math.abs(goal-level)>.003||Math.abs(tx-lightX)+Math.abs(ty-lightY)>.3||Math.abs(along-trail)>.4)
        frame=requestAnimationFrame(paint);
      return;
    }
  }
  function point(e){
    if(!e.isPrimary || reduced.matches)return;
    if(e.type==="pointermove" && pressed && e.buttons===0){clear();return;}
    const grip=e.target.closest?.(".mobile-dock-reveal")?.querySelector(".mobile-dock-reveal-rim");
    if(grip){if(surface)clear();wakeRim(grip);return;}
    const next=e.target.closest?.(selector);
    if(surface!==next)clear();
    if(!next)return;
    wakeRim(next,false);
    settling=false;
    if(!surface)corner=parseFloat(getComputedStyle(next).borderTopLeftRadius)||0;
    surface=next;
    navigation=!next.matches("section.player-surface");
    if(fade?.effect?.target===next){
      level=parseFloat(getComputedStyle(next).getPropertyValue("--pm-glint"))||0;
      fade.cancel();fade=null;
    }
    x=e.clientX;y=e.clientY;
    if(e.type==="pointerdown" && e.button===0){
      pressed=true;
      const button=e.target.closest("button,a");
      if(button && next.contains(button) && !button.disabled && !button.matches(".player-dock-track")){
        release(true);rebound?.cancel();
        compression=button.animate?.([{scale:"1"},{scale:".948 .915"}],{duration:navigation?85:125,fill:"forwards",easing:"cubic-bezier(.2,.75,.25,1)"});
      }
    }
    if(e.type==="pointerdown"){cancelAnimationFrame(frame);paint()}
    else if(!frame)frame=requestAnimationFrame(paint);
  }
  function lift(event){
    if(event.isPrimary===false)return;
    if(!surface||!pressed||reduced.matches){clear(event);return;}
    release(false);
    pressed=false;
    // Keep the reflection moving through release instead of freezing it mid-drag.
    settling=event.pointerType!=="mouse";
    if(!frame)frame=requestAnimationFrame(paint);
  }
  function stop(){clear();fade?.cancel();rebound?.cancel()}
  // Read the underlying DOM only at rest. Never copy page content or read video pixels.
  // Mixed artwork keeps the theme ink with a local contrast halo.
  const contrastMedia=matchMedia("(prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)");
  const backdropSupported=!!(window.CSS?.supports?.("backdrop-filter","blur(1px)")||window.CSS?.supports?.("-webkit-backdrop-filter","blur(1px)"));
  const activeSurfaces=new Set();
  let rest=0,scanFrame=0,scrollSource=null;
  const controls=".mobile-nav-tab,.rail-action,.player-dock-button,.player-dock-meta,.player-dock-seek";
  // Evaluate ordinary opaque linear gradients in CSS pixels. Unknown artwork
  // uses the theme and a narrow contrasting shadow, without a capture loop.
  function gradientAt(image,node,x,y){
    const angle=image.match(/^linear-gradient\(([-\d.]+)deg,/);
    if(!angle||image.includes("rgba(")||image.includes("px")||image.includes("), linear-gradient"))return null;
    const stops=Array.from(image.matchAll(/rgb\((\d+), (\d+), (\d+)\)(?: ([\d.]+)%)?/g));
    if(stops.length<2||stops.slice(1,-1).some(s=>!s[4]))return null;
    const rect=node.getBoundingClientRect();
    const radians=Number(angle[1])*Math.PI/180,dx=Math.sin(radians),dy=-Math.cos(radians);
    const length=Math.abs(dx)*rect.width+Math.abs(dy)*rect.height;
    const at=50+100*((x-rect.left-rect.width/2)*dx+(y-rect.top-rect.height/2)*dy)/Math.max(1,length);
    for(let i=1;i<stops.length;i++){
      const a=stops[i-1],b=stops[i],lo=Number(a[4]??0),hi=Number(b[4]??100);
      if(at>hi&&i<stops.length-1)continue;
      const mix=Math.max(0,Math.min(1,(at-lo)/Math.max(.01,hi-lo)));
      return [1,2,3].map(k=>Number(a[k])*(1-mix)+Number(b[k])*mix);
    }
  }
  function toneAt(el,target){
    const box=target.getBoundingClientRect();
    if(!box.width||!box.height)return "";
    const x=box.left+box.width*.5,y=box.top+box.height*.5;
    for(const node of document.elementsFromPoint(x,y)){
      if(el.contains(node)||node.closest(".mobile-tab-bar, .player-dock, .public-mini-rail"))continue;
      if(node.matches("img,video,canvas,picture"))break;
      const css=getComputedStyle(node),image=css.backgroundImage;
      if(image.startsWith("repeating-linear-gradient")&&css.backgroundColor==="rgba(0, 0, 0, 0)")continue;
      let channels;
      if(image!=="none"){
        channels=gradientAt(image,node,x,y);
        if(!channels)break;
      }else{
        const rgb=css.backgroundColor.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
        if(!rgb||Number(rgb[4]??1)<.88)continue;
        channels=rgb.slice(1,4).map(Number);
      }
      const [r,g,b]=channels.map(n=>n<10.32?n/3294.6:((n/255+.055)/1.055)**2.4);
      const luma=.2126*r+.7152*g+.0722*b;
      return luma>(target.dataset.pmTone==="light" ? .17 : .21)?"light":"dark";
    }
    return "";
  }
  function resetTone(el){
    el.removeAttribute("data-pm-tone");
    el.querySelectorAll("[data-pm-tone]").forEach(node=>node.removeAttribute("data-pm-tone"));
    el.style.removeProperty("--pm-sun");
  }
  // Measure only on resize. Each straight and semicircle gets time proportional to its length.
  const rims=new Set();
  const rimSizes=new WeakMap();
  let visibleGrip=null;
  let visibleMobilePanes=new Set();
  const wakeRims=()=>{for(const el of rims)wakeRim(el);};
  const wakeFocused=event=>{wakeRim(event.target.closest?.(".mobile-dock-reveal")?.querySelector(".mobile-dock-reveal-rim")||event.target.closest?.(selector));};
  const sizing=typeof ResizeObserver==="undefined"?null:new ResizeObserver(entries=>{
    for(const entry of entries){
      const el=entry.target;
      const w=el.offsetWidth,h=el.offsetHeight;
      const radius=Math.min(w,h)/2;
      if(!radius){rimSizes.set(el,false);continue;}
      const newlyVisible=!rimSizes.get(el);rimSizes.set(el,true);
      const straight=Math.abs(w-h);
      el.style.setProperty("--pm-edge-radius",radius+"px");
      el.style.setProperty("--pm-edge-share",String(straight/(straight+Math.PI*radius)));
      if(newlyVisible)wakeRim(el,false);
    }
  });
  function refresh(){
    for(const el of rims)if(!el.isConnected||!el.matches(selector)||contrastMedia.matches){
      sizing?.unobserve(el);rims.delete(el);
    }
    halo.prune(el=>el.isConnected&&el.matches(selector)&&!reduced.matches&&rimIsVisible(el));
    scanFrame=0;
    for(const el of activeSurfaces)if(!el.isConnected||!el.matches(selector)||contrastMedia.matches){
      resetTone(el);activeSurfaces.delete(el);
    }
    if(contrastMedia.matches){visibleGrip=null;visibleMobilePanes.clear();return;}
    let nextGrip=null;
    const nextMobilePanes=new Set();
    const tones=[];
    const position=(scrollSource?.scrollTop||0)+(scrollSource?.scrollLeft||0);
    const light=(33+12*Math.sin(position/260)).toFixed(1)+"%";
    for(const el of document.querySelectorAll(selector)){
      if(!rims.has(el)&&el.matches(rimSelector)){
        rims.add(el);sizing?.observe(el,{box:"border-box"});wakeRim(el);
      }
      if(isGrip(el)){
        // The grip is mounted even when invisible. Start a real lap on every
        // collapsed-state entrance, not just its first DOM mount or hover.
        if(gripIsCollapsed(el)&&getComputedStyle(el).visibility!=="hidden"){
          nextGrip=el;
          if(visibleGrip!==el)wakeRim(el);
        }
        continue;
      }
      if(isMobilePane(el)){
        // Search and the pill are already mounted. Restart their light on
        // every reveal, including a finger scrub, not only on initial mount.
        if(!rimIsVisible(el))continue;
        nextMobilePanes.add(el);
        if(!visibleMobilePanes.has(el))wakeRim(el);
      }
      if(el.matches(".glass-sample"))continue;
      activeSurfaces.add(el);
      // Do not sample the animated middle of a drag; the dock emits its final position.
      if(el.matches("[data-dragging=true]"))continue;
      if(!reduced.matches&&scrollSource&&el.style.getPropertyValue("--pm-sun")!==light)el.style.setProperty("--pm-sun",light);
      // At high opacity the app palette, rather than the page behind it, defines contrast.
      const opaque=!backdropSupported||glassOpacity(parseFloat(getComputedStyle(el).getPropertyValue("--pm-glass-alpha")))>.74;
      for(const target of [el,...el.querySelectorAll(controls)])tones.push([target,opaque?"":toneAt(el,target)]);
    }
    visibleGrip=nextGrip;
    visibleMobilePanes=nextMobilePanes;
    for(const [target,tone] of tones){
      if(tone===(target.dataset.pmTone||""))continue;
      if(tone)target.dataset.pmTone=tone;else target.removeAttribute("data-pm-tone");
    }
  }
  const queueScan=()=>{if(!document.hidden&&!scanFrame)scanFrame=requestAnimationFrame(refresh)};
  const visibility=()=>{
    document.documentElement.toggleAttribute('data-public-motion-paused',document.hidden);
    if(document.hidden){visibleGrip=null;visibleMobilePanes.clear();stop();halo.clear();clearTimeout(rest);cancelAnimationFrame(scanFrame);scanFrame=0;}else queueScan();
  };
  const scroll=event=>{
    if(!activeSurfaces.size||document.hidden)return;
    if(event.target!==document && event.target.closest?.(".player-dock-meta"))return;
    // Scroll lets the compositor move actual backdrop content beneath the pane.
    // Do not animate a synthetic highlight or write custom properties per frame:
    // that invalidates the same filtered surface during momentum scrolling.
    scrollSource=event.target===document?document.scrollingElement:event.target;
    clearTimeout(rest);rest=setTimeout(()=>{queueScan();wakeRims();},130);
  };
  const surfaces=new MutationObserver(records=>{
    const changed=records.some(record=>{
      if(record.type==="attributes")return true;
      for(const node of record.addedNodes){
        if(node.nodeType!==1)continue;
        if(node.matches("main,section,article,[data-page]")||node.matches(selector)||node.querySelector(selector))return true;
      }
      return false;
    });
    if(changed||[...activeSurfaces].some(el=>!el.isConnected))queueScan();
  });
  surfaces.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["data-nav-glass","data-edge","data-theme","data-collapsed","data-dock-revealing","data-mobile-edge","data-dock-dragging"]});
  surfaces.observe(document.documentElement,{attributes:true,attributeFilter:["class","data-theme","data-public-palette","data-profile-palette-mode"]});
  visibility();document.addEventListener('visibilitychange',visibility);
  contrastMedia.addEventListener?.("change",queueScan);
  window.addEventListener("resize",queueScan);
  window.addEventListener("public:navigation-glass",queueScan);
  const dockSettled=()=>{queueScan();wakeRims();};
  window.addEventListener("public:rail-motion-settled",dockSettled);
  const wakeSearch=event=>{const field=event.target.closest?.(".mobile-search-field,.desktop-page-search");if(field)wakeRim(field);};
  window.addEventListener("input",wakeSearch,{passive:true});
  window.addEventListener("focusin",wakeFocused);
  window.addEventListener("scroll",scroll,{capture:true,passive:true});
  const events={pointerdown:point,pointermove:point,pointerup:lift,pointercancel:clear,blur:clear};
  for(const [type,fn] of Object.entries(events))window.addEventListener(type,fn,{passive:true,capture:true});
  document.documentElement.addEventListener("pointerleave",clear);
  const motionPreferenceChanged=()=>{stop();visibleGrip=null;visibleMobilePanes.clear();if(reduced.matches)halo.clear();else wakeRims();queueScan();};
  reduced.addEventListener?.("change",motionPreferenceChanged);
  return ()=>{
    stop();halo.clear();document.removeEventListener('visibilitychange',visibility);document.documentElement.removeAttribute('data-public-motion-paused');
    surfaces.disconnect();sizing?.disconnect();rims.clear();clearTimeout(rest);
    cancelAnimationFrame(scanFrame);
    window.removeEventListener("scroll",scroll,true);
    window.removeEventListener("resize",queueScan);
    window.removeEventListener("public:navigation-glass",queueScan);
    window.removeEventListener("public:rail-motion-settled",dockSettled);
    window.removeEventListener("input",wakeSearch);
    window.removeEventListener("focusin",wakeFocused);
    contrastMedia.removeEventListener?.("change",queueScan);
    for(const el of activeSurfaces){resetTone(el)}
    for(const [type,fn] of Object.entries(events))window.removeEventListener(type,fn,true);
    document.documentElement.removeEventListener("pointerleave",clear);
    reduced.removeEventListener?.("change",motionPreferenceChanged);
  };
 },[]);
}
