import {notificationBubblePosition} from "@/lib/unreadBadgeStore";
import {useEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {Bell, MoreHorizontal} from "lucide-react";

export default function MenuDots({size, unread, side="top", busy=false}) {
 const anchor=useRef(null);
 const previous=useRef(unread);
 const [notice,setNotice]=useState(null);
 useEffect(()=>{
   const grew=unread>previous.current;
   previous.current=unread;
   setNotice(null);
   const el=anchor.current;
   if(!grew || busy || !el || document.hidden || document.querySelector('[role="dialog"]'))return;
   const rect=el.getBoundingClientRect();
   const rail=el.closest(".public-mini-rail,.mobile-nav-pill");
   const position=notificationBubblePosition(rect,rail?.getBoundingClientRect(),side,innerWidth,innerHeight);
   if(!position)return;
   setNotice({...position,count:unread});
   const hide=()=>setNotice(null);
   const timer=setTimeout(hide,2650);
   const events=["resize","pointerdown","keydown","blur","scroll"];
   events.forEach(type=>window.addEventListener(type,hide,true));
   document.addEventListener("visibilitychange",hide);
   return ()=>{
     clearTimeout(timer);
     document.removeEventListener("visibilitychange",hide);
     events.forEach(type=>window.removeEventListener(type,hide,true));
   };
 },[unread,busy,side]);
 return <span ref={anchor} aria-hidden="true" className="relative inline-flex">
   <MoreHorizontal size={size} strokeWidth={1.9}/>
   {unread>0 && <span style={{position:"absolute",right:-2,top:-1,width:7,height:7,borderRadius:"50%",background:"#ed1644",pointerEvents:"none"}}/>}
   {notice && !busy && notice.count===unread && createPortal(
    <span aria-hidden="true" className="pm-alert-count" data-side={notice.side} style={{left:notice.x,top:notice.y}}>
     <Bell size={15} fill="currentColor" strokeWidth={1.7}/>{unread>99?"99+":unread}
    </span>,document.body)}
 </span>;
}
