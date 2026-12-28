import {usePlaylistShortcuts} from "./PlaylistShortcuts";
import MenuDots from "./MenuDots";
import {validPins,useMenuHold,NavigationSettings} from "@/components/NavigationSettings";
import {SlidersHorizontal} from "lucide-react";
const compactNames={"/top":"Charts","/recent":"Recent","/downloads":"Offline","/notifications":"Alerts","/upload":"Upload","/my-uploads":"Files","/music-requests":"Requests","/suggestions":"Ideas"};
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import AccountPicker from "@/components/profile/AccountPicker";
import {Music2} from 'lucide-react';
import {canUploadMusic} from '@/lib/creatorAccess';
import { NavLink } from "react-router-dom";
import { Home, GalleryVerticalEnd, Search, TrendingUp, Clock, Library as LibraryIcon, Disc3, Upload, Bell, CloudOff, FolderOpen, Shield, Lightbulb, LifeBuoy, MessageCircle } from "lucide-react";
import { useMyPlaylists } from "@/hooks/useMyPlaylists";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { useAuth } from "@/lib/AuthContext";
import { useUnreadCount } from "@/hooks/useNotifications";
import {useMessagesUnread} from "@/hooks/useMessagesUnread";
import Avatar from "@/components/Avatar";
import Logo from "@/components/Logo";

import ThemeToggle from "@/components/ThemeToggle";
import "./sidebar-rail.css";
import useRailDock from '@/components/useRailDock';

function dockStripPosition(first,side){
  switch(side){
    case "left":return {left:first.x-40,top:first.y-25,transform:"translateX(-100%)"};
    case "right":return {left:first.x+40,top:first.y-25};
    case "top":return {left:first.x-29,top:first.y-40,transform:"translateY(-100%)"};
    default:return {left:first.x-29,top:first.y+40};
  }
}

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
      items.push({x,y,active:target.getAttribute("aria-current")==="page",label:target.dataset.dockLabel});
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
    label:legend.length ? createPortal(
      <div aria-hidden="true" className="public-dock-strip" data-side={side}
        style={dockStripPosition(legend[0],side)}>
        {legend.map(item=><span key={item.label} data-active={item.active}>{item.label}</span>)}
      </div>,document.body) : tip && createPortal(<div aria-hidden="true" className="public-dock-tip" style={tip.style}><span>{tip.label}</span></div>,document.body)
  };
}

export default function Sidebar() {
  const {user}=useAuth();
  return <AccountDock key={user?.id??"guest"} user={user}/>;
}
function AccountDock({user}){
  const unread = useUnreadCount(),dmUnread=useMessagesUnread(),{ playlists } = useMyPlaylists();
  const [accountsOpen, setAccountsOpen] = useState(false);
  useEffect(() => {
    if (accountsOpen) window.dispatchEvent(new CustomEvent("public:player-tip-used", {detail:"switch-profile"}));
  }, [accountsOpen]);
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
  ...(user ? [{ label: "Your music", links: [["/library", "Library", LibraryIcon], ["/downloads", "Offline music", CloudOff], ["/notifications", "Notifications", Bell], ["/messages", "Messages", MessageCircle]] }] : []),
  { label: "Create & connect", links: [...(canUploadMusic(user)?[["/upload", "Upload music", Upload]]:[]), ...(canUploadMusic(user) ? [["/my-uploads", "Your uploads", FolderOpen]] : []), ["/music-requests", "Music Requests", Music2], ["/suggestions", "Ideas", Lightbulb], ...(user?.role === "admin" ? [["/admin", "Admin", Shield]] : [])] }];

  const dock = useRailDock();
  const [more, setMore] = useState(false);

  const playlistLinks=usePlaylistShortcuts(user && playlists);
  if(playlistLinks.length) groups.push({label:"Playlists", links:playlistLinks});
  const links = groups.flatMap(group => group.links);
  const storageKey="public:dock:v1:"+(user?.id??"guest");
  const [saved,setSaved]=useState(()=>{try{return JSON.parse(localStorage.getItem(storageKey))}catch{return null}});
  const primary=validPins(saved,links);
  const moreUnread=unread+(primary.includes("/messages")?0:dmUnread);
  const [editing,setEditing]=useState(false);
  const menuButton=useRef(null);
  function customize(){setMore(false);setEditing(true)}
  const hold=useMenuHold(customize);
  function save(next){
    try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{return false}
    setSaved(next);setEditing(false);return true;
  }
  const extras = groups.map(group => ({...group, links:group.links.filter(([to]) => !primary.includes(to))}));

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
   <button type="button" data-player-tip="relocate" className="desktop-sidebar-brand" aria-label="Show navigation labels" aria-pressed={hint.expanded} data-dock-label="Tap for labels · Hold to move" onClick={hint.toggleLegend}><Logo compact width={22} label=""/></button>
   <nav className="mini-rail-links" aria-label="Main navigation">
    {primary.map(path=>{
      const link=links.find(([to])=>to===path);
      if(!link)return null;
      const [to,label,Icon,end]=link;
      return <NavLink className="rail-action" key={to} to={to} end={end} aria-label={to==="/messages"&&dmUnread?label+", "+dmUnread+" unread conversations":label} data-dock-label={compactNames[to]||label}>
       <Icon size={22} strokeWidth={1.85} aria-hidden="true"/>{to==="/messages"&&dmUnread>0&&<span className="public-message-dot" aria-hidden="true">{dmUnread>99?"99+":dmUnread}</span>}
      </NavLink>;
    })}
    <NavLink data-player-tip={user ? "switch-profile" : undefined} ref={profileLink} to={user ? "/profile" : "/login"} className="desktop-account-link rail-action select-none [-webkit-touch-callout:none]"
    data-dock-label={user ? "Profile" : "Sign in"} aria-label={user ? "Your profile" : "Sign in"}
    aria-keyshortcuts={user ? "ArrowDown Shift+F10" : undefined}
    onPointerDown={beginPress} onPointerMove={movePress} onPointerUp={stopPress} onPointerCancel={stopPress} onPointerLeave={stopPress}
    onDragStart={event => { if (user) event.preventDefault(); }}
    onContextMenu={openAccounts}
    onKeyDown={event => { if (event.key === "ArrowDown" || (event.shiftKey && event.key === "F10")) openAccounts(event); }}
    onClick={event => { if (held.current && event.detail !== 0) event.preventDefault(); held.current = false; }}><Avatar user={user} showBadge={false} size={48}/></NavLink>
    <Popover open={more} onOpenChange={setMore}>
     <PopoverTrigger asChild>
      <button {...hold} ref={menuButton} data-dock-label="More" className="rail-action" type="button" aria-label={moreUnread>0?"More, "+moreUnread+" unread updates":"More"}>
       <MenuDots size={22} unread={moreUnread} side={side} busy={more || editing || accountsOpen}/>
      </button>
     </PopoverTrigger>
     <PopoverContent aria-label="More destinations" side={side} sideOffset={14} collisionPadding={12} className="public-rail-menu rounded-3xl p-3">
      {extras.map(group=>group.links.length>0 && <section key={group.label}>
       <h3>{group.label}</h3>
       {group.links.map(([to,label,Icon])=><NavLink to={to} key={to} onClick={()=>setMore(false)}>
        <Icon size={18} aria-hidden="true"/><span className="truncate">{label}</span>
        {to==="/notifications" && unread>0 && <strong>{unread}</strong>}{to==="/messages"&&dmUnread>0&&<strong>{dmUnread}</strong>}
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