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

export default function Sidebar() {
  const { user } = useAuth(),unread = useUnreadCount(),{ playlists } = useMyPlaylists();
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
  const primary = ["/", "/moments", "/library", "/search"];
  const links = groups.flatMap(group => group.links);
  const extras = groups.map(group => ({...group, links:group.links.filter(([to]) => !primary.includes(to))}));
  if(user && playlists?.length) extras.push({label:"Playlists", links:playlists.slice(0,8).map(pl=>["/playlist/"+pl.id,pl.name,ListMusic])});
  extras.push({label:"Settings & help",links:[["/support","Help & support",LifeBuoy]]});
  const side = {left:"right",right:"left",top:"bottom",bottom:"top"}[dock["data-edge"]];
  useEffect(()=>{
    const desktop=window.matchMedia("(min-width:768px)");
    const close=()=>setMore(false);
    desktop.addEventListener("change",close);
    return ()=>desktop.removeEventListener("change",close);
  },[]);
  return <aside {...dock} data-collapsed="true" className="desktop-sidebar public-mini-rail hidden md:flex flex-col isolate overflow-hidden sidebar-surface">
   <div className="desktop-sidebar-brand" title="Hold and drag to move navigation"><Logo compact width={22} label="PUBLIC"/></div>
   <nav className="mini-rail-links" aria-label="Main navigation">
    {primary.map(path=>{
      const link=links.find(([to])=>to===path);
      if(!link)return null;
      const [to,label,Icon,end]=link;
      return <NavLink className="rail-action" key={to} to={to} end={end} title={label}>
       <Icon size={21} strokeWidth={1.8} aria-hidden="true"/><span>{label}</span>
      </NavLink>;
    })}
    <NavLink ref={profileLink} to={user ? "/profile" : "/login"} className="desktop-account-link rail-action select-none [-webkit-touch-callout:none]"
    title={user ? "Open profile · Hold to switch accounts" : "Sign in"} aria-label={user ? "Your profile" : "Sign in"}
    aria-keyshortcuts={user ? "ArrowDown Shift+F10" : undefined}
    onPointerDown={beginPress} onPointerMove={movePress} onPointerUp={stopPress} onPointerCancel={stopPress} onPointerLeave={stopPress}
    onDragStart={event => { if (user) event.preventDefault(); }}
    onContextMenu={openAccounts}
    onKeyDown={event => { if (event.key === "ArrowDown" || (event.shiftKey && event.key === "F10")) openAccounts(event); }}
    onClick={event => { if (held.current && event.detail !== 0) event.preventDefault(); held.current = false; }}><Avatar user={user} size={22}/><span>{user?"Profile":"Sign in"}</span></NavLink>
    <Popover open={more} onOpenChange={setMore}>
     <PopoverTrigger asChild>
      <button className="rail-action" type="button" aria-label={unread>0?"More, "+unread+" unread notifications":"More"}>
       <MoreHorizontal size={22} aria-hidden="true"/><span>More</span>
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
      <ThemeToggle accountId={user?.id}/>
     </PopoverContent>
    </Popover>
   </nav>
  {accountsOpen && user && <AccountPicker user={user} onClose={() => setAccountsOpen(false)} restoreFocus={() => profileLink.current?.focus()} />}
 </aside>;
}