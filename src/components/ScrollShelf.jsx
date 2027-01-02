import {useEffect,useRef,useState} from "react";
import {ChevronLeft,ChevronRight} from "lucide-react";
import { shelfStops, nearestShelfStop, clampShelfOffset, nextShelfOffset } from "@/lib/shelfMotion";
/** Native touch/trackpad scrolling; optional exact-page controls for profile cards. */
export default function ScrollShelf({children,className="",label="Music shelf",paged=false,dragScroll=false}){
 const rail=useRef(null),targets=useRef([]),requested=useRef(null),settle=useRef(null);
 const drag=useRef(null),suppressClickUntil=useRef(0);
 const [dragging,setDragging]=useState(false);
 const [state,setState]=useState({overflow:false,start:true,end:false,index:0,count:0});
 useEffect(()=>{
  const element=rail.current;if(!element)return;
  let frame=0, needsMeasure=true;
  let end=0;
  const update=()=>{
   frame=0;
   if(needsMeasure){
    needsMeasure=false;
    measure();
   }
   const left=Math.max(0,Math.min(end,element.scrollLeft));
   const index=paged?nearestShelfStop(targets.current,left):0;
   const next={overflow:end>4,start:left<=2,end:left>=end-2,index,count:targets.current.length};
   setState(old=>Object.keys(next).every(key=>old[key]===next[key])?old:next);
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update);};
  const measure=()=>{
   {
    const origin=element.getBoundingClientRect().left,padding=parseFloat(getComputedStyle(element).scrollPaddingLeft)||0;
    end=Math.max(0,element.scrollWidth-element.clientWidth);
    targets.current=shelfStops(Array.from(element.children,child=>child.getBoundingClientRect().left-origin+element.scrollLeft-padding),end);
   }
  };
  const reset=()=>{requested.current=null;clearTimeout(settle.current);};
  const settled=()=>{if(!requested.current||Math.abs(element.scrollLeft-requested.current.left)<=2)reset();};
  const cancelDrag=()=>{
   const active=drag.current;if(!active)return;
   drag.current=null;setDragging(false);
   if(active.moved)suppressClickUntil.current=Date.now()+350;
   try{if(element.hasPointerCapture?.(active.id))element.releasePointerCapture(active.id);}catch{/* Pointer already released. */}
  };
  const invalidate=()=>{needsMeasure=true;reset();cancelDrag();schedule();};
  element.addEventListener("scroll",schedule,{passive:true});
  element.addEventListener("scrollend",settled);
  element.addEventListener("pointerdown",reset,{passive:true});
  element.addEventListener("wheel",reset,{passive:true});
  const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(invalidate):null;
  observer?.observe(element);for(const child of element.children)observer?.observe(child);
  const mutations=new MutationObserver(records=>{
    for(const record of records){
      for(const node of record.removedNodes)if(node.nodeType===1)observer?.unobserve(node);
      for(const node of record.addedNodes)if(node.nodeType===1)observer?.observe(node);
    }
    invalidate();
  });
  mutations.observe(element,{childList:true,attributes:true,attributeFilter:["class","style"]});
  window.addEventListener("resize",invalidate);
  window.addEventListener("blur",cancelDrag);
  const visibility=()=>{if(document.hidden)cancelDrag();};
  document.addEventListener("visibilitychange",visibility);
  schedule();
  return()=>{cancelAnimationFrame(frame);clearTimeout(settle.current);requested.current=null;element.removeEventListener("scroll",schedule);element.removeEventListener("scrollend",settled);element.removeEventListener("pointerdown",reset);element.removeEventListener("wheel",reset);mutations.disconnect();observer?.disconnect();window.removeEventListener("resize",invalidate);window.removeEventListener("blur",cancelDrag);document.removeEventListener("visibilitychange",visibility);cancelDrag();};
 },[paged]);
 const behavior=()=>window.matchMedia?.("(prefers-reduced-motion:reduce)").matches?"auto":"smooth";
 const goToOffset=(left,index=null)=>{
  const element=rail.current;if(!element)return;
  const next=clampShelfOffset(left,element.scrollWidth-element.clientWidth);
  requested.current={left:next,index};
  element.scrollTo({left:next,behavior:behavior()});
  clearTimeout(settle.current);settle.current=setTimeout(()=>{requested.current=null;},800);
 };
 const goTo=index=>{
  if(!targets.current.length)return;
  const target=Math.max(0,Math.min(targets.current.length-1,index));
  goToOffset(targets.current[target],target);
 };
 const move=direction=>{
  const element=rail.current;if(!element)return;
  if(paged)goTo((requested.current?.index??state.index)+direction);
  else {
   // Start from the pending destination, not the mid-animation position.
   // This also lets wide nested shelves advance with fast consecutive clicks.
   const left=requested.current?.left??element.scrollLeft;
   goToOffset(nextShelfOffset(targets.current,left,element.clientWidth,direction,element.scrollWidth-element.clientWidth));
  }
 };
 const onKeyDown=event=>{
  if(event.target!==event.currentTarget||!state.overflow||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  if(event.key==="ArrowLeft"||event.key==="ArrowRight"){event.preventDefault();move(event.key==="ArrowLeft"?-1:1);}
  else if(event.key==="Home"||event.key==="End"){event.preventDefault();if(paged)goTo(event.key==="Home"?0:state.count-1);else goTo(event.key==="Home"?0:targets.current.length-1);}
 };
 const finishDrag=event=>{
  const start=drag.current;if(!start||start.id!==event.pointerId)return;
  drag.current=null;setDragging(false);
  if(start.moved)suppressClickUntil.current=Date.now()+350;
  try{if(event.currentTarget.hasPointerCapture?.(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}catch{/* Already lost. */}
 };
 const pointerDown=event=>{
  const element=event.currentTarget;
  if(!dragScroll||event.pointerType!=="mouse"||event.button!==0||!event.isPrimary||drag.current||element.scrollWidth<=element.clientWidth+4)return;
  if(event.target.closest?.('button,input,textarea,select,[contenteditable="true"]'))return;
  drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,left:element.scrollLeft,moved:false};
 };
 const pointerMove=event=>{
  const start=drag.current;if(!start||start.id!==event.pointerId)return;
  const dx=event.clientX-start.x,dy=event.clientY-start.y;
  if(!start.moved){
   if(Math.abs(dy)>8&&Math.abs(dy)>Math.abs(dx)){drag.current=null;return;}
   if(Math.abs(dx)<8)return;
   try{event.currentTarget.setPointerCapture(event.pointerId);}catch{drag.current=null;return;}
   start.moved=true;setDragging(true);
  }
  event.preventDefault();
  event.currentTarget.scrollLeft=start.left-dx;
 };
 const previous=<button data-navigation-circle="" key="previous" type="button" className={paged?"shelf-page-arrow":undefined} disabled={state.start} aria-label={"Previous "+label} onClick={()=>move(-1)}><ChevronLeft size={17}/></button>;
 const next=<button data-navigation-circle="" key="next" type="button" className={paged?"shelf-page-arrow":undefined} disabled={state.end} aria-label={"Next "+label} onClick={()=>move(1)}><ChevronRight size={17}/></button>;
 const dotsStart=Math.max(0,Math.min(state.index-3,state.count-7));
 const dots=paged?<div key="pages" className="shelf-page-dots" aria-label={label+" pages"}>{Array.from({length:Math.min(7,state.count)},(_,offset)=>{const index=dotsStart+offset;return <button key={index} type="button" aria-label={"Show page "+(index+1)+" in "+label} aria-pressed={index===state.index} onClick={()=>goTo(index)}><span/></button>;})}</div>:null;
 const controls=<div className={paged?"paged-shelf-controls":"desktop-shelf-controls"} hidden={!state.overflow} data-shelf-controls="">{paged?[previous,dots,next]:[previous,next]}</div>;
 return <div className={"scroll-shelf"+(paged?" is-paged":"")}>{!paged&&controls}<div ref={rail} data-horizontal-scroll data-drag-scroll={dragScroll||undefined} data-dragging={dragging||undefined}
 onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
 onPointerLeave={event=>{if(drag.current&&!drag.current.moved)finishDrag(event);}}
 onClickCapture={event=>{if(event.detail>0&&Date.now()<suppressClickUntil.current){event.preventDefault();event.stopPropagation();}}}
 onDragStart={event=>{if(dragScroll)event.preventDefault();}}
 onKeyDown={onKeyDown} className={className} role="region" aria-label={label} tabIndex={state.overflow?0:-1}>{children}</div>{paged&&controls}</div>;
}
