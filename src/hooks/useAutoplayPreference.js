import {useCallback,useEffect,useRef,useState} from 'react';
import {getUserMusicPreferences,saveUserMusicPreferences} from '@/lib/userGenres';
const makeScope=uid=>({uid,version:0,confirmed:uid?false:true,pending:null,closed:false});
export default function useAutoplayPreference(uid){
 const [state,setState]=useState({uid:null,value:true,loading:false});
 const scopeRef=useRef(makeScope(uid));
 if(scopeRef.current.uid!==uid)scopeRef.current=makeScope(uid);
 const scope=scopeRef.current;
 const valid=()=>scopeRef.current===scope&&!scope.closed;
 useEffect(()=>{
  scope.closed=false;setState({uid,value:scope.confirmed,loading:!!uid});
  const load=event=>{
   if(!uid||!valid()||scope.pending||(event?.detail?.uid&&event.detail.uid!==uid))return;
   const version=++scope.version;
   getUserMusicPreferences(uid).then(p=>{
    if(!valid()||version!==scope.version||scope.pending)return;
    if(typeof p?.autoplay_enabled==='boolean')scope.confirmed=p.autoplay_enabled;
    setState({uid,value:scope.confirmed,loading:false});
   }).catch(()=>{
    if(valid()&&version===scope.version&&!scope.pending)setState({uid,value:scope.confirmed,loading:false});
   });
  };
  const clear=()=>{scope.closed=true;scope.version++;scope.pending=null;scope.confirmed=!!(!uid);setState({uid:null,value:true,loading:false});};
  load();
  window.addEventListener('preferences:changed',load);
  window.addEventListener('online',load);
  window.addEventListener('account:cleared',clear);
  return()=>{scope.closed=true;scope.version++;scope.pending=null;window.removeEventListener('preferences:changed',load);window.removeEventListener('online',load);window.removeEventListener('account:cleared',clear);};
 },[uid,scope]);
 const set=useCallback(value=>{
  // An earlier account's callback cannot write into its former session.
  if(!valid())return Promise.reject(Error('Account changed.'));
  if(scope.pending)return scope.pending;
  const next=typeof value==='function'?!!value(scope.confirmed):!!value;
  if(!uid){scope.confirmed=next;setState({uid,value:next,loading:false});return Promise.resolve(next);}
  scope.version++;
  setState({uid,value:scope.confirmed,loading:true});
  const save=Promise.resolve().then(()=>{if(!valid())throw Error('Account changed.');return saveUserMusicPreferences({autoplay_enabled:next},uid);}).then(saved=>{
   if(!valid())return next;
   scope.confirmed=typeof saved?.autoplay_enabled==='boolean'?saved.autoplay_enabled:next;
   setState({uid,value:scope.confirmed,loading:false});
   return scope.confirmed;
  }).catch(()=>{
   if(valid()){setState({uid,value:scope.confirmed,loading:false});window.dispatchEvent(new CustomEvent('player:error',{detail:'Couldn’t confirm your autoplay setting.'}));}
   throw Error('Autoplay preference could not save.');
  }).finally(()=>{if(scope.pending===save)scope.pending=null;});
  scope.pending=save;
  return save;
 },[uid,scope]);
 return [state.uid===uid?state.value:!uid,set,state.uid===uid?state.loading:!!uid];
}
