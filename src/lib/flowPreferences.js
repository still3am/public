import {getUserMusicPreferences,saveUserMusicPreferences} from '@/lib/userGenres';
// One shared load for every mounted Flow surface, scoped to the active account.
export function createFlowPreferences({read,write}){
 let state={uid:null,enabled:true,ready:true,saving:false,error:''},version=0,pending=null;
 const listeners=new Set();
 const emit=()=>listeners.forEach(fn=>fn());
 const snapshot=uid=>state.uid===(uid||null)?state:{uid:uid||null,enabled:true,ready:!uid,saving:false,error:''};
 function reset(){version++;pending=null;state={uid:null,enabled:true,ready:true,saving:false,error:''};emit();}
 async function load(uid,refresh=false){
  uid=uid||null;
  if(!uid){if(state.uid!==null)reset();return;}
  if(state.uid===uid){if(state.saving)return;if(pending)return pending;if(state.ready&&!refresh)return;}
  const request=++version;
  state={...snapshot(uid),uid,ready:false,error:''};emit();
  pending=Promise.resolve().then(()=>read(uid)).then(value=>{
   if(request!==version)return;
   state={uid,enabled:value.flow_enabled!==false,ready:true,saving:false,error:''};emit();
  }).catch(()=>{if(request===version){state={...state,ready:true,error:'Couldn’t load Flow. Try again.'};emit();}}).finally(()=>{if(request===version)pending=null;});
  return pending;
 }
 async function set(uid,enabled){
  if(!uid||state.saving)return;
  const request=++version,previous=snapshot(uid).enabled;pending=null;
  state={uid,enabled:!!enabled,ready:true,saving:true,error:''};emit();
  try{
   const saved=await write({flow_enabled:!!enabled},uid);
   if(request!==version)return;
   if(saved.flow_enabled!==!!enabled)throw Error('Flow was not confirmed.');
   state={uid,enabled:!!enabled,ready:true,saving:false,error:''};emit();
  }catch{if(request===version){state={uid,enabled:previous,ready:true,saving:false,error:'Couldn’t save Flow. Try again.'};emit();}}
 }
 return {currentAccount:()=>state.uid,snapshot,load,set,reset,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},refresh(uid){return load(uid,true);}};
}
const preferences=createFlowPreferences({read:getUserMusicPreferences,write:saveUserMusicPreferences});
window.addEventListener('account:cleared',()=>preferences.reset());
window.addEventListener('preferences:changed',event=>{if(event.detail?.uid&&preferences.currentAccount()===event.detail.uid)preferences.refresh(event.detail.uid);});
export default preferences;
