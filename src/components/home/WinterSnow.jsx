import {useEffect,useRef,useState} from "react";
import {Snowflake} from "lucide-react";
import {advanceSnowflake,makeSnowflake,snowCount,snowPreference,paintSnowflake,stirSnow,liftSnow,sweepSnow,addPowderTrail,advancePowder,snowbankCut,snowbankFill} from "@/lib/winterSnow";
import "./winter-snow.css";

const KEY="public:home-snow";
const QUERY="(prefers-reduced-motion: reduce)";
const readPreference=()=>{try{return snowPreference(window.localStorage.getItem(KEY));}catch{return snowPreference(null);}};
function reducedMotion(){return typeof window!=="undefined"&&window.matchMedia?.(QUERY)?.matches===true;}

/** A single capped canvas; no per-particle React renders or integration requests. */
function SnowCanvas({riseOnMount=false}){
  const ref=useRef(null);
  useEffect(()=>{
    const canvas=ref.current;
    const ctx=canvas?.getContext("2d",{alpha:true});
    if(!canvas||!ctx)return;
    let width=0,height=0,flakes=[],raf=0,last=0,previous=0,stopped=false;
    let lastPointer=null,lastTouch=null,lastBrush=0,riseTimer=0;
    const powder=[],plowed=new Map();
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
    function visibleCaps(){
      return Array.from(document.querySelectorAll(".public-app .public-nav-snowcap")).filter(el=>{
        const r=el.getBoundingClientRect(),s=getComputedStyle(el);
        return r.width>0&&r.height>0&&s.display!=="none"&&s.visibility!=="hidden"&&el.parentElement?.closest("[aria-hidden=true]")==null;
      });
    }
    function localBox(el){
      const rect=el.getBoundingClientRect(),c=canvas.getBoundingClientRect();
      return {x:rect.left-c.left,y:rect.top-c.top,width:rect.width,height:rect.height};
    }
    function disturb(clientX,clientY,prior,mouse=false){
      if(document.hidden||stopped||!width)return;
      const rect=canvas.getBoundingClientRect(),x=clientX-rect.left,y=clientY-rect.top;
      const startX=prior?prior.x-rect.left:x,startY=prior?prior.y-rect.top:y;
      const distance=Math.hypot(x-startX,y-startY);
      if(distance>.5)sweepSnow(flakes,startX,startY,x,y,mouse?56:82);
      else stirSnow(flakes,x,y,0,0,mouse?48:70);
      if(!mouse||distance>3)addPowderTrail(powder,startX,startY,x,y,!mouse);
      const now=performance.now();
      if(!mouse&&now-lastBrush>55){
        const hit=visibleCaps().map(el=>({el,box:localBox(el)})).find(({box:b})=>x>=b.x-7&&x<=b.x+b.width+7&&y>=b.y-9&&y<=b.y+b.height+7);
        if(hit){
          lastBrush=now;
          const {el,box}=hit,cut=snowbankCut(plowed.get(el),x-box.x,box.width,now);
          if(cut){
            plowed.set(el,cut);
            el.setAttribute("data-snow-plowed","");
            el.style.setProperty("--snow-cut-left",cut.left+"px");
            el.style.setProperty("--snow-cut-right",cut.right+"px");
            el.style.setProperty("--snow-cut-fill",".09");
          }
          liftSnow(flakes,{x:Math.max(box.x,x-18),y:box.y,width:Math.min(36,box.width)},7);
          addPowderTrail(powder,x-8,y,x+8,y-11,true);
        }
      }
    }
    const onPointer=event=>{
      if(event.pointerType==="touch"||event.isPrimary===false)return;
      const prior=event.type==="pointerdown"?null:lastPointer;
      disturb(event.clientX,event.clientY,prior,event.pointerType==="mouse"&&event.buttons===0);
      lastPointer={x:event.clientX,y:event.clientY};
    };
    const resetPointer=()=>{lastPointer=null;};
    const onTouch=event=>{
      if(event.touches.length!==1){lastTouch=null;return;}
      const touch=event.touches[0],prior=event.type==="touchstart"?null:lastTouch;
      disturb(touch.clientX,touch.clientY,prior);
      lastTouch={x:touch.clientX,y:touch.clientY};
    };
    const resetTouch=()=>{lastTouch=null;};
    function clearPlow(el){
      el.removeAttribute("data-snow-plowed");
      el.style.removeProperty("--snow-cut-left");el.style.removeProperty("--snow-cut-right");el.style.removeProperty("--snow-cut-fill");
      plowed.delete(el);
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
          paintSnowflake(ctx,f);
        }
        for(let i=powder.length-1;i>=0;i--){
          const grain=powder[i];
          if(!advancePowder(grain,elapsed)){powder.splice(i,1);continue;}
          ctx.globalAlpha=grain.opacity*Math.pow(1-grain.age/grain.life,.75);
          ctx.fillStyle=i%4===0?"#e9f4ff":"#91bee6";
          ctx.beginPath();ctx.ellipse(grain.x,grain.y,grain.size,grain.size*.85,0,0,Math.PI*2);ctx.fill();
        }
        for(const [el,cut] of plowed){
          const fill=snowbankFill(now-cut.touched);
          if(fill>=1||!el.isConnected)clearPlow(el);
          else el.style.setProperty("--snow-cut-fill",String(fill));
        }
        ctx.globalAlpha=1;
      }
      raf=requestAnimationFrame(frame);
    }
    const resume=()=>{resetPointer();resetTouch();powder.length=0;for(const el of plowed.keys())clearPlow(el);if(raf)cancelAnimationFrame(raf);raf=0;last=previous=0;if(!document.hidden&&!stopped){resize();raf=requestAnimationFrame(frame);}};
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(resize):null;
    observer?.observe(canvas);
    window.addEventListener("resize",resize,{passive:true});
    document.addEventListener("visibilitychange",resume);
    const options={passive:true,capture:true};
    window.addEventListener("pointermove",onPointer,options);
    window.addEventListener("pointerdown",onPointer,options);
    window.addEventListener("pointercancel",resetPointer,options);
    window.addEventListener("blur",resetPointer);
    window.addEventListener("touchstart",onTouch,options);
    window.addEventListener("touchmove",onTouch,options);
    window.addEventListener("touchend",resetTouch,options);
    window.addEventListener("touchcancel",resetTouch,options);
    resume();
    if(riseOnMount){
      canvas.setAttribute("data-snow-rising","");
      const dock=visibleCaps().sort((a,b)=>b.getBoundingClientRect().width-a.getBoundingClientRect().width)[0];
      if(dock)liftSnow(flakes,localBox(dock),12);
      riseTimer=window.setTimeout(()=>canvas.removeAttribute("data-snow-rising"),2600);
    }
    return()=>{
      stopped=true;if(raf)cancelAnimationFrame(raf);clearTimeout(riseTimer);observer?.disconnect();
      canvas.removeAttribute("data-snow-rising");powder.length=0;for(const el of plowed.keys())clearPlow(el);
      window.removeEventListener("resize",resize);document.removeEventListener("visibilitychange",resume);
      window.removeEventListener("pointermove",onPointer,options);window.removeEventListener("pointerdown",onPointer,options);
      window.removeEventListener("pointercancel",resetPointer,options);window.removeEventListener("blur",resetPointer);
      window.removeEventListener("touchstart",onTouch,options);window.removeEventListener("touchmove",onTouch,options);
      window.removeEventListener("touchend",resetTouch,options);window.removeEventListener("touchcancel",resetTouch,options);
    };
  },[riseOnMount]);
  return <canvas className="public-winter-snow" ref={ref} aria-hidden="true"/>;
}

/** Device-local effect; deliberately never changes profile palettes or playback. */
export default function WinterSnow(){
  const [enabled,setEnabled]=useState(readPreference);
  const [reduced,setReduced]=useState(reducedMotion);
  const [riseOnMount,setRiseOnMount]=useState(false);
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
    const next=!enabled;setRiseOnMount(next);setEnabled(next);
    try{window.localStorage.setItem(KEY,next?"on":"off");}catch{}
  }
  return <><button type="button" className="public-winter-toggle" aria-label="Snow animation" aria-pressed={enabled&&!reduced} disabled={reduced} title={reduced?"Snow is paused by Reduce Motion":enabled?"Turn off snow":"Turn on snow"} onClick={toggle}><Snowflake size={20} strokeWidth={1.8} aria-hidden="true"/></button>{enabled&&!reduced&&<SnowCanvas riseOnMount={riseOnMount}/>}</>;
}
