import {useCallback,useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {readOwnPublicationIndex,publicationStatusRow} from '@/lib/publicationStatus';

const empty=()=>({uid:null,rows:new Map(),ready:false,loading:false,error:false});
export function usePublicationIndex(uid,enabled){
 const [state,setState]=useState(empty);
 const account=useRef(uid),active=useRef(enabled),version=useRef(0),busy=useRef(false);
 account.current=uid;active.current=enabled;
 const refresh=useCallback(async()=>{
  if(!uid||!active.current||account.current!==uid||busy.current)return;
  busy.current=true;const request=++version.current;
  setState(s=>s.uid===uid?{...s,loading:true,error:false}:{...empty(),uid,loading:true});
  try{
   const rows=await readOwnPublicationIndex(base44,uid);
   if(request===version.current&&account.current===uid&&active.current)setState({uid,rows,ready:true,loading:false,error:false});
  }catch{
   if(request===version.current&&account.current===uid&&active.current)setState(s=>({...s,loading:false,error:true}));
  }finally{if(request===version.current)busy.current=false;}
 },[uid]);
 useEffect(()=>{
  version.current++;busy.current=false;setState({...empty(),uid});
  if(!uid||!enabled)return;
  void refresh();
  const visible=()=>{if(!document.hidden)void refresh();};
  window.addEventListener('focus',visible);window.addEventListener('online',visible);document.addEventListener('visibilitychange',visible);
  return()=>{version.current++;busy.current=false;window.removeEventListener('focus',visible);window.removeEventListener('online',visible);document.removeEventListener('visibilitychange',visible);};
 },[uid,enabled,refresh]);
 const accept=(raw,trackId)=>{
  if(!uid||account.current!==uid||!active.current)return false;
  const row=publicationStatusRow(raw,uid,trackId);if(!row)return false;
  // A read started before a confirmed write must not undo it.
  version.current++;busy.current=false;
  setState(s=>{const rows=new Map(s.uid===uid?s.rows:[]);rows.set(trackId,row);return {uid,rows,ready:s.uid===uid&&s.ready,loading:false,error:false};});
  void refresh();
  return true;
 };
 return {...(state.uid===uid?state:empty()),refresh,accept};
}
