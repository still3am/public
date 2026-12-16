import {protectPlaybackRate} from './audioHandoff.js';

// Keep only recent state transitions in memory. No URLs, account data or audio.
export function createMusicGuard({elements,active,overlap,remote,preview,context}){
 const events=[];
 function record(reason){
   const ctx=context();
   events.push({at:Date.now(),reason,visibility:document.visibilityState,
     output:ctx?.state||'native',sampleRate:ctx?.sampleRate??null,
     active:elements().indexOf(active()),overlap:overlap(),remote:remote(),
     sources:elements().map(a=>a&&({time:a.currentTime,paused:a.paused,ready:a.readyState,
       seeking:a.seeking,rate:a.playbackRate,defaultRate:a.defaultPlaybackRate,
       pitch:a.preservesPitch??a.webkitPreservesPitch,error:a.error?.code}))});
   if(events.length>48)events.shift();
 }
 function check(a,reason){
   if(!a)return;
   const stray=!a.paused&&(remote()||preview()||(a!==active()&&!overlap()));
   const drift=a.playbackRate!==1||a.defaultPlaybackRate!==1||a.preservesPitch===false||
     a.webkitPreservesPitch===false||a.mozPreservesPitch===false;
   if(stray||drift){
     record(stray?'unexpected-source':'rate-or-pitch');
     if(stray)a.pause();
     if(drift)protectPlaybackRate(a,1);
     record('after-guard');
   }else if(reason && reason!=='timeupdate' && reason!=='ratechange')record(reason);
 }
 function install(){
   const media=elements().filter(Boolean);
   const names=['play','playing','loadedmetadata','ratechange','seeked','waiting','stalled','canplay','timeupdate','pause','error','ended'];
   const onMedia=e=>check(e.currentTarget,e.type);
   const onLife=e=>{media.forEach(a=>check(a));record(e.type);};
   const bindings=[[document,'visibilitychange'],[window,'pageshow'],[window,'pagehide'],[navigator.mediaDevices,'devicechange'],[window,'focus']];
   const reset=()=>{events.length=0;};
   window.addEventListener('account:cleared',reset);
   media.forEach(a=>names.forEach(n=>a.addEventListener(n,onMedia)));
   bindings.forEach(([target,name])=>target?.addEventListener?.(name,onLife));
   return ()=>{
     window.removeEventListener('account:cleared',reset);
     media.forEach(a=>names.forEach(n=>a.removeEventListener(n,onMedia)));
     bindings.forEach(([target,name])=>target?.removeEventListener?.(name,onLife));
     reset();
   };
 }
 return {install,read:()=>JSON.parse(JSON.stringify(events))};
}
