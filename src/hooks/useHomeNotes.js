import {useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {requestPublicNote} from '@/lib/publicNoteActions';
import {withReadTimeout} from '@/lib/readTimeout';

let homeSnapshot=null;
const pendingNotes=new Map();
function readNotesOnce(identity,action,options){
 if(pendingNotes.has(identity))return pendingNotes.get(identity);
 const request=withReadTimeout(requestPublicNote(base44,action,[options]),10000)
  .finally(()=>pendingNotes.delete(identity));
 pendingNotes.set(identity,request);
 return request;
}
const sharedRows=(viewer,author)=>!!viewer&&homeSnapshot?.viewer===viewer&&Date.now()-homeSnapshot.at<55000
 ? (author?homeSnapshot.rows.filter(row=>row.user_id===author):homeSnapshot.rows)
 : null;

export function useHomeNotes(userId,{author='',active:enabled=true,sharedNote='',discover=false}={}){
 const identity=userId?JSON.stringify([userId,author,sharedNote,discover]):null;
 const warmRows=()=>!discover&&!sharedNote?sharedRows(userId,author):null;
 const action=discover?'discoverNotes':'homeNotes';
 const [items,setItems]=useState(()=>({identity,rows:warmRows()||[]}));
 const rows=items.identity===identity?items.rows:[];
 const [now,setNow]=useState(Date.now);
 const [failedFor,setFailedFor]=useState(null);
 const retry=useRef(null);
 const [loadedFor,setLoadedFor]=useState(()=>warmRows()?identity:null);
 useEffect(()=>{
  if(!userId||!enabled)return;
  let active=true,version=0;
  const update=next=>setItems({identity,rows:next});
  const refresh=async(force=false)=>{
   const warm=!force&&warmRows();
   if(warm){update(warm);setNow(Date.now());setFailedFor(null);setLoadedFor(identity);return;}
   const current=++version;
   setFailedFor(null);
   try{
    const options={includeInactive:!discover,...(author?{onlyAuthor:author}:{}),...(sharedNote?{sharedNote}:{})};
    const rows=await (force?withReadTimeout(requestPublicNote(base44,action,[options]),10000):readNotesOnce(identity,action,options));
    if(!Array.isArray(rows))throw Error('Notes returned an incomplete response.');
    if(active&&current===version&&Array.isArray(rows)){
     const valid=rows.filter(row=>row?.user_id&&row.author);
     if(!author&&!discover)homeSnapshot={viewer:userId,rows:valid,at:Date.now()};
     update(valid);
     setNow(Date.now());
    }
   }catch(error){
    if(active&&current===version){
     const status=error?.response?.status??error?.status;
     if([401,403].includes(status))update([]);else setFailedFor(identity);
    }
   }finally{
    if(active&&current===version)setLoadedFor(identity);
   }
  };
  const visible=()=>{if(!document.hidden)refresh();};
  const changed=()=>{if(homeSnapshot?.viewer===userId)homeSnapshot=null;if(!document.hidden)refresh(true);};
  const follow=event=>{
   if(discover||(event.detail?.uid&&event.detail.uid!==userId))return;
   if(event.detail?.following===false)setItems(old=>({...old,rows:old.rows.filter(row=>row.user_id!==event.detail.followingId)}));
   changed();
  };
  const edited=event=>{
   if(!discover&&!sharedNote&&(!author||author===userId)&&event.detail?.userId===userId){
    const note=event.detail.note;
    setItems(old=>{const rows=old.identity===identity?old.rows:[];return {identity,rows:note?[{user_id:userId,author:rows.find(row=>row.user_id===userId)?.author||{user_id:userId},note},...rows.filter(row=>row.user_id!==userId)]:rows.map(row=>row.user_id===userId?{...row,note:null}:row)};});
    setNow(Date.now());
   }
   changed();
  };
  retry.current=()=>{if(!rows.length)setLoadedFor(null);void refresh(true);};
  refresh();
  const interval=setInterval(visible,60000);
  window.addEventListener('follows:changed',follow);
  window.addEventListener('public-notes:changed',edited);
  window.addEventListener('online',visible);
  document.addEventListener('visibilitychange',visible);
  return()=>{
   active=false;retry.current=null;clearInterval(interval);
   window.removeEventListener('follows:changed',follow);
   window.removeEventListener('public-notes:changed',edited);
   window.removeEventListener('online',visible);
   document.removeEventListener('visibilitychange',visible);
  };
 },[userId,author,enabled,identity,sharedNote,discover,action]);
 useEffect(()=>{
  const deadline=Math.min(Infinity,...rows.map(row=>Date.parse(row.note?.expires_at)).filter(time=>time>now));
  if(!Number.isFinite(deadline))return;
  const timeout=setTimeout(()=>setNow(Date.now()),Math.max(1,deadline-Date.now()+10));
  return()=>clearTimeout(timeout);
 },[rows,now]);
 return {people:userId?rows.map(row=>Date.parse(row.note?.expires_at)>now?row:{...row,note:null}):[],loading:!!userId&&loadedFor!==identity,failed:!!identity&&failedFor===identity,retry:()=>retry.current?.()};
}