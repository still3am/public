const validId=value=>typeof value==="string"&&value.length>0&&value.length<=150;
// One current-account cache. Concurrent Home/Mix/autoplay requests share a
// single owner-scoped read; a switching session cannot populate another slot.
export function createLikeSignalCache({ttl=90000,retry=15000,now=()=>Date.now()}={}){
 let slot=null;
 function clear(){slot=null;}
 function get(uid){
  if(slot?.uid!==uid)slot={uid,ids:null,expires:0,retryAt:0,inflight:null,changes:new Map()};
  return slot;
 }
 function patch(uid,id,liked){
  if(!uid||!validId(id)||typeof liked!=="boolean"||slot?.uid!==uid)return;
  const current=slot;
  if(!current.ids)current.ids=new Set();
  if(liked)current.ids.add(id);else current.ids.delete(id);
  if(current.inflight)current.changes.set(id,liked);
 }
 async function read(uid,fetchIds){
  if(!uid)return [];
  const current=get(uid);
  if(current.inflight)return current.inflight.then(ids=>[...ids]);
  if(current.ids&&now()<Math.max(current.expires,current.retryAt))return [...current.ids];
  if(now()<current.retryAt)return [];
  current.changes=new Map();
  let work;work=Promise.resolve().then(fetchIds).then(values=>{
   if(slot!==current)throw Error("Account changed. Try again.");
   const ids=new Set((Array.isArray(values)?values:[]).filter(validId));
   for(const [id,liked] of current.changes){if(liked)ids.add(id);else ids.delete(id);}
   current.ids=ids;current.expires=now()+ttl;current.retryAt=0;
   return [...ids];
  }).catch(error=>{
   if(slot!==current)throw error;
   current.retryAt=now()+retry;
   // Keep the latest confirmed in-memory signals through transient failures.
   if(current.ids)return [...current.ids];
   throw error;
  }).finally(()=>{if(current.inflight===work){current.inflight=null;current.changes.clear();}});
  current.inflight=work;
  return work.then(ids=>[...ids]);
 }
 return {read,patch,clear};
}
export function mergeListeningSessions(...sources){
 const sessions=new Map();
 for(const source of sources){
  for(const row of source||[]){
   const key=row?.session_key||row?.id;
   if(!validId(key)||!validId(row?.track_id)||!Number.isFinite(row.listened_seconds)||row.listened_seconds<0)continue;
   const previous=sessions.get(key);
   if(!previous||row.listened_seconds>=previous.listened_seconds)sessions.set(key,{...previous,...row});
  }
 }
 return [...sessions.values()].sort((a,b)=>(Date.parse(b.started_at)||0)-(Date.parse(a.started_at)||0)).slice(0,240);
}

let historySnapshot=null;
export function rememberRecommendationSessions(uid,rows){
 if(!uid)return;
 historySnapshot={uid,rows:mergeListeningSessions(rows)};
}
export function peekRecommendationSessions(uid){return uid&&historySnapshot?.uid===uid?[...historySnapshot.rows]:[];}
export function clearRecommendationSessions(){historySnapshot=null;}
export function listeningAffinities(sessions,tracks,day=Math.floor(Date.now()/86400000)){
 const byId=new Map(tracks.map(t=>[t.id,t])),weights=new Map(),counts=new Map();
 for(const row of mergeListeningSessions(sessions)){
  if(row.listened_seconds<5||!byId.has(row.track_id))continue;
  const count=counts.get(row.track_id)||0;
  if(count>=4)continue;
  counts.set(row.track_id,count+1);
  const duration=Number(row.duration_seconds||byId.get(row.track_id)?.duration_seconds)||0;
  const completed=duration>0&&row.listened_seconds>=duration*.8;
  const age=Number.isFinite(Date.parse(row.started_at))?Math.max(0,day-Date.parse(row.started_at)/86400000):30;
  const points=(completed?4:row.listened_seconds>=30?2:1)*2**(-age/30);
  weights.set(row.track_id,Math.min(12,(weights.get(row.track_id)||0)+points));
 }
 return weights;
}

/** Bounded taste summary for Smart Queue. A brief audition is not a positive
 * signal; repeats and completed plays count, with the existing recency decay.
 * No timestamps, private media URLs, or other account's sessions are exposed. */
export function queueListeningAffinities(sessions,day=Math.floor(Date.now()/86400000)){
 const qualified=mergeListeningSessions(sessions).filter(row=>{
  const duration=Number(row.duration_seconds);
  return row.listened_seconds>=30||duration>0&&row.listened_seconds>=5&&row.listened_seconds>=duration*.8;
 });
 const tracks=qualified.map(row=>({id:row.track_id,duration_seconds:row.duration_seconds}));
 return [...listeningAffinities(qualified,tracks,day)].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,60).map(([id,weight])=>[id,Math.round(weight*100)/100]);
}
