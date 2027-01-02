import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { initialDockCollapse, mobileDockCollapseStep, isInwardDockSwipe, resetDockCollapseTravel, dockRevealProgress, dockScrollIntentMatches, dockScrollDirection, dockHideProgress, isOutwardDockSwipe } from "@/lib/mobileDockCollapse";

const scrollOwner = target => target === document || target === document.documentElement || target === document.body
  ? document.scrollingElement : target?.matches?.(".app-content, .desktop-workspace") ? target : null;
const excluded = target => target?.closest?.(".mobile-tab-bar, .player-surface, .public-pet-runway, [role=dialog], [role=menu], input, textarea, select, [contenteditable], [role=slider]");
const clock = () => performance.now();

export function useMobileDockCollapse({ enabled, blocked, forceOpen=false, route, navRef, edge = "bottom", scopeRef=null, scrollSelector=".app-content,.desktop-workspace", paneSelector=".mobile-nav-pill,.mobile-nav-search", focusSelector=".mobile-nav-tab", mediaQuery="(max-width: 767px)", extraExcluded="", hideSwipeThreshold=32 }) {
 const machine = useRef(initialDockCollapse()), [collapsed, setCollapsed] = useState(false);
 const gesture = useRef(null), gripStart = useRef(null), gripSuppress = useRef(false), suppressRevealUntil=useRef(0);
 const hideStart=useRef(null),hideSuppressUntil=useRef(0),previousEnabled=useRef(enabled);
 const clearGripPreview=useCallback(()=>{
  const nav=navRef.current;
  nav?.removeAttribute("data-dock-revealing");
  nav?.style.removeProperty("--public-dock-reveal-progress");
 },[navRef]);
 const clearHidePreview=useCallback(()=>{
  const nav=navRef.current;
  nav?.removeAttribute("data-dock-hiding");nav?.style.removeProperty("--public-dock-hide-progress");
 },[navRef]);
 const hide=useCallback(()=>{
  suppressRevealUntil.current=clock()+420;
  machine.current={...initialDockCollapse(),collapsed:true};setCollapsed(true);
 },[]);
 const reveal = useCallback(() => {
  suppressRevealUntil.current=0;
  machine.current = initialDockCollapse();
  gripStart.current=null;
  setCollapsed(false);
 }, []);
 const keepCollapsedForRelocation=hide;
 // Remove transient pointer styling after React has committed the open state.
 useLayoutEffect(()=>{if(!collapsed)clearGripPreview();else clearHidePreview()},[collapsed,clearGripPreview,clearHidePreview]);
 useEffect(()=>()=>{clearGripPreview();clearHidePreview()},[clearGripPreview,clearHidePreview]);
 // A route, dock edge, modal or orientation change is context, not a reveal
 // gesture. Search temporarily forces its own controls visible.
 useEffect(() => {
  clearGripPreview();clearHidePreview();hideStart.current=null;
  machine.current=resetDockCollapseTravel(machine.current);
  if(previousEnabled.current&&!enabled)reveal();
  previousEnabled.current=enabled;
 }, [enabled, blocked, route, edge, reveal, clearGripPreview,clearHidePreview]);
 useEffect(() => {
  if (!enabled || blocked || !window.matchMedia(mediaQuery).matches) return;
  const inScope=target=>!scopeRef||!!scopeRef.current?.contains(target);
  const ignore=target=>excluded(target)||(extraExcluded&&target?.closest?.(extraExcluded));
  let owner = scopeRef?.current?.querySelector(scrollSelector)||document.scrollingElement, last = owner?.scrollTop ?? 0, intentUntil = 0, intentDirection=0;
  const pickOwner=target=>{
   const node=target?.closest?.(scrollSelector);
   const next=node&&node.scrollHeight>node.clientHeight+2&&/^(auto|scroll)$/.test(getComputedStyle(node).overflowY)?node:document.scrollingElement;
   if(next&&owner!==next){owner=next;last=next.scrollTop;}
  };
  const setIntent=(direction,ms)=>{
   if(!direction)return;
   const now=clock();if(now>=intentUntil||direction!==intentDirection)machine.current=resetDockCollapseTravel(machine.current);
   intentDirection=direction;intentUntil=now+ms;
  };
  const disallowed = () => document.hidden || !window.matchMedia(mediaQuery).matches ||
    document.documentElement.matches(".modal-open,[data-public-editing-keyboard]") ||
    !!document.querySelector('[role="dialog"][data-state="open"]') ||
    !!document.activeElement?.closest?.("input,textarea,select,[contenteditable]") ||
    !!(navRef.current?.contains(document.activeElement) && document.activeElement?.matches?.(":focus-visible") && !document.activeElement?.matches?.("[data-mobile-dock-reveal]"));
  const touchStart = e => {
   machine.current=resetDockCollapseTravel(machine.current);
   if (e.touches.length !== 1 || !inScope(e.target) || ignore(e.target)) { gesture.current = null; intentUntil=0;intentDirection=0; return; }
   pickOwner(e.target);
   const t = e.touches[0];
   gesture.current = { x:t.clientX, y:t.clientY, lastX:t.clientX,lastY:t.clientY,vertical:false };
  };
  const touchMove = e => {
   const g=gesture.current;
   if (!g || e.touches.length !== 1 || disallowed()) { intentUntil=0;intentDirection=0; return; }
   const t=e.touches[0], dx=t.clientX-g.x, dy=t.clientY-g.y;
   const stepX=t.clientX-g.lastX,stepY=t.clientY-g.lastY;g.lastX=t.clientX;g.lastY=t.clientY;
   if (Math.abs(dx)>12 && Math.abs(dx)>Math.abs(dy)*1.3) { gesture.current=null; intentUntil=0;intentDirection=0; return; }
   if (Math.abs(dy)>12 && Math.abs(dy)>Math.abs(dx)*1.3) g.vertical=true;
   if(g.vertical){
    const direction=-dockScrollDirection(stepX,stepY);
    if(direction)setIntent(direction,260);
   }
  };
  const stopIntent = () => { gesture.current=null; intentUntil=0;intentDirection=0; machine.current=resetDockCollapseTravel(machine.current); };
  // A snap feed may complete its intentional vertical movement shortly after touchend.
  const touchEnd=()=>{if(scopeRef&&gesture.current?.vertical){gesture.current=null;intentUntil=clock()+260;}else stopIntent();};
  const wheel = e => {
   if(inScope(e.target)&&!ignore(e.target)&&!e.ctrlKey&&!disallowed()){
    const direction=dockScrollDirection(e.deltaX,e.deltaY);
    if(direction){pickOwner(e.target);setIntent(direction,180);}
   }
  };
  const scroll = e => {
   const next=scopeRef?(inScope(e.target)&&e.target?.matches?.(scrollSelector)?e.target:null):scrollOwner(e.target);
   if (!next) return;
   if (owner!==next) { owner=next; last=next.scrollTop; return; }
   const top=next.scrollTop, delta=top-last;last=top;
   const before=machine.current, after=mobileDockCollapseStep(before, {delta,scrollTop:top,blocked:disallowed(),intentional:dockScrollIntentMatches(delta,intentDirection,intentUntil,clock(),suppressRevealUntil.current)});
   machine.current=after;
   if (before.collapsed!==after.collapsed) setCollapsed(after.collapsed);
  };
  const suspend=()=>{stopIntent();clearGripPreview();};
  const focus=event=>{
   // Tapping content, playback or an input should never reveal navigation.
   if(event.target.closest?.("[data-mobile-dock-reveal]"))return;
   suspend();
   if(navRef.current?.contains(event.target)&&event.target.matches?.(":focus-visible"))reveal();
  };
  window.addEventListener("touchstart",touchStart,{passive:true,capture:true});
  window.addEventListener("touchmove",touchMove,{passive:true,capture:true});
  window.addEventListener("touchend",touchEnd,{passive:true,capture:true});
  window.addEventListener("touchcancel",stopIntent,{passive:true,capture:true});
  window.addEventListener("wheel",wheel,{passive:true,capture:true});
  window.addEventListener("scroll",scroll,{passive:true,capture:true});
  window.addEventListener("resize",suspend);
  window.addEventListener("blur",suspend);
  window.addEventListener("focusin",focus);
  document.addEventListener("visibilitychange",suspend);
  return ()=>{
   window.removeEventListener("touchstart",touchStart,true);
   window.removeEventListener("touchmove",touchMove,true);
   window.removeEventListener("touchend",touchEnd,true);
   window.removeEventListener("touchcancel",stopIntent,true);
   window.removeEventListener("wheel",wheel,true);
   window.removeEventListener("scroll",scroll,true);
   window.removeEventListener("resize",suspend);
   window.removeEventListener("blur",suspend);
   window.removeEventListener("focusin",focus);
   document.removeEventListener("visibilitychange",suspend);
   stopIntent();
  };
 }, [enabled,blocked,route,edge,reveal,navRef,clearGripPreview,scopeRef,scrollSelector,mediaQuery,extraExcluded]);
 const shown=!forceOpen&&collapsed;
 // Explicit outward swipe works independently of scroll auto-hide.
 // Native pointer capture is left to the original target; global listeners
 // follow the swipe outside its hit box without stealing short taps.
 useEffect(()=>{
  const cancel=()=>{if(hideStart.current?.moved)hideSuppressUntil.current=clock()+400;hideStart.current=null;clearHidePreview()};
  const move=e=>{
   const g=hideStart.current;if(!g||e.pointerId!==g.id)return;
   const dx=e.clientX-g.x,dy=e.clientY-g.y;
   g.moved ||=Math.hypot(dx,dy)>=9;
   const progress=dockHideProgress(g.edge,dx,dy);
   if(progress<=0){if(g.moved)clearHidePreview();return;}
   g.outward=true;if(e.cancelable)e.preventDefault();
   if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
   const nav=navRef.current;if(!nav)return;
   if(!nav.hasAttribute("data-dock-hiding"))nav.setAttribute("data-dock-hiding","");
   nav.style.setProperty("--public-dock-hide-progress",progress.toFixed(3));
  };
  const end=e=>{
   const g=hideStart.current;if(!g||e.pointerId!==g.id)return;
   hideStart.current=null;
   const dx=e.clientX-g.x,dy=e.clientY-g.y;
   if(g.moved||Math.hypot(dx,dy)>=9)hideSuppressUntil.current=clock()+400;
   if(isOutwardDockSwipe(g.edge,dx,dy,hideSwipeThreshold)){if(e.cancelable)e.preventDefault();hide();}
   else clearHidePreview();
  };
  window.addEventListener("pointermove",move,{capture:true,passive:false});window.addEventListener("pointerup",end,true);window.addEventListener("pointercancel",cancel,true);window.addEventListener("blur",cancel);window.addEventListener("resize",cancel);
  return ()=>{cancel();window.removeEventListener("pointermove",move,true);window.removeEventListener("pointerup",end,true);window.removeEventListener("pointercancel",cancel,true);window.removeEventListener("blur",cancel);window.removeEventListener("resize",cancel)};
 },[edge,blocked,forceOpen,route,hide,navRef,clearHidePreview,hideSwipeThreshold]);
 const navHandlers={
  onPointerDownCapture(e){
   if(!e.isPrimary||e.button!==0||shown||blocked||forceOpen||!e.target.closest?.(paneSelector)||!!document.querySelector('[role="dialog"][data-state="open"]'))return;
   hideSuppressUntil.current=0;hideStart.current={id:e.pointerId,x:e.clientX,y:e.clientY,edge,moved:false,outward:false};
  },
  onClickCapture(e){if(e.detail!==0&&clock()<hideSuppressUntil.current){e.preventDefault();e.stopPropagation();hideSuppressUntil.current=0;}}
 };
 const gripHandlers={
  onPointerDown(event){
   if(!event.isPrimary||event.button!==0)return;
   gripSuppress.current=false;
   gripStart.current={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
   try{event.currentTarget.setPointerCapture(event.pointerId)}catch{}
  },
  onPointerMove(event){
   const g=gripStart.current;
   if(g?.id!==event.pointerId)return;
   const dx=event.clientX-g.x,dy=event.clientY-g.y;
   g.moved ||= Math.hypot(dx,dy)>=8;
   if(!g.moved || window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
   const nav=navRef.current;
   if(!nav)return;
   const progress=dockRevealProgress(edge,dx,dy);
   if(!nav.hasAttribute("data-dock-revealing"))nav.setAttribute("data-dock-revealing","");
   nav.style.setProperty("--public-dock-reveal-progress",progress.toFixed(3));
  },
  onPointerUp(event){
   const g=gripStart.current;gripStart.current=null;
   if(g?.id!==event.pointerId)return;
   const dx=event.clientX-g.x,dy=event.clientY-g.y;
   if(isInwardDockSwipe(edge,dx,dy)){
    gripSuppress.current=true;reveal();
   }else{
    // A cancelled scrub is not a tap; let it settle back without opening.
    gripSuppress.current=g.moved||Math.hypot(dx,dy)>=8;
    clearGripPreview();
   }
  },
  onPointerCancel(){gripStart.current=null;gripSuppress.current=true;clearGripPreview();},
  onLostPointerCapture(){if(gripStart.current){gripStart.current=null;gripSuppress.current=true;clearGripPreview();}},
  onClick(event){
   if(gripSuppress.current&&event.detail!==0){gripSuppress.current=false;return;}
   clearGripPreview();reveal();
   if(event.detail===0)requestAnimationFrame(()=>navRef.current?.querySelector(focusSelector)?.focus({preventScroll:true}));
  }
 };
 return {collapsed:shown,reveal,keepCollapsedForRelocation,gripHandlers,navHandlers};
}
