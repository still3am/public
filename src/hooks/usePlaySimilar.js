import {useEffect,useRef,useState} from 'react';
import {recordingKey} from '@/lib/recommendationTaste';
import {useAuth} from '@/lib/AuthContext';
import {buildAutoQueue} from '@/lib/autoQueue';
export default function usePlaySimilar(p){
 const {user}=useAuth();
 const latest=useRef(p);latest.current=p;
 const request=useRef(0),[state,setState]=useState({loading:false,message:''});
 const key=(user?.id||'guest')+'|'+p.currentTrack?.id+'|'+(p.device?.kind||'local');
 useEffect(()=>{const changed=()=>{request.current++;setState({loading:false,message:''});};changed();window.addEventListener('preferences:changed',changed);window.addEventListener('likes:changed',changed);return()=>{request.current++;window.removeEventListener('preferences:changed',changed);window.removeEventListener('likes:changed',changed);};},[key]);
 async function start(){
  if(state.loading||!p.currentTrack)return;
  const token=++request.current,seed=p.currentTrack;setState({loading:true,message:''});
  try{
   const picks=await buildAutoQueue(seed,p.queue.map(t=>t.id),15,[],{context:p.queue.slice(Math.max(0,p.currentIndex-4),p.currentIndex+1)});
   if(token!==request.current)return;
   // Re-read after preparation: preserve queue edits and playback progression.
   const current=latest.current;if(current.currentTrack?.id!==seed.id)return;
   const ids=new Set(current.queue.map(t=>t.id)),keys=new Set(current.queue.map(recordingKey)),capacity=current.device?.kind==='tv'?Math.max(0,1000-current.queue.length):15,fresh=picks.filter(t=>!ids.has(t.id)&&!keys.has(recordingKey(t))).slice(0,capacity).map(t=>({...t,_publicSimilar:true}));
   if(fresh.length)current.addManyToQueue(fresh);
   setState({loading:false,added:fresh.length,message:fresh.length?`Mix ready · ${fresh.length} songs added after your queue.`:'No new matches right now. Your queue is unchanged.'});
  }catch{if(token===request.current)setState({loading:false,message:'Couldn’t build your Mix. Try again.'});}
 }
 return {...state,start};
}
