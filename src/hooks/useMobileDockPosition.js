import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {flushSync} from "react-dom";
import {RAIL_PICKUP_MS,railPickupSlop,railTarget,railGrab,railGrabPixels,railTranslate,railLandingMotion} from "@/lib/railDragGeometry";
import {mobileDockPlayerPlan,normalizeMobileDockEdge,effectiveMobileDockEdge} from "@/lib/mobileDockGeometry";

const reduced=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const bottomOnly=["bottom"];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Store only an edge, never a stale pixel position. A narrow viewport or
// keyboard can temporarily force the established bottom layout.
export function useMobileDockPosition({userId,navRef,expanded,count}){
 const key="public:phone-nav-edge:v1:"+(userId??"guest");
 const [preference,setPreference]=useState(()=>{try{return normalizeMobileDockEdge(localStorage.getItem(key))}catch{return "bottom"}});
 const [geometry,setGeometry]=useState(null);
 const getGeometry=useRef(null),playerBefore=useRef(null),playerMotion=useRef(null);
 const setPosition=useCallback(edge=>{
  const next=normalizeMobileDockEdge(edge);
  const surface=navRef.current?.closest(".public-app")?.querySelector(".player-surface.player-dock");
  if(next!==preference&&surface&&surface.dataset.dragging!=="true"&&!reduced()){
   const rect=surface.getBoundingClientRect();if(rect.width&&rect.height)playerBefore.current=rect;
  }
  setPreference(next);
  try{localStorage.setItem(key,next);return true}catch{return false}
 },[key,navRef,preference]);
 useLayoutEffect(()=>{
  const nav=navRef.current,app=nav?.closest(".public-app");
  if(!nav||!app)return;
  const probe=document.createElement("span");
  probe.style.cssText="position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);";
  probe.setAttribute("aria-hidden","true");app.appendChild(probe);
  let frame=0,player=null;
  const measure=()=>{
   frame=0;
   const small=window.matchMedia("(max-width:767px)").matches;
   if(!small){setGeometry(null);return null}
   const css=getComputedStyle(probe),safe={
    top:parseFloat(css.paddingTop)||0,right:parseFloat(css.paddingRight)||0,
    bottom:parseFloat(css.paddingBottom)||0,left:parseFloat(css.paddingLeft)||0
   };
   const width=window.innerWidth,height=window.innerHeight,vv=window.visualViewport;
   const keyboard=!!(vv&&height-vv.height-vv.offsetTop>100);
   const nextPlayer=app.querySelector(".player-surface.player-dock");
   if(player!==nextPlayer){
    if(player)ro?.unobserve(player);
    playerObserver?.disconnect();player=nextPlayer;
    if(player){ro?.observe(player);const controls=player.querySelector(".player-dock-mobile-controls");if(controls)playerObserver?.observe(controls,{childList:true});}
   }
   const value=mobileDockPlayerPlan({width,height,safe,keyboard,count,hasPlayer:!!player,connectedTV:!!player?.querySelector(".player-dock-mobile-controls .player-tv-connected")});
   app.style.setProperty("--mobile-side-player-top",value.sidePlayerTop+"px");
   app.style.setProperty("--mobile-side-player-height",value.sidePlayerHeight+"px");
   setGeometry(previous=>same(previous,value)?previous:value);
   return value;
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)};
  const ro=typeof ResizeObserver==="undefined"?null:new ResizeObserver(schedule);
  ro?.observe(document.documentElement);
  const playerObserver=typeof MutationObserver==="undefined"?null:new MutationObserver(schedule);
  const mo=typeof MutationObserver==="undefined"?null:new MutationObserver(schedule);
  mo?.observe(app,{childList:true}); // Player appearance/disappearance, not every scroll.
  getGeometry.current=measure;
  window.addEventListener("resize",schedule);
  window.visualViewport?.addEventListener("resize",schedule);
  window.visualViewport?.addEventListener("scroll",schedule);
  measure();
  return ()=>{getGeometry.current=null;cancelAnimationFrame(frame);ro?.disconnect();mo?.disconnect();playerObserver?.disconnect();app.style.removeProperty("--mobile-side-player-top");app.style.removeProperty("--mobile-side-player-height");probe.remove();window.removeEventListener("resize",schedule);window.visualViewport?.removeEventListener("resize",schedule);window.visualViewport?.removeEventListener("scroll",schedule)};
 },[navRef,count]);
 const edges=geometry?.edges??bottomOnly;
 const edge=effectiveMobileDockEdge(preference,edges,{searchExpanded:expanded});
 useLayoutEffect(()=>{
  const previous=playerBefore.current;playerBefore.current=null;
  const surface=navRef.current?.closest(".public-app")?.querySelector(".player-surface.player-dock");
  if(!previous||!surface?.animate||reduced()||surface.dataset.dragging==="true")return;
  playerMotion.current?.cancel();
  const end=surface.getBoundingClientRect(),m=railLandingMotion(previous,end);
  if(m.distance>1&&end.width&&end.height){
   playerMotion.current=surface.animate([{translate:m.x+"px "+m.y+"px"},{translate:"0px 0px"}],{duration:m.duration,easing:m.easing});
   const a=playerMotion.current;
   a.onfinish=()=>{if(playerMotion.current===a)playerMotion.current=null;};
  }
 },[edge,navRef]);
 useEffect(()=>()=>playerMotion.current?.cancel(),[]);
 return {edge,preference,edges,setPosition,geometry,getGeometry};
}

// Shared desktop pickup from the clear mobile grip. Fast inward pulls reveal;
// holding the grip picks up the full dock and its magnetic orientation.
export function useMobileDockRelocation({navRef,position,dock,blocked,route}){
 const cleanup=useRef(null),settling=useRef(null),suppress=useRef(false);
 const latest=useRef({position,dock,blocked});latest.current={position,dock,blocked};
 const report=()=>window.dispatchEvent(new Event("public:rail-motion-settled"));
 useEffect(()=>()=>{cleanup.current?.();settling.current?.cancel()},[route,blocked]);
 function start(e){
  const cur=latest.current,nav=navRef.current,handle=e.currentTarget;
  if(!e.isPrimary||e.button!==0||cur.blocked||!nav)return;
  cleanup.current?.();suppress.current=false;
  const id=e.pointerId,x=e.clientX,y=e.clientY,original=cur.position.edge;
  const measured=cur.position.getGeometry.current?.()??cur.position.geometry;
  const canRelocate=!!measured&&measured.edges.length>1;
  const geom=measured??{bounds:{left:0,top:0,right:innerWidth,bottom:innerHeight},edges:[original]};
  cur.dock.gripHandlers.onPointerDown(e);
  const landing=settling.current;
  if(landing?.playState==="running")landing.pause();
  let active=false,stopped=false,disqualified=false,next=original,frame=0,base,grab,grabPixels,px=x,py=y;
  const motionReduced= reduced();
  const bounds=geom.bounds;
  const viewport={left:bounds.left,top:bounds.top,right:bounds.right,bottom:bounds.bottom};
  const measure=()=>{nav.style.translate="";base=nav.getBoundingClientRect()};
  function render(commit=false){
   frame=0;
   const target=railTarget({x:px,y:py},viewport,geom.edges,next);
   if(target.edge!==next){next=target.edge;nav.dataset.dockTarget=next}
   if(nav.dataset.mobileEdge!==next&&(commit||target.distance<target.turnDistance)){
    nav.dataset.mobileEdge=next;measure();grabPixels=railGrabPixels(next,base,grab);
   }
   const offset=railTranslate({x:px,y:py},base,grabPixels,viewport);
   nav.style.translate=offset.x+"px "+offset.y+"px";
  }
  try{handle.setPointerCapture(id)}catch{}
  const timer=setTimeout(begin,RAIL_PICKUP_MS);
  function begin(){
   clearTimeout(timer);
   if(stopped||disqualified||!canRelocate||!nav.isConnected||innerWidth>=768)return;
   const held=nav.getBoundingClientRect();
   landing?.cancel();
   nav.dataset.dockDragging="true";
   nav.dataset.dockTarget=original;
   // Keep the captured grip mounted but reveal the entire bar as it lifts.
   latest.current.dock.gripHandlers.onPointerCancel();
   measure();
   if(!base.width||!base.height){delete nav.dataset.dockDragging;delete nav.dataset.dockTarget;return}
   grab=railGrab(original,held,{x,y});grabPixels=railGrabPixels(original,base,grab);
   active=true;suppress.current=true;
   window.base44NativeBridge?.haptics?.impact("light");
   render();
  }
  function move(p){
   if(stopped||p.pointerId!==id)return;
   px=p.clientX;py=p.clientY;
   if(!active){
    if(Math.hypot(px-x,py-y)>=railPickupSlop(p.pointerType)){clearTimeout(timer);disqualified=true;}
    latest.current.dock.gripHandlers.onPointerMove(p);return;
   }
   if(p.cancelable)p.preventDefault();
   if(!frame)frame=requestAnimationFrame(()=>render());
  }
  function stop(p){
   if(stopped||(p&&p.pointerId!==id))return;
   stopped=true;clearTimeout(timer);cleanup.current=null;
   cancelAnimationFrame(frame);
   window.removeEventListener("pointermove",move,true);window.removeEventListener("pointerup",stop,true);window.removeEventListener("pointercancel",stop,true);
   window.removeEventListener("blur",cancel);window.removeEventListener("resize",cancel);
   document.removeEventListener("visibilitychange",visibility);handle.removeEventListener("lostpointercapture",stop);
   try{if(handle.hasPointerCapture?.(id))handle.releasePointerCapture(id)}catch{}
   if(!active){
    if(p?.type==="pointerup")latest.current.dock.gripHandlers.onPointerUp(p);
    else latest.current.dock.gripHandlers.onPointerCancel();
    if(landing?.playState==="paused")landing.play();else report();
    return;
   }
   const commit=p?.type==="pointerup"&&nav.isConnected&&innerWidth<768;
   if(commit){px=p.clientX;py=p.clientY;render(true)}
   const rect=nav.getBoundingClientRect();
   nav.dataset.mobileEdge=commit?next:original;
   nav.style.translate="";
   if(commit){
    // Commit the account's actual dock position before removing the drag layer.
    flushSync(()=>{latest.current.position.setPosition(next);latest.current.dock.reveal()});
    window.base44NativeBridge?.haptics?.impact("light");
   }
   delete nav.dataset.dockDragging;delete nav.dataset.dockTarget;
   if(!commit)nav.dataset.mobileEdge=original;
   const end=nav.getBoundingClientRect();
   if(!motionReduced&&nav.animate&&rect.width&&end.width){
    const m=railLandingMotion(rect,end);
    if(m.distance>.5){
     const a=nav.animate([{translate:m.x+"px "+m.y+"px"},{translate:"0px 0px"}],{duration:m.duration,easing:m.easing});
     settling.current=a;const done=()=>{if(settling.current===a){settling.current=null;report()}};
     a.onfinish=done;a.oncancel=done;return;
    }
   }
   report();
  }
  const cancel=()=>stop(),visibility=()=>{if(document.hidden)cancel()};
  cleanup.current=cancel;
  handle.addEventListener("lostpointercapture",stop);
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("pointermove",move,true);window.addEventListener("pointerup",stop,true);window.addEventListener("pointercancel",stop,true);
  window.addEventListener("blur",cancel);window.addEventListener("resize",cancel);
 }
 function click(e){
  if(suppress.current&&e.detail!==0){e.preventDefault();e.stopPropagation();suppress.current=false;return}
  latest.current.dock.gripHandlers.onClick(e);
 }
 return {
  gripHandlers:{onPointerDown:start,onClick:click,onContextMenu:e=>e.preventDefault(),onDragStart:e=>e.preventDefault()}
 };
}
