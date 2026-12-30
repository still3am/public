import "./motion-gradient.css";
import {useEffect,useRef,useState} from "react";

import {createFlowRenderer, DEFAULT, flowChannels, paletteOf} from "@/lib/flowRenderer";

export default function MotionGradient({colors=DEFAULT,motion="flow",speed=1,active=true,pauseWhenCovered=false,className="",style={}}){
 const canvas=useRef(null),settings=useRef(null),wake=useRef(null),phase=useRef(4.6);
 const [ready,setReady]=useState(false),[version,setVersion]=useState(0);
 const palette=paletteOf(colors),key=palette.join("|");
 settings.current={palette,key,motion,speed:Math.max(.35,Math.min(1.6,Number(speed)||1)),active,pauseWhenCovered};
 useEffect(()=>{
  const element=canvas.current;
  let renderer,raf=0,last=0,painted=0,visible=typeof IntersectionObserver==="undefined",disposed=false,lost=false,failed=false;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  let targetKey=settings.current.key,target=flowChannels(settings.current.palette);
  let current=target;
  setReady(false);
  // Allocate the graphics context only when this surface is visible.
  const stop=()=>{if(raf)cancelAnimationFrame(raf);raf=0;last=0;painted=0;};
  let bounds=element.getBoundingClientRect();
  const measure=()=>{bounds=element.getBoundingClientRect();};
  const draw=(dt,animate)=>{
   const {palette,speed}=settings.current;
   if(targetKey!==settings.current.key){
    targetKey=settings.current.key;
    target=flowChannels(palette);
   }
   const blend=animate?1-Math.exp(-dt/1800):1;
   current=current.map((c,i)=>c.map((v,j)=>v+(target[i][j]-v)*blend));
   if(animate)phase.current+=dt*.001*speed;
   const rect=bounds,scale=Math.min(1.25,window.devicePixelRatio||1,1100/Math.max(1,rect.width,rect.height));
   const w=Math.max(1,Math.round(rect.width*scale)),h=Math.max(1,Math.round(rect.height*scale));
   if(element.width!==w||element.height!==h){element.width=w;element.height=h;}
   renderer.draw(phase.current,palette.length,current);
  };
  let covered=false;
  const checkCover=()=>settings.current.pauseWhenCovered&&document.documentElement.hasAttribute("data-public-flow-covered")&&!element.closest("[role=dialog]");
  const tick=now=>{
   raf=0;
   if(disposed||lost||document.hidden||!visible||!settings.current.active||covered)return;
   const animate=settings.current.motion==="flow"&&!reduced.matches;
   // Limit GPU work to 30fps while preserving continuous time.
   if(animate&&painted&&now-painted<32){raf=requestAnimationFrame(tick);return;}
   const dt=last?Math.min(80,now-last):33;last=now;painted=now;
   try{draw(dt,animate);}catch{failed=true;stop();setReady(false);return;}
   if(animate)raf=requestAnimationFrame(tick);
  };
  const resume=()=>{
   stop();
   covered=checkCover();
   const suspended=disposed||document.hidden||!visible||!settings.current.active||covered;
   element.parentElement?.toggleAttribute("data-flow-suspended",suspended);
   if(suspended||lost)return;
   measure();
   if(!bounds.width||!bounds.height){element.parentElement?.setAttribute("data-flow-suspended","");return;}
   if(failed)return;
   if(!renderer){
    try{renderer=createFlowRenderer(element);draw(0,false);setReady(true);}
    catch{failed=true;setReady(false);return;}
   }
   raf=requestAnimationFrame(tick);
  };
  wake.current=resume;
  const onLost=event=>{event.preventDefault();lost=true;stop();setReady(false);};
  const onRestored=()=>{if(!disposed)setVersion(v=>v+1);};
  element.addEventListener("webglcontextlost",onLost);element.addEventListener("webglcontextrestored",onRestored);
  document.addEventListener("visibilitychange",resume);reduced.addEventListener("change",resume);
  const observer=typeof IntersectionObserver!=="undefined"?new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;resume();}):null;
  observer?.observe(element);
  const onCover=()=>{if(checkCover()!==covered)resume();};
  document.addEventListener("public:flow-visibility",onCover);
  const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(resume):null;resize?.observe(element);
  resume();
  return()=>{
   disposed=true;stop();wake.current=null;element.parentElement?.removeAttribute("data-flow-suspended");observer?.disconnect();resize?.disconnect();document.removeEventListener("public:flow-visibility",onCover);
   element.removeEventListener("webglcontextlost",onLost);element.removeEventListener("webglcontextrestored",onRestored);
   document.removeEventListener("visibilitychange",resume);reduced.removeEventListener("change",resume);
   renderer?.dispose();
  };
 },[version]);
 useEffect(()=>{wake.current?.();},[key,motion,speed,active,pauseWhenCovered]);
 return <div aria-hidden="true" data-pause-when-covered={pauseWhenCovered||undefined} className={"public-motion-gradient "+className} style={{pointerEvents:"none",overflow:"hidden",...style}}>
  <div className="motion-gradient-fallback" style={{animationDuration:(24/Math.max(.35,Math.min(1.6,Number(speed)||1)))+"s",animationPlayState:!ready&&active&&motion==="flow"?"running":"paused",position:"absolute",inset:0,backgroundColor:palette[0],backgroundImage:palette.length>3?`linear-gradient(135deg, ${[...palette,palette[0]].join(", ")})`:`radial-gradient(ellipse at 15% 25%, ${palette[1]}, transparent 70%),radial-gradient(ellipse at 85% 80%, ${palette[2]}, transparent 75%)`}}/>
  <canvas ref={canvas} style={{position:"absolute",inset:0,width:"100%",height:"100%",display:"block",opacity:ready?1:0,transition:"opacity .5s ease"}}/>
 </div>;
}
