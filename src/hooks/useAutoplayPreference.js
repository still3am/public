import {useCallback,useEffect,useRef,useState} from 'react';
import {getUserMusicPreferences,saveUserMusicPreferences} from '@/lib/userGenres';
export default function useAutoplayPreference(uid){
 const [state,setState]=useState({uid:null,value:true,loading:false}),owner=useRef(uid),saving=useRef(false);owner.current=uid;
 useEffect(()=>{let live=true;setState({uid,value:!uid,loading:!!uid});
  const load=()=>{if(!uid)return;getUserMusicPreferences(uid).then(p=>{if(live)setState({uid,value:p.autoplay_enabled,loading:false});}).catch(()=>{if(live)setState({uid,value:false,loading:false});});};
  load();window.addEventListener('preferences:changed',load);return()=>{live=false;window.removeEventListener('preferences:changed',load);};
 },[uid]);
 const set=useCallback(async value=>{
  if(saving.current)return state.value;
  const next=typeof value==='function'?value(state.value):!!value;
  if(!uid){setState({uid,value:next,loading:false});return next;}
  saving.current=true;setState(old=>({...old,loading:true}));
  try{await saveUserMusicPreferences({autoplay_enabled:next},uid);if(owner.current===uid)setState({uid,value:next,loading:false});return next;}
  catch{if(owner.current===uid){setState(old=>({...old,loading:false}));window.dispatchEvent(new CustomEvent('player:error',{detail:'Couldn’t save autoplay. Try again.'}));}throw Error('Autoplay preference could not save.');}finally{saving.current=false;}
 },[uid,state.value]);
 return [state.uid===uid?state.value:!uid,set,state.uid===uid?state.loading:!!uid];
}
