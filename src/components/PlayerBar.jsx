import PureBadge from "@/components/PureBadge";
import OverflowText from "@/components/OverflowText";
import {useToast} from '@/components/ui/use-toast';
import {useState,useRef,useEffect} from "react";
import {useLocation} from 'react-router-dom';
import {Play,Pause,SkipBack,SkipForward,Volume2,VolumeX,ListMusic,X,Tv} from "lucide-react";
import {usePlayer} from "@/context/PlayerContext";
import FullScreenPlayer from "@/components/FullScreenPlayer";
import PlaybackSeekSlider from "@/components/PlaybackSeekSlider";
import QueuePanel from "@/components/QueuePanel";
import TrackOptionsMenu from "@/components/track/TrackOptionsMenu";
import {useSidebarCollapsed} from "@/hooks/useSidebarCollapsed";
import {useOfflineCoverUrl} from "@/hooks/useOfflineCoverUrl";
import {useCoverUrl} from "@/hooks/useCoverUrl";
import "./player-dock.css";

const DISMISS_DISTANCE = 90;
const DRAG_THRESHOLD = 12;
const MOBILE_DOCK = "(max-width:767px)";
const smoothStep = t => t*t*(3-2*t);

// Sample a damped spring once per release. CSS runs it on the compositor.
function recoilCurve(strength, velocity){
  const damping=7.6-1.65*strength;
  const frequency=9.2;
  const samples=Array.from({length:49},(_,i)=>{
    if(i===48)return 1;
    const t=i/48;
    const displacement=Math.cos(frequency*t)+(damping+velocity)/frequency*Math.sin(frequency*t);
    return +(1-Math.exp(-damping*t)*displacement).toFixed(5);
  });
  return "linear("+samples.join(",")+")";
}

export default function PlayerBar(){
  const p=usePlayer(),{toast}=useToast(),{collapsed}=useSidebarCollapsed();
  const location=useLocation();
  const [fullOpen,setFullOpen]=useState(false),[queueOpen,setQueueOpen]=useState(false),[coverFailed,setCoverFailed]=useState(false),[dragY,setDragY]=useState(0);
  useEffect(()=>{setFullOpen(false);setQueueOpen(false);},[location.key]);
  const gesture=useRef(null),suppressClickUntil=useRef(0),lastVolume=useRef(.5);
  useEffect(()=>{const handler=event=>toast({title:event.detail,variant:"destructive"});window.addEventListener("player:error",handler);return()=>window.removeEventListener("player:error",handler);},[toast]);
  useEffect(()=>{if(p.volume>0)lastVolume.current=p.volume;},[p.volume]);
  useEffect(()=>{gesture.current=null;setDragY(0);if(!p.currentTrack?.id){setFullOpen(false);setQueueOpen(false);}},[p.currentTrack?.id]);
  const offlineCover=useOfflineCoverUrl(p.currentTrack?.id,p.currentTrack?.cover_art_url),coverUrl=useCoverUrl(offlineCover);
  useEffect(()=>{setCoverFailed(false);const retry=()=>setCoverFailed(false);window.addEventListener("online",retry);return()=>window.removeEventListener("online",retry);},[coverUrl]);

  const {setSwipeLevel}=p;
  const fade=useRef({level:1,frame:0,target:1});
  const [exiting,setExiting]=useState(false);
  const applyLevel=level=>{
    cancelAnimationFrame(fade.current.frame);
    fade.current.frame=0;
    fade.current.following=false;
    fade.current.level=level;
    setSwipeLevel(level);
  };
  // One envelope owns the output, including the final frames of a fast flick.
  const tweenLevel=(target,duration,done)=>{
    const from=fade.current.level;
    const began=performance.now();
    fade.current.following=false;
    fade.current.target=target;
    const tick=now=>{
      const t=Math.max(0,Math.min(1,(now-began)/duration));
      const end=fade.current.target;
      applyLevel(t===1 ? end : from+(end-from)*(end===0 ? 1-(1-smoothStep(t))**1.4 : smoothStep(t)));
      if(t<1)fade.current.frame=requestAnimationFrame(tick);
      else done?.();
    };
    cancelAnimationFrame(fade.current.frame);
    fade.current.frame=requestAnimationFrame(tick);
  };
  // Follow touch samples with a time-based filter instead of stepping between volumes.
  const followLevel=target=>{
    const current=fade.current;
    if(current.frame && current.target===1 && target>current.level)return;
    current.target=target;
    if(current.frame && current.following)return;
    cancelAnimationFrame(current.frame);
    current.following=true;
    let last=performance.now();
    const tick=now=>{
      const remaining=Math.exp(-Math.max(0,now-last)/21);
      last=now;
      const next=current.target+(current.level-current.target)*remaining;
      if(Math.abs(next-current.target)<.003){
        applyLevel(current.target);
        return;
      }
      current.level=next;
      setSwipeLevel(next);
      current.frame=requestAnimationFrame(tick);
    };
    current.frame=requestAnimationFrame(tick);
  };
  const recoverLevel=(duration=220)=>{
    if(fade.current.frame && !fade.current.following && fade.current.target===1)return;
    if(fade.current.level===1)applyLevel(1);
    else tweenLevel(1,duration);
  };
  useEffect(()=>{
    const reset=()=>{setExiting(false);gesture.current=null;setDragY(0);applyLevel(1);};
    reset();
    const mobile=window.matchMedia(MOBILE_DOCK);
    mobile.addEventListener?.("change",reset);
    window.addEventListener("blur",reset);
    document.addEventListener("visibilitychange",reset);
    return ()=>{
      mobile.removeEventListener?.("change",reset);
      window.removeEventListener("blur",reset);
      document.removeEventListener("visibilitychange",reset);
      applyLevel(1);
    };
  },[setSwipeLevel,p.currentTrack?.id,p.isPlaying,p.muted]);
  const cancelGesture=()=>{
    const pull=gesture.current;
    let recovery=220;
    if(pull?.moved){
      const strength=Math.min(1,Math.abs(pull.dy || 0)/DISMISS_DISTANCE);
      const speed=Math.min(1,Math.abs(pull.velocity || 0)/1.2) * (pull.velocity<0 ? 1 : .75)
        * Math.exp(-(performance.now()-pull.time)/85);
      const style=pull.dock.style;
      const settle=Math.round(320+130*strength-48*speed);
      style.setProperty("--recoil-time",settle+"ms");
      // Recover gain around the first crossing, before the visual spring settles.
      recovery=Math.round(settle*.53);
      style.setProperty("--gain-return",recovery+"ms");
      const direction=Math.sign(pull.velocity*pull.dy);
      if(window.CSS?.supports("transition-timing-function","linear(0,1)")){
        style.setProperty("--recoil-curve",recoilCurve(strength,4*speed*direction));
      }
    }
    if(gesture.current?.moved)suppressClickUntil.current=Date.now()+350;
    gesture.current=null;
    setDragY(0);
    recoverLevel(recovery);
  };
  const touchStart=event=>{
    if(exiting || !window.matchMedia(MOBILE_DOCK).matches)return;
    // A vertical side capsule is a control rail, not a swipe-to-dismiss panel.
    const mobileEdge=event.currentTarget.closest(".public-app")?.querySelector(".mobile-tab-bar")?.dataset.mobileDocked;
    if(mobileEdge==="left"||mobileEdge==="right")return;
    if(event.touches.length!==1){cancelGesture();return;}
    suppressClickUntil.current=0;
    const control=event.target.closest?.("button,a,input,[role=slider]");
    if(control&&!control.classList.contains("player-dock-track"))return;
    const touch=event.touches[0];
    gesture.current={x:touch.clientX,y:touch.clientY,moved:false,
      dock:event.currentTarget,time:performance.now(),dy:0,velocity:0,offset:0};
  };
  const touchMove=event=>{
    const start=gesture.current;if(!start)return;
    if(event.touches.length!==1){cancelGesture();return;}
    const touch=event.touches[0],dx=touch.clientX-start.x,dy=touch.clientY-start.y;
    if(!start.moved&&Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)){suppressClickUntil.current=Date.now()+350;cancelGesture();return;}
    if(Math.abs(dy)<DRAG_THRESHOLD&&!start.moved)return;
    // Pick up an interrupted return at its visible position.
    if(!start.moved && start.dock.getAnimations?.().some(a=>a.transitionProperty==="transform")){
      start.offset=new DOMMatrixReadOnly(getComputedStyle(start.dock).transform).m42;
    }
    const now=performance.now();
    const elapsed=Math.max(1,now-start.time);
    const velocity=(dy-start.dy)/Math.max(8,elapsed);
    const weight=1-Math.exp(-elapsed/16);
    start.velocity=start.moved ? start.velocity+weight*(velocity-start.velocity) : velocity;
    start.time=now;
    start.dy=dy;
    start.moved=true;
    const distance=Math.max(0,dy-DRAG_THRESHOLD);
    const progress=Math.min(1,distance/(DISMISS_DISTANCE-DRAG_THRESHOLD));
    if(p.isPlaying && !p.muted && p.volume>0){
      // Re-grabbing during recovery should never create a sudden volume spike.
      const target=(1-smoothStep(progress))**1.25;
      followLevel(target);
    }
    // Ease into motion after the dead zone, then resist overtravel.
    const carry=start.offset*Math.exp(-Math.max(0,Math.abs(dy)-DRAG_THRESHOLD)/18);
    setDragY(carry+(dy<0 ? -28*Math.tanh(Math.max(0,-dy-DRAG_THRESHOLD)/46)
      : 54*progress+12*Math.tanh(Math.max(0,dy-DISMISS_DISTANCE)/32)));
  };
  const touchEnd=event=>{
    const start=gesture.current;
    if(!start)return;
    // A quick flick may finish between two touchmove events.
    const last=event.changedTouches[0];
    if(!last || event.touches.length){cancelGesture();return;}
    const dy=last.clientY-start.y,dx=last.clientX-start.x;
    if(Math.abs(dx)>=Math.abs(dy) || (!start.moved && Math.abs(dy)<DRAG_THRESHOLD)){
      cancelGesture();return;
    }
    start.moved=true;
    if(dy>=DISMISS_DISTANCE){
      gesture.current=null;
      suppressClickUntil.current=Date.now()+350;
      setExiting(true);
      const audible=p.isPlaying && !p.muted && p.volume>0;
      tweenLevel(audible ? 0 : 1,265,()=>{
        p.clearQueue();
        applyLevel(1);
        setDragY(0);
        setExiting(false);
      });
      return;
    }else if(dy < -50){window.dispatchEvent(new CustomEvent("public:player-tip-used",{detail:"expand"}));setFullOpen(true);}
    cancelGesture();
  };
  const toggleMute=()=>{
    if(p.muted||p.volume===0){if(p.volume===0)p.setVolume(lastVolume.current||.5);p.setMuted(false);}
    else p.setMuted(true);
  };

  if(!p.currentTrack)return null;
  const track=p.currentTrack;
  const percent=p.duration>0?Math.max(0,Math.min(100,(p.position||0)/p.duration*100)):0;
  const upcoming=Math.max(0,(p.queue?.length||0)-(p.currentIndex||0)-1);
  const volumePercent=Math.round(Math.max(0,Math.min(1,p.muted?0:Number(p.volume)||0))*100);
  const queueLabel=upcoming===1?"1 song up next":upcoming+" songs up next";
  const playLabel=p.isPlaying?"Pause":"Play";

  const visualFade=smoothStep(Math.max(0,Math.min(1,dragY/54)));
  return <>
    <section aria-label="Music player" className="player-surface player-dock player-bar-mobile-bottom" data-exiting={exiting} data-collapsed={collapsed} data-dragging={!!dragY}
      style={{"--player-sidebar-width":collapsed?"76px":"256px","--dock-drag":dragY+"px","--dock-fade":visualFade}}
      onTouchStart={touchStart} onTouchMove={touchMove} onTouchEnd={touchEnd} onTouchCancel={cancelGesture}
      onClickCapture={event=>{if(Date.now()<suppressClickUntil.current){event.preventDefault();event.stopPropagation();}}}>
      <div className="player-dock-mobile-progress" aria-hidden="true"><span style={{width:percent+"%"}}/></div>
      <div className="player-dock-layout">
        <button type="button" className="player-dock-track" data-player-tip="expand" onClick={()=>{window.dispatchEvent(new CustomEvent("public:player-tip-used",{detail:"expand"}));setFullOpen(true);}} aria-label="Open Now Playing" title={[track.title,track.artist||track.uploader_name].filter(Boolean).join(" · ")} aria-description={[track.title,track.artist||track.uploader_name].filter(Boolean).join(" · ")} aria-haspopup="dialog" aria-expanded={fullOpen}>
          <span key={track.id} className="player-dock-art">{coverUrl&&!coverFailed?<img src={coverUrl} alt="" onError={()=>setCoverFailed(true)}/>:<ListMusic size={21}/>}</span>
          <span className="player-dock-meta">
            <span className="player-dock-title"><span><OverflowText text={track.title||"Untitled song"}/></span>{track.explicit&&<span className="player-dock-explicit" aria-label="Explicit">E</span>}<span className="player-dock-pure"><PureBadge compact/></span></span>
            <span className="player-dock-artist"><OverflowText text={track.artist||track.uploader_name||"Unknown artist"}/></span>
          </span>
        </button>

        <div className="player-dock-mobile-controls">{p.device?.kind==='tv'&&<button type="button" className="player-dock-button player-tv-connected" aria-label={p.device.connected?'Connected to Public TV. Open Connect':'Reconnecting to Public TV. Open Connect'} title={p.device.connected?'Connected to Public TV':'Reconnecting to Public TV'} onClick={()=>window.dispatchEvent(new Event('public:open-connect'))}><Tv size={19}/><i aria-hidden="true" data-connected={p.device.connected}/></button>}
          <button type="button" className="player-dock-button player-dock-play" onClick={p.togglePlay} aria-label={playLabel}>{p.isPlaying?<Pause size={21} fill="currentColor"/>:<Play size={21} fill="currentColor"/>}</button>
          <button type="button" className="player-dock-button" onClick={p.next} aria-label="Next"><SkipForward size={21} fill="currentColor"/></button>
        </div>

        <div className="player-dock-center">
          <div className="player-dock-seek"><PlaybackSeekSlider key={track.id} position={p.position} duration={p.duration} onSeek={p.seek}/></div>
          <div className="player-dock-transport">
            <button type="button" className="player-dock-button" onClick={p.prev} aria-label="Previous"><SkipBack size={20} fill="currentColor"/></button>
            <button type="button" className="player-dock-button player-dock-play" onClick={p.togglePlay} aria-label={playLabel}>{p.isPlaying?<Pause size={20} fill="currentColor"/>:<Play size={20} fill="currentColor"/>}</button>
            <button type="button" className="player-dock-button" onClick={p.next} aria-label="Next"><SkipForward size={20} fill="currentColor"/></button>
          </div>
        </div>

        <div className="player-dock-tools">{p.device?.kind==='tv'&&<button type="button" className="player-dock-button player-tv-connected" aria-label={p.device.connected?'Connected to Public TV. Open Connect':'Reconnecting to Public TV. Open Connect'} title={p.device.connected?'Connected to Public TV':'Reconnecting to Public TV'} onClick={()=>window.dispatchEvent(new Event('public:open-connect'))}><Tv size={19}/><i aria-hidden="true" data-connected={p.device.connected}/></button>}
          <div className="player-dock-volume">
            <button type="button" className="player-dock-button" onClick={toggleMute} aria-label={p.muted||p.volume===0?"Unmute":"Mute"} aria-pressed={p.muted||p.volume===0}>{p.muted||p.volume===0?<VolumeX size={18}/>:<Volume2 size={18}/>}</button>
            <input type="range" min={0} max={1} step={.01} value={p.muted?0:p.volume} onChange={event=>{const level=Number(event.target.value);p.setVolume(level);if(level>0&&p.muted)p.setMuted(false);}} disabled={p.device?.kind==='tv'&&!p.device.connected} aria-label="Volume" title={volumePercent+"%"} style={{"--volume-fill":volumePercent+"%"}} aria-valuetext={volumePercent+" percent"}/>
          </div>
          <button type="button" className="player-dock-button player-dock-queue" onClick={()=>setQueueOpen(true)} aria-label="Queue" aria-description={queueLabel} aria-expanded={queueOpen} aria-haspopup="dialog" title={queueLabel}><ListMusic size={20}/>{upcoming>0&&<i aria-hidden="true"/>}</button>
          <span className="player-dock-options"><TrackOptionsMenu track={track} size={19} buttonClassName="player-dock-button" /></span>
          <button type="button" className="player-dock-button player-dock-close" onClick={p.clearQueue} aria-label="Close player" title="Close player and clear queue" aria-description="Clears the current queue"><X size={17}/></button>
        </div>
      </div>
    </section>
    {fullOpen&&<FullScreenPlayer onClose={()=>setFullOpen(false)}/>}
    {queueOpen&&<div className="fixed inset-0 z-50"><QueuePanel open={queueOpen} onClose={()=>setQueueOpen(false)}/></div>}
  </>;
}