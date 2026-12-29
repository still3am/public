// These are shared, server-confirmed counters. No client writes Track totals.
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
const validKey=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{8,100}$/.test(id);
const statusOf=e=>Number(e?.response?.status??e?.status??e?.statusCode??0);
const unavailable=e=>statusOf(e)===501||statusOf(e)===404&&/actor|method|endpoint/i.test(String(e?.message||e?.response?.data?.error||''));
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
export function engagementChanged(uid,trackId,result){
 if(typeof window==='undefined'||typeof CustomEvent==='undefined')return;
 const detail={uid,trackId};
 if(integer(result?.play_count))detail.play_count=result.play_count;
 if(integer(result?.like_count))detail.like_count=result.like_count;
 if(Object.keys(detail).length>2)window.dispatchEvent(new CustomEvent('track-engagement:changed',{detail}));
}
async function requireOwner(client,uid){
 const me=await client.auth.me();
 if(me?.id!==uid||me.disabled||me.is_blocked)throw Object.assign(Error('Account unavailable.'),{status:401});
}
async function callActor(client,trackId,method,args){
 if(typeof client.actors?.TrackEngagement!=='function')return null;
 try{
  const room=client.actors.TrackEngagement(trackId);
  if(typeof room?.[method]!=='function')return null;
  return await room[method](args);
 }catch(error){if(unavailable(error))return null;throw error;}
}
export async function reconcileTrackLike(client,uid,trackId){
 if(!validId(uid)||!validId(trackId))throw Error('Invalid song.');
 await requireOwner(client,uid);
 let result=await callActor(client,trackId,'recountLike',{trackId});
 if(result===null)result=(await client.functions.invoke('toggleLike',{track_id:trackId,recount_only:true}))?.data;
 if(!integer(result?.like_count))throw Error('Like count was not confirmed.');
 await requireOwner(client,uid);
 engagementChanged(uid,trackId,result);return result;
}
export async function registerQualifiedPlay(client,uid,trackId,requestKey){
 if(!validId(uid)||!validId(trackId)||!validKey(requestKey))throw Error('Invalid play.');
 await requireOwner(client,uid);
 let result=await callActor(client,trackId,'recordPlay',{trackId,requestKey});
 if(result===null)result=(await client.functions.invoke('registerPlay',{track_id:trackId,request_key:requestKey}))?.data;
 if(typeof result?.counted!=='boolean'||result.track_id!==undefined&&result.track_id!==trackId)throw Error('Play was not confirmed.');
 await requireOwner(client,uid);
 engagementChanged(uid,trackId,result);return result;
}
const prefix='public:pending-plays:',MAX=60,TTL=24*60*60*1000,RETRY=120000,flushes=new Map();
const storeKey=uid=>prefix+encodeURIComponent(uid);
function pending(uid,now=Date.now()){
 if(!validId(uid)||typeof localStorage==='undefined')return [];
 try{const entries=JSON.parse(localStorage.getItem(storeKey(uid))||'[]');return Array.isArray(entries)?entries.filter(e=>validId(e?.id)&&validKey(e?.requestKey)&&Number.isFinite(e.created)&&e.created<=now&&now-e.created<TTL&&Number.isFinite(e.next)).slice(-MAX):[];}catch{return [];}
}
function save(uid,entries){
 try{if(entries.length)localStorage.setItem(storeKey(uid),JSON.stringify(entries.slice(-MAX)));else localStorage.removeItem(storeKey(uid));return true;}catch{return false;}
}
export function clearEngagementOutbox(uid){if(validId(uid))save(uid,[]);}
function replace(uid,key,transform){const entries=pending(uid),index=entries.findIndex(entry=>entry.requestKey===key);if(index<0)return false;const next=transform(entries[index]);if(next)entries[index]=next;else entries.splice(index,1);return save(uid,entries);}
export function newPlayKey(){return globalThis.crypto?.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');}
export async function queueQualifiedPlay(client,uid,trackId,requestKey=newPlayKey()){
 if(!validId(uid)||!validId(trackId)||!validKey(requestKey))return;
 const entries=pending(uid);if(entries.some(e=>e.requestKey===requestKey))return syncPendingPlays(client,uid);
 // Keep a genuine qualified playback receipt until the server confirms it.
 const entry={id:trackId,requestKey,created:Date.now(),next:0,attempts:0};
 if(!save(uid,[...entries,entry])){
  if(online())try{await registerQualifiedPlay(client,uid,trackId,requestKey);}catch{}
  return;
 }
 return syncPendingPlays(client,uid);
}
export async function syncPendingPlays(client,uid,{isActive=()=>true}={}){
 if(!validId(uid)||!online()||!isActive())return;
 if(flushes.has(uid))return flushes.get(uid);
 let job;job=(async()=>{
  const entries=pending(uid);if(!entries.length)return;
  for(const entry of entries.filter(value=>value.next<=Date.now()).slice(0,8)){
   if(!online()||!isActive()||entry.next>Date.now())continue;
   try{await requireOwner(client,uid);}catch{return;}
   if(!isActive())return;
   if(!replace(uid,entry.requestKey,current=>({...current,next:Date.now()+RETRY*Math.min(5,1+(current.attempts||0)),attempts:(current.attempts||0)+1})))continue;
   try{await registerQualifiedPlay(client,uid,entry.id,entry.requestKey);replace(uid,entry.requestKey,()=>null);}
   catch(error){const status=statusOf(error);if([403,404,422].includes(status))replace(uid,entry.requestKey,()=>null);if([401,402,429].includes(status)||!isActive())return;}
  }
 })().finally(()=>{if(flushes.get(uid)===job)flushes.delete(uid);});
 flushes.set(uid,job);return job;
}
