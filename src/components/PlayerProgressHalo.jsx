import {useId,useLayoutEffect,useRef,useState} from "react";
import {playerHaloPath,playerHaloProgress,playerHaloShouldEase,haloTime} from "@/lib/playerHaloGeometry";

// One measured rounded outline, driven by the same clock as Now Playing.
// No requestAnimationFrame ticker, synthetic progress or audio manipulation.
export default function PlayerProgressHalo({trackId,position,duration,playing}){
 const ref=useRef(null),previous=useRef(null);
 const [geometry,setGeometry]=useState(null);
 const rawId=useId(),gradientId="public-player-progress-"+rawId.replace(/[^a-zA-Z0-9_-]/g,"");
 useLayoutEffect(()=>{
  const surface=ref.current?.parentElement;
  if(!surface)return;
  function measure(){
   const width=surface.clientWidth,height=surface.clientHeight;
   const radius=parseFloat(getComputedStyle(surface).borderTopLeftRadius);
   if(!width||!height)return;
   const path=playerHaloPath(width,height,radius);
   setGeometry(old=>old?.path===path&&old.width===width&&old.height===height?old:{width,height,path});
  }
  measure();
  const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(measure);
  observer?.observe(surface);
  window.addEventListener("resize",measure);
  window.addEventListener("public:rail-motion-settled",measure);
  return ()=>{observer?.disconnect();window.removeEventListener("resize",measure);window.removeEventListener("public:rail-motion-settled",measure)};
 },[]);
 const progress=playerHaloProgress(position,duration);
 const current={trackId,position,duration,playing};
 const ease=playerHaloShouldEase(previous.current,current);
 useLayoutEffect(()=>{previous.current=current},[trackId,position,duration,playing]);
 return <div className="player-dock-mobile-progress player-progress-halo" ref={ref} role="progressbar" aria-label="Song progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.known?Math.floor(progress.percent):undefined} aria-valuetext={progress.known?haloTime(Math.min(duration,position))+" of "+haloTime(duration):"Duration unavailable"} data-smooth={ease?"true":"false"}>
  {geometry?.path&&<svg aria-hidden="true" focusable="false" viewBox={`0 0 ${geometry.width} ${geometry.height}`} preserveAspectRatio="none">
   <defs><linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" className="player-halo-light"/><stop offset="46%" className="player-halo-blue"/><stop offset="100%" className="player-halo-silver"/></linearGradient></defs>
   <path className="player-halo-track" d={geometry.path} pathLength="100" fill="none" vectorEffect="non-scaling-stroke"/>
   <path className="player-halo-played" d={geometry.path} pathLength="100" fill="none" stroke={`url(#${gradientId})`} strokeDasharray={`${progress.percent} 100`} visibility={progress.percent>0?"visible":"hidden"} vectorEffect="non-scaling-stroke"/>
   <path className="player-halo-head" d={geometry.path} pathLength="100" fill="none" strokeDasharray={`${progress.head} 100`} strokeDashoffset={progress.headOffset} visibility={progress.head>0&&progress.percent<100?"visible":"hidden"} vectorEffect="non-scaling-stroke"/>
  </svg>}
 </div>;
}
