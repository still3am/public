export function transitionDuration(requested,remaining,nextDuration=Infinity,rate=1){
 const speed=Number.isFinite(rate)&&rate>0?rate:1;
 const duration=Math.min(Math.max(.1,Number(requested)||.1),Math.max(0,remaining)/speed,Number.isFinite(nextDuration)&&nextDuration>0?nextDuration/(2*speed):Infinity);
 return Number.isFinite(duration)&&duration>0?duration:0;
}
export async function commitAudioHandoff(audio,isCurrent,commit,timeoutMs=5000){
 if(!isCurrent())return false;let timer;
 try{
  await Promise.race([Promise.resolve(audio.play()),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Audio start timed out')),timeoutMs);})]);
  if(!isCurrent())return false;commit();return true;
 }catch{if(isCurrent())audio.pause?.();return false;}finally{clearTimeout(timer);}
}

// Smooth endpoints reduce abrupt envelope changes while keeping equal power.
export function equalPowerTransitionCurve(fadeIn,duration) {
 const steps=Math.max(32,Math.min(256,Math.round(duration*60))),curve=new Float32Array(steps);
 for(let i=0;i<steps;i++){const x=i/(steps-1),phase=x*x*(3-2*x);curve[i]=fadeIn?Math.sin(phase*Math.PI/2):Math.cos(phase*Math.PI/2);}
 return curve;
}

// Loading a source resets playbackRate to defaultPlaybackRate in some engines.
// Never change tempo as part of the gain envelope.
export function protectPlaybackRate(audio, requested=1){
 const speed=Number.isFinite(requested)&&requested>=.5&&requested<=2?requested:1;
 if(!audio)return speed;
 for(const key of ['preservesPitch','webkitPreservesPitch','mozPreservesPitch']){
   try{if(key in audio && audio[key]!==true)audio[key]=true;}catch{}
 }
 for(const key of ['defaultPlaybackRate','playbackRate']){
   try{if(audio[key]!==speed)audio[key]=speed;}catch{}
 }
 return speed;
}


// Keep both the current and preloaded media elements at their requested speed
// when browsers reset properties during a source, audio-session or output
// change. This is event-driven; it doesn't seek, pause or poll the media.
export function installPlaybackRateGuard(audio,getRequested=()=>1){
 if(!audio?.addEventListener)return ()=>{};
 let disposed=false,applying=false,lastMismatch="",lastAttempt=-Infinity;
 const sync=()=>{
  if(disposed||applying)return;
  let requested=1;try{requested=getRequested();}catch{}
  const speed=Number.isFinite(requested)&&requested>=.5&&requested<=2?requested:1;
  const mismatch=audio.playbackRate!==speed||audio.defaultPlaybackRate!==speed;
  const fingerprint=String(audio.playbackRate)+":"+String(audio.defaultPlaybackRate)+":"+speed;
  // A browser which refuses writes must not trigger a synchronous or
  // asynchronous ratechange event loop.
  const now=Date.now();
  if(mismatch&&fingerprint===lastMismatch&&now-lastAttempt<100)return;
  if(mismatch){lastMismatch=fingerprint;lastAttempt=now;}else lastMismatch="";
  applying=true;try{protectPlaybackRate(audio,speed);if(audio.playbackRate===speed&&audio.defaultPlaybackRate===speed)lastMismatch="";}finally{applying=false;}
 };
 const events=['ratechange','loadstart','loadedmetadata','canplay','play','playing'];
 for(const event of events)audio.addEventListener(event,sync);
 sync();
 return ()=>{disposed=true;for(const event of events)audio.removeEventListener(event,sync);};
}
