import {useEffect} from 'react';
import {useAuth} from '@/lib/AuthContext';
import {canUploadMusic} from '@/lib/creatorAccess';
import {musicRequestAction,isMusicRequestServiceLimit} from '@/lib/musicRequests';
import {base44} from '@/api/base44Client';
import {createPublicationTracker} from '@/lib/catalogTrackEvents';
const lastAttempt=new Map(),MIN=60000,PERIOD=15*60000;
export default function MusicRequestSync(){
 const {user}=useAuth(),allowed=canUploadMusic(user)&&(user.role==='admin'||['artist','uploader'].includes(user.creator_role));
 useEffect(()=>{
  if(!allowed||!user?.id)return;
  const uid=user.id,publication=createPublicationTracker();
  let stopped=false,running=false,dirty=true,timer,blockedUntil=0;
  const schedule=()=>{
   clearTimeout(timer);
   if(stopped||running||!dirty||document.hidden||!navigator.onLine)return;
   timer=setTimeout(run,Math.max(2000,blockedUntil-Date.now(),(lastAttempt.get(uid)||0)+MIN-Date.now()));
  };
  async function run(){
   if(stopped||running||!dirty||document.hidden||!navigator.onLine)return;
   if(Date.now()<blockedUntil||Date.now()-(lastAttempt.get(uid)||0)<MIN){schedule();return;}
   running=true;dirty=false;lastAttempt.set(uid,Date.now());
   if(lastAttempt.size>100)lastAttempt.delete(lastAttempt.keys().next().value);
   try{const result=await musicRequestAction('reconcile');blockedUntil=0;if(!stopped&&result.matched>0)window.dispatchEvent(new Event('music-requests:changed'));}
   catch(error){dirty=true;blockedUntil=Date.now()+(isMusicRequestServiceLimit(error)?10*60000:PERIOD);}
   finally{running=false;schedule();}
  }
  const mark=()=>{dirty=true;schedule();};
  const periodic=()=>{if(Date.now()-(lastAttempt.get(uid)||0)>=PERIOD)mark();};
  schedule();const interval=setInterval(periodic,PERIOD);
  window.addEventListener('catalog:published',mark);window.addEventListener('online',mark);document.addEventListener('visibilitychange',schedule);
  let unsubscribe=()=>{};try{unsubscribe=base44.entities.Track.subscribe(event=>{if(publication(event))mark();});}catch{}
  return()=>{stopped=true;clearTimeout(timer);clearInterval(interval);unsubscribe();window.removeEventListener('catalog:published',mark);window.removeEventListener('online',mark);document.removeEventListener('visibilitychange',schedule);};
 },[user?.id,user?.role,user?.creator_role,allowed]);return null;
}
