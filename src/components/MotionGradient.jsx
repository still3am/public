import "./motion-gradient.css";
import {useEffect,useRef,useState} from "react";

import {createFlowIdentity} from "@/lib/flowVariants";
import {createFlowRenderer, DEFAULT, flowChannels, paletteOf} from "@/lib/flowRenderer";

export default function MotionGradient({colors=DEFAULT,motion="flow",speed=1,active=true,pauseWhenCovered=false,className="",style={}}){
 const [identity]=useState(createFlowIdentity);
 const canvas=useRef(null),settings=useRef(null),wake=useRef(null),phase=useRef(4.6);
 const [ready,setReady]=useState(false),[version,setVersion]=useState(0);
 const palette=paletteOf(colors),key=palette.join("|");
 settings.current={palette,motion,speed:Math.max(.35,Math.min(1.6,Number(speed)||1)),active,pauseWhenCovered};
 useEffect(()=>{
  const element=canvas.current;
  let renderer,raf=0,last=0,painted=0,visible=true,disposed=false,lost=false;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  let current=flowChannels(settings.current.palette),currentSpeed=settings.current.speed;
  setReady(false);
  try{renderer=createFlowRenderer(element,identity);}catch{return;}
  const stop=()=>{if(raf)cancelAnimationFrame(raf);raf=0;last=0;painted=0;};
  let bounds=element.getBoundingClientRect();
  const measure=()=>{bounds=element.getBoundingClientRect();};
  const draw=(dt,animate)=>{
   const {palette,speed}=settings.current;
   const target=flowChannels(palette),blend=animate?1-Math.exp(-dt/1100):1;
   current=current.map((c,i)=>c.map((v,j)=>v+(target[i][j]-v)*blend));
   currentSpeed+=(speed-currentSpeed)*(animate?1-Math.exp(-dt/500):1);
   if(animate)phase.current+=dt*.001*currentSpeed;
   const rect=bounds,scale=Math.min(1.25,window.devicePixelRatio||1,1100/Math.max(1,rect.width,rect.height));
   const w=Math.max(1,Math.round(rect.width*scale)),h=Math.max(1,Math.round(rect.height*scale));
   if(element.width!==w||element.height!==h){element.width=w;element.height=h;}
   renderer.draw(phase.current,palette.length,current);
  };
  const covered=()=>settings.current.pauseWhenCovered&&!element.closest("[role=dialog]")&&!!document.querySelector("[data-public-dialog], [role=dialog][aria-modal=true]");
  const tick=now=>{
   raf=0;
   if(disposed||lost||document.hidden||!visible||!settings.current.active||covered())return;
   const animate=settings.current.motion==="flow"&&!reduced.matches;
   // Limit GPU work to 30fps while preserving continuous time.
   if(animate&&painted&&now-painted<32){raf=requestAnimationFrame(tick);return;}
   const dt=last?Math.min(80,now-last):33;last=now;painted=now;
   draw(dt,animate);
   if(animate)raf=requestAnimationFrame(tick);
  };
  const resume=()=>{stop();measure();if(!disposed&&!lost&&!document.hidden&&visible&&settings.current.active&&!covered())raf=requestAnimationFrame(tick);};
  wake.current=resume;
  const onLost=event=>{event.preventDefault();lost=true;stop();setReady(false);};
  const onRestored=()=>{if(!disposed)setVersion(v=>v+1);};
  element.addEventListener("webglcontextlost",onLost);element.addEventListener("webglcontextrestored",onRestored);
  document.addEventListener("visibilitychange",resume);reduced.addEventListener("change",resume);
  const observer=typeof IntersectionObserver!=="undefined"?new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??true;resume();}):null;
  observer?.observe(element);
  let wasCovered=covered();
  const dialogs=new MutationObserver(()=>{const next=covered();if(next!==wasCovered){wasCovered=next;resume();}});
  if(settings.current.pauseWhenCovered)dialogs.observe(document.body,{childList:true,subtree:true});
  const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(resume):null;resize?.observe(element);
  draw(0,false);setReady(true);resume();
  return()=>{
   disposed=true;stop();wake.current=null;observer?.disconnect();resize?.disconnect();dialogs.disconnect();
   element.removeEventListener("webglcontextlost",onLost);element.removeEventListener("webglcontextrestored",onRestored);
   document.removeEventListener("visibilitychange",resume);reduced.removeEventListener("change",resume);
   renderer.dispose();
  };
 },[version,identity]);
 useEffect(()=>{wake.current?.();},[key,motion,speed,active,pauseWhenCovered]);
 return <div aria-hidden="true" data-flow-variant={identity.variant} className={"public-motion-gradient "+className} style={{pointerEvents:"none",overflow:"hidden",...style}}>
  <div className="motion-gradient-fallback" style={{"--flow-turn":(identity.rotation*180/Math.PI)+"deg","--flow-width":(120+identity.variant*5)+"%","--flow-height":(88+((identity.variant*7)%40))+"%",animationDelay:(-identity.phase)+"s",animationDirection:identity.direction<0?"alternate-reverse":"alternate",animationName:"public-flow-"+identity.variant,animationDuration:(24/Math.max(.35,Math.min(1.6,Number(speed)||1)))+"s",animationPlayState:!ready&&active&&motion==="flow"?"running":"paused",position:"absolute",inset:0,"--flow-a":palette[0],"--flow-b":palette[1],"--flow-c":palette[2],"--flow-d":palette[3]||palette[0],backgroundColor:palette[0],backgroundImage:palette.length>3?`linear-gradient(135deg, ${[...palette,palette[0]].join(", ")})`:`radial-gradient(ellipse at 15% 25%, ${palette[1]}, transparent 70%),radial-gradient(ellipse at 85% 80%, ${palette[2]}, transparent 75%)`}}/>
  <canvas ref={canvas} style={{position:"absolute",inset:0,width:"100%",height:"100%",display:"block",opacity:ready?1:0,transition:"opacity .5s ease"}}/>
 </div>;
}
