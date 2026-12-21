import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ArrowLeft, ArrowRight, Plus, Minus, SlidersHorizontal, UserRound } from "lucide-react";

const defaults=["/","/moments","/library","/search"];
const compactNames={"/top":"Charts","/recent":"Recent","/downloads":"Offline","/notifications":"Alerts","/upload":"Upload","/my-uploads":"Files","/artist-dashboard":"Artist","/music-requests":"Requests","/suggestions":"Ideas"};

function validPins(value,links){
 const filter=items=>[...new Set(items)].filter(id=>links.some(([path])=>path===id)).slice(0,4);
 const pins=Array.isArray(value)?filter(value):[];
 return pins.length?pins:filter(defaults);
}

function useMenuHold(open){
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

function NavigationSettings({pins,links,close,save,trigger}){
 const [draft,setDraft]=useState(pins);
 const [error,setError]=useState(false);
 function move(i,step){
   const next=[...draft];
   next.splice(i+step,0,...next.splice(i,1));
   setDraft(next);
 }
 const ordered=[...draft,...links.map(([path])=>path).filter(path=>!draft.includes(path))];
 return <Dialog open onOpenChange={v=>{if(!v)close()}}>
   <DialogContent className="max-w-md rounded-3xl p-5 gap-3" onCloseAutoFocus={e=>{e.preventDefault();trigger.current?.focus({preventScroll:true})}}>
     <DialogTitle>Customize navigation</DialogTitle>
     <DialogDescription>Choose one to four shortcuts. Remove one to make room. Profile and More stay in place. Your choices are saved on this device.</DialogDescription>
     <div className="flex justify-center items-center gap-4 rounded-full bg-foreground/5 py-3" aria-hidden="true">
       {draft.map(id=>{const Icon=links.find(([path])=>path===id)?.[2];return Icon?<Icon size={21} key={id}/>:null})}
       <span className="h-5 w-px bg-foreground/20"/><UserRound size={20}/><MoreHorizontal size={21}/>
     </div>
     <div className="max-h-[45dvh] overflow-y-auto overscroll-contain">
       {ordered.map(id=>{
         const link=links.find(([path])=>path===id);
         if(!link)return null;
         const [,label,Icon]=link,i=draft.indexOf(id),active=i>=0;
         return <div key={id}>
           {i===0 && <p className="text-xs text-muted-foreground py-2" aria-live="polite">On your dock · {draft.length} of 4</p>}
           {ordered[draft.length]===id && <p className="text-xs text-muted-foreground py-2">Available in More</p>}
           <div className="flex items-center gap-2 min-h-12">
             <Icon size={18} className="shrink-0"/><span className="flex-1 text-sm font-medium">{label}</span>
             {active && [-1,1].map(step=><button key={step} className="h-11 w-11 grid place-items-center rounded-full hover:bg-accent disabled:opacity-25" aria-label={`Move ${label} ${step<0?"earlier":"later"}`} disabled={i+step<0||i+step>=draft.length} onClick={()=>move(i,step)}>{step<0?<ArrowLeft size={17}/>:<ArrowRight size={17}/>}</button>)}
             <button className="grid h-11 w-11 place-items-center rounded-full bg-foreground/5 disabled:opacity-30" disabled={active?draft.length===1:draft.length>=4} aria-label={(active?"Remove ":"Add ")+label} onClick={()=>setDraft(active?draft.filter(path=>path!==id):[...draft,id])}>{active?<Minus size={18}/>:<Plus size={18}/>}</button>
           </div>
         </div>
       })}
     </div>
     {error && <p role="alert">Couldn’t save. Allow browser storage and try again.</p>}
     <div className="flex justify-between items-center">
       <button className="px-3 h-11 text-sm" onClick={()=>setDraft(validPins(null,links))}>Reset defaults</button>
       <button className="px-6 h-11 rounded-full bg-foreground text-background font-semibold" onClick={()=>{if(!save(draft))setError(true)}}>Save</button>
     </div>
   </DialogContent>
 </Dialog>
}

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import AccountPicker from "@/components/profile/AccountPicker";
import {Music2} from 'lucide-react';
import {canUploadMusic} from '@/lib/creatorAccess';
import { NavLink } from "react-router-dom";
import { Home, GalleryVerticalEnd, Search, TrendingUp, Clock, Library as LibraryIcon, Disc3, Upload, Bell, MoreHorizontal, ListMusic, CloudOff, FolderOpen, BarChart3, Shield, Lightbulb, LifeBuoy } from "lucide-react";
import { useMyPlaylists } from "@/hooks/useMyPlaylists";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { useAuth } from "@/lib/AuthContext";
import { useUnreadCount } from "@/hooks/useNotifications";
import { useNotificationRing } from "@/hooks/useNotificationRing";
import Avatar from "@/components/Avatar";
import Logo from "@/components/Logo";

import ThemeToggle from "@/components/ThemeToggle";
import "./sidebar-rail.css";
import useRailDock from '@/components/useRailDock';

function useDockLabel(side) {
  const [legend,setLegend]=useState([]);
  const legendTimer=useRef(null);
  function dismiss(){
    clearTimeout(legendTimer.current);
    setLegend([]);
  }
  function toggleLegend(event){
    hide();
    if(legend.length){dismiss();return}
    const nav=event.currentTarget.closest("aside").querySelector(".mini-rail-links");
    const box=nav.getBoundingClientRect();
    const items=[];
    for(const target of nav.querySelectorAll(".rail-action[data-dock-label]")){
      const r=target.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      if(y<box.top || y>box.bottom || x<box.left || x>box.right)continue;
      const gap=16;
      const positions={
        right:[r.right+14,y,"0,-50%"],left:[r.left-14,y,"-100%,-50%"],
        top:[x,r.top-gap,"-50%,-100%"],bottom:[x,r.bottom+gap,"-50%,0"]
      };
      const [left,top,offset]=positions[side];
      items.push({x,y,active:target.getAttribute("aria-current")==="page",label:target.dataset.dockLabel,style:{left,top,transform:"translate("+offset+")"}});
    }
    setLegend(items);
    legendTimer.current=setTimeout(dismiss,4500);
  }
  useEffect(()=>{
    if(!legend.length)return;
    const outside=e=>{if(!e.target.closest?.(".public-mini-rail .desktop-sidebar-brand"))dismiss()};
    const escape=e=>{if(e.key==="Escape")dismiss()};
    const events=["resize","scroll","pointercancel","blur"];
    events.forEach(name=>window.addEventListener(name,dismiss));
    document.addEventListener("scroll",dismiss,true);
    document.addEventListener("pointerdown",outside,true);
    document.addEventListener("keydown",escape);
    return ()=>{
      clearTimeout(legendTimer.current);
      events.forEach(name=>window.removeEventListener(name,dismiss));
      document.removeEventListener("scroll",dismiss,true);
      document.removeEventListener("pointerdown",outside,true);
      document.removeEventListener("keydown",escape);
    };
  },[legend]);

  const [tip,setTip]=useState(null);
  const timer=useRef(null);
  function hide(){
    clearTimeout(timer.current);
    setTip(null);
  }
  useEffect(()=>{
    const events=["resize","scroll","blur","pointercancel"];
    events.forEach(name=>window.addEventListener(name,hide,true));
    return ()=>{
      clearTimeout(timer.current);
      events.forEach(name=>window.removeEventListener(name,hide,true));
    };
  },[side]);
  function show(event,delay,touch=false,duration=300){
    const target=event.target.closest("[data-dock-label]");
    hide();
    if(!target || target.getAttribute("aria-expanded")==="true")return;
    timer.current=setTimeout(()=>{
      if(!target.isConnected)return;
      const r=target.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2;
      const coords={
        right:[r.right+14,y,"0,-50%"],
        left:[r.left-14,y,"-100%,-50%"],
        top:[x,r.top-14,"-50%,-100%"],
        bottom:[x,r.bottom+14,"-50%,0"]
      };
      const [left,top,offset]=coords[side];
      setTip({label:target.dataset.dockLabel,style:{left,top,transform:"translate("+offset+")"}});
      if(touch)timer.current=setTimeout(hide,duration);
    },delay);
  }
  return {
    toggleLegend, expanded:!!legend.length,
    events:{
      onPointerMove:e=>{if(legend.length && e.currentTarget.dataset.dragging)dismiss()},
      onPointerOver:e=>{if(e.pointerType!=="touch" && !e.target.closest("[data-dock-label]")?.contains(e.relatedTarget instanceof Node?e.relatedTarget:null))show(e,100)},
      onPointerLeave:e=>{if(e.pointerType!=="touch")hide()},
      onPointerUp:e=>{if(e.pointerType==="touch" && !e.currentTarget.dataset.dragging && !e.target.closest(".desktop-sidebar-brand"))show(e,0,true,950)},
      onPointerDown:e=>e.pointerType==="touch"?show(e,0,true):hide(),
      onFocus:e=>{if(e.target.matches(":focus-visible"))show(e,0)},
      onBlur:hide,
      onKeyDown:e=>{if(e.key==="Escape")hide()},
      onClick:e=>{if(e.detail===0)hide();if(legend.length && !e.target.closest(".desktop-sidebar-brand"))dismiss()}
    },
    label:legend.length ? createPortal((side==="top"||side==="bottom")?
      <div aria-hidden="true" className="public-dock-strip" data-side={side}
        style={{left:legend[0].x-29,top:legend[0].style.top,transform:side==="top"?"translateY(-100%)":"none"}}>
        {legend.map(item=><span key={item.label} data-active={item.active}>{item.label}</span>)}
      </div> : legend.map((item,i)=><div key={item.label} aria-hidden="true" className="public-dock-tip public-dock-key" style={item.style}><span style={{animationDelay:i*22+"ms"}}>{item.label}</span></div>),document.body) : tip && createPortal(<div aria-hidden="true" className="public-dock-tip" style={tip.style}><span>{tip.label}</span></div>,document.body)
  };
}

export default function Sidebar() {
  const {user}=useAuth();
  return <AccountDock key={user?.id??"guest"} user={user}/>;
}
function AccountDock({user}){
  const unread = useUnreadCount(),{ playlists } = useMyPlaylists();
  const ringing = useNotificationRing(unread);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const profileLink = useRef(null);
  const pressTimer = useRef(null);
  const start = useRef(null);
  const held = useRef(false);
  function stopPress() {
    clearTimeout(pressTimer.current);
    start.current = null;
  }

  useEffect(() => () => clearTimeout(pressTimer.current), []);

  function beginPress(event) {
    if (!user || event.button !== 0 || !event.isPrimary) return;
    stopPress();
    held.current = false;
    start.current = { x: event.clientX, y: event.clientY };
    pressTimer.current = setTimeout(() => {
      held.current = true;
      setAccountsOpen(true);
    }, 450);
  }

  function movePress(event) {
    const origin = start.current;
    if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10) stopPress();
  }

  function openAccounts(event) {
    if (!user) return;
    event.preventDefault();
    stopPress();
    held.current = true;
    setAccountsOpen(true);
  }

  const groups = [
  { label: "Discover", links: [["/", "Home", Home, true], ["/search", "Search", Search], ["/moments", "Moments", GalleryVerticalEnd], ["/top", "Top charts", TrendingUp], ["/recent", "Recently added", Clock], ["/records", "Artists", Disc3]] },
  ...(user ? [{ label: "Your music", links: [["/library", "Library", LibraryIcon], ["/downloads", "Offline music", CloudOff], ["/notifications", "Notifications", Bell]] }] : []),
  { label: "Create & connect", links: [...(canUploadMusic(user)?[["/upload", "Upload music", Upload]]:[]), ...(canUploadMusic(user) ? [["/my-uploads", "Your uploads", FolderOpen], ...(user.creator_role=== "artist" ? [["/artist-dashboard", "Artist dashboard", BarChart3]] : [])] : []), ["/music-requests", "Music Requests", Music2], ["/suggestions", "Ideas", Lightbulb], ...(user?.role === "admin" ? [["/admin", "Admin", Shield]] : [])] }];

  const dock = useRailDock();
  const [more, setMore] = useState(false);

  const links = groups.flatMap(group => group.links);
  const storageKey="public:dock:v1:"+(user?.id??"guest");
  const [saved,setSaved]=useState(()=>{try{return JSON.parse(localStorage.getItem(storageKey))}catch{return null}});
  const primary=validPins(saved,links);
  const [editing,setEditing]=useState(false);
  const menuButton=useRef(null);
  function customize(){setMore(false);setEditing(true)}
  const hold=useMenuHold(customize);
  function save(next){
    try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{return false}
    setSaved(next);setEditing(false);return true;
  }
  const extras = groups.map(group => ({...group, links:group.links.filter(([to]) => !primary.includes(to))}));
  if(user && playlists?.length) extras.push({label:"Playlists", links:playlists.slice(0,8).map(pl=>["/playlist/"+pl.id,pl.name,ListMusic])});
  extras.push({label:"Settings & help",links:[["/support","Help & support",LifeBuoy]]});
  const side = {left:"right",right:"left",top:"bottom",bottom:"top"}[dock["data-edge"]];
  const hint=useDockLabel(side);
  useEffect(()=>{
    const desktop=window.matchMedia("(min-width:768px)");
    const close=()=>{setMore(false);setEditing(false)};
    desktop.addEventListener("change",close);
    return ()=>desktop.removeEventListener("change",close);
  },[]);
  return <><aside {...dock} {...hint.events} data-collapsed="true" className="desktop-sidebar public-mini-rail hidden md:flex flex-col isolate overflow-hidden sidebar-surface">
   <button type="button" className="desktop-sidebar-brand" aria-label="Show navigation labels" aria-pressed={hint.expanded} data-dock-label="Tap for labels · Hold to move" onClick={hint.toggleLegend}><Logo compact width={22} label=""/></button>
   <nav className="mini-rail-links" aria-label="Main navigation">
    {primary.map(path=>{
      const link=links.find(([to])=>to===path);
      if(!link)return null;
      const [to,label,Icon,end]=link;
      return <NavLink className="rail-action" key={to} to={to} end={end} aria-label={label} data-dock-label={compactNames[to]||label}>
       <Icon size={22} strokeWidth={1.85} aria-hidden="true"/>
      </NavLink>;
    })}
    <NavLink ref={profileLink} to={user ? "/profile" : "/login"} className="desktop-account-link rail-action select-none [-webkit-touch-callout:none]"
    data-dock-label={user ? "Profile" : "Sign in"} aria-label={user ? "Your profile" : "Sign in"}
    aria-keyshortcuts={user ? "ArrowDown Shift+F10" : undefined}
    onPointerDown={beginPress} onPointerMove={movePress} onPointerUp={stopPress} onPointerCancel={stopPress} onPointerLeave={stopPress}
    onDragStart={event => { if (user) event.preventDefault(); }}
    onContextMenu={openAccounts}
    onKeyDown={event => { if (event.key === "ArrowDown" || (event.shiftKey && event.key === "F10")) openAccounts(event); }}
    onClick={event => { if (held.current && event.detail !== 0) event.preventDefault(); held.current = false; }}><Avatar user={user} size={26}/></NavLink>
    <Popover open={more} onOpenChange={setMore}>
     <PopoverTrigger asChild>
      <button {...hold} ref={menuButton} data-dock-label="More" className="rail-action" type="button" aria-label={unread>0?"More, "+unread+" unread notifications":"More"}>
       <MoreHorizontal size={22} aria-hidden="true"/>
       {unread>0 && <i aria-hidden="true" className={ringing?"mini-alert notification-ring":"mini-alert"}/>}
      </button>
     </PopoverTrigger>
     <PopoverContent aria-label="More destinations" side={side} sideOffset={14} collisionPadding={12} className="public-rail-menu rounded-3xl p-3">
      {extras.map(group=>group.links.length>0 && <section key={group.label}>
       <h3>{group.label}</h3>
       {group.links.map(([to,label,Icon])=><NavLink to={to} key={to} onClick={()=>setMore(false)}>
        <Icon size={18} aria-hidden="true"/><span className="truncate">{label}</span>
        {to==="/notifications" && unread>0 && <strong>{unread}</strong>}
       </NavLink>)}
      </section>)}
      <button type="button" className="flex items-center gap-3 w-full px-3 min-h-11 text-sm rounded-xl hover:bg-accent" onClick={customize}><SlidersHorizontal size={18}/>Customize navigation</button>
      <ThemeToggle accountId={user?.id}/>
     </PopoverContent>
    </Popover>
   </nav>
  {!editing && !more && !accountsOpen && hint.label}
  {accountsOpen && user && <AccountPicker user={user} onClose={() => setAccountsOpen(false)} restoreFocus={() => profileLink.current?.focus()} />}
 </aside>
 {editing && <NavigationSettings pins={primary} links={links} close={()=>setEditing(false)} save={save} trigger={menuButton}/>}
 </>;
}