import {observeArtwork} from "./artworkRim";
import {useEffect} from "react";

const targets=".public-app[data-nav-glass=on] :is(.mobile-nav-pill,.mobile-nav-search,.mobile-search-field,aside.public-mini-rail[data-edge],section.player-surface.player-dock.player-bar-mobile-bottom),.glass-sample";
const ns="http://www.w3.org/2000/svg";
let serial=0;

// Encode the inward normal of a rounded rectangle, fading to neutral at the center.
function lensMap(w,h,r){
 const canvas=document.createElement("canvas");
 const scale=Math.min(1,900/Math.max(w,h));
 const width=canvas.width=Math.max(1,Math.round(w*scale));
 const height=canvas.height=Math.max(1,Math.round(h*scale));
 const ctx=canvas.getContext("2d");
 if(!ctx)return null;
 const image=ctx.createImageData(width,height),pixels=image.data;
 const rim=Math.min(18,Math.min(w,h)*.27);
 for(let y=0,i=0;y<height;y++){
   const dy=(y+.5)*h/height-h/2;
   const ny=Math.max(0,Math.abs(dy)-h/2+r);
   for(let x=0;x<width;x++,i+=4){
     const dx=(x+.5)*w/width-w/2;
     const nx=Math.max(0,Math.abs(dx)-w/2+r);
     const length=Math.sqrt(nx*nx+ny*ny);
     const depth=Math.max(0,r-length);
     const gain=length && depth<rim?122*(1-depth/rim)**2/length:0;
     pixels[i]=128-Math.sign(dx)*nx*gain;
     pixels[i+1]=128-Math.sign(dy)*ny*gain;
     pixels[i+3]=255;
   }
 }
 ctx.putImageData(image,0,0);
 return canvas.toDataURL();
}
function svg(tag,attrs,parent){
 const el=document.createElementNS(ns,tag);
 for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
 parent.appendChild(el);
 return el;
}

export function useGlassLens(enabled){
 useEffect(()=>{
  const reduce=matchMedia("(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active), (prefers-contrast: more)");
  const chromium=/Chrome\/|Chromium\//.test(navigator.userAgent) && !/iPhone|iPad|iPod/.test(navigator.userAgent);
  const canBend=chromium && window.ResizeObserver && window.CSS?.supports("backdrop-filter","url(#lens) blur(6px)");
  let artwork,root,observer,resize,frame=0,scanFrame=0;
  const nodes=new Map();
  function measure(entries){
   for(const {target:el} of entries){
    const item=nodes.get(el),w=el.offsetWidth,h=el.offsetHeight;
    if(!item || !w || !h || item.size===w+"x"+h)continue;
    const radius=Math.min(w/2,h/2,parseFloat(getComputedStyle(el).borderTopLeftRadius)||24);
    const map=lensMap(w,h,radius);
    if(!map)continue;
    item.size=w+"x"+h;
    if(!item.filter){
     const id="pm-lens-"+(++serial);
     item.filter=svg("filter",{id,x:"0%",y:"0%",width:"100%",height:"100%","color-interpolation-filters":"sRGB"},root);
     item.image=svg("feImage",{width:"100%",height:"100%",preserveAspectRatio:"none",result:"map"},item.filter);
     svg("feDisplacementMap",{in:"SourceGraphic",in2:"map",scale:"19",xChannelSelector:"R",yChannelSelector:"G"},item.filter);
    }
    item.image.setAttribute("href",map);
    el.style.setProperty("--pm-lens","url(#"+item.filter.id+") blur(6px) saturate(132%)");
   }
  }
  function remove(el,item){
   item.rim?.remove();resize?.unobserve(el);item.filter?.remove();nodes.delete(el);
   el.style.removeProperty("--pm-lens");el.style.removeProperty("--pm-shine");el.style.removeProperty("--pm-return");
  }
  let shine=22;
  function scan(){
   scanFrame=0;
   for(const [el,item] of nodes)if(!el.isConnected||!el.matches(targets))remove(el,item);
   for(const el of document.querySelectorAll(targets))if(!nodes.has(el)){
    nodes.set(el,{});el.style.setProperty("--pm-shine",shine.toFixed(2)+"%");el.style.setProperty("--pm-return",(100-shine).toFixed(2)+"%");resize?.observe(el);
   }
   artwork?.schedule();
  }
  // Track relative travel so switching from the page to a shelf never jumps the light.
  const positions=new WeakMap();
  let phase=-.82,target=22,lastTime=0;
  function settle(time){
   const dt=lastTime?Math.min(48,time-lastTime):16;
   lastTime=time;
   shine+=(target-shine)*(1-Math.exp(-dt/88));
   const done=Math.abs(target-shine)<.1;
   if(done)shine=target;
   const value=shine.toFixed(2)+"%";
   for(const el of nodes.keys()){el.style.setProperty("--pm-shine",value);el.style.setProperty("--pm-return",(100-shine).toFixed(2)+"%");}
   frame=done?0:requestAnimationFrame(settle);
   if(done)lastTime=0;
  }
  function scroll(e){
   artwork?.schedule();
   const source=e.target===document?document.scrollingElement:e.target;
   if(!nodes.size||!source||document.hidden)return;
   const position=(source.scrollTop||0)+(source.scrollLeft||0);
   const previous=positions.get(source)??position;
   positions.set(source,position);
   if(position===previous)return;
   phase+=Math.max(-96,Math.min(96,position-previous))*.0035;
   target=50+38*Math.sin(phase);
   if(!frame)frame=requestAnimationFrame(settle);
  }
  function stop(){
   artwork?.stop();artwork=null;
   observer?.disconnect();resize?.disconnect();root?.remove();
   cancelAnimationFrame(frame);cancelAnimationFrame(scanFrame);frame=scanFrame=lastTime=0;
   document.removeEventListener("scroll",scroll,true);
   for(const [el,item] of nodes)remove(el,item);
  }
  function start(){
   stop();
   if(!enabled || reduce.matches)return;
   if(canBend){
    root=svg("svg",{width:0,height:0,"aria-hidden":"true"},document.body);
    root.style.cssText="position:fixed;pointer-events:none";
    resize=new ResizeObserver(measure);
   }
   if(!canBend && window.CanvasRenderingContext2D?.prototype.roundRect && (window.CSS?.supports("-webkit-backdrop-filter","blur(1px)")||window.CSS?.supports("backdrop-filter","blur(1px)"))){artwork=observeArtwork(nodes);if(window.ResizeObserver)resize=new ResizeObserver(artwork.schedule); }
   scan();
   observer=new MutationObserver(records=>{
    if(artwork && records.some(r=>r.type==="attributes" && nodes.has(r.target)))artwork.dockMoved();
    if(artwork && records.some(r=>r.type==="childList" && [...r.addedNodes,...r.removedNodes].some(node=>node.nodeType===1 && (node.tagName==="IMG" || node.querySelector("img")))))artwork.schedule();
    if(scanFrame)return;
    if(records.some(r=>(r.type==="attributes" && r.attributeName?.includes("glass"))||Array.from(r.addedNodes).some(node=>node.nodeType===1&&(node.matches(targets)||node.querySelector(targets)))||Array.from(nodes.keys()).some(el=>!el.isConnected)))scanFrame=requestAnimationFrame(scan);
   });
   observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["data-glass","data-nav-glass","data-edge","data-docked","data-dragging"]});
   document.addEventListener("scroll",scroll,{passive:true,capture:true});
  }
  start();reduce.addEventListener?.("change",start);
  return ()=>{stop();reduce.removeEventListener?.("change",start)};
 },[enabled]);
}
