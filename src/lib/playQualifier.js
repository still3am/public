export function playThreshold(duration){return Number.isFinite(duration)&&duration>0?Math.min(30,Math.max(5,duration/2)):30;}
export function createPlayQualifier(){
 let entry=null;
 return ({uid,id,session,position,duration,playing,now=Date.now()})=>{
  if(!uid||!id||!Number.isFinite(position)||position<0){entry=null;return false;}
  const scope=JSON.stringify([uid,id,session]);
  if(!entry||entry.scope!==scope){entry={scope,position,now,playing:!!playing,seconds:0,counted:false};return false;}
  const elapsed=(now-entry.now)/1000,delta=position-entry.position;
  // A pause/seek or a large clock discontinuity resets the observation
  // baseline without discarding time genuinely listened earlier.
  if(playing&&entry.playing&&elapsed>0&&elapsed<=20&&delta>0&&delta<=elapsed+.35)entry.seconds+=Math.min(delta,elapsed);
  entry.position=position;entry.now=now;entry.playing=!!playing;
  if(!playing||entry.counted||entry.seconds<playThreshold(duration))return false;
  entry.counted=true;return true;
 };
}
