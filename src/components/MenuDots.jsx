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
   if(!rect.width || !rect.height || rect.bottom<0 || rect.top>innerHeight)return;
   const rail=el.closest(".public-mini-rail,.mobile-nav-pill");
   const box=rail?.getBoundingClientRect() || rect;
   let x=rect.left+rect.width/2,y=rect.top+rect.height/2;
   if(side==="top")y=box.top-28;
   if(side==="bottom")y=box.bottom+28;
   if(side==="right")x=box.right+42;
   if(side==="left")x=box.left-42;
   if(x<32 || x>innerWidth-32 || y<18 || y>innerHeight-18)return;
   setNotice({x,y,side,count:unread});
   const hide=()=>setNotice(null);
   const timer=setTimeout(hide,2650);
   const events=["resize","pointerdown","keydown","blur"];
   events.forEach(type=>window.addEventListener(type,hide,true));
   return ()=>{
     clearTimeout(timer);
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
