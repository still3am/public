import {useEffect,useRef,useState} from 'react';
import {base44,publicNoteDatabase} from '@/api/base44Client';
import {requestPublicNote} from '@/lib/publicNoteActions';
import {withReadTimeout} from '@/lib/readTimeout';
import {noteReadRetryDelay} from '@/lib/noteReadRetry';

let homeSnapshot=null;
const pendingNotes=new Map();
let session = 0;
if(typeof window!=='undefined')window.addEventListener('account:cleared',()=>{
 session++;
 pendingNotes.clear();
 homeSnapshot=null;
});
function readNotesOnce(identity,action,options,force=false){
 if(!force&&pendingNotes.has(identity))return pendingNotes.get(identity);
 const request=withReadTimeout(requestPublicNote(base44,action,[options],publicNoteDatabase),18000)
  .finally(()=>{if(pendingNotes.get(identity)===request)pendingNotes.delete(identity);});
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
 const [limitedFor,setLimitedFor]=useState(null);
 const retry=useRef(null);
 const [loadedFor,setLoadedFor]=useState(()=>warmRows()?identity:null);
 useEffect(()=>{
  if(!userId||!enabled)return;
  const epoch=session;
  let active=true,version=0,retryTimer=null;
  const cancelRetry=()=>{if(retryTimer!==null){clearTimeout(retryTimer);retryTimer=null;}};
  const reset=()=>{
   active=false;
   cancelRetry();
   version++;
   setItems({identity:null,rows:[]});
   setLoadedFor(null);
   setFailedFor(null);setLimitedFor(null);
  };
  const update=next=>setItems({identity,rows:next});
  const refresh=async(force=false,attempt=0)=>{
   cancelRetry();
   if(!active||epoch!==session)return;
   const warm=!force&&warmRows();
   if(warm){version++;update(warm);setNow(Date.now());setFailedFor(null);setLimitedFor(null);setLoadedFor(identity);return;}
   const current=++version;
   try{
    const options={includeInactive:!discover,...(author?{onlyAuthor:author}:{}),...(sharedNote?{sharedNote}:{})};
    const rows=await readNotesOnce(identity,action,options,force);
    if(!Array.isArray(rows))throw Error('Notes returned an incomplete response.');
    if(active&&current===version&&Array.isArray(rows)){
     setFailedFor(null);
     setLimitedFor(rows.nativePartial?identity:null);
     const valid=rows.filter(row=>row?.user_id&&row.author);
     if(!rows.nativePartial&&!author&&!discover&&!sharedNote)homeSnapshot={viewer:userId,rows:valid,at:Date.now()};
     update(valid);
     setNow(Date.now());
    }
   }catch(error){
    if(active&&current===version){
     const status=error?.response?.status??error?.status;
     if([401,403].includes(Number(status))){
      if(homeSnapshot?.viewer===userId)homeSnapshot=null;
      setFailedFor(null);setLimitedFor(null);update([]);
     }else {
      // Preserve existing rows and show the real degraded state while an
      // automatic recovery is scheduled. Never present a failed read as empty.
      const delay=noteReadRetryDelay(error,attempt,{visible:!document.hidden,online:navigator.onLine!==false});
      setFailedFor(identity);
      if(delay!==null)retryTimer=setTimeout(()=>{
       retryTimer=null;
       if(active&&epoch===session&&current===version&&!document.hidden&&navigator.onLine!==false)void refresh(true,attempt+1);
      },delay);
     }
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
  window.addEventListener('account:cleared',reset);
  window.addEventListener('follows:changed',follow);
  window.addEventListener('public-notes:changed',edited);
  window.addEventListener('online',visible);
  document.addEventListener('visibilitychange',visible);
  return()=>{
   active=false;cancelRetry();retry.current=null;clearInterval(interval);
   window.removeEventListener('account:cleared',reset);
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
 return {people:userId?rows.map(row=>Date.parse(row.note?.expires_at)>now?row:{...row,note:null}):[],loading:!!userId&&loadedFor!==identity,failed:!!identity&&failedFor===identity,limited:!!identity&&limitedFor===identity,retry:()=>retry.current?.()};
}