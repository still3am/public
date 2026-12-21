import {useEffect,useRef,useState} from 'react';
import '@/components/rail-dock.css';
const edges=['left','right','top','bottom'];
export default function useRailDock(){
 const [edge,setEdge]=useState(()=>{try{return edges.find(e=>e===localStorage.getItem('rail-edge'))||'left'}catch{return 'left'}});
 const cleanup=useRef(null), suppress=useRef(false);
 useEffect(()=>()=>cleanup.current?.(),[]);
 function start(e){
  if(!e.isPrimary||e.button!==0||e.target.closest('.desktop-account-link,footer button,[role=dialog]'))return;
  cleanup.current?.();suppress.current=false;
  const el=e.currentTarget,id=e.pointerId,x=e.clientX,y=e.clientY;
  let active=false,next=edge;
  const timer=setTimeout(()=>{
   if(!el.hasPointerCapture(id)&&el.isConnected)el.setPointerCapture(id);
   active=true;suppress.current=true;el.dataset.dragging='true';el.dataset.target=edge;
   window.base44NativeBridge?.haptics?.impact('light');
  },340);
  function move(p){
   if(p.pointerId!==id)return;
   const dx=p.clientX-x,dy=p.clientY-y;
   if(!active){if(Math.hypot(dx,dy)>8)stop();return}
   const distances=[p.clientX,innerWidth-p.clientX,p.clientY,innerHeight-p.clientY];
   const closest=distances.indexOf(Math.min(...distances));
   if(distances[closest]+14<distances[edges.indexOf(next)]){
    next=edges[closest];el.dataset.target=next;
   }
   el.style.translate=`${dx}px ${dy}px`;
  }
  function stop(p){
   if(p&&p.pointerId!==id)return;
   clearTimeout(timer);cleanup.current=null;
   window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);window.removeEventListener('pointercancel',stop);window.removeEventListener('blur',cancel);
   if(!active)return;
   const rect=el.getBoundingClientRect();delete el.dataset.dragging;delete el.dataset.target;el.style.translate='';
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
   if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)el.animate([{transform:`translate(${rect.left+rect.width/2-end.left-end.width/2}px,${rect.top+rect.height/2-end.top-end.height/2}px) scale(.96)`,opacity:.85},{transform:'none',opacity:1}],{duration:340,easing:'cubic-bezier(.22,1,.36,1)'});
  }
  const cancel=()=>stop();cleanup.current=cancel;
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',stop);window.addEventListener('pointercancel',stop);window.addEventListener('blur',cancel);
 }
 return {'data-edge':edge,onPointerDownCapture:start,onDragStartCapture:e=>e.preventDefault(),onContextMenuCapture:e=>{if(suppress.current)e.preventDefault()},onClickCapture:e=>{if(suppress.current&&e.detail){e.preventDefault();e.stopPropagation();suppress.current=false}}};
}