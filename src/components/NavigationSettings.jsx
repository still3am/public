import {GlassControl,glassStyle,useNavigationGlass} from "@/components/NavigationGlass";
import { useState,useEffect,useRef,useLayoutEffect } from "react";
import {useRailPosition} from "@/components/useRailDock";
import {setRailPosition} from "@/lib/railPosition";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ArrowLeft, ArrowRight, Plus, Minus, MoreHorizontal, Search, UserRound } from "lucide-react";

const defaults=["/","/moments","/library","/search"];

export function validPins(value,links,choices=defaults){
 const filter=items=>[...new Set(items)].filter(id=>links.some(([path])=>path===id)).slice(0,choices.length);
 const pins=Array.isArray(value)?filter(value):[];
 return pins.length?pins:filter(choices);
}

export function useMenuHold(showSettings){
 const open=()=>{window.dispatchEvent(new CustomEvent("public:player-tip-used",{detail:"navigation"}));showSettings()};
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
   "data-customize-dock":true,"data-player-tip":"navigation",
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

export function NavigationSettings({pins,links,close,save,trigger,choices=defaults,mobile=false,autoCollapse=true,onAutoCollapseChange,mobilePosition="bottom",mobileEdges=["bottom"],onMobilePositionChange}){
 const glass=useNavigationGlass();
 const desktopPosition=useRailPosition();
 const position=mobile?mobilePosition:desktopPosition;
 const [positionNotice,setPositionNotice]=useState('');
 const [draft,commit]=useState(pins);
 const scroll=useRef(null);
 const previous=useRef(null);
 const running=useRef(new Map());
 function setDraft(next){
   const before=new Map();
   if(scroll.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches){
     for(const el of scroll.current.querySelectorAll("[data-nav-move]")){
       before.set(el.dataset.navMove,el.getBoundingClientRect());
     }
   }
   previous.current=before;
   commit(next);
 }
 useLayoutEffect(()=>{
   const before=previous.current;
   previous.current=null;
   if(!before?.size || !scroll.current)return;
   for(const animation of running.current.values())animation.cancel();
   running.current.clear();
   const moves=Array.from(scroll.current.querySelectorAll("[data-nav-move]"),el=>{
     const from=before.get(el.dataset.navMove),to=el.getBoundingClientRect();
     return {el,x:from?from.left-to.left:0,y:from?from.top-to.top:0,added:!from};
   });
   for(const {el,x,y,added} of moves){
     if(!el.animate || (!x&&!y&&!added))continue;
     const enter=added || Math.abs(y)>110;
     const first=enter?{opacity:0,transform:"translateY(5px)"}:{transform:"translate("+x+"px,"+y+"px)"};
     const animation=el.animate([first,{opacity:1,transform:"none"}],{duration:enter?180:265,easing:"cubic-bezier(.22,.8,.22,1)"});
     running.current.set(el,animation);
     animation.onfinish=()=>{if(running.current.get(el)===animation)running.current.delete(el)};
   }
 },[draft]);
 const [error,setError]=useState(false);
 function move(i,step){
   const next=[...draft];
   next.splice(i+step,0,...next.splice(i,1));
   setDraft(next);
 }
 const ordered=[...draft,...links.map(([path])=>path).filter(path=>!draft.includes(path))];
 return <Dialog open onOpenChange={v=>{if(!v)close()}}>
   <DialogContent className="pm-nav-editor max-w-md rounded-3xl" onCloseAutoFocus={e=>{e.preventDefault();trigger.current?.focus({preventScroll:true})}}>
     <header className="px-5 pt-5 pb-3">
       <DialogTitle className="pr-8 text-lg">Customize navigation</DialogTitle>
       <DialogDescription className="mt-1 text-sm">{mobile?"Choose up to three shortcuts.":"Choose up to four shortcuts."}</DialogDescription>
     </header>
     <div ref={scroll} className="pm-nav-scroll">
     <div className="pm-nav-preview" data-glass={glass.enabled}><div style={glassStyle(glass.strength)} className={"flex justify-evenly items-center rounded-full bg-foreground/5 py-3.5 "+(glass.enabled?"glass-sample":"")} aria-hidden="true">
       {draft.map(id=>{const Icon=links.find(([path])=>path===id)?.[2];return Icon?<Icon data-nav-move={"preview"+id} size={21} key={id}/>:null})}
       <span className="h-5 w-px bg-foreground/20"/><UserRound data-nav-move="profile" size={20}/><MoreHorizontal data-nav-move="more" size={21}/>{mobile && <Search data-nav-move="search" size={20}/>}
     </div>
     </div><GlassControl compact/>
     {mobile && onAutoCollapseChange && <div className="border-t border-border/60 py-3"><button type="button" role="switch" aria-label="Auto-hide navigation" aria-checked={autoCollapse} onClick={()=>onAutoCollapseChange(!autoCollapse)} className="flex items-center gap-3 text-left w-full min-h-11"><span className="flex-1"><span className="block text-sm font-semibold">Auto-hide navigation</span><span className="block text-xs text-muted-foreground mt-0.5">Swipe back or pull the grip to reveal.</span></span><span aria-hidden="true" className={"motion-safe:transition-colors relative w-12 h-7 mx-1 rounded-full shrink-0 "+(autoCollapse?"bg-foreground":"bg-foreground/20")}><span className={"absolute top-1 left-1 w-5 h-5 rounded-full bg-background motion-safe:transition-transform "+(autoCollapse?"translate-x-5":"")}/></span></button></div>}
     {(!mobile||onMobilePositionChange) && <section className="border-t border-border/60 py-3" aria-labelledby="dock-position-label">
       <div className="flex items-baseline justify-between gap-2"><h3 id="dock-position-label" className="text-sm font-semibold">Dock position</h3><span className="text-xs text-muted-foreground">Applies immediately</span></div>
       <p className="text-xs text-muted-foreground mt-1 mb-3">{mobile?"Choose an edge, or hold and drag P. or the collapsed grip.":"Choose an edge or drag P. to move the navigation."}</p>
       <div role="group" aria-label="Dock position" className="grid grid-cols-4 gap-1.5">
       {["left","top","right","bottom"].map(edge=><button key={edge} type="button" aria-pressed={position===edge} aria-label={"Dock "+edge} disabled={mobile&&!mobileEdges.includes(edge)}
         onClick={()=>{const saved=mobile?onMobilePositionChange(edge):setRailPosition(edge);setPositionNotice(saved?"Navigation moved to "+edge+".":"Navigation moved for this session only.")}}
         className={"min-h-[58px] flex flex-col items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[11px] font-medium motion-safe:transition-colors disabled:opacity-35 disabled:cursor-not-allowed "+(position===edge?"bg-foreground text-background":"bg-foreground/[.05] text-foreground hover:bg-foreground/10")}>
         <span aria-hidden="true" className="relative block w-7 h-[21px] rounded-[5px] border border-current">
           <span className={"absolute rounded-full bg-current "+({left:"left-[3px] top-[3px] bottom-[3px] w-1",right:"right-[3px] top-[3px] bottom-[3px] w-1",top:"top-[3px] left-[3px] right-[3px] h-1",bottom:"bottom-[3px] left-[3px] right-[3px] h-1"}[edge])}/>
         </span>
         {edge.charAt(0).toUpperCase()+edge.slice(1)}
       </button>)}
       </div><p role="status" className="sr-only">{positionNotice}</p>
     </section>}
     <div className="border-t border-border/60 pt-2">
       {ordered.map(id=>{
         const link=links.find(([path])=>path===id);
         if(!link)return null;
         const [,label,Icon]=link,i=draft.indexOf(id),active=i>=0;
         return <div key={id}>
           {i===0 && <p className="text-xs text-muted-foreground py-2" aria-live="polite">Pinned · {draft.length} of {choices.length}</p>}
           {ordered[draft.length]===id && <p className="text-xs text-muted-foreground py-2">Available in More</p>}
           <div data-nav-move={"row"+id} className="flex items-center gap-1 min-h-12">
             <Icon size={18} className="shrink-0"/><span className="flex-1 text-sm font-medium">{label}</span>
             {active && [-1,1].map(step=><button key={step} className="h-11 w-11 grid place-items-center rounded-full hover:bg-accent disabled:opacity-25" aria-label={`Move ${label} ${step<0?"earlier":"later"}`} disabled={i+step<0||i+step>=draft.length} onClick={()=>move(i,step)}>{step<0?<ArrowLeft size={17}/>:<ArrowRight size={17}/>}</button>)}
             <button className="grid h-11 w-11 place-items-center rounded-full hover:bg-foreground/5 disabled:opacity-30" disabled={active?draft.length===1:draft.length>=choices.length} aria-label={(active?"Remove ":"Add ")+label} onClick={()=>setDraft(active?draft.filter(path=>path!==id):[...draft,id])}>{active?<Minus size={18}/>:<Plus size={18}/>}</button>
           </div>
         </div>
       })}
     </div>
     </div>
     <footer className="pm-nav-footer">
     {error && <p role="alert">Couldn’t save. Allow browser storage and try again.</p>}
     <div className="flex justify-between items-center">
       <button className="px-3 h-11 text-sm" onClick={()=>setDraft(validPins(null,links,choices))}>Reset</button>
       <button className="px-6 h-11 rounded-full bg-foreground text-background font-semibold" onClick={()=>{if(!save(draft))setError(true)}}>Save</button>
     </div>
     </footer>
   </DialogContent>
 </Dialog>
}

