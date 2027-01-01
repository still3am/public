import {usePlaylistShortcuts} from "./PlaylistShortcuts";
import {useMyPlaylists} from "@/hooks/useMyPlaylists";
import MenuDots from "./MenuDots";
import {validPins,useMenuHold,NavigationSettings} from "@/components/NavigationSettings";
import "./music-surface.css";
import "./mobile-dock-collapse.css";
import {useMobileDockCollapse} from "@/hooks/useMobileDockCollapse";
import {useMobileDockPosition,useMobileDockRelocation} from "@/hooks/useMobileDockPosition";
import "./mobile-dock-position.css";
import { useEffect, useRef, useState, useLayoutEffect } from "react";
import { flushSync } from "react-dom";
import { NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Home, GalleryVerticalEnd, ArrowLeft, Search, X, User, Library as LibraryIcon } from "lucide-react";
import { useUnreadCount } from "@/hooks/useNotifications";
import Avatar from "@/components/Avatar";
import Logo from "@/components/Logo";
import MobileMoreSheet, {mobileDestinations} from "@/components/MobileMoreSheet";
import AccountPicker from "@/components/profile/AccountPicker";
import { useLongPressMenu } from "@/hooks/useLongPressMenu";
import { useAuth } from "@/lib/AuthContext";

const TABS = [
{ to: "/", label: "Home", Icon: Home, end: true },
{ to: "/moments", label: "Moments", Icon: GalleryVerticalEnd },
{ to: "/library", label: "Library", Icon: LibraryIcon },
{ to: "/profile", label: "Me", Icon: User }];


const phoneDefaults=TABS.slice(0,3).map(tab=>tab.to);
export default function MobileTabBar() {
  const {user}=useAuth();
  return <PhoneBar key={user?.id??"guest"} user={user}/>;
}
function PhoneBar({user}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  useEffect(() => {
    if (accountsOpen) window.dispatchEvent(new CustomEvent("public:player-tip-used", {detail:"switch-profile"}));
  }, [accountsOpen]);
  const key="public:phone-nav:v1:"+(user?.id??"guest");
  const [stored,setStored]=useState(()=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}});
  const [editing,setEditing]=useState(false);
  const collapseKey="public:phone-nav-collapse:v1:"+(user?.id??"guest");
  const [autoCollapse,setAutoCollapse]=useState(()=>{try{return localStorage.getItem(collapseKey)!=="off"}catch{return true}});
  function changeAutoCollapse(next){setAutoCollapse(next);try{localStorage.setItem(collapseKey,next?"on":"off")}catch{}}
  const navRef=useRef(null);
  const menuRef=useRef(null);
  const {playlists}=useMyPlaylists();
  const playlistLinks=usePlaylistShortcuts(user && playlists);
  const options=[...TABS.slice(0,3),...mobileDestinations(user).map(({to,label,icon})=>({to,label,Icon:icon})),...playlistLinks.map(([to,label,Icon])=>({to,label,Icon}))];
  const links=options.map(({to,label,Icon})=>[to,label,Icon]);
  const pins=validPins(stored,links,phoneDefaults);
  const tabs=[...pins.map(id=>options.find(tab=>tab.to===id)),TABS[3]];
  const extras=options.filter(tab=>!pins.includes(tab.to)).map(({to,label,Icon})=>({to,label,icon:Icon}));
  function customize(){setMoreOpen(false);setEditing(true)}
  const hold=useMenuHold(customize);
  function save(next){
    try{localStorage.setItem(key,JSON.stringify(next))}catch{return false}
    setStored(next);setEditing(false);return true;
  }
  const unread = useUnreadCount(),moreUnread=unread;
  const inputRef = useRef(null);
  const lastPage = useRef("/");
  const loc = useLocation();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const onSearch = loc.pathname === "/search";
  const expanded = onSearch || searchOpen;
  const query = onSearch ? params.get("q") || "" : "";
  const position=useMobileDockPosition({userId:user?.id,navRef,expanded,count:tabs.length+2});
  const dock=useMobileDockCollapse({enabled:autoCollapse,blocked:expanded||moreOpen||editing||accountsOpen,route:loc.pathname+loc.search,navRef,edge:position.edge});
  const relocation=useMobileDockRelocation({navRef,position,dock,blocked:expanded||moreOpen||editing||accountsOpen,route:loc.pathname+loc.search,onCustomize:customize});
  const profilePress = useLongPressMenu(!user || expanded, { allowMouse: true });
  const profilePressSignal = profilePress.signal;

  useEffect(() => {
    if (profilePressSignal > 0) setAccountsOpen(true);
  }, [profilePressSignal]);

  useEffect(() => {
    if (loc.pathname !== "/search") lastPage.current = loc.pathname + loc.search + loc.hash;
    setSearchOpen(false);
    setAccountsOpen(false);
  }, [loc.pathname]);
  useEffect(() => {
    if (loc.pathname !== "/search") lastPage.current = loc.pathname + loc.search + loc.hash;
  }, [loc.pathname, loc.search, loc.hash]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    function closeAtDesktop() {
      if (desktop.matches) {
        setMoreOpen(false);
        setEditing(false);
        setAccountsOpen(false);
      }
    }
    desktop.addEventListener("change", closeAtDesktop);
    closeAtDesktop();
    return () => desktop.removeEventListener("change", closeAtDesktop);
  }, []);
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = document.documentElement;
    const update = () => {
      const typing = document.activeElement === inputRef.current;
      const inset = typing && viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
      root.style.setProperty("--mobile-search-keyboard-offset", inset + "px");
      root.toggleAttribute("data-mobile-search-keyboard", inset > 80);
    };
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    update();
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      root.style.removeProperty("--mobile-search-keyboard-offset");
      root.removeAttribute("data-mobile-search-keyboard");
    };
  }, []);

  function handleTab(to, event) {
    if (to === "/profile" && profilePress.consumeLongPress() && event.detail !== 0) {
      event.preventDefault();
      return;
    }
    if (loc.pathname === to) {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    } else if (to !== "/" && loc.pathname.startsWith(to + "/")) {
      event.preventDefault();
      nav(to);
    }
  }
  function openAccountsFromKeyboard(event) {
    if (event.key !== "ArrowDown" && !(event.shiftKey && event.key === "F10")) return;
    event.preventDefault();
    setAccountsOpen(true);
  }

  function openSearch(event) {
    event.preventDefault();
    // Mount and focus within the tap gesture so iOS can open its keyboard.
    flushSync(() => setSearchOpen(true));
    inputRef.current?.focus({ preventScroll: true });
    if (!onSearch) {
      lastPage.current = loc.pathname + loc.search + loc.hash;
      nav("/search", { state: { searchReturnTo: lastPage.current } });
    }
  }
  function updateQuery(value) {
    const next = new URLSearchParams(onSearch ? params : undefined);
    next.delete("genre");
    if (value) next.set("q", value);else next.delete("q");
    nav({ pathname: "/search", search: next.toString() }, { replace: true, state: loc.state });
  }
  const returnTo = loc.state?.searchReturnTo?.startsWith("/") && !loc.state.searchReturnTo.startsWith("//") && !loc.state.searchReturnTo.startsWith("/search") ? loc.state.searchReturnTo : lastPage.current;
  const returnPath = returnTo.split(/[?#]/)[0];
  const ReturnIcon = returnPath === "/" ? Home : returnPath === "/library" ? LibraryIcon : returnPath.startsWith("/profile") ? User : ArrowLeft;
  const returnLabel = returnPath === "/" ? "Home" : returnPath === "/library" ? "Library" : returnPath.startsWith("/profile") ? "profile" : "previous page";
  function returnFromSearch(event) {
    event.preventDefault();
    inputRef.current?.blur();
    if (loc.state?.searchReturnTo === returnTo) nav(-1);else
    nav(returnTo, { replace: true });
  }
  const pill=useRef(null);
  const layoutKey=pins.join("|");
  useLayoutEffect(()=>{
    const bar=pill.current;
    if(!bar||expanded)return;
    let first=true;
    function measure(){
      const active=bar.querySelector(moreOpen?"button.mobile-nav-tab":".mobile-nav-tab.is-active");
      if(!active || !active.offsetWidth){bar.removeAttribute("data-selection");return}
      // Keep the highlight inside the rounded rim even in narrow split views.
      const size=Math.min(active.offsetHeight,active.offsetWidth,Math.max(0,bar.clientHeight-10),48);
      if(first&&bar.scrollWidth>bar.clientWidth){
        if(active.offsetLeft<bar.scrollLeft)bar.scrollLeft=active.offsetLeft;
        else if(active.offsetLeft+active.offsetWidth>bar.scrollLeft+bar.clientWidth)bar.scrollLeft=active.offsetLeft+active.offsetWidth-bar.clientWidth;
      }
      const x=active.offsetLeft+(active.offsetWidth-size)/2;
      const y=active.offsetTop+(active.offsetHeight-size)/2;
      const previous=Number(bar.dataset.center);
      if(first && bar.dataset.selection==="true" && Number.isFinite(previous) && Math.abs(previous-x)>2){
        bar.dataset.glide=bar.dataset.glide==="a"?"b":"a";
      }
      first=false;
      bar.dataset.center=String(x);
      bar.style.setProperty("--pm-size",size+"px");
      bar.style.setProperty("--pm-position","translate3d("+x+"px,"+y+"px,0)");
      bar.dataset.selection="true";
    }
    measure();
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(measure);
    observer?.observe(bar);
    return ()=>observer?.disconnect();
  },[loc.pathname,layoutKey,expanded,moreOpen,position.edge]);
  const moreActive = ![...pins,"/search","/profile"].some((path) => loc.pathname === path || path !== "/" && loc.pathname.startsWith(path + "/"));
  return <>
    <nav ref={navRef} data-mobile-edge={position.edge} data-mobile-docked={position.edge} style={{"--mobile-dock-count":tabs.length+2,"--mobile-dock-side-top":(position.geometry?.sideTop??60)+"px"}} data-collapsed={dock.collapsed?"true":"false"} aria-label={expanded ? "Search navigation" : "Main navigation"} className={"mobile-tab-bar md:hidden" + (expanded ? " mobile-search-expanded" : "")}>
      {expanded ? <>
        <NavLink to={returnTo} onClick={returnFromSearch} className="mobile-search-home" aria-label={"Return to " + returnLabel} title={"Return to " + returnLabel}><ReturnIcon size={25} strokeWidth={1.9} aria-hidden="true" /></NavLink>
        <form role="search" className="mobile-search-field" onSubmit={(event) => {event.preventDefault();inputRef.current?.blur();}}>
          <Search size={22} aria-hidden="true" className="shrink-0" />
          <input ref={inputRef} type="search" value={query} onChange={(event) => updateQuery(event.target.value)} placeholder="Songs, artists, lyrics…" aria-label="Search songs, artists, lyrics, playlists, and people" autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" />
          {query && <button type="button" aria-label="Clear search" onClick={() => {updateQuery("");inputRef.current?.focus({ preventScroll: true });}}><X size={18} /></button>}
        </form>
      </> : <>
        <div ref={pill} aria-hidden={dock.collapsed||undefined} className="mobile-nav-pill pm-moving-tabs" style={{gridTemplateColumns:`repeat(${tabs.length+2},minmax(44px,1fr))`}}>
          <button type="button" tabIndex={dock.collapsed?-1:undefined} aria-label="Move navigation" title="Hold or drag P. to move navigation. Tap to customize." data-player-tip="relocate" className="mobile-nav-tab mobile-dock-brand" {...relocation.brandHandlers}><Logo compact width={19} label=""/></button>
          {tabs.map(({ to, label, Icon, end }) => {
            const canSwitchAccounts = to === "/profile" && !!user;
            return (
              <NavLink
                key={to}
                tabIndex={dock.collapsed?-1:undefined}
                to={to}
                end={end}
                aria-label={canSwitchAccounts ? "Your profile" : label}
                data-player-tip={canSwitchAccounts ? "switch-profile" : undefined} ref={canSwitchAccounts ? profilePress.ref : undefined}
                title={canSwitchAccounts ? "Open profile · Hold to switch accounts" : undefined}
                aria-haspopup={canSwitchAccounts ? "dialog" : undefined}
                aria-expanded={canSwitchAccounts ? accountsOpen : undefined}
                aria-keyshortcuts={canSwitchAccounts ? "ArrowDown Shift+F10" : undefined}
                {...(canSwitchAccounts ? profilePress.handlers : {})}
                onPointerLeave={canSwitchAccounts ? profilePress.handlers.onPointerUp : undefined}
                onDragStart={canSwitchAccounts ? (event) => event.preventDefault() : undefined}
                onKeyDown={canSwitchAccounts ? openAccountsFromKeyboard : undefined}
                onClick={(event) => handleTab(to, event)}
                className={({ isActive }) => "mobile-nav-tab" + (isActive ? " is-active" : "") +
                  (canSwitchAccounts ? " select-none [-webkit-touch-callout:none]" : "")}
              >
                {canSwitchAccounts ?
                  <span className="mobile-nav-avatar"><Avatar key={user.id} user={user} size={36} /></span> :
                  <Icon size={23} strokeWidth={1.9} aria-hidden="true" />}
              </NavLink>
            );
          })}
          <button {...hold} ref={menuRef} style={{WebkitTouchCallout:"none",userSelect:"none",touchAction:"manipulation"}} type="button" tabIndex={dock.collapsed?-1:undefined} onClick={() => setMoreOpen(true)} className={"mobile-nav-tab" + (moreOpen || moreActive ? " is-active" : "")} aria-label={moreUnread > 0 ? `More pages, ${moreUnread} unread updates` : "More pages"} aria-haspopup="dialog" aria-expanded={moreOpen||editing}>
            <MenuDots size={23} unread={moreUnread} busy={moreOpen || editing || expanded}/>
          </button>
        </div>
        <NavLink to="/search" tabIndex={dock.collapsed?-1:undefined} aria-hidden={dock.collapsed||undefined} onClick={openSearch} className="mobile-nav-search" aria-label="Search music and people"><Search size={26} strokeWidth={2} aria-hidden="true" /></NavLink>
      </>}
      <button type="button" aria-label="Show navigation and search" aria-hidden={!dock.collapsed||undefined} tabIndex={dock.collapsed?0:-1} data-mobile-dock-reveal className="mobile-dock-reveal" title="Tap or pull inward to reveal. Hold and drag to move." aria-description="Hold and drag to move navigation to another edge." {...relocation.gripHandlers}><span aria-hidden="true" className="mobile-dock-reveal-rim"/></button>
    </nav>
    {moreOpen && <MobileMoreSheet destinations={extras} onCustomize={customize} onClose={() => setMoreOpen(false)} />}
    {editing && <NavigationSettings mobile autoCollapse={autoCollapse} onAutoCollapseChange={changeAutoCollapse} mobilePosition={position.preference} mobileEdges={position.edges} onMobilePositionChange={position.setPosition} choices={phoneDefaults} pins={pins} links={links} close={()=>setEditing(false)} trigger={menuRef} save={save}/>}
    {accountsOpen && user && (
      <AccountPicker
        user={user}
        onClose={() => setAccountsOpen(false)}
        restoreFocus={() => profilePress.ref.current?.focus({ preventScroll: true })}
      />
    )}
  </>;
}