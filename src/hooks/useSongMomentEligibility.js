import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {readTrackMetadata} from '@/api/base44Client';
import {withReadTimeout} from '@/lib/readTimeout';
import {songMomentMetadataIdentity,songMomentMetadataDenied,confirmedSongMomentDuration,resolveSongMomentDuration,songMomentPlayableDuration} from '@/lib/songMomentTrackScope';

// Verification happens independently of audio loading, with only public metadata
// fields. A local offline file is never a credential to use social features.
const accountMatches=uid=>{try{return !!uid&&localStorage.getItem('public:active-account')===uid;}catch{return false;}};
const connected=()=>typeof navigator==='undefined'||navigator.onLine!==false;
export default function useSongMomentEligibility(track,userId,actualDuration,service){
 const identity=songMomentMetadataIdentity(userId,track);
 const live=useRef(identity);live.current=identity;
 const revoked=useRef(false),generation=useRef(0),source=useRef(track);source.current=track;
 const [sessionRevoked,setSessionRevoked]=useState(false),[isOnline,setOnline]=useState(connected),[result,setResult]=useState({identity:null,duration:null});
 const [revision,setRevision]=useState(0);
 const active=()=>!revoked.current&&accountMatches(userId)&&connected()&&live.current===identity;
 useLayoutEffect(()=>{
  revoked.current=false;setSessionRevoked(false);
  const clear=()=>{revoked.current=true;++generation.current;setSessionRevoked(true);setResult({identity:null,duration:null});};
  const offline=()=>{++generation.current;setOnline(false);setResult({identity:null,duration:null});};
  const online=()=>{if(!revoked.current){setOnline(true);setRevision(n=>n+1);}};
  window.addEventListener('account:cleared',clear);window.addEventListener('offline',offline);window.addEventListener('online',online);
  return()=>{revoked.current=true;++generation.current;window.removeEventListener('account:cleared',clear);window.removeEventListener('offline',offline);window.removeEventListener('online',online);};
 },[userId]);
 useEffect(()=>{
  if(!service||sessionRevoked||!isOnline||!active()||songMomentMetadataDenied(source.current)||confirmedSongMomentDuration(source.current)!==null)return;
  let stopped=false,busy=false,nextAt=0;const token=++generation.current;
  const current=()=>!stopped&&generation.current===token&&active();
  async function check(){
   if(!current()||busy||Date.now()<nextAt||document.visibilityState==='hidden')return;
   busy=true;nextAt=Date.now()+45000;
   try{
    const duration=await resolveSongMomentDuration(source.current,query=>withReadTimeout(readTrackMetadata(query,{limit:1,fields:['id','title','artist','is_published','approval_status','rights_confirmed','duration_seconds']}),12000),current);
    if(current())setResult({identity,duration});
    // A successful exact match may be retained for this playback session.
    nextAt=duration!==null?Infinity:Date.now()+300000;
   }catch{if(current())setResult({identity,duration:null});}
   finally{busy=false;}
  }
  const invalidate=()=>{if(!current())return;++generation.current;setResult({identity:null,duration:null});setRevision(n=>n+1);};
  void check();const timer=setInterval(check,45000);
  window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
  window.addEventListener('catalog:invalidate',invalidate);window.addEventListener('blocks:changed',invalidate);
  return()=>{stopped=true;++generation.current;clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);window.removeEventListener('catalog:invalidate',invalidate);window.removeEventListener('blocks:changed',invalidate);};
 },[identity,isOnline,sessionRevoked,revision,!!service]);
 const verified=confirmedSongMomentDuration(track)??(result.identity===identity?result.duration:null);
 return {key:identity,duration:service&&!sessionRevoked&&isOnline&&active()&&!songMomentMetadataDenied(track)?songMomentPlayableDuration(actualDuration,verified):0};
}
