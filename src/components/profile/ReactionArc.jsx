import {useEffect,useRef} from 'react';
import {arcFrame,arcSnapIndex,arcScrollTarget} from './reactionArcMotion.js';
import './note-reel-reactions.css';
const arc=['👏','🥹','😂','😍','🥰','🥵','❤️','💯','🔥','😘','😭','🤩','😮','🙌','💜'];
export default function ReactionArc({selected,disabled,onSelect}){
 const scroller=useRef(null);
 const choices=selected&&!arc.includes(selected)?[...arc.slice(0,6),selected,...arc.slice(6)]:arc;
 useEffect(()=>{
  const el=scroller.current;
  if(!el)return;
  const buttons=Array.from(el.children);
  const index=Math.max(0,choices.indexOf(selected||'❤️'));
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let centers=[],step=1,width=0,max=0,frame=0,drag=null,blockClick=false;
  function measure(){
   width=el.clientWidth;max=Math.max(0,el.scrollWidth-width);
   centers=buttons.map(b=>b.offsetLeft+b.offsetWidth/2);
   step=buttons[0]?.offsetWidth||1;
  }
  function center(i,behavior='instant'){
   const left=arcScrollTarget(centers[i],width,max);
   if(behavior==='smooth'&&!reduced.matches)el.scrollTo({left,behavior:'smooth'});
   else el.scrollLeft=left;
  }
  function draw(){
   frame=0;
   const middle=Math.min(max,Math.max(0,el.scrollLeft))+width/2;
   // Use cached layout coordinates and write only compositor transforms.
   for(let i=0;i<buttons.length;i++){
    const a=arcFrame(centers[i],middle,step);
    buttons[i].style.setProperty('--drop',a.drop+'px');
    buttons[i].style.setProperty('--size',String(a.scale));
    buttons[i].style.setProperty('--tilt',a.tilt+'deg');
   }
  }
  function scroll(){if(!frame)frame=requestAnimationFrame(draw)}
  function resize(){
   const nearest=arcSnapIndex(centers,el.scrollLeft+width/2,0,step);
   measure();if(!drag)center(nearest);scroll();
  }
  // Touch, pencil and mouse share direct horizontal tracking. Trackpads use
  // native wheel momentum. Vertical gestures remain available to the dialog.
  function down(e){
   blockClick=false;
   if(e.isPrimary===false||e.button!==0||!['mouse','touch','pen'].includes(e.pointerType))return;
   // Interrupt an in-flight settle on contact, without changing position.
   el.scrollLeft=el.scrollLeft;
   drag={id:e.pointerId,type:e.pointerType,x:e.clientX,y:e.clientY,lastX:e.clientX,lastTime:e.timeStamp,velocity:0,left:el.scrollLeft,active:false};
  }
  function move(e){
   if(!drag||drag.id!==e.pointerId)return;
   if(drag.type==='mouse'&&(e.buttons&1)===0){end(e,true);return;}
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.active){
    if(Math.abs(dy)>8&&Math.abs(dy)>Math.abs(dx)){drag=null;return;}
    if(Math.abs(dx)<7)return;
    drag.active=true;blockClick=true;
    el.dataset.dragging='true';el.setPointerCapture?.(e.pointerId);
   }
   if(e.cancelable)e.preventDefault();
   const dt=e.timeStamp-drag.lastTime;
   if(dt>0){const instantaneous=(drag.lastX-e.clientX)/dt;drag.velocity=drag.velocity*.25+instantaneous*.75;}
   drag.lastX=e.clientX;drag.lastTime=e.timeStamp;
   el.scrollLeft=Math.min(max,Math.max(0,drag.left-dx));scroll();
  }
  function end(e,cancelled=false){
   if(!drag||drag.id!==e.pointerId)return;
   const d=drag;drag=null;
   if(!d.active)return;
   const velocity=cancelled||e.timeStamp-d.lastTime>100?0:d.velocity;
   const target=arcSnapIndex(centers,el.scrollLeft+width/2,reduced.matches?0:velocity,step);
   delete el.dataset.dragging;
   if(el.hasPointerCapture?.(e.pointerId))el.releasePointerCapture(e.pointerId);
   center(target,cancelled?'instant':'smooth');
  }
  const up=e=>end(e),cancel=e=>end(e,true),lost=e=>{if(e.target===el)end(e,true)};
  function click(e){if(blockClick&&e.detail!==0){blockClick=false;e.preventDefault();e.stopPropagation();}}
  measure();center(index);draw();
  el.addEventListener('scroll',scroll,{passive:true});
  el.addEventListener('pointerdown',down);
  el.addEventListener('pointermove',move);
  el.addEventListener('pointerup',up);
  el.addEventListener('pointercancel',cancel);
  el.addEventListener('lostpointercapture',lost);
  el.addEventListener('click',click,true);
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
  observer?.observe(el);
  return ()=>{
   observer?.disconnect();cancelAnimationFrame(frame);
   if(drag?.active&&el.hasPointerCapture?.(drag.id))el.releasePointerCapture(drag.id);
   delete el.dataset.dragging;
   el.removeEventListener('scroll',scroll);el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',move);
   el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',cancel);el.removeEventListener('lostpointercapture',lost);
   el.removeEventListener('click',click,true);
  };
 },[selected]);
 return <div className="pm-emoji-arc" ref={scroller} role="group" aria-label="Swipe for reactions" dir="ltr"
  onKeyDown={e=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();
   const el=scroller.current;
   const next=e.key==='Home'?el?.firstElementChild:e.key==='End'?el?.lastElementChild:e.key==='ArrowLeft'?e.target.previousElementSibling:e.target.nextElementSibling;
   next?.focus({preventScroll:true});
   if(el&&next)el.scrollTo({left:arcScrollTarget(next.offsetLeft+next.offsetWidth/2,el.clientWidth,el.scrollWidth-el.clientWidth),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }}>
  {choices.map(emoji=><button key={emoji} type="button" disabled={disabled} aria-label={'React '+emoji} aria-pressed={selected===emoji} onClick={()=>onSelect(emoji)}><span>{emoji}</span></button>)}
 </div>
}
