import {useEffect} from "react";

const targets=".public-app[data-nav-glass=on] :is(.mobile-nav-pill,.mobile-nav-search,.mobile-search-home,.mobile-search-field,aside.public-mini-rail[data-edge],section.player-surface.player-dock.player-bar-mobile-bottom),.glass-sample";
const ns="http://www.w3.org/2000/svg";
let serial=0;
const mapCache=new Map();
const MAX_MAPS=8;

// Encode the inward normal of a rounded rectangle, fading to neutral at the center.
function lensMap(w,h,r){
 const key=w+"x"+h+":"+r;
 if(mapCache.has(key)){
  const cached=mapCache.get(key);mapCache.delete(key);mapCache.set(key,cached);return cached;
 }
 const canvas=document.createElement("canvas");
 const scale=Math.min(1,900/Math.max(w,h));
 const width=canvas.width=Math.max(1,Math.round(w*scale));
 const height=canvas.height=Math.max(1,Math.round(h*scale));
 const ctx=canvas.getContext("2d");
 if(!ctx)return null;
 const image=ctx.createImageData(width,height),pixels=image.data;
 // Tabulate refraction through a rounded shoulder (air to water, n ≈ 1.33).
 // The central pane is optically flat. Only the bevel changes its surface normal.
 const rim=Math.max(1,Math.min(r,17,Math.min(w,h)*.23));
 const curve=new Float32Array(257);
 for(let k=0;k<256;k++){
   const t=k/256, shoulder=1-t*t*(3-2*t), angle=Math.asin(.94*shoulder*shoulder);
   const bent=angle-Math.asin(Math.sin(angle)/1.33);
   const thickness=Math.min(15,rim*1.15)*(.72+.28*Math.cos(angle));
   curve[k]=Math.min(126,255/20*thickness*Math.tan(bent));
 }
 for(let y=0,i=0;y<height;y++){
   const dy=(y+.5)*h/height-h/2;
   const ny=Math.max(0,Math.abs(dy)-h/2+r);
   for(let x=0;x<width;x++,i+=4){
     const dx=(x+.5)*w/width-w/2;
     const nx=Math.max(0,Math.abs(dx)-w/2+r);
     const length=Math.sqrt(nx*nx+ny*ny);
     const depth=Math.max(0,r-length);
     const at=Math.min(256,depth/rim*256),low=Math.floor(at),high=Math.min(256,low+1);
     const gain=length && depth<rim?(curve[low]+(curve[high]-curve[low])*(at-low))/length:0;
     pixels[i]=128-Math.sign(dx)*nx*gain;
     pixels[i+1]=128-Math.sign(dy)*ny*gain;
     pixels[i+2]=128;
     pixels[i+3]=255;
   }
 }
 ctx.putImageData(image,0,0);
 const result=canvas.toDataURL();mapCache.set(key,result);
 while(mapCache.size>MAX_MAPS)mapCache.delete(mapCache.keys().next().value);
 return result;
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
  // Touch devices use the compositor backdrop throughout momentum scrolling.
  const canBend=chromium && !matchMedia("(any-pointer: coarse)").matches && window.ResizeObserver && window.CSS?.supports("backdrop-filter","url(#lens) blur(.55px)");
  let root,observer,resize,scanFrame=0;
  const nodes=new Map();
  function measure(entries){
   for(const {target:el} of entries){
    const item=nodes.get(el),w=el.offsetWidth,h=el.offsetHeight;
    if(!item || !w || !h)continue;
    const radius=Math.min(w/2,h/2,parseFloat(getComputedStyle(el).borderTopLeftRadius)||24);
    const size=w+"x"+h+":"+radius;
    if(item.size===size)continue;
    const map=lensMap(w,h,radius);
    if(!map)continue;
    item.size=size;
    if(!item.filter){
     const id="pm-lens-"+(++serial);
     item.filter=svg("filter",{id,x:"0%",y:"0%",width:"100%",height:"100%","color-interpolation-filters":"sRGB"},root);
     item.image=svg("feImage",{width:"100%",height:"100%",preserveAspectRatio:"none",result:"map"},item.filter);
     svg("feDisplacementMap",{in:"SourceGraphic",in2:"map",scale:"20",xChannelSelector:"R",yChannelSelector:"G"},item.filter);
    }
    item.image.setAttribute("href",map);
    const finish="blur(.55px) saturate(103%)";
    el.style.setProperty("--pm-lens","url(#"+item.filter.id+") "+finish);
   }
  }
  function remove(el,item){
   clearTimeout(item.timer);resize?.unobserve(el);item.filter?.remove();nodes.delete(el);
   el.style.removeProperty("--pm-lens");
  }
  function scan(){
   scanFrame=0;
   for(const [el,item] of nodes)if(!el.isConnected||!el.matches(targets))remove(el,item);
   for(const el of document.querySelectorAll(targets))if(!nodes.has(el)){
    nodes.set(el,{});resize?.observe(el);
   }
  }
  function stop(){
   observer?.disconnect();resize?.disconnect();root?.remove();
   cancelAnimationFrame(scanFrame);scanFrame=0;
   for(const [el,item] of nodes)remove(el,item);
  }
  function start(){
   stop();
   if(!enabled || reduce.matches || !canBend)return;
    root=svg("svg",{width:0,height:0,"aria-hidden":"true"},document.body);
    root.style.cssText="position:fixed;pointer-events:none";
    // Keep the existing normalized map while the dock resizes. Rebuild once
    // dimensions settle, instead of encoding a fresh PNG every transition frame.
    resize=new ResizeObserver(entries=>{
     for(const entry of entries){
      const item=nodes.get(entry.target);
      if(!item)continue;
      clearTimeout(item.timer);
      if(!item.size)measure([entry]);
      else item.timer=setTimeout(()=>measure([entry]),90);
     }
    });

   scan();
   observer=new MutationObserver(records=>{
    if(scanFrame)return;
    if(records.some(r=>(r.type==="attributes" && r.attributeName?.includes("glass"))||Array.from(r.addedNodes).some(node=>node.nodeType===1&&(node.matches(targets)||node.querySelector(targets)))||Array.from(nodes.keys()).some(el=>!el.isConnected)))scanFrame=requestAnimationFrame(scan);
   });
   observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["data-glass","data-nav-glass"]});
  }
  start();reduce.addEventListener?.("change",start);
  return ()=>{stop();reduce.removeEventListener?.("change",start)};
 },[enabled]);
}
