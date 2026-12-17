import {useEffect,useState} from 'react';
import {base44} from '@/api/base44Client';
import {requestPublicNote} from '@/lib/publicNoteActions';
import {withReadTimeout} from '@/lib/readTimeout';

export function useHomeNotes(userId){
 const [items,setItems]=useState([]);
 const [now,setNow]=useState(Date.now);
 const [loadedFor,setLoadedFor]=useState(null);
 useEffect(()=>{
  if(!userId)return;
  let active=true,version=0;
  const refresh=async()=>{
   const current=++version;
   try{
    const rows=await withReadTimeout(requestPublicNote(base44,'homeNotes',[{includeInactive:true}]),10000);
    if(active&&current===version&&Array.isArray(rows)){
     setItems(rows.filter(row=>row?.user_id&&row.author));
     setNow(Date.now());
    }
   }catch(error){
    if(active&&current===version&&[401,403].includes(error?.response?.status??error?.status))setItems([]);
   }finally{
    if(active&&current===version)setLoadedFor(userId);
   }
  };
  const visible=()=>{if(!document.hidden)refresh();};
  const follow=event=>{
   if(event.detail?.uid&&event.detail.uid!==userId)return;
   if(event.detail?.following===false)setItems(old=>old.filter(row=>row.user_id!==event.detail.followingId));
   visible();
  };
  const edited=event=>{
   if(event.detail?.userId===userId){
    const note=event.detail.note;
    setItems(old=>note?[{user_id:userId,author:{user_id:userId},note},...old.filter(row=>row.user_id!==userId)]:old.filter(row=>row.user_id!==userId));
    setNow(Date.now());
   }
   visible();
  };
  refresh();
  const interval=setInterval(visible,60000);
  window.addEventListener('follows:changed',follow);
  window.addEventListener('public-notes:changed',edited);
  window.addEventListener('online',visible);
  document.addEventListener('visibilitychange',visible);
  return()=>{
   active=false;clearInterval(interval);
   window.removeEventListener('follows:changed',follow);
   window.removeEventListener('public-notes:changed',edited);
   window.removeEventListener('online',visible);
   document.removeEventListener('visibilitychange',visible);
  };
 },[userId]);
 useEffect(()=>{
  const deadline=Math.min(Infinity,...items.map(row=>Date.parse(row.note?.expires_at)).filter(time=>time>now));
  if(!Number.isFinite(deadline))return;
  const timeout=setTimeout(()=>setNow(Date.now()),Math.max(1,deadline-Date.now()+10));
  return()=>clearTimeout(timeout);
 },[items,now]);
 return {people:userId?items.map(row=>Date.parse(row.note?.expires_at)>now?row:{...row,note:null}):[],loading:!!userId&&loadedFor!==userId};
}
