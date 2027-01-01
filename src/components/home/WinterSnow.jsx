import {useEffect,useRef,useState} from "react";
import {Snowflake} from "lucide-react";
import {advanceSnowflake,makeSnowflake,snowCount,snowPreference} from "@/lib/winterSnow";
import "./winter-snow.css";

const KEY="public:home-snow";
const QUERY="(prefers-reduced-motion: reduce)";
const readPreference=()=>{try{return snowPreference(window.localStorage.getItem(KEY));}catch{return snowPreference(null);}};
function reducedMotion(){return typeof window!=="undefined"&&window.matchMedia?.(QUERY)?.matches===true;}

/** A single capped canvas; no per-particle React renders or integration requests. */
function SnowCanvas(){
  const ref=useRef(null);
  useEffect(()=>{
    const canvas=ref.current;
    const ctx=canvas?.getContext("2d",{alpha:true});
    if(!canvas||!ctx)return;
    let width=0,height=0,flakes=[],raf=0,last=0,previous=0,stopped=false;
    function resize(){
      const rect=canvas.getBoundingClientRect();
      const w=Math.round(rect.width),h=Math.round(rect.height);
      if(w===width&&h===height)return;
      const oldW=width,oldH=height;
      width=w;height=h;
      const scale=Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(1600000/Math.max(1,w*h)));
      canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
      ctx.setTransform(scale,0,0,scale,0,0);
      if(oldW&&oldH)for(const f of flakes){f.x=f.x*w/oldW;f.y=f.y*h/oldH;}
      const count=snowCount(w,h);
      flakes=flakes.slice(0,count);
      while(flakes.length<count)flakes.push(makeSnowflake(w,h));
    }
    function frame(now){
      raf=0;
      if(stopped||document.hidden)return;
      if(!last||now-last>=33){
        const elapsed=previous?(now-previous)/1000:0;
        last=previous=now;
        ctx.clearRect(0,0,width,height);
        for(const f of flakes){
          advanceSnowflake(f,elapsed,width,height);
          // Fine ice-blue snow reads on both light and dark backgrounds.
          ctx.globalAlpha=f.opacity;
          ctx.fillStyle="#8fb9df";
          ctx.beginPath();ctx.ellipse(f.x,f.y,f.size,f.size*1.28,f.phase,0,Math.PI*2);ctx.fill();
        }
        ctx.globalAlpha=1;
      }
      raf=requestAnimationFrame(frame);
    }
    const resume=()=>{if(raf)cancelAnimationFrame(raf);raf=0;last=previous=0;if(!document.hidden&&!stopped){resize();raf=requestAnimationFrame(frame);}};
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(resize):null;
    observer?.observe(canvas);
    window.addEventListener("resize",resize,{passive:true});
    document.addEventListener("visibilitychange",resume);
    resume();
    return()=>{stopped=true;if(raf)cancelAnimationFrame(raf);observer?.disconnect();window.removeEventListener("resize",resize);document.removeEventListener("visibilitychange",resume);};
  },[]);
  return <canvas className="public-winter-snow" ref={ref} aria-hidden="true"/>;
}

/** Device-local effect; deliberately never changes profile palettes or playback. */
export default function WinterSnow(){
  const [enabled,setEnabled]=useState(readPreference);
  const [reduced,setReduced]=useState(reducedMotion);
  useEffect(()=>{
    const media=window.matchMedia?.(QUERY);
    if(!media)return;
    const changed=()=>setReduced(media.matches);changed();
    if(media.addEventListener)media.addEventListener("change",changed);else media.addListener?.(changed);
    const sync=event=>{if(event.key===KEY)setEnabled(snowPreference(event.newValue));};
    window.addEventListener("storage",sync);
    return()=>{if(media.removeEventListener)media.removeEventListener("change",changed);else media.removeListener?.(changed);window.removeEventListener("storage",sync);};
  },[]);
  function toggle(){
    if(reduced)return;
    const next=!enabled;setEnabled(next);
    try{window.localStorage.setItem(KEY,next?"on":"off");}catch{}
  }
  return <><button type="button" className="public-winter-toggle" aria-label="Snow animation" aria-pressed={enabled&&!reduced} disabled={reduced} title={reduced?"Snow is paused by Reduce Motion":enabled?"Turn off snow":"Turn on snow"} onClick={toggle}><Snowflake size={20} strokeWidth={1.8} aria-hidden="true"/></button>{enabled&&!reduced&&<SnowCanvas/>}</>;
}
