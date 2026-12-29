import {useEffect,useRef,useLayoutEffect,useSyncExternalStore} from 'react';
import {useLocation} from 'react-router-dom';
import '@/components/rail-dock.css';
import {RAIL_EDGES as edges,readRailPosition,setRailPosition,subscribeRailPosition} from '@/lib/railPosition';
export function useRailPosition(){return useSyncExternalStore(subscribeRailPosition,readRailPosition,()=> 'left')}
export default function useRailDock(){
 const edge=useRailPosition();
 const settling=useRef(null),cleanup=useRef(null), suppress=useRef(false);
 const {pathname}=useLocation();
 const previousPosition=useRef(null);
 const reportSettled=()=>window.dispatchEvent(new Event("public:rail-motion-settled"));
 function watchLanding(animation){
  settling.current=animation;
  const finish=()=>{if(settling.current===animation){settling.current=null;reportSettled();}};
  animation.onfinish=finish;animation.oncancel=finish;
 }
 useLayoutEffect(()=>{
  const capture=()=>{
   if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   const el=document.querySelector('aside.public-mini-rail[data-edge]');
   if(el)previousPosition.current=el.getBoundingClientRect();
  };
  window.addEventListener('public:rail-position-will-change',capture);
  return()=>window.removeEventListener('public:rail-position-will-change',capture);
 },[]);
 useLayoutEffect(()=>{
  const from=previousPosition.current;previousPosition.current=null;
  if(!from){reportSettled();return;}
  const el=document.querySelector('aside.public-mini-rail[data-edge]');
  if(!el?.animate){reportSettled();return;}
  settling.current?.cancel();
  const to=el.getBoundingClientRect();
  const dx=from.left+from.width/2-to.left-to.width/2,dy=from.top+from.height/2-to.top-to.height/2;
  if(Math.hypot(dx,dy)>1)watchLanding(el.animate([{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],{duration:420,easing:'cubic-bezier(.22,.72,.25,1)'}));else reportSettled();
 },[edge]);
 useEffect(()=>()=>cleanup.current?.(),[]);
 useEffect(()=>{
  const viewport=window.visualViewport;
  if(!viewport || edge!=='bottom')return;
  const root=document.documentElement;
  const update=()=>root.style.setProperty('--rail-lift',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px');
  update();
  viewport.addEventListener('resize',update);
  viewport.addEventListener('scroll',update);
  return ()=>{
   viewport.removeEventListener('resize',update);
   viewport.removeEventListener('scroll',update);
   root.style.removeProperty('--rail-lift');
  };
 },[edge]);
 useEffect(()=>{
  if(edge!=='top' && edge!=='bottom')return;
  const nav=document.querySelector('aside.desktop-sidebar .mini-rail-links');
  if(!nav)return;
  function wheel(e){
   if(e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;
   const last=nav.scrollWidth-nav.clientWidth;
   if(last<=0||(e.deltaY<0?nav.scrollLeft<=0:nav.scrollLeft>=last-1))return;
   e.preventDefault();
   nav.scrollLeft+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?nav.clientWidth:1);
  }
  nav.addEventListener('wheel',wheel,{passive:false});
  return ()=>nav.removeEventListener('wheel',wheel);
 },[edge]);
 useEffect(()=>{
  const nav=document.querySelector('aside.desktop-sidebar .mini-rail-links');
  const link=nav?.querySelector('[aria-current=page]');
  if(!nav||!link)return;
  const frame=requestAnimationFrame(()=>{
   const item=link.getBoundingClientRect(),box=nav.getBoundingClientRect();
   // Scroll only the rail itself; selecting a pinned destination cannot move the page.
   if(nav.scrollWidth>nav.clientWidth){
    if(item.left<box.left)nav.scrollLeft-=box.left-item.left;
    else if(item.right>box.right)nav.scrollLeft+=item.right-box.right;
   }
   if(nav.scrollHeight>nav.clientHeight){
    if(item.top<box.top)nav.scrollTop-=box.top-item.top;
    else if(item.bottom>box.bottom)nav.scrollTop+=item.bottom-box.bottom;
   }
  });
  return()=>cancelAnimationFrame(frame);
 },[edge,pathname]);
 function start(e){
  if(!e.isPrimary||e.button!==0)return;
  const handle=e.target.closest('.desktop-sidebar-brand');
  suppress.current=false;
  if(!handle)return;
  cleanup.current?.();suppress.current=false;
  const el=e.currentTarget,id=e.pointerId,x=e.clientX,y=e.clientY;
  const landing=settling.current;
  if(landing?.playState==='running')landing.pause();
  let active=false,stopped=false,next=edge,frame=0,base,grabX,grabY,px=x,py=y,along,across;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function measure(){
   el.style.translate='';
   base=el.getBoundingClientRect();
  }
  function render(commit=false){
   frame=0;
   const distances=[px,innerWidth-px,py,innerHeight-py];
   const closest=distances.indexOf(Math.min(...distances));
   // Resist diagonal jitter in the middle, but allow precise corner placement.
   const threshold=Math.min(46,10+Math.max(0,distances[closest])*.15);
   if(distances[closest]+threshold<distances[edges.indexOf(next)]){
    next=edges[closest];
    el.dataset.target=next;
   }
   // Let the target indicator lead. Turn the bar only near the destination.
   if(el.dataset.edge!==next&&(commit||distances[edges.indexOf(next)]<Math.min(126,Math.min(innerWidth,innerHeight)*.18))){
    el.dataset.edge=next;
    measure();
    const vertical=el.dataset.edge==='left'||el.dataset.edge==='right';
    grabX=base.width*(vertical?across:along);
    grabY=base.height*(vertical?along:across);
   }
   const left=Math.max(0,Math.min(innerWidth-base.width,px-grabX));
   const top=Math.max(0,Math.min(innerHeight-base.height,py-grabY));
   el.style.translate=(left-base.left)+'px '+(top-base.top)+'px';
  }
  function resize(){
   if(!active||stopped)return;
   if(innerWidth<768||!el.isConnected){cancel();return;}
   measure();
   if(!base.width||!base.height){cancel();return;}
   const vertical=el.dataset.edge==='left'||el.dataset.edge==='right';
   grabX=base.width*(vertical?across:along);
   grabY=base.height*(vertical?along:across);
   cancelAnimationFrame(frame); render();
  }
  // Capture on the actual button during pointerdown, while the pointer is live.
  // Window capture listeners still work if the browser rejects capture.
  try{handle.setPointerCapture(id)}catch{}
  const timer=setTimeout(begin,300);
  function begin(){
   clearTimeout(timer);
   if(stopped||!el.isConnected||innerWidth<768)return stop();

   const held=el.getBoundingClientRect();
   landing?.cancel();
   measure();
   if(!base.width||!base.height){stop();return}
   grabX=x-held.left;grabY=y-held.top;
   el.style.translate=(held.left-base.left)+'px '+(held.top-base.top)+'px';

   window.addEventListener('resize',resize);
   const vertical=edge==='left'||edge==='right';
   along=vertical?grabY/base.height:grabX/base.width;
   across=vertical?grabX/base.width:grabY/base.height;
   active=true;suppress.current=true;el.dataset.dragging='true';el.dataset.target=edge;
   window.base44NativeBridge?.haptics?.impact('light');
  }
  function move(p){
   if(stopped||p.pointerId!==id)return;
   const dx=p.clientX-x,dy=p.clientY-y;
   px=p.clientX;py=p.clientY;
   if(!active){
    if(Math.hypot(dx,dy)<(p.pointerType==='touch'?9:6))return;
    begin();
    if(!active)return;
   }
   if(p.cancelable)p.preventDefault();
   if(!frame)frame=requestAnimationFrame(()=>render());
  }
  function stop(p){
   if(stopped||(p&&p.pointerId!==id))return;
   stopped=true;clearTimeout(timer);cleanup.current=null;
   window.removeEventListener('pointermove',move,true);window.removeEventListener('pointerup',stop,true);window.removeEventListener('pointercancel',stop,true);window.removeEventListener('blur',cancel);
   window.removeEventListener('resize',resize);
   document.removeEventListener('visibilitychange',onVisibility);
   handle.removeEventListener?.('lostpointercapture',stop);
   // Release capture even if the hold was cancelled before a drag began.
   try{if(handle.hasPointerCapture?.(id))handle.releasePointerCapture(id);}catch{}
   if(!active){if(landing?.playState==='paused')landing.play();else reportSettled();return}

   cancelAnimationFrame(frame);
   const bounds=el.getBoundingClientRect();
   const commit=p?.type==='pointerup'&&el.isConnected&&innerWidth>=768&&bounds.width>0&&bounds.height>0;
   if(commit && (frame || Math.hypot(p.clientX-x,p.clientY-y)>8)){
    px=p.clientX;py=p.clientY;render(true);
   }

   const rect=el.getBoundingClientRect();
   el.dataset.edge=commit?next:edge;
   el.dataset.docked=el.dataset.edge;delete el.dataset.dragging;delete el.dataset.target;el.style.translate='';
   if(commit){setRailPosition(next,{animate:false});el.dataset.edge=next;window.base44NativeBridge?.haptics?.impact('light')}
   const end=el.getBoundingClientRect();
   const nav=el.querySelector('.mini-rail-links');
   const link=nav?.querySelector('[aria-current=page]');
   if(nav && link){
    const item=link.getBoundingClientRect(),box=nav.getBoundingClientRect();
    if(nav.scrollWidth>nav.clientWidth)nav.scrollLeft+=item.left-box.left+(item.width-box.width)/2;
    if(nav.scrollHeight>nav.clientHeight)nav.scrollTop+=item.top-box.top+(item.height-box.height)/2;
   }
   if(!reduced && el.animate && el.isConnected&&rect.width&&end.width){
    const dx=rect.left+rect.width/2-end.left-end.width/2;
    const dy=rect.top+rect.height/2-end.top-end.height/2;
    const distance=Math.hypot(dx,dy);
    if(distance>0.5){watchLanding(el.animate([{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],
     {duration:Math.min(465,170+Math.sqrt(distance)*11),easing:'cubic-bezier(.22,.72,.25,1)'}));return;}
   }
   reportSettled();
  }
  const cancel=()=>stop(),onVisibility=()=>{if(document.hidden)cancel();};cleanup.current=cancel;
  handle.addEventListener?.('lostpointercapture',stop);
  document.addEventListener('visibilitychange',onVisibility);
  window.addEventListener('pointermove',move,true);window.addEventListener('pointerup',stop,true);window.addEventListener('pointercancel',stop,true);window.addEventListener('blur',cancel);
 }
 return {'data-docked':edge,'data-edge':edge,onPointerDownCapture:start,onDragStartCapture:e=>e.preventDefault(),onContextMenuCapture:e=>{if(suppress.current)e.preventDefault()},onClickCapture:e=>{if(suppress.current&&e.detail&&e.target.closest('.desktop-sidebar-brand')){e.preventDefault();e.stopPropagation();suppress.current=false}}};
}