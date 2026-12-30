import {useEffect,useRef} from "react";
import {createFlowRenderer,flowChannels} from "@/lib/flowRenderer";

// One shared Flow surface for the visible swatches. Keep the CSS fallback underneath.
export default function FlowGrid({speed,presets,children}){
 const grid=useRef(null),rate=useRef(speed);
 rate.current=speed;
 useEffect(()=>{
  const root=grid.current;
  if(!root)return;
  const surface=document.createElement("canvas");
  surface.width=160;surface.height=100;
  let renderer,failed=false;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const tiles=Array.from(root.querySelectorAll("canvas")).map((node,i)=>{
   let ctx;try{ctx=node.getContext("2d");}catch{}
   return {node,ctx,channels:flowChannels(presets[i].colors),phase:4.6+i*2.3};
  });
  const visible=new Set();
  let frame=0,previous=0,stopped=false;
  function stop(){if(frame)cancelAnimationFrame(frame);frame=0;previous=0;}
  function canAnimate(tile){return !stopped&&!document.hidden&&!reduced.matches&&visible.has(tile);}
  function fallback(){
   for(const tile of tiles){
    tile.node.style.opacity="0";
    if(tile.node.previousElementSibling)tile.node.previousElementSibling.style.animationPlayState=canAnimate(tile)?"running":"paused";
   }
  }
  function tick(now){
   frame=0;
   if(stopped||document.hidden||!visible.size||failed)return;
   if(!previous||now-previous>=40){
    const elapsed=previous?Math.min(100,now-previous):0;
    previous=now;
    try{
     if(!renderer)renderer=createFlowRenderer(surface);
     for(const tile of visible){
      if(!tile.ctx)continue;
      if(!reduced.matches)tile.phase+=elapsed*.001*(Number(rate.current)||1);
      renderer.draw(tile.phase,3,tile.channels);
      tile.ctx.drawImage(surface,0,0);
      tile.node.style.opacity="1";
      if(tile.node.previousElementSibling)tile.node.previousElementSibling.style.animationPlayState="paused";
     }
    }catch{lost();return;}
   }
   if(!reduced.matches)frame=requestAnimationFrame(tick);
  }
  function wake(){
   stop();
   if(failed){fallback();return;}
   for(const tile of tiles){
    // A 2D context can be unavailable independently of the shared renderer.
    if(tile.node.previousElementSibling)tile.node.previousElementSibling.style.animationPlayState=!tile.ctx&&canAnimate(tile)?"running":"paused";
   }
   if(!stopped&&!document.hidden&&[...visible].some(tile=>tile.ctx))frame=requestAnimationFrame(tick);
  }
  function lost(event){
   event?.preventDefault();failed=true;stop();fallback();
  }
  function restored(){
   if(stopped)return;
   try{renderer?.dispose();}catch{}
   renderer=null;failed=false;wake();
  }
  surface.addEventListener("webglcontextlost",lost);
  surface.addEventListener("webglcontextrestored",restored);
  const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{
   for(const entry of entries){
    const tile=tiles.find(t=>t.node===entry.target);
    if(!tile)continue;
    if(entry.isIntersecting)visible.add(tile);else visible.delete(tile);
   }
   wake();
  }):null;
  tiles.forEach(tile=>observer?observer.observe(tile.node):visible.add(tile));
  document.addEventListener("visibilitychange",wake);
  reduced.addEventListener("change",wake);
  wake();
  return ()=>{
   stopped=true;stop();observer?.disconnect();
   document.removeEventListener("visibilitychange",wake);
   reduced.removeEventListener("change",wake);
   surface.removeEventListener("webglcontextlost",lost);
   surface.removeEventListener("webglcontextrestored",restored);
   try{renderer?.dispose();}catch{}
  };
 },[]);
 return <div ref={grid} className="profile-color-presets">{children}</div>;
}
