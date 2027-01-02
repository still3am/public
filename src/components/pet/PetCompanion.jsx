import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {createPortal} from "react-dom";
import {useAuth} from "@/lib/AuthContext";
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogTrigger} from "@/components/ui/dialog";
import {PetArt,EggArt} from "./PetArt";
import {PET_EVENT,PET_DEFAULT,PET_KINDS,legacyPetSeed,petTraits,petKey,normalizePet,hatchMysteryPet,petRunway,petDragPosition,petPatrolDelay,petReaction,petTapIntent,petRestDelay,petPlaybackChanged,petPatrolSeconds} from "@/lib/publicPet";
import "./pet.css";
import "./pet-panel.css";
import "./pet-motion.css";

const empty=()=>null;
const volatile=new Map();
function subscribe(fn){
 window.addEventListener(PET_EVENT,fn);window.addEventListener("storage",fn);window.addEventListener("account:cleared",fn);
 return ()=>{window.removeEventListener(PET_EVENT,fn);window.removeEventListener("storage",fn);window.removeEventListener("account:cleared",fn);};
}
if(typeof window!=="undefined")window.addEventListener("account:cleared",()=>volatile.clear());
function canRead(uid){
 if(!petKey(uid))return false;
 try{const active=localStorage.getItem("public:active-account");return active===uid;}catch{return true;}
}
function read(uid){
 const key=petKey(uid);if(!key||!canRead(uid))return null;
 if(volatile.has(key))return volatile.get(key);
 try{return localStorage.getItem(key);}catch{return null;}
}
function usePet(uid){
 const raw=useSyncExternalStore(subscribe,()=>read(uid),empty),pet=normalizePet(raw,legacyPetSeed(uid));
 function save(next){
  const key=petKey(uid),safe=normalizePet(next,legacyPetSeed(uid));
  if(!key||!safe||!canRead(uid))return false;
  const value=JSON.stringify(safe);
  try{localStorage.setItem(key,value);volatile.delete(key);}catch{volatile.set(key,value);}
  window.dispatchEvent(new Event(PET_EVENT));return true;
 }
 function returnToEgg(){
  const key=petKey(uid);if(!key||!canRead(uid))return false;
  try{localStorage.removeItem(key);volatile.delete(key);}catch{volatile.set(key,null);}
  window.dispatchEvent(new Event(PET_EVENT));return true;
 }
 return {pet,save,returnToEgg,temporary:volatile.has(petKey(uid))};
}
export function PetEggButton({uid}){
 const {user}=useAuth(),account=user?.id===uid&&!user?.disabled&&!user?.is_blocked?uid:null;
 const {pet,save,returnToEgg,temporary}=usePet(account);
 const [open,setOpen]=useState(false),[name,setName]=useState(PET_DEFAULT),[hatching,setHatching]=useState(false),[message,setMessage]=useState(""),[confirmReset,setConfirmReset]=useState(false);
 const timer=useRef(null),stageTimer=useRef(null),stageTaps=useRef(0),stageLast=useRef(0);
 const [stageReaction,setStageReaction]=useState(null);
 useEffect(()=>()=>{clearTimeout(timer.current);clearTimeout(stageTimer.current);},[]);
 useEffect(()=>{setOpen(false);setHatching(false);setStageReaction(null);clearTimeout(timer.current);clearTimeout(stageTimer.current);stageLast.current=0;stageTaps.current=0;},[account]);
 if(!account)return null;
 const changeOpen=value=>{setOpen(value);setMessage("");setConfirmReset(false);clearTimeout(stageTimer.current);setStageReaction(null);stageLast.current=0;if(value){setName(pet?.name||PET_DEFAULT);}else{clearTimeout(timer.current);setHatching(false);}};
 const hatch=()=>{
  if(pet||hatching)return;
  const next=hatchMysteryPet();
  if(!save(next)){setMessage("Your companion couldn't hatch. Reopen your profile after signing in.");return;}
  setName(next.name);const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;setHatching(!reduced);clearTimeout(timer.current);if(!reduced)timer.current=setTimeout(()=>setHatching(false),1520);
 };
 const playOnStage=(event,forced)=>{if(!pet||hatching)return;const now=performance.now(),intent=forced==="double"||event?.detail===2?"double":petTapIntent(stageLast.current,now);stageLast.current=intent==="tap"?now:0;const tick=++stageTaps.current;clearTimeout(stageTimer.current);setStageReaction({kind:petReaction(pet.seed,tick,intent),tick});stageTimer.current=setTimeout(()=>setStageReaction(null),1320);};
 const rename=()=>{if(pet&&save({...pet,name})){setMessage("Name saved.");}else setMessage("Your name couldn't be saved.");};
 return <Dialog open={open} onOpenChange={changeOpen}>
  <DialogTrigger asChild><button type="button" className="public-pet-egg-button" aria-label={pet?"Manage your PUBLIC pet":"Hatch a PUBLIC pet"} title={pet?"Your companion":"Hatch a companion"}><EggArt/></button></DialogTrigger>
  <DialogContent className="public-pet-dialog public-pet-v2" aria-label="Your companion">
   <header className="public-pet-header">
    <span className="public-pet-eyebrow">PUBLIC. <span>PETS</span></span>
    <DialogTitle>{hatching?"It’s hatching…":pet?pet.name:"A mystery egg."}</DialogTitle>
    <DialogDescription>{hatching?"A little friend is waking up.":pet?"Your listening companion.":"Who’s waiting inside?"}</DialogDescription>
   </header>
   <div className="public-pet-stage" data-hatching={hatching?"true":"false"} data-hatched={!!pet&&!hatching} style={{"--pet-accent":pet&&!hatching?petTraits(pet.kind,pet.seed).eye:"#b5d7ec"}}>
    <span className="public-pet-stage-ring" aria-hidden="true"/><span className="public-pet-stage-sparkle" aria-hidden="true">✦</span><span className="public-pet-stage-sparkle second" aria-hidden="true">✧</span>
    <div className="public-pet-stage-top" aria-hidden="true"><span className="public-pet-stage-tag"><i/>{pet&&!hatching?PET_KINDS[pet.kind].label:"Mystery egg"}</span><span className="public-pet-stage-mark">P.</span></div>
    {pet?<button type="button" className="public-pet-stage-play" aria-label={"Play with "+pet.name} disabled={hatching} onClick={playOnStage} onDoubleClick={()=>playOnStage(null,"double")} data-reaction={stageReaction?.kind||"none"} data-species={pet.kind}>
      <span className="public-pet-actor" key={stageReaction?.tick||0}><PetArt kind={pet.kind} seed={pet.seed}/></span>{stageReaction&&<PetReactionBurst key={stageReaction.tick} reaction={stageReaction.kind}/>}
    </button>:<EggArt className="public-pet-large-egg"/>}
    {hatching&&<div className="public-pet-hatch-shell" aria-hidden="true">
     <span className="public-pet-hatch-half first"><EggArt/></span><span className="public-pet-hatch-half second"><EggArt/></span>
     <span className="public-pet-hatch-glint"/><span className="public-pet-hatch-dust">{["✦","·","✧","·","✦","·"].map((symbol,i)=><i key={i} style={{"--hatch-x":([0,-40,35,-60,58,15][i])+"px","--hatch-y":([-43,-31,-32,8,8,-56][i])+"px","--hatch-spin":(i%2?24:-24)+"deg","--hatch-wait":(i*34)+"ms"}}>{symbol}</i>)}</span>
    </div>}
    <span className="public-pet-stage-caption" aria-hidden="true">{hatching?"Waking up…":pet?"Tap to play":"A surprise, just for you"}</span>
   </div>
   {hatching?<div className="public-pet-hatching-label" role="status"><span/>Hatching</div>:!pet?<button type="button" className="public-pet-primary" onClick={hatch}>Hatch egg <span aria-hidden="true">✦</span></button>:<>
    <form className="public-pet-name public-pet-name-row" onSubmit={event=>{event.preventDefault();if(name.trim()!==pet.name&&name.trim())rename();}}>
     <label htmlFor="public-pet-name">Name</label>
     <div className="public-pet-name-field"><input id="public-pet-name" maxLength={24} value={name} onChange={e=>{setName(e.target.value);setMessage("");}} placeholder={PET_KINDS[pet.kind].name}/>
      {name.trim()!==pet.name&&<button type="submit" aria-label="Save name" className="public-pet-name-save" disabled={!name.trim()}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></button>}
     </div>
    </form>
    <button type="button" className="public-pet-dock-toggle" aria-pressed={pet.visible} onClick={()=>{if(!save({...pet,visible:!pet.visible}))setMessage("Couldn’t update your companion.");}}>
     <span className="public-pet-dock-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><rect x="3" y="13" width="18" height="6" rx="3"/><path d="M7 16h1m3 0h2m3 0h1M9 9l3-3 3 3"/></svg></span>
     <span className="public-pet-dock-label"><strong>Navigation companion</strong><small>{pet.visible?"On the dock":"Resting off the dock"}</small></span><span className="public-pet-switch" aria-hidden="true"><i/></span>
    </button>
    <p className="public-pet-hint public-pet-gesture-hint">Tap, double tap, hold or drag on the dock.</p>
   </>}
   {pet&&!hatching&&confirmReset?<div className="public-pet-reset"><p>Return to an egg? This replaces your companion on this device.</p><div><button type="button" onClick={()=>setConfirmReset(false)}>Keep pet</button><button type="button" onClick={()=>{if(returnToEgg()){setConfirmReset(false);setName(PET_DEFAULT);setStageReaction(null);clearTimeout(stageTimer.current);}else setMessage("Couldn’t reset your pet.");}}>Return to egg</button></div></div>:null}
   <footer className="public-pet-footer"><p className="public-pet-hint public-pet-local">{temporary?"Session only":"Private • on this device"}</p>{pet&&!hatching&&!confirmReset&&<button type="button" className="public-pet-reset-link" onClick={()=>setConfirmReset(true)}>Choose a new egg</button>}</footer>
   {message&&<p role="status" className="public-pet-hint">{message}</p>}
  </DialogContent>
 </Dialog>;
}
function PetReactionBurst({reaction}){
 const icons=reaction==="celebrate"?["✦","♥","✧"]:reaction==="dance"?["♪","♫"]:reaction==="curious"?["?"]:reaction==="land"?["·","·"]:reaction==="wiggle"?["✧"]:["♥"];
 return <span className="public-pet-burst" aria-hidden="true">{icons.map((icon,i)=><span key={i} style={{"--pet-particle-x":(i-(icons.length-1)/2)*14+"px","--pet-particle-delay":i*75+"ms","--pet-particle-tilt":(i%2?14:-14)+"deg"}}>{icon}</span>)}</span>;
}
const DOCK=".public-app .mobile-tab-bar,.public-app aside.public-mini-rail[data-edge]";
const BLOCKERS=".public-app .player-surface, .public-app .mobile-nav-search";
const MODAL='[role="dialog"][aria-modal="true"],[role="dialog"][data-state="open"],[role="menu"]';
function visible(el){
 if(!el||!el.getClientRects().length)return false;
 const style=getComputedStyle(el);return style.display!=="none"&&style.visibility!=="hidden"&&Number(style.opacity)>0;
}
function readDock(){
 const mobile=Array.from(document.querySelectorAll(".public-app .mobile-tab-bar")).find(visible);
 if(mobile){
  if(mobile.dataset.collapsed==="true"||mobile.classList.contains("mobile-search-expanded"))return null;
  const pill=mobile.querySelector(".mobile-nav-pill");
  return visible(pill)?{dock:pill,host:mobile,edge:mobile.dataset.mobileEdge||"bottom"}:null;
 }
 const rail=Array.from(document.querySelectorAll(".public-app aside.public-mini-rail[data-edge]")).find(visible);
 return rail?{dock:rail,host:rail,edge:rail.dataset.edge}:null;
}
function useRunway(enabled,route){
 const [runway,setRunway]=useState(null);
 useEffect(()=>{
  if(!enabled){setRunway(null);return;}
  let frame=0,until=0,dead=false,observed=[];
  const resize=typeof ResizeObserver==="function"?new ResizeObserver(()=>schedule()):null;
  function track(nodes){
   if(nodes.length===observed.length&&nodes.every((el,i)=>el===observed[i]))return;
   resize?.disconnect();nodes.forEach(el=>resize?.observe(el));observed=nodes;
  }
  function measure(now){
   frame=0;if(dead)return;
   const current=readDock(),obstacles=Array.from(document.querySelectorAll(BLOCKERS)).filter(visible);
   track(current?[current.dock,...obstacles]:[]);
   let next=null;
   if(!document.hidden&&current&&!Array.from(document.querySelectorAll(MODAL)).some(visible)&&!document.documentElement.classList.contains("modal-open")){
    const dockBox=current.dock.getBoundingClientRect(),view={width:window.innerWidth,height:window.innerHeight};
    next=petRunway(dockBox,current.edge,view,obstacles.map(node=>node.getBoundingClientRect()));
    // A tightly stacked bottom mini-player leaves no room on the nav rim.
    // Perch on the upper rim of that same dock stack rather than cover controls.
    if(!next&&current.edge==="bottom"){
     const player=obstacles.find(node=>node.matches(".player-bar-mobile-bottom"));
     if(player){const b=player.getBoundingClientRect();if(b.bottom<=dockBox.top+4&&dockBox.top-b.bottom<45)next=petRunway(b,"bottom",view,obstacles.filter(node=>node!==player).map(node=>node.getBoundingClientRect()));}
    }
   }
   if(next)next={...next,x:Math.round(next.x),y:Math.round(next.y),travel:Math.round(next.travel)};
   setRunway(prev=>JSON.stringify(prev)===JSON.stringify(next)?prev:next);
   if(now<until&&!document.hidden)frame=requestAnimationFrame(measure);
  }
  function schedule(){if(!dead&&!frame)frame=requestAnimationFrame(measure);}
  function animate(){until=performance.now()+480;schedule();}
  function moved(e){if(e.target instanceof Element&&e.target.closest(DOCK))animate();}
  const root=document.querySelector(".public-app");
  const related=el=>el instanceof Element&&(el.matches(DOCK+","+BLOCKERS+","+MODAL)||!!el.closest(DOCK+","+BLOCKERS+","+MODAL)||!!el.querySelector(DOCK+","+BLOCKERS+","+MODAL));
  const mutation=new MutationObserver(records=>{if(records.some(r=>r.type==="attributes"?related(r.target)||r.target===document.documentElement:[...r.addedNodes,...r.removedNodes].some(related)))animate();});
  if(root)mutation.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:["data-edge","data-mobile-edge","data-collapsed","data-dock-dragging","data-state","class","style","aria-hidden","aria-modal"]});
  mutation.observe(document.body,{childList:true});mutation.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
  window.addEventListener("resize",animate);window.addEventListener("public:rail-motion-settled",animate);
  document.addEventListener("visibilitychange",schedule);document.addEventListener("transitionrun",moved,true);document.addEventListener("pointermove",moved,{passive:true,capture:true});
  window.visualViewport?.addEventListener("resize",animate);schedule();
  return()=>{dead=true;cancelAnimationFrame(frame);resize?.disconnect();mutation.disconnect();window.removeEventListener("resize",animate);window.removeEventListener("public:rail-motion-settled",animate);document.removeEventListener("visibilitychange",schedule);document.removeEventListener("transitionrun",moved,true);document.removeEventListener("pointermove",moved,true);window.visualViewport?.removeEventListener("resize",animate);};
 },[enabled,route]);
 return runway;
}
export default function PetCompanion({uid,route,hidden=false,listening=false,trackId=null}){
 const {pet}=usePet(uid),show=!!(uid&&pet?.visible&&!hidden);
 const runway=useRunway(show,route);
 const [play,setPlay]=useState(false),[playTick,setPlayTick]=useState(0),[reaction,setReaction]=useState("none"),[gesture,setGesture]=useState("idle"),[phase,setPhase]=useState(0),[resting,setResting]=useState(false);
 const host=useRef(null),grab=useRef(null),timer=useRef(null),holdTimer=useRef(null),lastTap=useRef(0),reactionCount=useRef(0),previousPlayback=useRef({listening,trackId}),lastDance=useRef(-Infinity);
 const reset=()=>{clearTimeout(timer.current);clearTimeout(holdTimer.current);grab.current=null;lastTap.current=0;setGesture("idle");setPlay(false);setReaction("none");setResting(false);};
 useEffect(()=>()=>{clearTimeout(timer.current);clearTimeout(holdTimer.current);},[]);
 useEffect(()=>{reset();},[show,route,runway?.angle,!!runway,uid,pet?.seed]);
 const interact=(intent="tap")=>{
  if(!pet)return;
  const next=petReaction(pet.seed,++reactionCount.current,intent,listening);
  clearTimeout(timer.current);setResting(false);setReaction(next);setPlay(true);setPlayTick(n=>n+1);
  timer.current=setTimeout(()=>{setPlay(false);setReaction("none");},1320);
 };
 useEffect(()=>{
  const after={listening,trackId},started=petPlaybackChanged(previousPlayback.current,after);
  previousPlayback.current=after;
  if(listening)setResting(false);
  const now=performance.now();
  if(started&&show&&runway&&!grab.current&&!document.hidden&&now-lastDance.current>1800){
   lastDance.current=now;interact("music");
  }
 },[listening,trackId]);
 // One cancellable timer; resting has no interval, polling or network I/O.
 const dockReady=!!runway;
 useEffect(()=>{
  if(!show||!dockReady||listening||play||gesture!=="idle"||resting||!pet)return;
  const id=setTimeout(()=>setResting(true),petRestDelay(pet.seed));
  return()=>clearTimeout(id);
 },[show,dockReady,listening,play,gesture,resting,pet?.seed]);
 if(!show||!runway)return null;
 const cycle=petPatrolSeconds(pet.kind,pet.seed);
 const place=(position,vertical)=>{
  host.current?.style.setProperty("--pet-grab-x",(vertical?0:position)+"px");
  host.current?.style.setProperty("--pet-grab-y",(vertical?position:0)+"px");
 };
 function begin(event){
  if(event.isPrimary===false||event.button!==0||grab.current||!host.current)return;
  const b=event.currentTarget.getBoundingClientRect(),r=host.current.getBoundingClientRect();
  const position=petDragPosition(runway.vertical?b.top-r.top:b.left-r.left,0,runway.travel);
  grab.current={id:event.pointerId,x:event.clientX,y:event.clientY,origin:position,position,travel:runway.travel,vertical:runway.vertical,moved:false,dir:1,started:performance.now()};
  try{event.currentTarget.setPointerCapture(event.pointerId);}catch{}
  clearTimeout(timer.current);setPlay(false);setReaction("none");host.current.style.setProperty("--pet-grab-direction","1");setResting(false);place(position,runway.vertical);setGesture("holding");
  clearTimeout(holdTimer.current);holdTimer.current=setTimeout(()=>{if(grab.current&&!grab.current.moved)setGesture("petting");},330);
 }
 function move(event){
  const g=grab.current;if(!g||g.id!==event.pointerId)return;
  const dx=event.clientX-g.x,dy=event.clientY-g.y;
  if(!g.moved&&Math.hypot(dx,dy)<6)return;
  if(!g.moved){g.moved=true;clearTimeout(holdTimer.current);setGesture("dragging");}
  const next=petDragPosition(g.origin,g.vertical?dy:dx,g.travel);
  if(Math.abs(next-g.position)>.25){g.dir=Math.sign(next-g.position);host.current?.style.setProperty("--pet-grab-direction",String(g.dir));}
  g.position=next;place(next,g.vertical);
  if(event.cancelable)event.preventDefault();
 }
 function end(event,cancel=false){
  const g=grab.current;if(!g||g.id!==event.pointerId)return;
  grab.current=null;clearTimeout(holdTimer.current);
  try{if(event.currentTarget.hasPointerCapture?.(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}catch{}
  setPhase(petPatrolDelay(g.position,runway.travel,g.dir,cycle));setGesture("idle");
  if(!cancel){const now=performance.now(),intent=g.moved?"drag":now-g.started>=330?"hold":petTapIntent(lastTap.current,now);lastTap.current=intent==="tap"?now:0;interact(intent);}
 }
 const click=event=>{if(event.detail===0){const now=performance.now(),intent=petTapIntent(lastTap.current,now);lastTap.current=intent==="tap"?now:0;interact(intent);}};
 return createPortal(<div ref={host} className="public-pet-runway" data-pet-edge={runway.angle===180?"top":runway.angle===90?"left":runway.angle===-90?"right":"bottom"} data-vertical={runway.vertical?"true":"false"} data-reacting={play?"true":"false"} data-reaction={reaction} data-resting={resting?"true":"false"} data-listening={listening?"true":"false"} data-gesture={gesture} data-species={pet.kind} style={{left:runway.x,top:runway.y,"--pet-travel":runway.travel+"px","--pet-angle":runway.angle+"deg","--pet-forward":runway.angle===180||runway.angle===-90?-1:1,"--pet-phase-delay":phase+"s","--pet-cycle":cycle+"s"}}>
  <div className="public-pet-traveler"><button type="button" className="public-pet-button" aria-label={"Play with "+pet.name} aria-description="Tap to wake or play, double tap for a surprise, hold to pet, or drag along the navigation bar." title={pet.name} onClick={click} onDoubleClick={()=>{lastTap.current=0;interact("double");}} onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={event=>end(event,true)} onLostPointerCapture={event=>end(event,true)}>
   <span className="public-pet-orient"><span className="public-pet-actor" key={playTick}><PetArt kind={pet.kind} seed={pet.seed}/></span><span className="public-pet-nap" aria-hidden="true">zZ</span>{play&&<PetReactionBurst key={playTick} reaction={reaction}/>}{gesture==="petting"&&<span className="public-pet-love" aria-hidden="true">♥</span>}{listening&&!play&&gesture==="idle"&&<span className="public-pet-music" aria-hidden="true">♪</span>}</span>
  </button></div></div>,document.body);
}
