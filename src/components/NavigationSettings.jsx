import {GlassControl,glassStyle,useNavigationGlass} from "@/components/NavigationGlass";
import { useState,useEffect,useRef } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ArrowLeft, ArrowRight, Plus, Minus, MoreHorizontal, Search, UserRound } from "lucide-react";

const defaults=["/","/moments","/library","/search"];

export function validPins(value,links,choices=defaults){
 const filter=items=>[...new Set(items)].filter(id=>links.some(([path])=>path===id)).slice(0,choices.length);
 const pins=Array.isArray(value)?filter(value):[];
 return pins.length?pins:filter(choices);
}

export function useMenuHold(open){
 const pending=useRef(null),blocked=useRef(false);
 function cancel(){
   clearTimeout(pending.current?.timer);
   pending.current=null;
 }
 useEffect(()=>{
   window.addEventListener("blur",cancel);
   return ()=>{cancel();window.removeEventListener("blur",cancel)};
 },[]);
 return {
   "data-customize-dock":true,
   "aria-keyshortcuts":"Shift+F10",
   onPointerDown(e){
     if(!e.isPrimary||e.button!==0)return;
     cancel();blocked.current=false;
     pending.current={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
       pending.current=null;blocked.current=true;open();
     },480)};
   },
   onPointerMove(e){
     const p=pending.current;
     if(p && Math.hypot(e.clientX-p.x,e.clientY-p.y)>9){cancel();blocked.current=true}
   },
   onPointerLeave:cancel,onPointerCancel:cancel,onPointerUp:cancel,
   onClickCapture(e){
     if(blocked.current && e.detail!==0){e.preventDefault();e.stopPropagation()}
     blocked.current=false;
   },
   onContextMenu(e){e.preventDefault();cancel();if(!blocked.current || e.pointerType==="mouse")open();blocked.current=true},
   onKeyDown(e){
     if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")){e.preventDefault();cancel();open()}
   }
 };
}

export function NavigationSettings({pins,links,close,save,trigger,choices=defaults,mobile=false}){
 const glass=useNavigationGlass();
 const [draft,setDraft]=useState(pins);
 const [error,setError]=useState(false);
 function move(i,step){
   const next=[...draft];
   next.splice(i+step,0,...next.splice(i,1));
   setDraft(next);
 }
 const ordered=[...draft,...links.map(([path])=>path).filter(path=>!draft.includes(path))];
 return <Dialog open onOpenChange={v=>{if(!v)close()}}>
   <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl p-5 gap-3" onCloseAutoFocus={e=>{e.preventDefault();trigger.current?.focus({preventScroll:true})}}>
     <DialogTitle>Customize navigation</DialogTitle>
     <DialogDescription>{mobile?"Choose up to three shortcuts. Profile, More and Search stay in place.":"Choose one to four shortcuts. Profile and More stay in place."} Remove one to make room. Your choices are saved on this device.</DialogDescription>
     <div className={glass.enabled?"rounded-3xl p-2 bg-gradient-to-r from-indigo-500 via-rose-400 to-cyan-500":""}><div style={glassStyle(glass.strength)} className={"flex justify-center items-center gap-4 rounded-full bg-foreground/5 py-3 "+(glass.enabled?"glass-sample":"")} aria-hidden="true">
       {draft.map(id=>{const Icon=links.find(([path])=>path===id)?.[2];return Icon?<Icon size={21} key={id}/>:null})}
       <span className="h-5 w-px bg-foreground/20"/><UserRound size={20}/><MoreHorizontal size={21}/>{mobile && <Search size={20}/>}
     </div>
     </div><GlassControl/>
     <div className="max-h-[38dvh] overflow-y-auto overscroll-contain">
       {ordered.map(id=>{
         const link=links.find(([path])=>path===id);
         if(!link)return null;
         const [,label,Icon]=link,i=draft.indexOf(id),active=i>=0;
         return <div key={id}>
           {i===0 && <p className="text-xs text-muted-foreground py-2" aria-live="polite">On your dock · {draft.length} of {choices.length}</p>}
           {ordered[draft.length]===id && <p className="text-xs text-muted-foreground py-2">Available in More</p>}
           <div className="flex items-center gap-2 min-h-12">
             <Icon size={18} className="shrink-0"/><span className="flex-1 text-sm font-medium">{label}</span>
             {active && [-1,1].map(step=><button key={step} className="h-11 w-11 grid place-items-center rounded-full hover:bg-accent disabled:opacity-25" aria-label={`Move ${label} ${step<0?"earlier":"later"}`} disabled={i+step<0||i+step>=draft.length} onClick={()=>move(i,step)}>{step<0?<ArrowLeft size={17}/>:<ArrowRight size={17}/>}</button>)}
             <button className="grid h-11 w-11 place-items-center rounded-full bg-foreground/5 disabled:opacity-30" disabled={active?draft.length===1:draft.length>=choices.length} aria-label={(active?"Remove ":"Add ")+label} onClick={()=>setDraft(active?draft.filter(path=>path!==id):[...draft,id])}>{active?<Minus size={18}/>:<Plus size={18}/>}</button>
           </div>
         </div>
       })}
     </div>
     {error && <p role="alert">Couldn’t save. Allow browser storage and try again.</p>}
     <div className="flex justify-between items-center">
       <button className="px-3 h-11 text-sm" onClick={()=>setDraft(validPins(null,links,choices))}>Reset defaults</button>
       <button className="px-6 h-11 rounded-full bg-foreground text-background font-semibold" onClick={()=>{if(!save(draft))setError(true)}}>Save</button>
     </div>
   </DialogContent>
 </Dialog>
}

