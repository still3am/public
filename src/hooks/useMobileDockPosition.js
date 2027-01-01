import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {mobileDockBounds,mobileDockEligibleEdges,mobileDockLanding,normalizeMobileDockEdge,effectiveMobileDockEdge,selectMobileDockEdge,mobileDockRailSize,MOBILE_DOCK_HOLD_MS,mobileDockGripIntent} from "@/lib/mobileDockGeometry";

const reduced=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isSide=edge=>edge==="left"||edge==="right";
const bottomOnly=["bottom"];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Store only an edge, never a stale pixel position. A narrow viewport or
// keyboard can temporarily force the established bottom layout.
export function useMobileDockPosition({userId,navRef,expanded,count}){
 const key="public:phone-nav-edge:v1:"+(userId??"guest");
 const [preference,setPreference]=useState(()=>{try{return normalizeMobileDockEdge(localStorage.getItem(key))}catch{return "bottom"}});
 const [geometry,setGeometry]=useState(null);
 const getGeometry=useRef(null);
 const setPosition=useCallback(edge=>{
  const next=normalizeMobileDockEdge(edge);
  setPreference(next);
  try{localStorage.setItem(key,next);return true}catch{return false}
 },[key]);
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
   if(player!==nextPlayer){if(player)ro?.unobserve(player);player=nextPlayer;if(player)ro?.observe(player)}
   const pr=player?.getBoundingClientRect();
   const base=mobileDockBounds({width,height,safe,keyboard,margin:12});
   const playerHeight=pr&&pr.width>0&&pr.height>0&&getComputedStyle(player).visibility!=="hidden"
    ?Math.max(0,base.bottom-pr.top+12):0;
   const bounds=mobileDockBounds({width,height,safe,keyboard,playerHeight,margin:12});
   const horizontal={width:Math.min(520,bounds.width),height:64};
   const vertical=mobileDockRailSize(count);
   const edges=mobileDockEligibleEdges(bounds,horizontal,vertical);
   const value={bounds,edges,sideTop:mobileDockLanding("left",bounds,vertical).top,vertical};
   setGeometry(previous=>same(previous,value)?previous:value);
   return value;
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)};
  const ro=typeof ResizeObserver==="undefined"?null:new ResizeObserver(schedule);
  ro?.observe(document.documentElement);
  const mo=typeof MutationObserver==="undefined"?null:new MutationObserver(schedule);
  mo?.observe(app,{childList:true}); // Player appearance/disappearance, not every scroll.
  getGeometry.current=measure;
  window.addEventListener("resize",schedule);
  window.visualViewport?.addEventListener("resize",schedule);
  window.visualViewport?.addEventListener("scroll",schedule);
  measure();
  return ()=>{getGeometry.current=null;cancelAnimationFrame(frame);ro?.disconnect();mo?.disconnect();probe.remove();window.removeEventListener("resize",schedule);window.visualViewport?.removeEventListener("resize",schedule);window.visualViewport?.removeEventListener("scroll",schedule)};
 },[navRef,count]);
 const edges=geometry?.edges??bottomOnly;
 const edge=effectiveMobileDockEdge(preference,edges,{searchExpanded:expanded});
 return {edge,preference,edges,setPosition,geometry,getGeometry};
}

// A distinct stationary hold starts a drag; quick swipes/taps keep the normal
// reveal gesture. No tab, menu or profile control is used as a drag surface.
export function useMobileDockRelocation({navRef,position,dock,blocked,route}){
 const drag=useRef(null),timer=useRef(null),settle=useRef(null),animation=useRef(null);
 const latest=useRef({position,dock,blocked});latest.current={position,dock,blocked};
 const clearTimer=()=>{if(timer.current!==null){clearTimeout(timer.current);timer.current=null}};
 function clearDrag(){
  clearTimer();drag.current=null;
  const nav=navRef.current;
  if(!nav)return;
  nav.removeAttribute("data-dock-dragging");
  nav.removeAttribute("data-dock-target");
  nav.removeAttribute("data-dock-revealing");
  nav.style.removeProperty("--public-dock-reveal-progress");
  nav.style.removeProperty("--mobile-dock-drag-x");
  nav.style.removeProperty("--mobile-dock-drag-y");
 }
 function finishMotion(){
  const previous=settle.current;settle.current=null;
  const nav=navRef.current;
  if(!previous||!nav||reduced()||!nav.animate)return;
  animation.current?.cancel();
  const rect=nav.getBoundingClientRect();
  const x=previous.left+previous.width/2-rect.left-rect.width/2;
  const y=previous.top+previous.height/2-rect.top-rect.height/2;
  if(Math.abs(x)+Math.abs(y)<2)return;
  animation.current=nav.animate([{transform:"translate3d("+x+"px,"+y+"px,0)"},{transform:"none"}],
   {duration:360,easing:"cubic-bezier(.16,1,.28,1)"});
  const a=animation.current;
  a.onfinish=()=>{if(animation.current===a){animation.current=null;window.dispatchEvent(new Event("public:rail-motion-settled"))}};
 }
 useLayoutEffect(finishMotion,[position.edge,dock.collapsed]);
 useEffect(()=>{
  const cancel=()=>{if(drag.current){latest.current.dock.gripHandlers.onPointerCancel();clearDrag()}};
  window.addEventListener("blur",cancel);window.addEventListener("resize",cancel);
  document.addEventListener("visibilitychange",cancel);
  return ()=>{cancel();clearTimer();animation.current?.cancel();animation.current=null;settle.current=null;window.removeEventListener("blur",cancel);window.removeEventListener("resize",cancel);document.removeEventListener("visibilitychange",cancel)};
 },[route,blocked]);
 function begin(event){
  if(!event.isPrimary||event.button!==0||latest.current.blocked)return;
  animation.current?.cancel();animation.current=null;
  const id=event.pointerId,x=event.clientX,y=event.clientY;
  drag.current={id,x,y,started:performance.now(),held:false,disqualified:false};
  dock.gripHandlers.onPointerDown(event);
  clearTimer();
  timer.current=setTimeout(()=>{
   timer.current=null;
   const d=drag.current,nav=navRef.current,cur=latest.current;
   if(!d||d.id!==id||d.disqualified||cur.blocked||!nav||!cur.dock.collapsed)return;
   const geom=cur.position.getGeometry.current?.()??cur.position.geometry;
   if(!geom||geom.edges.length<2)return;
   d.held=true;d.geom=geom;d.candidate=cur.position.edge;d.rect=nav.querySelector(".mobile-dock-reveal")?.getBoundingClientRect()??nav.getBoundingClientRect();
   cur.dock.gripHandlers.onPointerCancel();
   nav.setAttribute("data-dock-dragging","true");nav.setAttribute("data-dock-target",d.candidate);
   // Move the small clear grip itself. The complete dock expands at landing.
  },MOBILE_DOCK_HOLD_MS);
 }
 function move(event){
  const d=drag.current;
  if(!d||d.id!==event.pointerId)return;
  const dx=event.clientX-d.x,dy=event.clientY-d.y;
  if(!d.held){
   if(mobileDockGripIntent({elapsed:performance.now()-d.started,dx,dy})==="reveal"){
    clearTimer();d.disqualified=true;
   }
   dock.gripHandlers.onPointerMove(event);return;
  }
  const nav=navRef.current;
  if(!nav)return;
  const b=d.geom.bounds,r=d.rect;
  const x=Math.max(b.left-r.left,Math.min(b.right-r.right,dx));
  const y=Math.max(b.top-r.top,Math.min(b.bottom-r.bottom,dy));
  nav.style.setProperty("--mobile-dock-drag-x",x+"px");
  nav.style.setProperty("--mobile-dock-drag-y",y+"px");
  d.candidate=selectMobileDockEdge({x:event.clientX,y:event.clientY},b,d.geom.edges,d.candidate);
  if(nav.dataset.dockTarget!==d.candidate)nav.dataset.dockTarget=d.candidate;
 }
 function end(event){
  const d=drag.current;
  clearTimer();
  if(!d||d.id!==event.pointerId)return;
  if(!d.held){drag.current=null;dock.gripHandlers.onPointerUp(event);return}
  // Capture the dragged center before the edge changes size/orientation.
  settle.current=navRef.current?.querySelector(".mobile-dock-reveal")?.getBoundingClientRect()??null;
  const requested=d.candidate;
  clearDrag();
  position.setPosition(requested);
  dock.reveal();
 }
 function cancel(){
  if(!drag.current)return;
  dock.gripHandlers.onPointerCancel();clearDrag();
 }
 return {onPointerDown:begin,onPointerMove:move,onPointerUp:end,onPointerCancel:cancel,onLostPointerCapture:cancel,onClick:dock.gripHandlers.onClick,
  onContextMenu:event=>event.preventDefault()};
}
