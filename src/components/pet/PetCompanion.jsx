import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {createPortal} from "react-dom";
import {useAuth} from "@/lib/AuthContext";
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogTrigger} from "@/components/ui/dialog";
import {PetArt,EggArt} from "./PetArt";
import {preloadDigitalPet,preloadRoostPet} from "./PetSprite";
import {getPetMind,reactPetMind,choosePetMind,petMindDelay} from "@/lib/petBrain";
import {PET_DEFAULT,PET_KINDS,petTraits,hatchMysteryPet,petDragPosition,petPatrolDelay,petReaction,petTapIntent,petRestDelay,petPlaybackChanged,petPatrolSeconds,petRarity,petRevealPattern,PET_BRIEF_NAP_MS} from "@/lib/publicPet";
import {petAccountStore,retainPetAccount} from "@/lib/petAccountClient";
import "./pet.css";
import "./pet-panel.css";
import "./pet-world.css";
import "./pet-minimal.css";
import "./pet-motion.css";
import "./pet-flight.css";
import "./pet-signature.css";
import {petDockPlacement,petFlightFreePosition,petFlightSeconds,petFlightReleasePlan,petFlightProject,petHabitatBounds,petHabitatOffset} from "@/lib/petPlacement";

function usePet(uid){
 const state=useSyncExternalStore(petAccountStore.subscribe,()=>petAccountStore.snapshot(uid),()=>petAccountStore.snapshot(null));
 useEffect(()=>retainPetAccount(uid),[uid]);
 return {...state,save:next=>petAccountStore.save(uid,next),returnToEgg:()=>petAccountStore.save(uid,null),saveLocal:next=>petAccountStore.saveLocal(uid,next),resetLocal:()=>petAccountStore.resetLocal(uid),hatchLocal:next=>petAccountStore.hatchLocal(uid,next),refresh:()=>petAccountStore.refresh(uid,{force:true})};
}
export function PetEggButton({uid}){
 const {user}=useAuth(),account=user?.id===uid&&!user?.disabled&&!user?.is_blocked?uid:null;
 const {pet,save,saveLocal,returnToEgg,resetLocal,hatchLocal,phase,ready,busy,remote,localEgg,pending,refresh}=usePet(account);
 const canEdit=ready&&!busy&&phase==="synced",localOnly=!busy&&(phase==="offline"||phase==="unavailable")&&(remote===null||remote===""),canTune=canEdit||!!pet&&!busy&&(phase==="offline"||phase==="unavailable")&&(remote!=="none"),canReset=canEdit||!!pet&&localOnly,canHatch=canEdit||localOnly&&localEgg;
 const [open,setOpen]=useState(false),[name,setName]=useState(PET_DEFAULT),[hatching,setHatching]=useState(false),[message,setMessage]=useState(""),[confirmReset,setConfirmReset]=useState(false),[editName,setEditName]=useState(false);
 const timer=useRef(null),stageTimer=useRef(null),stageTaps=useRef(0),stageLast=useRef(0),hatchLock=useRef(false),hatchEpoch=useRef(0),openRef=useRef(false),revealTimer=useRef(null),holdTimer=useRef(null),stagePointer=useRef(null),suppressClick=useRef(false),stageButton=useRef(null),stageOffset=useRef({x:0,y:0}),stageHomeTimer=useRef(null),stageRoamTimer=useRef(null);
 const [stageReaction,setStageReaction]=useState(null),[reveal,setReveal]=useState(null),[stageDragging,setStageDragging]=useState(false),[stageRoaming,setStageRoaming]=useState(false);
 useEffect(()=>()=>{clearTimeout(timer.current);clearTimeout(stageTimer.current);clearTimeout(revealTimer.current);clearTimeout(holdTimer.current);clearTimeout(stageHomeTimer.current);clearTimeout(stageRoamTimer.current);hatchEpoch.current++;openRef.current=false;},[]);
 useEffect(()=>{setOpen(false);setHatching(false);setEditName(false);setStageReaction(null);setReveal(null);clearTimeout(timer.current);clearTimeout(stageTimer.current);clearTimeout(revealTimer.current);clearTimeout(holdTimer.current);stagePointer.current=null;suppressClick.current=false;clearTimeout(stageHomeTimer.current);clearTimeout(stageRoamTimer.current);stageOffset.current={x:0,y:0};setStageDragging(false);setStageRoaming(false);hatchEpoch.current++;hatchLock.current=false;openRef.current=false;stageLast.current=0;stageTaps.current=0;},[account]);
 useEffect(()=>{if(pet)setName(pet.name);},[pet?.seed,pet?.name]);
 useEffect(()=>{
  if(!open||!pet||hatching||editName||confirmReset||stageDragging||stageRoaming||stageReaction||reveal)return;
  let id;
  const arm=()=>{clearTimeout(id);if(document.hidden)return;id=setTimeout(()=>{
   if(!openRef.current)return;if(document.hidden||stagePointer.current){arm();return;}
   const decision=choosePetMind(pet.kind,pet.seed,{surface:"habitat"});
   if(decision.action==="explore"||decision.action==="settle"){
    const node=stageButton.current,stage=node?.closest(".public-pet-stage");
    if(node&&stage){
     const now=stageOffset.current,limits=petHabitatBounds(stage.getBoundingClientRect(),node.getBoundingClientRect(),now);
     const dest=decision.action==="settle"?{x:0,y:0}:{x:limits.minX+(limits.maxX-limits.minX)*decision.target.u,y:limits.minY+(limits.maxY-limits.minY)*decision.target.v};
     if(Math.hypot(dest.x-now.x,dest.y-now.y)>14){
      clearTimeout(stageHomeTimer.current);clearTimeout(stageRoamTimer.current);node.style.setProperty("--habitat-transition","1.2s cubic-bezier(.24,.68,.32,1)");setStageRoaming(true);stagePlace(dest);
      stageRoamTimer.current=setTimeout(()=>{node.style.removeProperty("--habitat-transition");setStageRoaming(false);},1250);return;
     }
    }
    if(!decision.reaction){arm();return;}
   }
   if(decision.reaction){setStageReaction({kind:decision.reaction,tick:++stageTaps.current,attention:true});clearTimeout(stageTimer.current);stageTimer.current=setTimeout(()=>setStageReaction(null),1320);}else arm();
  },petMindDelay(getPetMind(pet.kind,pet.seed),{surface:"habitat"}));};
  arm();document.addEventListener("visibilitychange",arm);return()=>{clearTimeout(id);document.removeEventListener("visibilitychange",arm);};
 },[open,pet?.seed,hatching,editName,confirmReset,stageDragging,stageRoaming,stageReaction,reveal]);
 useEffect(()=>{stageOffset.current={x:0,y:0};clearTimeout(stageHomeTimer.current);clearTimeout(stageRoamTimer.current);setStageDragging(false);setStageRoaming(false);stagePointer.current=null;},[pet?.seed]);
 useEffect(()=>{const node=stageButton.current,stage=node?.closest(".public-pet-stage");if(!open||!stage||typeof ResizeObserver!=="function")return;let w=stage.clientWidth,h=stage.clientHeight;const observer=new ResizeObserver(()=>{if(stage.clientWidth===w&&stage.clientHeight===h)return;w=stage.clientWidth;h=stage.clientHeight;clearTimeout(stageHomeTimer.current);clearTimeout(stageRoamTimer.current);clearTimeout(holdTimer.current);stagePointer.current=null;stageOffset.current={x:0,y:0};node.style.removeProperty("transition");node.style.removeProperty("--habitat-transition");node.style.setProperty("--habitat-x","0px");node.style.setProperty("--habitat-y","0px");setStageDragging(false);setStageRoaming(false);});observer.observe(stage);return()=>observer.disconnect();},[open,pet?.seed]);
 if(!account)return null;
 const changeOpen=value=>{openRef.current=value;setOpen(value);setMessage("");setConfirmReset(false);setEditName(false);clearTimeout(stageTimer.current);clearTimeout(revealTimer.current);clearTimeout(holdTimer.current);stagePointer.current=null;suppressClick.current=false;clearTimeout(stageHomeTimer.current);clearTimeout(stageRoamTimer.current);stageOffset.current={x:0,y:0};setStageDragging(false);setStageRoaming(false);setStageReaction(null);setReveal(null);stageLast.current=0;if(value){setName(pet?.name||PET_DEFAULT);}else{hatchEpoch.current++;hatchLock.current=false;clearTimeout(timer.current);setHatching(false);}};
 const hatch=async()=>{
  if(pet||hatching||!canHatch||hatchLock.current)return;
  hatchLock.current=true;const epoch=++hatchEpoch.current,next=hatchMysteryPet();
  const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  setHatching(true);setMessage("");setReveal(null);clearTimeout(timer.current);clearTimeout(revealTimer.current);void preloadDigitalPet(next.kind,next.seed).catch(()=>{});
  const stillOpen=()=>epoch===hatchEpoch.current&&openRef.current;
  try{
   const ok=canEdit?await save(next):hatchLocal(next);
   if(!stillOpen())return;
   if(!ok){setHatching(false);setMessage("Could not hatch your companion.");return;}
   setName(next.name);
   if(reduced){setHatching(false);return;}
   timer.current=setTimeout(()=>{
    if(!stillOpen())return;
    setHatching(false);const pattern=petRevealPattern(next.kind);setReveal(pattern);
    revealTimer.current=setTimeout(()=>{if(stillOpen())setReveal(null);},pattern.duration);
   },1520);
  }catch{if(stillOpen()){setHatching(false);setMessage("Could not hatch your companion.");}}
  finally{if(epoch===hatchEpoch.current)hatchLock.current=false;}
 };
 const playOnStage=(event,forced)=>{if(!pet||hatching)return;if(!forced&&suppressClick.current){suppressClick.current=false;return;}const now=performance.now(),intent=forced==="drag"?"drag":forced==="hold"?"hold":forced==="double"||event?.detail===2?"double":petTapIntent(stageLast.current,now);stageLast.current=intent==="tap"?now:0;reactPetMind(pet.kind,pet.seed,intent);const tick=++stageTaps.current;clearTimeout(stageTimer.current);setStageReaction({kind:petReaction(pet.seed,tick,intent),tick});stageTimer.current=setTimeout(()=>setStageReaction(null),1320);};
 const stagePlace=point=>{stageOffset.current=point;const node=stageButton.current;node?.style.setProperty("--habitat-x",point.x+"px");node?.style.setProperty("--habitat-y",point.y+"px");};
 const homeSoon=()=>{clearTimeout(stageHomeTimer.current);clearTimeout(stageRoamTimer.current);stageHomeTimer.current=setTimeout(()=>{if(openRef.current&&!stagePointer.current)stagePlace({x:0,y:0});},1450);};
 const stageBegin=event=>{
  if(event.button!==0||event.isPrimary===false||hatching||stagePointer.current)return;
  clearTimeout(holdTimer.current);clearTimeout(stageHomeTimer.current);clearTimeout(stageRoamTimer.current);suppressClick.current=false;
  const node=event.currentTarget,stage=node.closest(".public-pet-stage");
  if(!stage)return;
  const sb=stage.getBoundingClientRect(),pb=node.getBoundingClientRect();setStageRoaming(false);node.style.removeProperty("--habitat-transition");
  // Re-grabbing a pet during its return uses its current visual coordinates.
  const origin={x:(pb.left+pb.right-sb.left-sb.right)/2,y:(pb.top+pb.bottom-sb.top-sb.bottom)/2+5};
  node.style.transition="none";stagePlace(origin);
  stagePointer.current={id:event.pointerId,x:event.clientX,y:event.clientY,origin,bounds:petHabitatBounds(sb,pb,origin),dragging:false};
  try{node.setPointerCapture(event.pointerId);}catch{}
  holdTimer.current=setTimeout(()=>{if(stagePointer.current?.id!==event.pointerId||stagePointer.current.dragging)return;suppressClick.current=true;playOnStage(null,"hold");},360);
 };
 const stageMove=event=>{
  const p=stagePointer.current;if(!p||p.id!==event.pointerId)return;
  const dx=event.clientX-p.x,dy=event.clientY-p.y;
  if(!p.dragging&&Math.hypot(dx,dy)<=9)return;
  if(!p.dragging){p.dragging=true;clearTimeout(holdTimer.current);clearTimeout(stageTimer.current);setStageReaction(null);suppressClick.current=true;setStageDragging(true);}
  stagePlace(petHabitatOffset(p.origin,dx,dy,p.bounds));if(event.cancelable)event.preventDefault();
 };
 const stageEnd=(event,cancel=false)=>{
  const p=stagePointer.current;if(!p||p.id!==event.pointerId)return;
  clearTimeout(holdTimer.current);stagePointer.current=null;event.currentTarget.style.removeProperty("transition");
  try{if(event.currentTarget.hasPointerCapture?.(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}catch{}
  if(p.dragging){setStageDragging(false);setStageRoaming(false);if(cancel)stagePlace(p.origin);else playOnStage(null,"drag");}
  if(stageOffset.current.x||stageOffset.current.y)homeSoon();
 };
 const tune=async(next)=>{if(canEdit){if(await save(next))return true;const current=petAccountStore.snapshot(account);if(current.pet?.seed===next.seed&&current.pet?.kind===next.kind&&["offline","unavailable"].includes(current.phase))return saveLocal(next);return false;}if(canTune)return saveLocal(next);return false;};
 const rename=async()=>{if(pet&&await tune({...pet,name})){setEditName(false);setMessage(petAccountStore.snapshot(account).phase==="synced"?"Name saved.":"Saved on this device.");}else setMessage("Could not save the name.");};
 return <Dialog open={open} onOpenChange={changeOpen}>
  <DialogTrigger asChild><button type="button" className="public-pet-egg-button" aria-label={pet?"Manage your PUBLIC pet":"Hatch a PUBLIC pet"} title={pet?"Your companion":"Hatch a companion"}><EggArt/></button></DialogTrigger>
  <DialogContent className="public-pet-dialog public-pet-v2 public-pet-world public-pet-minimal" aria-label="Your companion" style={{"--pet-accent":pet&&!hatching?petTraits(pet.kind,pet.seed).eye:"#b5d7ec"}}>
   <header className="public-pet-header">
    <span className="public-pet-eyebrow">PUBLIC. <span>PETS</span></span>
    <DialogTitle>{hatching?"It’s hatching…":pet?pet.name:"A mystery egg."}</DialogTitle>
    <DialogDescription>{hatching?"Waking up":pet?<>{PET_KINDS[pet.kind].label} · <span className="public-pet-rarity" style={{"--pet-rarity-color":petRarity(pet.kind).color}}>{petRarity(pet.kind).label}</span></>:"A surprise awaits."}</DialogDescription>
   </header>
   <div className="public-pet-stage" data-hatching={hatching?"true":"false"} data-hatched={!!pet&&!hatching} data-revealing={reveal?.id||"none"} style={{"--pet-accent":pet&&!hatching?petTraits(pet.kind,pet.seed).eye:"#b5d7ec"}}>
    <span className="public-pet-stage-ring" aria-hidden="true"/><span className="public-pet-stage-sparkle" aria-hidden="true">✦</span><span className="public-pet-stage-sparkle second" aria-hidden="true">✧</span>
    <div className="public-pet-stage-top" aria-hidden="true" hidden><span className="public-pet-stage-tag"><i/>{pet&&!hatching?PET_KINDS[pet.kind].label:"Mystery egg"}</span><span className="public-pet-stage-mark">P.</span></div>
    {pet?<button type="button" ref={stageButton} className="public-pet-stage-play" data-habitat-dragging={stageDragging} data-habitat-roaming={stageRoaming} aria-label={"Play with "+pet.name} aria-description="Tap to play, hold to pet, or drag within the habitat" disabled={hatching} onClick={playOnStage} onDoubleClick={()=>playOnStage(null,"double")} onPointerDown={stageBegin} onPointerMove={stageMove} onPointerUp={stageEnd} onPointerCancel={event=>stageEnd(event,true)} onLostPointerCapture={event=>stageEnd(event,true)} data-reaction={stageReaction?.kind||"none"} data-species={pet.kind}>
      <span className="public-pet-actor" key={stageReaction?.tick||0}><PetArt kind={pet.kind} seed={pet.seed}/></span>{stageReaction&&(stageReaction.attention?<PetAttentionBubble key={stageReaction.tick} reaction={stageReaction.kind}/>:<PetReactionBurst key={stageReaction.tick} reaction={stageReaction.kind}/>)}
    </button>:<EggArt className="public-pet-large-egg"/>}
    {reveal&&<PetRevealBurst pattern={reveal}/>}
    {hatching&&pet&&<div className="public-pet-hatch-shell" aria-hidden="true">
     <span className="public-pet-hatch-half first"><EggArt/></span><span className="public-pet-hatch-half second"><EggArt/></span>
     <span className="public-pet-hatch-glint"/><span className="public-pet-hatch-dust">{["✦","·","✧","·","✦","·"].map((symbol,i)=><i key={i} style={{"--hatch-x":([0,-40,35,-60,58,15][i])+"px","--hatch-y":([-43,-31,-32,8,8,-56][i])+"px","--hatch-spin":(i%2?24:-24)+"deg","--hatch-wait":(i*34)+"ms"}}>{symbol}</i>)}</span>
    </div>}
    <span className="public-pet-stage-caption" aria-hidden="true" hidden>{hatching?"Waking up…":pet?"Tap to play":"A surprise, just for you"}</span>
   </div>
   <div className="public-pet-world-controls">
   {hatching?<div className="public-pet-hatching-label" role="status"><span/>Hatching</div>:!pet?<button type="button" className="public-pet-primary" disabled={!canHatch} onClick={hatch}>{busy?"Syncing…":"Hatch egg"} <span aria-hidden="true">✦</span></button>:<>
    {editName&&<form className="public-pet-name public-pet-name-row" onSubmit={event=>{event.preventDefault();if(name.trim()!==pet.name&&name.trim())rename();else setEditName(false);}}>
      <label htmlFor="public-pet-name" className="sr-only">Name</label>
      <div className="public-pet-name-field"><input id="public-pet-name" maxLength={24} value={name} onChange={e=>{setName(e.target.value);setMessage("");}} placeholder={PET_KINDS[pet.kind].name}/>
       <button type="submit" aria-label="Save name" className="public-pet-name-save" disabled={!name.trim()||!canTune}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></button>
      </div>
    </form>}
    <div className="public-pet-mini-controls" role="group" aria-label="Companion settings">
      <button type="button" aria-label="Rename companion" aria-pressed={editName} disabled={!canTune} onClick={()=>{setName(pet.name);setEditName(value=>!value);}}><span className="public-pet-mini-icon"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 16 11-11 4 4L8 20H4zm9-9 4 4"/></svg></span><small>Name</small></button>
      <button type="button" aria-label="Navigation companion" aria-pressed={pet.visible} disabled={!canTune} onClick={async()=>{if(!await tune({...pet,visible:!pet.visible}))setMessage("Couldn’t update your companion.");}}><span className="public-pet-mini-icon"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><rect x="3" y="13" width="18" height="6" rx="3"/><path d="M7 16h1m3 0h2m3 0h1M9 9l3-3 3 3"/></svg><i className="public-pet-dock-dot"/></span><small>Dock</small></button>
      <button type="button" aria-label="Choose a new egg" disabled={!canReset} onClick={()=>setConfirmReset(true)}><span className="public-pet-mini-icon"><EggArt/></span><small>New egg</small></button>
    </div>
   </>}
   {pet&&!hatching&&confirmReset?<div className="public-pet-reset"><p>{canEdit?"Return to an egg? This replaces your companion on all your devices.":"Return to an egg on this device? Your old pet is kept as a backup until account sync."}</p><div><button type="button" onClick={()=>setConfirmReset(false)}>Keep pet</button><button type="button" disabled={!canReset} onClick={async()=>{if(canEdit?await returnToEgg():resetLocal()){setConfirmReset(false);setName(PET_DEFAULT);setStageReaction(null);clearTimeout(stageTimer.current);}else setMessage("Couldn’t reset your pet.");}}>Return to egg</button></div></div>:null}
   <footer className="public-pet-footer"><p className="public-pet-hint public-pet-local" role="status">{phase==="synced"?"Private • account synced":phase==="saving"?"Saving…":phase==="checking"?"Syncing…":pending?"Saved here • sync pending":"Sync pending • pet kept"}</p>{(phase==="offline"||phase==="unavailable")&&<button type="button" className="public-pet-mini-sync" aria-label="Retry account sync" title="Retry account sync" onClick={refresh}><span aria-hidden="true">↻</span></button>}</footer>
   {message&&<p role="status" className="public-pet-hint">{message}</p>}
   </div>
  </DialogContent>
 </Dialog>;
}
function PetRevealBurst({pattern}){
 return <span className="public-pet-reveal-burst" aria-hidden="true" style={{"--reveal-tone":pattern.color,"--reveal-duration":pattern.duration+"ms"}}>
  <span className="public-pet-reveal-aura"/>
  {Array.from({length:pattern.count},(_,i)=>{const a=(i/pattern.count)*Math.PI*2;return <i key={i} style={{"--reveal-x":Math.cos(a).toFixed(3),"--reveal-y":Math.sin(a).toFixed(3),"--reveal-delay":(i%4)*32+"ms","--reveal-size":(i%3===0?15:9)+"px"}}>{i%3===0?"✦":"·"}</i>;})}
 </span>;
}
function PetAttentionBubble({reaction}){const symbol=reaction==="love"?"♥":reaction==="dance"?"♪":reaction==="curious"?"?":reaction==="celebrate"?"✦":"!";return <span className="public-pet-attention-bubble" data-mood={reaction} aria-hidden="true">{symbol}</span>;}
function PetReactionBurst({reaction}){
 const icons=reaction==="celebrate"?["✦","♥","✧"]:reaction==="dance"?["♪","♫"]:reaction==="curious"?["?"]:reaction==="land"?["·","·"]:reaction==="wiggle"?["✧"]:["♥"];
 return <span className="public-pet-burst" aria-hidden="true">{icons.map((icon,i)=><span key={i} style={{"--pet-particle-x":(i-(icons.length-1)/2)*14+"px","--pet-particle-delay":i*75+"ms","--pet-particle-tilt":(i%2?14:-14)+"deg"}}>{icon}</span>)}</span>;
}
const BALLOON_ART="https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/ec86ba59a4477e223b5078c5876531c7_public-pixel-balloon-v2.png";
function PixelBalloon(){return <svg className="public-pet-balloon" viewBox="0 0 76 108" shapeRendering="crispEdges" aria-hidden="true"><defs><clipPath id="public-pet-canopy"><rect x="0" y="0" width="76" height="68"/></clipPath></defs><image href={BALLOON_ART} x="0" y="0" width="76" height="101.33" clipPath="url(#public-pet-canopy)" preserveAspectRatio="none"/><path d="M28 65H30L25 99H23ZM46 65H48L53 99H51Z" fill="#bc9165" stroke="#563d33" strokeWidth=".7"/></svg>;}
function PixelBasket(){return <span className="public-pet-balloon-basket" aria-hidden="true"><img src={BALLOON_ART} alt="" draggable={false}/></span>;}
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
function useRunway(enabled,route,kind){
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
    next=petDockPlacement(dockBox,current.edge,view,obstacles.map(node=>node.getBoundingClientRect()),kind);
    // A tightly stacked bottom mini-player leaves no room on the nav rim.
    // Perch on the upper rim of that same dock stack rather than cover controls.
    if(!next&&current.edge==="bottom"){
     const player=obstacles.find(node=>node.matches(".player-bar-mobile-bottom"));
     if(player){const b=player.getBoundingClientRect();if(b.bottom<=dockBox.top+4&&dockBox.top-b.bottom<45)next=petDockPlacement(b,"bottom",view,obstacles.filter(node=>node!==player).map(node=>node.getBoundingClientRect()),kind);}
    }
   }
   if(next)next={...next,x:Math.round(next.x),y:Math.round(next.y),travel:Math.round(next.travel),...(next.motion==="fly"||next.motion==="balloon"?{travelX:Math.round(next.travelX),travelY:Math.round(next.travelY)}:{})};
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
 },[enabled,route,kind]);
 return runway;
}
export default function PetCompanion({uid,route,hidden=false,listening=false,trackId=null}){
 const {pet}=usePet(uid),show=!!(uid&&pet?.visible&&!hidden);
 const runway=useRunway(show,route,pet?.kind);
 const [play,setPlay]=useState(false),[playTick,setPlayTick]=useState(0),[reaction,setReaction]=useState("none"),[gesture,setGesture]=useState("idle"),[phase,setPhase]=useState(0),[resting,setResting]=useState(false),[attention,setAttention]=useState(false),[mindBeat,setMindBeat]=useState(0),[roostPhase,setRoostPhase]=useState("settled");
 const host=useRef(null),grab=useRef(null),timer=useRef(null),holdTimer=useRef(null),glideTimer=useRef(null),lastTap=useRef(0),reactionCount=useRef(0),previousPlayback=useRef({listening,trackId}),lastDance=useRef(-Infinity),lastEngagement=useRef(performance.now()),lastNap=useRef(-Infinity),attentionCount=useRef(0),lastSnowMood=useRef(-Infinity),roostFrame=useRef(0),lastRoost=useRef(-Infinity);
 const reset=()=>{clearTimeout(timer.current);clearTimeout(holdTimer.current);clearTimeout(glideTimer.current);cancelAnimationFrame(roostFrame.current);roostFrame.current=0;setRoostPhase("settled");lastRoost.current=-Infinity;grab.current=null;lastTap.current=0;setGesture("idle");setPlay(false);setReaction("none");setResting(false);setAttention(false);lastEngagement.current=performance.now();lastNap.current=-Infinity;attentionCount.current=0;setPhase(0);};
 useEffect(()=>()=>{clearTimeout(timer.current);clearTimeout(holdTimer.current);clearTimeout(glideTimer.current);cancelAnimationFrame(roostFrame.current);},[]);
 useEffect(()=>{reset();},[show,route,runway?.dockEdge,runway?.motion,runway?.travelX,runway?.travelY,runway?.roost?.x,runway?.roost?.y,runway?.roost?.pose,!!runway,uid,pet?.seed]);
 const interact=(intent="tap")=>{
  if(!pet)return;
  const autonomous=intent==="attention";let next;
  if(autonomous){attentionCount.current++;const decision=choosePetMind(pet.kind,pet.seed,{surface:"dock",listening,snow:host.current?.dataset.snowPlay==="true"});next=decision.reaction;const now=performance.now(),wantsRoost=runway?.roost&&now-lastRoost.current>43000&&(lastRoost.current===-Infinity||decision.action==="settle"||attentionCount.current%3===0||(pet.kind==="bat"&&runway.roost.pose==="hang"&&attentionCount.current%2===1));if(wantsRoost&&comeToRoost())return;if(!next){setMindBeat(n=>n+1);return;}}
  else{reactPetMind(pet.kind,pet.seed,intent);next=petReaction(pet.seed,++reactionCount.current,intent,listening);lastEngagement.current=performance.now();}
  clearTimeout(timer.current);setResting(false);setAttention(autonomous);setReaction(next);setPlay(true);setPlayTick(n=>n+1);
  timer.current=setTimeout(()=>{setPlay(false);setAttention(false);setReaction("none");},1320);
 };
 useEffect(()=>{
  const after={listening,trackId},started=petPlaybackChanged(previousPlayback.current,after);
  previousPlayback.current=after;
  if(listening)setResting(false);
  const now=performance.now();
  if(started&&show&&runway&&!grab.current&&gesture==="idle"&&!document.hidden&&now-lastDance.current>1800){
   lastDance.current=now;interact("music");
  }
 },[listening,trackId]);
 // A lively companion seeks attention instead of falling asleep every patrol.
 // A brief occasional nap is reserved for several minutes without engagement.
 // Timers pause when hidden or being held; no polling or network I/O.
 const dockReady=!!runway;
 useEffect(()=>{const node=host.current;if(!show||!dockReady||!pet||!node||typeof MutationObserver!=="function")return;const watch=new MutationObserver(()=>{const now=performance.now();if(node.dataset.snowPlay==="true"&&now-lastSnowMood.current>4000){lastSnowMood.current=now;reactPetMind(pet.kind,pet.seed,"snow");}});watch.observe(node,{attributes:true,attributeFilter:["data-snow-play"]});return()=>watch.disconnect();},[show,dockReady,pet?.seed]);
 useEffect(()=>{
  if(!show||!dockReady||play||gesture!=="idle"||!pet||document.hidden)return;
  const id=setTimeout(()=>{
   if(document.hidden||grab.current)return;
   if(resting){setResting(false);return;}
   const now=performance.now(),quiet=now-Math.max(lastEngagement.current,lastNap.current);
   if(!listening&&runway?.motion==="perch"&&quiet>=petRestDelay(pet.seed)){lastNap.current=now;setResting(true);}
   else interact("attention");
  },resting?PET_BRIEF_NAP_MS:runway?.roost&&lastRoost.current===-Infinity&&!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches?(pet.kind==="bat"&&!listening?4500:7500):petMindDelay(getPetMind(pet.kind,pet.seed),{surface:"dock",listening}));
  return()=>clearTimeout(id);
 },[show,dockReady,runway?.motion,listening,play,gesture,resting,pet?.seed,mindBeat]);
 if(!show||!runway)return null;
 const flight=runway.motion==="fly"||runway.motion==="balloon",base=petPatrolSeconds(pet.kind,pet.seed),cycle=flight?petFlightSeconds(pet.kind,base,runway.motion):base;
 const placeFlight=(x,y)=>{host.current?.style.setProperty("--pet-grab-x",x+"px");host.current?.style.setProperty("--pet-grab-y",y+"px");};
 const place=(position,vertical)=>{
  host.current?.style.setProperty("--pet-grab-x",(vertical?0:position)+"px");
  host.current?.style.setProperty("--pet-grab-y",(vertical?position:0)+"px");
 };
 function comeToRoost(){
  const spot=runway?.roost,node=host.current,traveler=node?.querySelector(".public-pet-traveler");
  if(!spot||!node||!traveler||gesture!=="idle"||grab.current||document.hidden||window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)return false;
  lastRoost.current=performance.now();clearTimeout(timer.current);clearTimeout(glideTimer.current);cancelAnimationFrame(roostFrame.current);
  setPlay(false);setAttention(false);setReaction("none");setRoostPhase("settled");
  void preloadRoostPet(pet.kind,pet.seed).catch(()=>{});
  const from=traveler.getBoundingClientRect(),root=node.getBoundingClientRect(),origin={x:from.left-root.left,y:from.top-root.top};
  const target=(point,ms)=>{node.style.setProperty("--pet-return-x",point.x+"px");node.style.setProperty("--pet-return-y",point.y+"px");node.style.setProperty("--pet-transition",ms+"ms");};
  placeFlight(origin.x,origin.y);setGesture("roost-ready");
  const approach=Math.min(1000,Math.max(340,Math.round(280+Math.hypot(spot.x-origin.x,spot.y-origin.y)*1.7)));
  const takeoff=()=>{
   const point=petFlightProject(spot.x,spot.y,runway.travelX,runway.travelY,cycle);
   if(!point){setGesture("idle");return;}
   const ms=Math.min(850,Math.max(260,Math.round(250+Math.hypot(point.x-spot.x,point.y-spot.y)*2)));
   target(point,ms);setRoostPhase("settled");setGesture("gliding");
   glideTimer.current=setTimeout(()=>{setPhase(point.delay);setGesture("idle");},ms);
  };
  roostFrame.current=requestAnimationFrame(()=>{roostFrame.current=requestAnimationFrame(()=>{
   if(grab.current||!host.current||document.hidden){setGesture("idle");return;}
   target(spot,approach);setGesture("roost-approach");
   glideTimer.current=setTimeout(()=>{
    placeFlight(spot.x,spot.y);setGesture("roosted");setRoostPhase("settled");
    // A bat opens its wings, a bird chirps, and a butterfly flutters before
    // takeoff. No automatic sleep or zzz.
    glideTimer.current=setTimeout(()=>{setRoostPhase("stretch");glideTimer.current=setTimeout(()=>{setRoostPhase("settled");glideTimer.current=setTimeout(takeoff,1450);},700);},2400);
   },approach);
  });});
  return true;
 }
 function begin(event){
  if(event.isPrimary===false||event.button!==0||grab.current||!host.current)return;
  clearTimeout(glideTimer.current);cancelAnimationFrame(roostFrame.current);roostFrame.current=0;setRoostPhase("settled");
  const b=(event.currentTarget.closest(".public-pet-traveler")||event.currentTarget).getBoundingClientRect(),r=host.current.getBoundingClientRect();
  const position=petDragPosition(runway.vertical?b.top-r.top:b.left-r.left,0,runway.travel);
  const origin=gesture==="roosted"||gesture==="roost-approach"||gesture==="roost-ready"?{x:b.left-r.left,y:b.top-r.top}:petFlightFreePosition(b.left-r.left,b.top-r.top,runway.travelX,runway.travelY),ox=origin.x,oy=origin.y;
  grab.current={id:event.pointerId,x:event.clientX,y:event.clientY,origin:position,position,originX:ox,originY:oy,flight,flightX:ox,flightY:oy,travel:runway.travel,vertical:runway.vertical,moved:false,dir:1,started:performance.now()};
  try{event.currentTarget.setPointerCapture(event.pointerId);}catch{}
  clearTimeout(timer.current);setPlay(false);setAttention(false);lastEngagement.current=performance.now();setReaction("none");host.current.style.setProperty("--pet-grab-direction","1");setResting(false);place(position,runway.vertical);if(flight)placeFlight(ox,oy);setGesture("holding");
  clearTimeout(holdTimer.current);holdTimer.current=setTimeout(()=>{if(grab.current&&!grab.current.moved)setGesture("petting");},330);
 }
 function move(event){
  const g=grab.current;if(!g||g.id!==event.pointerId)return;
  const dx=event.clientX-g.x,dy=event.clientY-g.y;
  if(!g.moved&&Math.hypot(dx,dy)<6)return;
  if(!g.moved){g.moved=true;clearTimeout(holdTimer.current);setGesture("dragging");}
  if(g.flight){const point=petFlightFreePosition(g.originX+dx,g.originY+dy,runway.travelX,runway.travelY);if(Math.abs(point.x-g.flightX)>.25)g.dir=Math.sign(point.x-g.flightX);g.flightX=point.x;g.flightY=point.y;host.current?.style.setProperty("--pet-grab-direction",String(g.dir));placeFlight(point.x,point.y);if(event.cancelable)event.preventDefault();return;}
  const next=petDragPosition(g.origin,g.vertical?dy:dx,g.travel);
  if(Math.abs(next-g.position)>.25){g.dir=Math.sign(next-g.position);host.current?.style.setProperty("--pet-grab-direction",String(g.dir));}
  g.position=next;place(next,g.vertical);
  if(event.cancelable)event.preventDefault();
 }
 function end(event,cancel=false){
  const g=grab.current;if(!g||g.id!==event.pointerId)return;
  grab.current=null;clearTimeout(holdTimer.current);
  try{if(event.currentTarget.hasPointerCapture?.(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}catch{}
  if(g.flight){
   const reduced=!!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
   const plan=petFlightReleasePlan(g.flightX,g.flightY,runway.travelX,runway.travelY,cycle,{motion:runway.motion,moved:g.moved,cancelled:cancel,reduced});
   const point=plan.route;
   const target=(p,ms)=>{host.current?.style.setProperty("--pet-return-x",p.x+"px");host.current?.style.setProperty("--pet-return-y",p.y+"px");host.current?.style.setProperty("--pet-transition",ms+"ms");};
   const resume=()=>{setPhase(point?.delay||0);setGesture("idle");};
   const glide=()=>{
    if(!point||!plan.glideMs){resume();return;}
    target(point,plan.glideMs);setGesture("gliding");glideTimer.current=setTimeout(resume,plan.glideMs);
   };
   if(reduced){
    host.current?.style.setProperty("--pet-reduced-x",plan.release.x+"px");host.current?.style.setProperty("--pet-reduced-y",plan.release.y+"px");resume();
   }else if(plan.landing){
    target(plan.landing,plan.landingMs);setGesture("landing");
    glideTimer.current=setTimeout(()=>{
     placeFlight(plan.landing.x,plan.landing.y);setGesture("landed");interact("drag");
     glideTimer.current=setTimeout(()=>{clearTimeout(timer.current);setPlay(false);setReaction("none");glide();},850);
    },plan.landingMs);
   }else if(g.moved||cancel||plan.glideMs){glide();}
   else{resume();}
   if(g.moved||cancel)return;
  }else{setPhase(petPatrolDelay(g.position,runway.travel,g.dir,cycle));setGesture("idle");}
  if(!cancel){const now=performance.now(),intent=g.moved?"drag":now-g.started>=330?"hold":petTapIntent(lastTap.current,now);lastTap.current=intent==="tap"?now:0;interact(intent);}
 }
 const click=event=>{if(event.detail===0){const now=performance.now(),intent=petTapIntent(lastTap.current,now);lastTap.current=intent==="tap"?now:0;interact(intent);}};
 return createPortal(<div ref={host} className="public-pet-runway" data-pet-edge="bottom" data-dock-edge={runway.dockEdge} data-motion={runway.motion} data-vertical={runway.vertical?"true":"false"} data-reacting={play?"true":"false"} data-reaction={reaction} data-resting={resting?"true":"false"} data-listening={listening?"true":"false"} data-gesture={gesture} data-roost-pose={runway.roost?.pose||"none"} data-roost-phase={roostPhase} data-species={pet.kind} style={{left:runway.x,top:runway.y,"--pet-travel":runway.travel+"px","--pet-travel-x":(runway.travelX||0)+"px","--pet-travel-y":(runway.travelY||0)+"px","--pet-angle":"0deg","--pet-forward":1,"--pet-phase-delay":phase+"s","--pet-cycle":cycle+"s"}}>
  <div className="public-pet-traveler"><button type="button" className="public-pet-button" aria-label={"Play with "+pet.name} aria-description={runway.motion==="fly"?"Tap to play, double tap for a surprise, hold to pet or drag down and release to let your companion land.":flight?"Tap to play, double tap for a surprise, hold or drag the balloon anywhere within its clear flight area.":"Tap to wake or play, double tap for a surprise, hold to pet, or drag along the navigation bar."} title={pet.name} onClick={click} onDoubleClick={()=>{lastTap.current=0;interact("double");}} onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={event=>end(event,true)} onLostPointerCapture={event=>end(event,true)}>
   <span className="public-pet-orient">{(gesture==="landed"||(runway.motion==="perch"&&reaction==="land"))&&<span className="public-pet-touchdown" aria-hidden="true"/>}{runway.motion==="balloon"&&<PixelBalloon/>}<span className="public-pet-actor" key={playTick}><PetArt kind={pet.kind} seed={pet.seed} roost={gesture==="roosted"}/></span>{gesture==="roosted"&&roostPhase==="stretch"&&(pet.kind==="songbird"||pet.kind==="owl")&&<span className="public-pet-roost-chirp" aria-hidden="true">♪</span>}{runway.motion==="balloon"&&<PixelBasket/>}{play&&(attention?<PetAttentionBubble key={playTick} reaction={reaction}/>:<PetReactionBurst key={playTick} reaction={reaction}/>)}{gesture==="petting"&&<span className="public-pet-love" aria-hidden="true">♥</span>}{listening&&!play&&gesture==="idle"&&<span className="public-pet-music" aria-hidden="true">♪</span>}</span>
  </button></div></div>,document.body);
}
