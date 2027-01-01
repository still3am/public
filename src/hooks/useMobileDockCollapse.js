import { useCallback, useEffect, useRef, useState } from "react";
import { initialDockCollapse, mobileDockCollapseStep, isInwardDockSwipe } from "@/lib/mobileDockCollapse";

const scrollOwner = target => target === document || target === document.documentElement || target === document.body
  ? document.scrollingElement : target?.matches?.(".app-content, .desktop-workspace") ? target : null;
const excluded = target => target?.closest?.(".mobile-tab-bar, .player-surface, [role=dialog], [role=menu], input, textarea, select, [contenteditable], [role=slider]");
const clock = () => performance.now();

export function useMobileDockCollapse({ enabled, blocked, route, navRef, edge = "bottom" }) {
 const machine = useRef(initialDockCollapse()), [collapsed, setCollapsed] = useState(false);
 const gesture = useRef(null), gripStart = useRef(null), gripSuppress = useRef(false);
 const reveal = useCallback(() => {
  machine.current = initialDockCollapse();
  setCollapsed(false);
 }, []);
 useEffect(() => {
  reveal();
 }, [enabled, blocked, route, edge, reveal]);
 useEffect(() => {
  if (!enabled || blocked || !window.matchMedia("(max-width: 767px)").matches) return;
  let owner = document.scrollingElement, last = owner?.scrollTop ?? 0, intentUntil = 0;
  const disallowed = () => document.hidden || !window.matchMedia("(max-width: 767px)").matches ||
    document.documentElement.matches(".modal-open,[data-public-editing-keyboard]") ||
    !!document.querySelector('[role="dialog"][data-state="open"]') ||
    !!document.activeElement?.closest?.("input,textarea,select,[contenteditable]") ||
    !!(navRef.current?.contains(document.activeElement) && document.activeElement?.matches?.(":focus-visible") && !document.activeElement?.matches?.("[data-mobile-dock-reveal]"));
  const touchStart = e => {
   if (e.touches.length !== 1 || excluded(e.target)) { gesture.current = null; intentUntil=0; return; }
   const t = e.touches[0];
   gesture.current = { x:t.clientX, y:t.clientY, vertical:false };
  };
  const touchMove = e => {
   const g=gesture.current;
   if (!g || e.touches.length !== 1 || disallowed()) { intentUntil=0; return; }
   const t=e.touches[0], dx=t.clientX-g.x, dy=t.clientY-g.y;
   if (Math.abs(dx)>12 && Math.abs(dx)>Math.abs(dy)*1.3) { gesture.current=null; intentUntil=0; return; }
   if (Math.abs(dy)>12 && Math.abs(dy)>Math.abs(dx)*1.3) g.vertical=true;
   if (g.vertical) intentUntil=clock()+260;
  };
  const stopIntent = () => { gesture.current=null; intentUntil=0; };
  const wheel = e => {
   if(!excluded(e.target) && !e.ctrlKey && Math.abs(e.deltaY)>Math.abs(e.deltaX)*1.3 && !disallowed()) intentUntil=clock()+180;
  };
  const scroll = e => {
   const next=scrollOwner(e.target);
   if (!next) return;
   if (owner!==next) { owner=next; last=next.scrollTop; return; }
   const top=next.scrollTop, delta=top-last;last=top;
   const before=machine.current, after=mobileDockCollapseStep(before, {delta,scrollTop:top,blocked:disallowed(),intentional:clock()<intentUntil});
   machine.current=after;
   if (before.collapsed!==after.collapsed) setCollapsed(after.collapsed);
  };
  const stopAndReveal=()=>{stopIntent();reveal();};
  const focus=event=>{if(!event.target.closest?.("[data-mobile-dock-reveal]"))stopAndReveal();};
  window.addEventListener("touchstart",touchStart,{passive:true,capture:true});
  window.addEventListener("touchmove",touchMove,{passive:true,capture:true});
  window.addEventListener("touchend",stopIntent,{passive:true,capture:true});
  window.addEventListener("touchcancel",stopIntent,{passive:true,capture:true});
  window.addEventListener("wheel",wheel,{passive:true,capture:true});
  window.addEventListener("scroll",scroll,{passive:true,capture:true});
  window.addEventListener("resize",stopAndReveal);
  window.addEventListener("blur",stopAndReveal);
  window.addEventListener("focusin",focus);
  document.addEventListener("visibilitychange",stopAndReveal);
  return ()=>{
   window.removeEventListener("touchstart",touchStart,true);
   window.removeEventListener("touchmove",touchMove,true);
   window.removeEventListener("touchend",stopIntent,true);
   window.removeEventListener("touchcancel",stopIntent,true);
   window.removeEventListener("wheel",wheel,true);
   window.removeEventListener("scroll",scroll,true);
   window.removeEventListener("resize",stopAndReveal);
   window.removeEventListener("blur",stopAndReveal);
   window.removeEventListener("focusin",focus);
   document.removeEventListener("visibilitychange",stopAndReveal);
   stopIntent();
  };
 }, [enabled,blocked,route,edge,reveal,navRef]);
 const shown=enabled&&!blocked&&collapsed;
 const gripHandlers={
  onPointerDown(event){
   if(!event.isPrimary||event.button!==0)return;
   gripSuppress.current=false;
   gripStart.current={id:event.pointerId,x:event.clientX,y:event.clientY};
   try{event.currentTarget.setPointerCapture(event.pointerId)}catch{}
  },
  onPointerUp(event){
   const g=gripStart.current;gripStart.current=null;
   if(g?.id!==event.pointerId)return;
   if(isInwardDockSwipe(edge,event.clientX-g.x,event.clientY-g.y)){gripSuppress.current=true;reveal();}
  },
  onPointerCancel(){gripStart.current=null;gripSuppress.current=false;},
  onLostPointerCapture(){gripStart.current=null;},
  onClick(event){
   if(gripSuppress.current&&event.detail!==0){gripSuppress.current=false;return;}
   reveal();
   if(event.detail===0)requestAnimationFrame(()=>navRef.current?.querySelector(".mobile-nav-tab")?.focus({preventScroll:true}));
  }
 };
 return {collapsed:shown,reveal,gripHandlers};
}
