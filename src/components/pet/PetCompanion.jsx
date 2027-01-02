import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {createPortal} from "react-dom";
import {useAuth} from "@/lib/AuthContext";
import {Dialog,DialogContent,DialogTitle,DialogDescription,DialogTrigger} from "@/components/ui/dialog";
import {PetArt,EggArt} from "./PetArt";
import {PET_EVENT,PET_DEFAULT,PET_KINDS,selectablePetKinds,newPetSeed,legacyPetSeed,petTraits,petKey,normalizePet,hatchPet,petRunway} from "@/lib/publicPet";
import "./pet.css";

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
 const [open,setOpen]=useState(false),[name,setName]=useState(PET_DEFAULT),[kind,setKind]=useState("cat"),[seeds,setSeeds]=useState(()=>Object.fromEntries(selectablePetKinds.map(k=>[k,newPetSeed()]))),[hatching,setHatching]=useState(false),[message,setMessage]=useState(""),[confirmReset,setConfirmReset]=useState(false);
 const timer=useRef(null);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 useEffect(()=>{setOpen(false);setHatching(false);clearTimeout(timer.current);},[account]);
 if(!account)return null;
 const changeOpen=value=>{setOpen(value);setMessage("");setConfirmReset(false);if(value){setKind(pet?.kind||"cat");setName(pet?.name||PET_DEFAULT);if(!pet)setSeeds(Object.fromEntries(selectablePetKinds.map(k=>[k,newPetSeed()])));}else{clearTimeout(timer.current);setHatching(false);}};
 const hatch=()=>{
  if(pet||hatching)return;
  if(!save(hatchPet(name,kind,seeds[kind]))){setMessage("Your companion couldn't hatch. Reopen your profile after signing in.");return;}
  setHatching(true);clearTimeout(timer.current);timer.current=setTimeout(()=>setHatching(false),760);
 };
 const rename=()=>{if(pet&&save({...pet,name})){setMessage("Name saved.");}else setMessage("Your name couldn't be saved.");};
 return <Dialog open={open} onOpenChange={changeOpen}>
  <DialogTrigger asChild><button type="button" className="public-pet-egg-button" aria-label={pet?"Manage your PUBLIC pet":"Hatch a PUBLIC pet"} title={pet?"Your companion":"Hatch a companion"}><EggArt/></button></DialogTrigger>
  <DialogContent className="public-pet-dialog" aria-label="Your companion">
   <span className="public-pet-eyebrow">PUBLIC. <span>PETS</span></span>
   <DialogTitle>{pet?pet.name:"Meet your companion."}</DialogTitle>
   <DialogDescription>{pet?"Your little listening buddy.":"Every digital creature is one of a kind."}</DialogDescription>
   <div className="public-pet-stage" data-hatching={hatching?"true":"false"} style={{"--pet-accent":petTraits(pet?.kind||kind,pet?.seed||seeds[kind]).eye}}>
    <span className="public-pet-stage-ring" aria-hidden="true"/><span className="public-pet-stage-sparkle" aria-hidden="true">✦</span><span className="public-pet-stage-sparkle second" aria-hidden="true">✧</span>
    {pet?<PetArt kind={pet.kind} seed={pet.seed}/>:<><EggArt key={seeds[kind]} kind={kind} className="public-pet-large-egg"/><button type="button" className="public-pet-shuffle" aria-label="Discover a different digital DNA" title="Shuffle your egg" onClick={()=>setSeeds(prev=>({...prev,[kind]:newPetSeed()}))}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h3c4 0 7 10 11 10h4m-4-4 4 4-4 4M3 17h3c1.7 0 3.1-1.8 4.5-4M14 9c1-1.4 2-2 3-2h4m-4-4 4 4-4 4"/></svg></button></>}
    {hatching&&<EggArt kind={pet?.kind||kind} className="public-pet-shell"/>}
   </div>
   {!pet?<><div className="public-pet-choices" role="group" aria-label="Choose a pet">{selectablePetKinds.map(value=>{const option=PET_KINDS[value];return <button key={value} type="button" aria-pressed={kind===value} className="public-pet-choice" style={{"--pet-choice-accent":option.accent}} onClick={()=>{setKind(value);setName(option.name);setMessage("");}}><PetArt kind={value} seed={seeds[value]}/><strong>{option.label}</strong></button>})}</div>
    <button type="button" className="public-pet-primary" onClick={hatch}>Hatch {PET_KINDS[kind].name}</button></>:<>
    <div className="public-pet-name"><label htmlFor="public-pet-name">Name</label><input id="public-pet-name" maxLength={24} value={name} onChange={e=>{setName(e.target.value);setMessage("");}} placeholder={PET_KINDS[pet.kind].name}/></div>
    {name.trim()!==pet.name&&<button type="button" className="public-pet-secondary" onClick={rename}>Save name</button>}
    <button type="button" className="public-pet-primary" onClick={()=>save({...pet,visible:!pet.visible})}>{pet.visible?"Let them rest":"Bring to navigation"}</button>
    <p className="public-pet-hint">Tap {pet.name} on the dock to play.</p>
    {confirmReset?<div className="public-pet-reset"><p>Return to an egg? This replaces your companion on this device.</p><div><button type="button" onClick={()=>setConfirmReset(false)}>Keep pet</button><button type="button" onClick={()=>{if(returnToEgg()){setConfirmReset(false);setKind("cat");setName(PET_DEFAULT);setSeeds(Object.fromEntries(selectablePetKinds.map(k=>[k,newPetSeed()])));}else setMessage("Couldn’t reset your pet.");}}>Return to egg</button></div></div>:<button type="button" className="public-pet-reset-link" onClick={()=>setConfirmReset(true)}>Choose a new egg</button>}
   </>}
   <p className="public-pet-hint public-pet-local">{temporary?"Device storage unavailable • session only":"Private • on this device"}</p>
   {message&&<p role="status" className="public-pet-hint">{message}</p>}
  </DialogContent>
 </Dialog>;
}
const DOCK=".public-app .mobile-tab-bar,.public-app aside.public-mini-rail[data-edge]";
const BLOCKERS=".public-app .player-surface, .public-app .mobile-nav-search";
const MODAL='[role="dialog"][aria-modal="true"],[role="menu"]';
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
  if(root)mutation.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:["data-edge","data-mobile-edge","data-collapsed","data-dock-dragging","class","style","aria-hidden","aria-modal"]});
  mutation.observe(document.body,{childList:true});mutation.observe(document.documentElement,{attributes:true,attributeFilter:["class"]});
  window.addEventListener("resize",animate);window.addEventListener("public:rail-motion-settled",animate);
  document.addEventListener("visibilitychange",schedule);document.addEventListener("transitionrun",moved,true);document.addEventListener("pointermove",moved,{passive:true,capture:true});
  window.visualViewport?.addEventListener("resize",animate);schedule();
  return()=>{dead=true;cancelAnimationFrame(frame);resize?.disconnect();mutation.disconnect();window.removeEventListener("resize",animate);window.removeEventListener("public:rail-motion-settled",animate);document.removeEventListener("visibilitychange",schedule);document.removeEventListener("transitionrun",moved,true);document.removeEventListener("pointermove",moved,true);window.visualViewport?.removeEventListener("resize",animate);};
 },[enabled,route]);
 return runway;
}
export default function PetCompanion({uid,route,hidden=false,listening=false}){
 const {pet}=usePet(uid),show=!!(uid&&pet?.visible&&!hidden);
 const runway=useRunway(show,route),[play,setPlay]=useState(false),[playTick,setPlayTick]=useState(0),timer=useRef(null);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 useEffect(()=>{if(!show||!runway){clearTimeout(timer.current);setPlay(false);}},[show,!!runway]);
 if(!show||!runway)return null;
 const interact=()=>{clearTimeout(timer.current);setPlay(true);setPlayTick(n=>n+1);timer.current=setTimeout(()=>setPlay(false),1150);};
 return createPortal(<div className="public-pet-runway" data-vertical={runway.vertical?"true":"false"} data-reacting={play?"true":"false"} data-listening={listening?"true":"false"} style={{left:runway.x,top:runway.y,"--pet-travel":runway.travel+"px","--pet-angle":runway.angle+"deg","--pet-forward":runway.angle===180||runway.angle===-90?-1:1}}><div className="public-pet-traveler"><button type="button" className="public-pet-button" aria-label={"Play with "+pet.name} title={pet.name} onClick={interact}><span className="public-pet-orient"><PetArt key={playTick} kind={pet.kind} seed={pet.seed}/><span className="public-pet-nap" aria-hidden="true">zZ</span>{play&&<span key={playTick} className="public-pet-heart" aria-hidden="true">♥</span>}{listening&&!play&&<span className="public-pet-music" aria-hidden="true">♪</span>}</span></button></div></div>,document.body);
}
