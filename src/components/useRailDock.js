import {useEffect,useRef,useState} from 'react';
import '@/components/rail-dock.css';
const edges=['left','right','top','bottom'];
export default function useRailDock(){
 const [edge,setEdge]=useState(()=>{try{return edges.find(e=>e===localStorage.getItem('rail-edge'))||'left'}catch{return 'left'}});
 const cleanup=useRef(null), suppress=useRef(false);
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
  const nav=document.querySelector('aside.desktop-sidebar .desktop-sidebar-nav');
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
 function start(e){
  if(!e.isPrimary||e.button!==0||e.target.closest('.desktop-account-link,[data-customize-dock],footer button,[role=dialog]'))return;
  cleanup.current?.();suppress.current=false;
  const el=e.currentTarget,id=e.pointerId,x=e.clientX,y=e.clientY;
  let active=false,next=edge,frame=0,base,grabX,grabY,px=x,py=y,along,across;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function measure(){
   el.style.translate='';
   base=el.getBoundingClientRect();
  }
  function render(){
   frame=0;
   const distances=[px,innerWidth-px,py,innerHeight-py];
   const closest=distances.indexOf(Math.min(...distances));
   if(distances[closest]+24<distances[edges.indexOf(next)]){
    next=edges[closest];
    el.dataset.target=next;
    el.dataset.edge=next;
    measure();
    const vertical=next==='left'||next==='right';
    grabX=base.width*(vertical?across:along);
    grabY=base.height*(vertical?along:across);
   }
   const left=Math.max(0,Math.min(innerWidth-base.width,px-grabX));
   const top=Math.max(0,Math.min(innerHeight-base.height,py-grabY));
   el.style.translate=(left-base.left)+'px '+(top-base.top)+'px';
  }
  const timer=setTimeout(()=>{
   if(!el.isConnected)return stop();
   try{el.setPointerCapture(id)}catch{return stop()}
   measure();grabX=x-base.left;grabY=y-base.top;
   const vertical=edge==='left'||edge==='right';
   along=vertical?grabY/base.height:grabX/base.width;
   across=vertical?grabX/base.width:grabY/base.height;
   active=true;suppress.current=true;el.dataset.dragging='true';el.dataset.target=edge;
   window.base44NativeBridge?.haptics?.impact('light');
  },340);
  function move(p){
   if(p.pointerId!==id)return;
   const dx=p.clientX-x,dy=p.clientY-y;
   if(!active){if(Math.hypot(dx,dy)>8)stop();return}
   px=p.clientX;py=p.clientY;
   if(!frame)frame=requestAnimationFrame(render);
  }
  function stop(p){
   if(p&&p.pointerId!==id)return;
   clearTimeout(timer);cleanup.current=null;
   window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);window.removeEventListener('pointercancel',stop);window.removeEventListener('blur',cancel);
   if(!active)return;
   cancelAnimationFrame(frame);
   if(p?.type==='pointerup' && (frame || Math.hypot(p.clientX-x,p.clientY-y)>8)){
    px=p.clientX;py=p.clientY;render();
   }

   const rect=el.getBoundingClientRect();
   el.dataset.edge=p?.type==='pointerup'?next:edge;
   el.dataset.docked=el.dataset.edge;delete el.dataset.dragging;delete el.dataset.target;el.style.translate='';
   if(el.hasPointerCapture(id))el.releasePointerCapture(id);
   if(p?.type==='pointerup'){setEdge(next);el.dataset.edge=next;try{localStorage.setItem('rail-edge',next)}catch{}window.base44NativeBridge?.haptics?.impact('light')}
   const end=el.getBoundingClientRect();
   const nav=el.querySelector('.desktop-sidebar-nav');
   const link=nav?.querySelector('[aria-current=page]');
   if(nav && link){
    const item=link.getBoundingClientRect(),box=nav.getBoundingClientRect();
    if(nav.scrollWidth>nav.clientWidth)nav.scrollLeft+=item.left-box.left+(item.width-box.width)/2;
    if(nav.scrollHeight>nav.clientHeight)nav.scrollTop+=item.top-box.top+(item.height-box.height)/2;
   }
   if(!reduced && el.animate && el.isConnected){
    const dx=rect.left+rect.width/2-end.left-end.width/2;
    const dy=rect.top+rect.height/2-end.top-end.height/2;
    const distance=Math.hypot(dx,dy);
    if(distance>0.5)el.animate([{translate:dx+'px '+dy+'px'},{translate:'0px 0px'}],
     {duration:Math.min(440,240+distance*.32),easing:'cubic-bezier(.18,.78,.28,1)'});
   }
  }
  const cancel=()=>stop();cleanup.current=cancel;
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',stop);window.addEventListener('pointercancel',stop);window.addEventListener('blur',cancel);
 }
 return {'data-docked':edge,'data-edge':edge,onPointerDownCapture:start,onDragStartCapture:e=>e.preventDefault(),onContextMenuCapture:e=>{if(suppress.current)e.preventDefault()},onClickCapture:e=>{if(suppress.current&&e.detail){e.preventDefault();e.stopPropagation();suppress.current=false}}};
}