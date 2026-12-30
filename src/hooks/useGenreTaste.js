import {useEffect,useRef,useState} from 'react';
import {getRecommendationTaste,getUserMusicPreferences} from '@/lib/userGenres';
import {peekRecommendationSessions,mergeListeningSessions} from '@/lib/recommendationSignals';
import {pendingListening} from '@/lib/listeningHistory';
const EMPTY={uid:null,taste:null,sessions:[],loading:false,failed:false};
// Genre recommendations share the listener's existing account scoped taste
// and local history. Ordinary genre browsing never waits on this optional read.
export function useGenreTaste(uid,enabled){
 const [state,setState]=useState(EMPTY),version=useRef(0);
 useEffect(()=>{
  if(!uid||!enabled)return;
  let live=true,timer=0;
  const sessions=()=>mergeListeningSessions(peekRecommendationSessions(uid),pendingListening(uid));
  const refresh=async()=>{
   const id=++version.current;
   setState(old=>old.uid===uid?{...old,loading:true,failed:false}:{uid,taste:null,sessions:sessions(),loading:true,failed:false});
   try{
    const taste=await getRecommendationTaste(uid).catch(()=>getUserMusicPreferences(uid));
    if(live&&id===version.current)setState({uid,taste,sessions:sessions(),loading:false,failed:false});
   }catch{if(live&&id===version.current)setState(old=>old.uid===uid?{...old,loading:false,failed:true}:{uid,taste:null,sessions:sessions(),loading:false,failed:true});}
  };
  const preferences=event=>{if(event.detail?.uid!==uid)return;version.current++;clearTimeout(timer);setState(old=>old.uid===uid?{...old,loading:true,failed:false}:old);timer=setTimeout(refresh,220);};
  const listening=event=>{if(event.detail?.uid===uid&&live)setState(old=>old.uid===uid?{...old,sessions:sessions()}:old);};
  const clear=()=>{version.current++;setState(EMPTY);clearTimeout(timer);};
  const recover=()=>{clearTimeout(timer);timer=setTimeout(refresh,220);};
  refresh();
  window.addEventListener('preferences:changed',preferences);window.addEventListener('likes:changed',preferences);
  window.addEventListener('listening:local',listening);window.addEventListener('listening:changed',listening);
  window.addEventListener('account:cleared',clear);window.addEventListener('online',recover);
  return()=>{live=false;version.current++;clearTimeout(timer);window.removeEventListener('preferences:changed',preferences);window.removeEventListener('likes:changed',preferences);window.removeEventListener('listening:local',listening);window.removeEventListener('listening:changed',listening);window.removeEventListener('account:cleared',clear);window.removeEventListener('online',recover);};
 },[uid,enabled]);
 return !uid||!enabled?EMPTY:state.uid===uid?state:{...EMPTY,uid,loading:true};
}
