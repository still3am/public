import {useEffect,useRef,useState} from 'react';
import {recordingKey} from '@/lib/recommendationTaste';
import {useAuth} from '@/lib/AuthContext';
import {buildAutoQueue} from '@/lib/autoQueue';

const idle = {loading:false,message:'',added:0};
const scopeFor = (account,p) => [account||'guest',p.currentTrack?.id||'',p.currentIndex,p.device?.kind||'local',p.device?.connected!==false].join('|');
export default function usePlaySimilar(p){
 const {user}=useAuth();
 const key=scopeFor(user?.id,p);
 const latest=useRef({p,key});latest.current={p,key};
 const active=useRef(null),[state,setState]=useState(idle);
 function stop(request=active.current){
   if (!request || active.current!==request) return false;
   clearTimeout(request.timer);
   active.current=null;
   return true;
 }
 function confirm(request,current){
   if(active.current!==request||!request.ids)return false;
   const matches=new Set(current.queue.filter(t=>t._publicSimilar&&request.ids.has(t.id)).map(t=>t.id));
   if(matches.size!==request.ids.size)return false;
   stop(request);
   setState({loading:false,added:matches.size,message:current.device?.kind==='tv'?'Mix appears in your connected queue.':matches.size===1?'1 song added after your queue.':matches.size+' songs added after your queue.'});
   return true;
 }
 useEffect(()=>{
   const changed=()=>{stop();setState(idle);};
   changed();window.addEventListener('preferences:changed',changed);window.addEventListener('likes:changed',changed);
   return()=>{stop();window.removeEventListener('preferences:changed',changed);window.removeEventListener('likes:changed',changed);};
 },[key]);
 useEffect(()=>{const request=active.current;if(request?.key===key)confirm(request,p);},[p.queue,key,state.loading]);
 async function start(){
   if(active.current||!p.currentTrack||p.device?.connected===false||latest.current.key!==key)return;
   const request={key,ids:null,timer:null};
   active.current=request;setState({loading:true,message:'Preparing your Mix…',added:0});
   request.timer=setTimeout(()=>{if(stop(request))setState({loading:false,added:0,message:'Mix is taking longer than expected. Your queue is unchanged.'});},15000);
   try{
     const seed=p.currentTrack;
     const picks=await buildAutoQueue(seed,p.queue.map(t=>t.id),15,[],{context:p.queue.slice(Math.max(0,p.currentIndex-4),p.currentIndex+1)});
     if(active.current!==request||latest.current.key!==key)return;
     // Re-read after preparation: preserve late manual edits and never commit a stale account/song/device request.
     const current=latest.current.p;
     const ids=new Set(current.queue.map(t=>t.id)),keys=new Set(current.queue.map(recordingKey));
     const capacity=current.device?.kind==='tv'?Math.min(15,Math.max(0,1000-current.queue.length)):15;
     const fresh=[];
     for(const track of picks){
       if(fresh.length>=capacity)break;
       const recording=recordingKey(track);
       if(!track?.id||ids.has(track.id)||keys.has(recording))continue;
       ids.add(track.id);keys.add(recording);fresh.push({...track,_publicSimilar:true});
     }
     if(!fresh.length){stop(request);setState({loading:false,added:0,message:'No new matches right now. Your queue is unchanged.'});return;}
     clearTimeout(request.timer);request.ids=new Set(fresh.map(t=>t.id));
     request.timer=setTimeout(()=>{
       if(active.current!==request)return;
       const queue=latest.current.p.queue;
       const observed=new Set(queue.filter(track=>track._publicSimilar&&request.ids.has(track.id)).map(track=>track.id)).size;
       stop(request);
       setState({loading:false,added:observed,partial:observed>0,message:observed?observed+' songs appeared; the rest of your Mix was not confirmed.':'The Mix was not confirmed in your queue.'});
     },8000);
     current.addManyToQueue(fresh);
     // Native updates can be synchronous; otherwise the queue observation effect confirms the result.
     confirm(request,latest.current.p);
   }catch{
     if(stop(request))setState({loading:false,added:0,message:request.ids?'The Mix could not be confirmed in your queue.':'Couldn’t prepare your Mix. Your queue is unchanged.'});
   }
 }
 return {...state,start};
}
