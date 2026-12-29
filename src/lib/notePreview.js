import {installPlaybackRateGuard,protectPlaybackRate} from './audioHandoff.js';

function guardPreviewAudio(audio){
 const release=installPlaybackRateGuard(audio,()=>1);
 const repair=()=>protectPlaybackRate(audio,1);
 const page=typeof document!=='undefined'?document:null,win=typeof window!=='undefined'?window:null,devices=typeof navigator!=='undefined'?navigator.mediaDevices:null;
 const events=[[page,'visibilitychange'],[win,'focus'],[win,'pageshow'],[devices,'devicechange']];
 for(const [target,event] of events)target?.addEventListener?.(event,repair);
 repair();
 return ()=>{release();for(const [target,event] of events)target?.removeEventListener?.(event,repair);};
}
export function notePreviewErrorMessage(error,track){
 const status=Number(error?.response?.status??error?.status);
 const detail=error?.response?.data;
 const messages=[error?.message,error?.code,detail?.message,detail?.error,detail?.code].map(value=>String(value||'')).join(' ');
 if(error?.name==='NotAllowedError')return 'Tap Play to start this song.';
 if(status===402||/integration[ _-]credits?|credit limit|quota exceeded/i.test(messages))return 'Song playback is temporarily unavailable. Try again later.';
 if(status===401||status===403||status===404)return 'This song is unavailable.';
 if(/timed out|too long|timeout/i.test(messages))return 'This song took too long to start. Try Play again.';
 if(track?._private_audio===true)return 'Protected playback is temporarily unavailable. Try again later.';
 return 'Couldn’t play this song. Try Play again.';
}
// A preview owns its audio and a lease on the unchanged main session.
export function createNotePreview({acquire,createAudio=()=>new Audio(),onChange=(_state)=>{},resumeOnEnd=false}){
 let session=null,version=0,lastError="";
 const notify=()=>onChange(session?{trackId:session.id,playing:!session.audio.paused,loading:session.loading,duration:Number(session.audio.duration)||0,position:Number(session.audio.currentTime)||0,error:lastError}:{trackId:null,playing:false,loading:false,duration:0,position:0,error:lastError});
 function stop(resume=true){
  version++;const old=session;session=null;
  if(old){old.disposeRateGuard?.();clearTimeout(old.deadline);clearInterval(old.timer);old.audio.onloadedmetadata=null;old.audio.ontimeupdate=null;old.audio.onended=null;old.audio.onerror=null;old.audio.onplay=null;old.audio.onpause=null;old.audio.pause();old.audio.removeAttribute('src');old.audio.load();old.source?.dispose();if(resume)old.lease?.release();}
  notify();
 }
 function retainBlocked(current){
  clearTimeout(current.deadline);clearInterval(current.timer);current.loading=false;
  const lease=current.lease;current.lease=null;lease?.release();notify();
 }
 async function play(track,ensure=false,selection={}){
  lastError="";
  const start=selection.playback_mode==="clip"?Math.max(0,Number(selection.clip_start)||0):0;
  const length=selection.playback_mode==="clip"?Math.max(1,Math.min(60,Number(selection.clip_length)||30)):0;
  const signature=JSON.stringify([track.id,start,length]);
  if(session?.signature===signature&&!selection.forceFresh){
   if(session.loading){
    // A real click can give the already sourced player permission to start.
    if(selection.userGesture&&session.source&&session.lease?.isCurrent()){
     try{protectPlaybackRate(session.audio,1);void Promise.resolve(session.audio.play()).catch(()=>{});}catch{/* The original start owns errors. */}
    }
    return;
   }
   const prepared=session;
   if(prepared.lease&&!prepared.lease.isCurrent()){stop();return play(track,ensure,selection);}
   prepared.requestedPause=false;
   if(!prepared.lease)prepared.lease=acquire(()=>stop(false));
   if(!selection.restart&&!prepared.audio.paused){if(!ensure)prepared.audio.pause();notify();return;}
   try{
    if(selection.restart||(length&&prepared.audio.currentTime>=start+length-.05))prepared.audio.currentTime=start;
    protectPlaybackRate(prepared.audio,1);await prepared.audio.play();if(session===prepared&&prepared.lease?.isCurrent())protectPlaybackRate(prepared.audio,1);
    if(session!==prepared||!prepared.lease?.isCurrent()||prepared.requestedPause)prepared.audio.pause();
    if(session===prepared)notify();
   }catch(e){
    if(session===prepared&&prepared.lease?.isCurrent()){
     if(selection.keepBlocked&&e.name==='NotAllowedError')retainBlocked(prepared);else {lastError=notePreviewErrorMessage(e,track);stop();}
     throw e;
    }
   }
   return;
  }
  const held=session?.lease;
  stop(false);const token=++version,audio=createAudio();
  const lease=held||acquire(()=>stop(false));
  const current={id:track.id,signature,audio,lease,source:null,loading:true,timer:null,deadline:null,requestedPause:false,disposeRateGuard:guardPreviewAudio(audio)};session=current;notify();
  const owns=()=>session===current&&version===token;
  const valid=()=>owns()&&current.lease?.isCurrent();
  const failed=message=>{if(owns()){lastError=message;stop();}};
  let directStart=false;
  const recover=()=>{
   if(!directStart||!valid()||current.requestedPause||selection.forceFresh)return false;
   // A public URL can become stale. Refresh it once rather than retrying the same bytes.
   void play(track,true,{...selection,forceFresh:true,userGesture:false}).catch(()=>{});
   return true;
  };
  current.deadline=setTimeout(()=>{if(!recover())failed("This song took too long to start. Try Play again.");},selection.reelSource?(selection.forceFresh?9500:6000):15000);
  try{
   const direct=lease.resolveImmediately?.(track,selection);
   directStart=!!direct;
   const source=direct||await lease.resolve(track,selection);
   if(!valid()){source.dispose();if(owns())stop();return;}
   current.source=source;audio.src=source.url;audio.preload='auto';audio.loop=false;protectPlaybackRate(audio,1);
   const seekStart=()=>{if(valid()){const duration=Number(audio.duration);if(Number.isFinite(duration)&&duration>0&&start>=duration)throw Error("This clip starts beyond the end of the song");audio.currentTime=start;notify();}};
   const finish=()=>{if(!valid())return;clearInterval(current.timer);if(resumeOnEnd)stop();else{audio.pause();notify();}};
   const checkEnd=()=>{if(!valid()){if(owns())stop();return;}if(length&&audio.currentTime>=start+length)finish();else notify();};
   audio.onloadedmetadata=()=>{try{seekStart();}catch{failed("The selected clip is beyond the end of this song. Choose an earlier part.");}};
   audio.ontimeupdate=checkEnd;
   audio.onplay=()=>{if(valid()){clearInterval(current.timer);current.timer=setInterval(checkEnd,120);notify();}};
   audio.onpause=()=>{clearInterval(current.timer);if(valid())notify();};
   try{audio.currentTime=start;}catch{/* Metadata callback seeks before playback starts. */}
   if(audio.readyState>=1)seekStart();
   audio.onended=finish;
   audio.onerror=()=>{if(!recover())failed("Couldn’t play this audio. Try Play again.");};
   if(current.requestedPause){clearTimeout(current.deadline);current.loading=false;notify();return;}
   protectPlaybackRate(audio,1);await audio.play();if(valid())protectPlaybackRate(audio,1);
   if(current.requestedPause)audio.pause();
   if(!valid()){audio.pause();if(owns())stop();return;}
   clearTimeout(current.deadline);current.loading=false;notify();
  }catch(e){
   if(!owns())return;
   if(!valid()){stop();return;}
   if(current.requestedPause){clearTimeout(current.deadline);current.loading=false;notify();return;}
   if(selection.keepBlocked&&e.name==='NotAllowedError'&&current.source)retainBlocked(current);
   else if(recover())return;
   else {lastError=notePreviewErrorMessage(e,track);stop();}
   throw e;
  }
 }
 // Sink changes can finish out of order on some browsers. Serialize them for
 // this preview and always reconcile the latest choice, including system default.
 function routePreview(current,sinkId){
  const output=current.audio;
  if(typeof sinkId!=="string"||typeof output.setSinkId!=="function")return;
  current.sinkRequested=sinkId;
  if(current.sinkRouting||output.sinkId===sinkId)return;
  current.sinkRouting=true;
  void (async()=>{
   let attempted;
   try{
    while(session===current&&current.sinkRequested!==attempted){
     attempted=current.sinkRequested;
     if(output.sinkId!==attempted)await output.setSinkId(attempted);
     if(session===current)protectPlaybackRate(output,1);
    }
   }catch{/* A browser may refuse an output change; do not retry the same route in a loop. */}
   finally{
    current.sinkRouting=false;
    if(session===current&&current.sinkRequested!==attempted)routePreview(current,current.sinkRequested);
   }
  })();
 }
 return {play,stop,pause(){if(session){session.requestedPause=true;session.audio.pause();notify();}},setOutput(volume,muted,sinkId){
  if(session){session.audio.volume=volume;session.audio.muted=muted;routePreview(session,sinkId);}
 }};
}
