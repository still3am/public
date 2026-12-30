import {useEffect,useRef,useState} from "react";
import {useCoverUrl} from "@/hooks/useCoverUrl";
import {profileMediaKind,mediaRectVisible,profileMediaCanAnimate,fallbackPoster} from "@/lib/profileMediaPresentation";

// Remount only when the actual media changes, so old decode/play promises and
// errors cannot hide a newly selected profile's poster or clip.
export default function ProfileMedia(props){
 const {src,mobileSrc,videoSrc,gifSrc}=props;
 return <MediaAsset key={JSON.stringify([src,mobileSrc,videoSrc,gifSrc])} {...props}/>;
}
function FrozenPoster({src,load,alt,onError}){
 const canvas=useRef(null),drawn=useRef(false);
 useEffect(()=>{if(!src||!load||drawn.current)return;let current=true;const img=new Image();img.onload=()=>{if(!current||!canvas.current)return;try{const scale=Math.min(1,640/Math.max(img.naturalWidth,img.naturalHeight));canvas.current.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.current.height=Math.max(1,Math.round(img.naturalHeight*scale));canvas.current.getContext('2d').drawImage(img,0,0,canvas.current.width,canvas.current.height);drawn.current=true;}catch{onError?.();}finally{img.onload=null;img.onerror=null;img.src='';}};img.onerror=event=>{if(current)onError?.(event);};img.src=src;return()=>{current=false;img.onload=null;img.onerror=null;img.src='';};},[src,load]);
 return <canvas ref={canvas} role={alt?"img":undefined} aria-label={alt||undefined} aria-hidden={!alt} style={{display:"block",width:"100%",height:"100%",objectFit:"cover"}}/>;
}
const gifUrl=value=>typeof value==='string'&&(/\.gif(?:[?#]|$)/i.test(value)||/^data:image\/gif[;,]/i.test(value));
function MediaAsset({src,videoSrc="",gifSrc="",mobileSrc="",motion=true,active=true,className="",style={},onError=undefined,alt=""}){
 const host=useRef(null),video=useRef(null),intersection=useRef(false),alive=useRef(true);
 const [intersecting,setIntersecting]=useState(false),[visible,setVisible]=useState(false),[reduced,setReduced]=useState(true),[failed,setFailed]=useState(false),[autoplayBlocked,setAutoplayBlocked]=useState(false),[motionReady,setMotionReady]=useState(false),[posterMode,setPosterMode]=useState("preferred");
 const poster=useCoverUrl(src),mobile=useCoverUrl(mobileSrc),gifSource=gifSrc||(gifUrl(src)?src:""),kind=profileMediaKind(videoSrc,gifSource);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  const query=window.matchMedia("(prefers-reduced-motion: reduce)"),connection=navigator.connection;
  const update=()=>setReduced(query.matches||!!connection?.saveData);update();
  if(query.addEventListener)query.addEventListener("change",update);else query.addListener?.(update);
  connection?.addEventListener?.("change",update);
  return()=>{if(query.removeEventListener)query.removeEventListener("change",update);else query.removeListener?.(update);connection?.removeEventListener?.("change",update);};
 },[]);
 useEffect(()=>{
  const el=host.current;if(!el)return;let observer,frame=0;
  const update=()=>{setVisible(!document.hidden);const rect=el.getBoundingClientRect();setIntersecting(intersection.current&&mediaRectVisible(rect,innerWidth,innerHeight));};
  const fallback=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{intersection.current=mediaRectVisible(el.getBoundingClientRect(),innerWidth,innerHeight);update();});};
  if(typeof IntersectionObserver!=="undefined"){observer=new IntersectionObserver(entries=>{const entry=entries.find(e=>e.target===el);if(!entry)return;intersection.current=entry.isIntersecting&&entry.intersectionRatio>0;update();},{threshold:[0,.01]});observer.observe(el);}
  else{fallback();window.addEventListener("scroll",fallback,true);window.addEventListener("resize",fallback);}
  const visibility=()=>{if(observer)update();else fallback();};
  update();document.addEventListener("visibilitychange",visibility);
  return()=>{observer?.disconnect();cancelAnimationFrame(frame);window.removeEventListener("scroll",fallback,true);window.removeEventListener("resize",fallback);document.removeEventListener("visibilitychange",visibility);};
 },[]);
 const animate=profileMediaCanAnimate({motion,active,reduced,intersecting,visible,failed}),play=kind==="video"&&animate;
 useEffect(()=>{
  if(!animate){setMotionReady(false);setAutoplayBlocked(false);}
  const el=video.current;if(!el||!play)return;
  el.muted=true;el.defaultMuted=true;el.playsInline=true;let current=true;
  const rejected=error=>{if(!current||!alive.current||error?.name==="AbortError")return;if(error?.name==="NotAllowedError")setAutoplayBlocked(true);else setFailed(true);};
  try{el.play()?.then(()=>{if(current&&alive.current)setAutoplayBlocked(false);}).catch(rejected);}catch(error){rejected(error);}
  return()=>{current=false;el.pause();};
 },[animate,play,videoSrc]);
 function retryAnimation(){
  const el=video.current;if(!autoplayBlocked||!play||!el)return;el.muted=true;
  try{el.play()?.then(()=>{if(alive.current&&video.current===el)setAutoplayBlocked(false);}).catch(()=>{});}catch{}
 }
 function posterError(event){
  const fallback=fallbackPoster({mode:posterMode,mobileViewport:!freezePoster&&!!mobile&&!gifUrl(mobileSrc)&&window.matchMedia("(max-width:767px)").matches,poster,mobile});
  if(fallback){setPosterMode(fallback);return;}
  onError?.(event);
 }
 const imageSrc=posterMode==="mobile"?mobile:poster||mobile;
 const freezePoster=!!(imageSrc&&((posterMode==="mobile"?gifUrl(mobileSrc)||!!gifSource&&mobileSrc===gifSource:gifUrl(src)||!!gifSource&&src===gifSource)||!poster&&gifUrl(mobileSrc)));
 const freezeSrc=posterMode==="mobile"?mobile:poster||mobile;
 const overlayStyle={position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",pointerEvents:"none",opacity:motionReady?1:0,transition:reduced?"none":"opacity 160ms ease-out"};
 return <span onPointerDown={retryAnimation} onKeyDown={event=>{if(event.key==="Enter"||event.key===" ")retryAnimation();}} ref={host} className={"public-profile-media "+className} style={{display:"block",position:"relative",overflow:"hidden",...style}}>
  {freezePoster?<FrozenPoster key={freezeSrc} src={freezeSrc} load={intersecting&&visible} alt={alt} onError={posterError}/>:<picture style={{display:"block",width:"100%",height:"100%"}}>{posterMode==="preferred"&&poster&&mobile&&mobile!==poster&&!gifUrl(mobileSrc)&&<source media="(max-width:767px)" srcSet={mobile}/>}<img key={posterMode+":"+imageSrc} src={imageSrc||undefined} alt={alt} onError={posterError} style={{display:"block",width:"100%",height:"100%",objectFit:"cover"}}/></picture>}
  {kind==="gif"&&animate&&<img src={gifSource} alt="" aria-hidden="true" onLoad={()=>setMotionReady(true)} onError={()=>{setMotionReady(false);setFailed(true);}} style={overlayStyle}/>}
  {play&&<video ref={video} src={videoSrc} poster={poster||undefined} muted loop playsInline preload="metadata" aria-hidden="true" tabIndex={-1} onPlaying={()=>setMotionReady(true)} onError={()=>{setMotionReady(false);setFailed(true);}} style={overlayStyle}/>}
 </span>;
}
