// UI-only reaction motion; never changes seek position or playback rate.
export const SONG_MOMENT_FLOAT_MS=3000;
export function crossedSongMomentReactions(items,previous,next,duration){
 if(!previous||!next||previous.key!==next.key||!previous.playing||!next.playing||
    !Number.isFinite(previous.position)||!Number.isFinite(next.position)||!Number.isFinite(duration)||duration<=0)return [];
 const delta=next.position-previous.position;
 // Ignore scrubbing, skips, stalls, backwards movement and track transitions.
 if(delta<=0||delta>2.2)return [];
 const start=previous.position*1000,end=next.position*1000;
 const keys=new Set(),result=[];
 for(const row of items){
  if(row?.kind!=='reaction'||typeof row.emoji!=='string'||!row.emoji||
     !Number.isSafeInteger(row.timestamp_ms)||row.timestamp_ms<0||row.timestamp_ms>=duration*1000||
     !(row.timestamp_ms>start&&row.timestamp_ms<=end||start===0&&row.timestamp_ms===0))continue;
  const key=JSON.stringify([row.bucket_ms,row.emoji]);if(keys.has(key))continue;keys.add(key);
  result.push({timestamp_ms:row.timestamp_ms,emoji:row.emoji});
 }
 return result.sort((a,b)=>a.timestamp_ms-b.timestamp_ms).slice(0,3);
}
