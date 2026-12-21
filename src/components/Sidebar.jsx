import { useEffect, useRef, useState } from "react";
import AccountPicker from "@/components/profile/AccountPicker";
import {Music2} from 'lucide-react';
import {canUploadMusic} from '@/lib/creatorAccess';
import { NavLink } from "react-router-dom";
import { Home, GalleryVerticalEnd, Search, TrendingUp, Clock, Library as LibraryIcon, Disc3, Upload, Bell, ChevronsLeft, ChevronsRight, ListMusic, CloudOff, FolderOpen, BarChart3, Shield, Lightbulb, LifeBuoy } from "lucide-react";
import { useMyPlaylists } from "@/hooks/useMyPlaylists";
import { useSidebarCollapsed } from "@/hooks/useSidebarCollapsed";
import { useAuth } from "@/lib/AuthContext";
import { useUnreadCount } from "@/hooks/useNotifications";
import { useNotificationRing } from "@/hooks/useNotificationRing";
import Avatar from "@/components/Avatar";
import Logo from "@/components/Logo";

import ThemeToggle from "@/components/ThemeToggle";
import "./sidebar-rail.css";
import useRailDock from '@/components/useRailDock';

export default function Sidebar() {
  const { user } = useAuth(),{ collapsed, toggle } = useSidebarCollapsed(),unread = useUnreadCount(),{ playlists } = useMyPlaylists();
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

  const linkClass = ({ isActive }) => "desktop-nav-link " + (isActive ? "is-active" : "");
  const dock=useRailDock();
  return <aside {...dock} data-collapsed={collapsed} className={"desktop-sidebar hidden md:flex flex-col shrink-0 relative isolate z-10 border-r border-border sidebar-surface bg-background h-dvh sticky top-0 overflow-hidden transition-[width] duration-300 ease-out " + (collapsed ? "w-[68px]" : "w-64")}>
  <div className="desktop-sidebar-brand"><NavLink to="/" aria-label="PUBLIC home" className="desktop-brand-link"><Logo compact={collapsed} width={collapsed ? 28 : 146} label=""/></NavLink><button type="button" onClick={toggle} className="desktop-sidebar-toggle" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>{collapsed ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}</button></div>
  <nav aria-label="Main navigation" className="desktop-sidebar-nav">
   {groups.map((group) => <div className="desktop-nav-group" key={group.label}><p className="desktop-nav-label" aria-hidden={collapsed}>{group.label}</p>{group.links.map(([to, label, Icon, end]) => <NavLink to={to} key={to} end={end} title={label} aria-label={label} className={linkClass}><span className={"desktop-nav-icon" + (to === "/notifications" && ringing ? " notification-ring" : "")}><Icon size={18} />{to === "/notifications" && unread > 0 && <span className="desktop-unread-dot" />}</span><span className="desktop-nav-text">{label}</span>{to === "/notifications" && unread > 0 && <span className="desktop-unread-count">{unread > 99 ? "99+" : unread}</span>}</NavLink>)}</div>)}
   {user && !!playlists?.length && <div className="desktop-nav-group desktop-playlist-group"><p className="desktop-nav-label" aria-hidden={collapsed}>Your playlists</p>{playlists.slice(0, 8).map((pl) => <NavLink to={"/playlist/" + pl.id} key={pl.id} title={pl.name} aria-label={pl.name} className={linkClass}><ListMusic size={17} /><span className="desktop-nav-text">{pl.name}</span></NavLink>)}</div>}
  </nav>
  <footer className="desktop-sidebar-footer"><NavLink to="/support" title="Help & support" aria-label="Help & support" className={linkClass}><LifeBuoy size={18} /><span className="desktop-nav-text">Help & support</span></NavLink><ThemeToggle accountId={user?.id} labelClassName="desktop-nav-text" /><NavLink ref={profileLink} to={user ? "/profile" : "/login"} className="desktop-account-link select-none [-webkit-touch-callout:none]"
    title={user ? "Open profile · Hold to switch accounts" : "Sign in"} aria-label={user ? "Your profile" : "Sign in"}
    aria-keyshortcuts={user ? "ArrowDown Shift+F10" : undefined}
    onPointerDown={beginPress} onPointerMove={movePress} onPointerUp={stopPress} onPointerCancel={stopPress} onPointerLeave={stopPress}
    onDragStart={event => { if (user) event.preventDefault(); }}
    onContextMenu={openAccounts}
    onKeyDown={event => { if (event.key === "ArrowDown" || (event.shiftKey && event.key === "F10")) openAccounts(event); }}
    onClick={event => { if (held.current && event.detail !== 0) event.preventDefault(); held.current = false; }}><Avatar user={user} size={32} /><span className="desktop-nav-text"><strong>{user?.display_name || user?.full_name || "Sign in"}</strong></span></NavLink></footer>
  {accountsOpen && user && <AccountPicker user={user} onClose={() => setAccountsOpen(false)} restoreFocus={() => profileLink.current?.focus()} />}
 </aside>;
}