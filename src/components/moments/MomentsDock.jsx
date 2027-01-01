import {useEffect,useLayoutEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {useLocation} from "react-router-dom";
import {useAuth} from "@/lib/AuthContext";
import {useMobileDockCollapse} from "@/hooks/useMobileDockCollapse";
import "./moments-dock.css";

const scopes=new Map([["discover","discover"],["following","following"],["mine","mine"]]);
const tabPane=".reels-tabs[data-public-moments-tabs]";
const actionPane="[data-public-moments-action]";
// iPad Stage Manager and split windows can place system controls over the app\u0027s top corners.
const ipadWindow=()=>typeof navigator!=="undefined"&&(navigator.maxTouchPoints||0)>1&&(/iPad/i.test(navigator.userAgent)||/Mac/i.test(navigator.platform));
const interactive=".reels-header,.reels-back,.reel-actions,.reel-caption,.reel-menu,.moment-photo-controls,button,a,summary";
function identifyTabs(tabs){
 for(const control of tabs.querySelectorAll("button,a")){
  const label=control.textContent.trim();
  const kind=scopes.get(label.toLowerCase());
  if(!kind)continue;
  control.dataset.publicMomentIcon=kind;
  if(!control.hasAttribute("aria-label"))control.setAttribute("aria-label",label);
  if(!control.title)control.title=label;
 }
}
// Keep existing Moments route, feed and tab handlers. Only its chrome owns a
// small portal, using the same state machine and gesture lifecycle as the main dock.
export default function MomentsDock(){
 const location=useLocation(),{user}=useAuth();
 const navRef=useRef(null),scopeRef=useRef(null),[host,setHost]=useState(null);
 const [auto,setAuto]=useState(true);
 useEffect(()=>{
  const key="public:phone-nav-collapse:v1:"+(user?.id??"guest");
  try{setAuto(localStorage.getItem(key)!=="off")}catch{setAuto(true)}
 },[user?.id]);
 useLayoutEffect(()=>{
  let alive=true,previousHeader=null,previousTabs=null,previousActions=[];
  const find=()=>{
   if(!alive)return;
   const reels=document.querySelector(".moments-route .public-reels");
   const header=reels?.querySelector(".reels-header");
   const tabs=header?.querySelector(".reels-tabs");
   if(!header||!tabs){if(previousHeader){previousHeader=null;previousTabs=null;navRef.current=null;scopeRef.current=null;setHost(null);}return;}
   const back=reels.querySelector(".reels-back")||reels.closest(".moments-route")?.querySelector(".reels-back");
   const create=header.querySelector(".moment-primary");
   const actions=[back,create].filter(Boolean);
   scopeRef.current=reels;navRef.current=header;
   if(previousHeader!==header||previousTabs!==tabs||previousActions.length!==actions.length||actions.some((el,i)=>el!==previousActions[i])){
    previousHeader=header;previousTabs=tabs;previousActions=actions;
    header.setAttribute("data-public-moments-nav","");tabs.setAttribute("data-public-moments-tabs","");
    identifyTabs(tabs);for(const action of actions)action.setAttribute("data-public-moments-action","");setHost({header,tabs,actions});
   }else if(tabs.querySelector("button:not([data-public-moment-icon]),a:not([data-public-moment-icon])"))identifyTabs(tabs);
  };
  find();
  const observer=new MutationObserver(find);
  observer.observe(document.body,{childList:true,subtree:true});
  return ()=>{alive=false;observer.disconnect();navRef.current=null;scopeRef.current=null;};
 },[]);
 const dock=useMobileDockCollapse({enabled:!!host&&auto,blocked:!host,route:location.pathname+location.search,navRef,scopeRef,edge:"top",scrollSelector:".reels-feed",paneSelector:tabPane+","+actionPane,hideSwipeThreshold:24,focusSelector:tabPane+" button[aria-pressed=true]",mediaQuery:"(min-width: 0px)",extraExcluded:interactive});
 useLayoutEffect(()=>{if(!host)return;host.header.setAttribute("data-public-moments-nav","");host.header.dataset.momentsTabletWindow=String(ipadWindow());host.tabs.setAttribute("data-public-moments-tabs","");for(const action of host.actions)action.setAttribute("data-public-moments-action","");return ()=>{host.header.removeAttribute("data-public-moments-nav");host.header.removeAttribute("data-moments-tablet-window");host.header.removeAttribute("data-collapsed");host.tabs.removeAttribute("data-public-moments-tabs");host.tabs.removeAttribute("inert");for(const action of host.actions){action.removeAttribute("data-public-moments-action");action.removeAttribute("data-moments-action-collapsed");action.removeAttribute("inert");}};},[host]);
 useLayoutEffect(()=>{
  if(!host)return;
  host.header.dataset.collapsed=String(dock.collapsed);
  host.tabs.toggleAttribute("inert",dock.collapsed);
  for(const action of host.actions){action.toggleAttribute("inert",dock.collapsed);action.dataset.momentsActionCollapsed=String(dock.collapsed);}
  return ()=>{host.tabs.removeAttribute("inert");for(const action of host.actions)action.removeAttribute("inert");};
 },[host,dock.collapsed]);
 useEffect(()=>{
  if(!host)return;
  const {header,actions}=host,{onPointerDownCapture,onClickCapture}=dock.navHandlers;
  // The exit can be a sibling on mobile; attach only once to each event path.
  const targets=[header,...actions.filter(el=>!header.contains(el))];
  for(const target of targets){target.addEventListener("pointerdown",onPointerDownCapture,true);target.addEventListener("click",onClickCapture,true);}
  return ()=>{for(const target of targets){target.removeEventListener("pointerdown",onPointerDownCapture,true);target.removeEventListener("click",onClickCapture,true);}};
 },[host,dock.navHandlers]);

 if(!host)return null;
 return createPortal(<button type="button" className="public-moments-grip mobile-dock-reveal" data-mobile-dock-reveal aria-label="Show Moments navigation" aria-expanded={!dock.collapsed} aria-hidden={!dock.collapsed||undefined} tabIndex={dock.collapsed?0:-1} title="Tap or pull down to show navigation" {...dock.gripHandlers}><span className="mobile-dock-reveal-rim" aria-hidden="true"/></button>,host.header);
}
