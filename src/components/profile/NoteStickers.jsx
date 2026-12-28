import {useEffect,useRef,useState} from "react";
import {base44,publicNoteDatabase} from "@/api/base44Client";
import {requestPublicNote} from "@/lib/publicNoteActions";
import "./profile-edit-controls.css";

function topReactions(result){
 const seen=new Set();
 const ranked=[...(Array.isArray(result?.counts)?result.counts:[])].filter(item=>item?.count>0&&typeof item.emoji==="string"&&item.emoji.trim())
  .sort((a,b)=>b.count-a.count)
  .filter(({emoji})=>!seen.has(emoji)&&seen.add(emoji));
 const top=ranked.slice(0,3);
 const mine=ranked.find(item=>item.emoji===result?.mine);
 if(mine&&!top.includes(mine))top[2]=mine;
 return top;
}


// Keep confirmed aggregates across route changes, scoped to the listener and note.
const recent=new Map();
const identity=(viewer,owner,key)=>JSON.stringify([viewer,owner,key]);
export function publishStickers(viewer,owner,key,data){
 const id=identity(viewer,owner,key);
 const items=topReactions(data);
 recent.set(id,{items,at:Date.now()});
 if(recent.size>100)recent.delete(recent.keys().next().value);
 window.dispatchEvent(new CustomEvent("public-notes:reacted",{detail:{id,items,viewer,owner}}));
}

export default function NoteStickers({owner,viewer,note}){
 const marker=useRef(null);
 const [items,setItems]=useState([]);
 const noteId=note?.id,until=note?.expires_at;
 useEffect(()=>{
  let live=true,visible=false,run=0,timer,expiry,selected="",last=0;
  const valid=seq=>live&&seq===run;
  async function refresh(saved){
   if(!visible||document.hidden)return;
   const seq=++run;
   last=Date.now();
   try{
    const row=saved!==undefined?saved:noteId?{id:noteId,expires_at:until}:await requestPublicNote(base44,"readNote",[owner],publicNoteDatabase);
    if(!valid(seq))return;
    clearTimeout(expiry);
    const ttl=Date.parse(row?.expires_at)-Date.now();
    if(!row?.id||!(ttl>0)){selected="";setItems([]);return}
    const key=JSON.stringify([row.id,row.expires_at]);
    const id=identity(viewer,owner,key);
    const cached=recent.get(id);
    if(selected!==id)setItems(cached&&Date.now()-cached.at<30000?cached.items:[]);
    selected=id;
    expiry=setTimeout(()=>{run++;selected="";setItems([])},Math.min(2147483647,ttl));
    if(cached&&Date.now()-cached.at<10000)return;
    const result=await requestPublicNote(base44,"noteReactions",[owner,key]);
    if(valid(seq)&&recent.get(id)===cached)publishStickers(viewer,owner,key,result);
   }catch(error){
    if(valid(seq)&&[401,403,404,409].includes(error?.response?.status??error?.status)){
     recent.delete(selected);selected="";setItems([]);
    }
   }
  }
  function changed({detail}){
   if(detail?.userId!==owner)return;
   run++;selected="";setItems([]);last=0;
   if(!noteId)refresh(detail.note);
  }
  function reacted({detail}){
   if(detail?.id===selected){run++;setItems(detail.items)}
   else if(!noteId&&detail?.viewer===viewer&&detail?.owner===owner)refresh();
  }
  function resume(){if(Date.now()-last>5000)refresh()}
  function watch(show){
   visible=show;clearInterval(timer);
   if(show){resume();timer=setInterval(()=>refresh(),45000)}
  }
  window.addEventListener("public-notes:changed",changed);
  window.addEventListener("public-notes:reacted",reacted);
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("focus",resume);
  const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>watch(entries[0].isIntersecting)):null;
  if(observer)observer.observe(marker.current);else watch(true);
  return ()=>{
   live=false;observer?.disconnect();clearInterval(timer);clearTimeout(expiry);
   window.removeEventListener("public-notes:changed",changed);
   window.removeEventListener("public-notes:reacted",reacted);
   document.removeEventListener("visibilitychange",resume);
   window.removeEventListener("focus",resume);
  };
 },[owner,viewer,noteId,until]);
 return <span ref={marker} className="pm-note-stickers" aria-hidden={!items.length} role={items.length?"img":undefined} aria-label={items.length?"Note reactions, "+items.map(r=>r.emoji+" "+r.count).join(", "):undefined}>
  {items.map(({emoji})=><span key={emoji} aria-hidden="true">{emoji}</span>)}
 </span>;
}
