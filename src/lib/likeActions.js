import {clearNegativePreference} from "./preferenceFeedback.js";
import {reconcileTrackLike} from "./trackEngagementClient.js";
// Account-scoped like state. Native Like RLS permits only the signed-in owner.
const jobs = new Map(),countJobs=new Map();
const key = uid => "public:offline:likes:" + encodeURIComponent(uid);
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const rows = page => {if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;throw Error("Could not read likes.");};
function cache(uid) {try {return JSON.parse(localStorage.getItem(key(uid)) || "{}");} catch {return {};}}
function remember(uid,id,value,required=false) {
 try {const saved=cache(uid);saved[id]=value;localStorage.setItem(key(uid),JSON.stringify(saved));}
 catch(error) {if(required)throw Error("Could not save this like on your device.");}
}
function changed(uid,id,liked) {
 if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("likes:changed",{detail:{uid,trackId:id,liked}}));
}
export async function readLikeState(client,uid,id) {
 const saved=cache(uid)[id];
 if(saved?.pending || offline())return !!saved?.liked;
 const liked=rows(await client.entities.Like.filter({user_id:uid,track_id:id},"-created_date",1)).length>0;
 remember(uid,id,{...(saved?.countPending?{countPending:true,nextCountAt:saved.nextCountAt||0,countToken:saved.countToken}:{}),liked});return liked;
}
async function owner(client,uid) {
 const user=await client.auth.me();
 if(user?.id!==uid||user.is_blocked||user.disabled)throw Object.assign(Error("Sign in again to like this song."),{status:401});
}
// Public counters are reconciled after the native personal preference is
// confirmed. A failed aggregate update never undoes that private like.
async function syncLikeCount(client,uid,id){
 const jobKey=uid+':'+id;if(countJobs.has(jobKey))return countJobs.get(jobKey);
 const entry=cache(uid)[id];if(!entry?.countPending||offline()||entry.nextCountAt>Date.now())return;
 const token=entry.countToken;
 let job;job=(async()=>{
  try{
   await owner(client,uid);
   const before=cache(uid)[id];
   if(!before?.countPending||before.countToken!==token)return;
   remember(uid,id,{...before,nextCountAt:Date.now()+120000});
   await reconcileTrackLike(client,uid,id);
   const current=cache(uid)[id];
   if(current?.countToken===token)remember(uid,id,{liked:!!current.liked,...(current.pending?{pending:true,token:current.token}:{})});
  }catch(error){
   const status=Number(error?.response?.status??error?.status??0);
   const current=cache(uid)[id];
   if(current?.countToken===token){
    if([403,404,422].includes(status))remember(uid,id,{liked:!!current.liked,...(current.pending?{pending:true,token:current.token}:{})});
    else remember(uid,id,{...current,nextCountAt:Date.now()+([402,429].includes(status)?300000:120000)});
   }
  }
 })().finally(()=>{if(countJobs.get(jobKey)===job)countJobs.delete(jobKey);});
 countJobs.set(jobKey,job);return job;
}
export function setLikeState(client,uid,id,liked) {
 if(!uid||!id||typeof liked!=="boolean")return Promise.reject(Error("Invalid like."));
 const jobKey=uid+":"+id,existing=jobs.get(jobKey);
 if(existing)return existing.liked===liked?existing.promise:Promise.reject(Error("Like change in progress."));
 const promise=(async()=>{
  if(offline()){
   remember(uid,id,{liked,pending:true,token:Date.now()+":"+Math.random()},true);
   changed(uid,id,liked);return {liked,pending:true};
  }
  const initial=cache(uid)[id];
  await owner(client,uid);
  if(liked)await clearNegativePreference(client,uid,id);
  const query={user_id:uid,track_id:id};
  const read=async()=>rows(await client.entities.Like.filter(query,"-created_date",100));
  const before=await read();
  await owner(client,uid);
  try {
   if(liked&&!before.length){const saved=await client.entities.Like.create(query);if(!saved?.id)throw Error("Like was not confirmed.");}
   if(!liked&&before.length)await client.entities.Like.deleteMany(query);
  } catch(error) {const confirmed=await read().catch(()=>null);if(!confirmed||(confirmed.length>0)!==liked)throw error;}
  const actual=(await read()).length>0;
  await owner(client,uid);
  if(actual!==liked)throw Error("Like was not confirmed.");
  // Preserve a newer queued choice if another tab changed it during this save.
  const queued=cache(uid)[id];
  if(!queued?.pending || queued.token===initial?.token)remember(uid,id,{liked,countPending:true,countToken:Date.now()+":"+Math.random(),nextCountAt:0});
  changed(uid,id,liked);
  void syncLikeCount(client,uid,id);
  return {liked,pending:false};
 })();
 jobs.set(jobKey,{liked,promise});
 const done=()=>{if(jobs.get(jobKey)?.promise===promise)jobs.delete(jobKey);};
 promise.then(done,done);return promise;
}
export async function syncPendingLikes(client,uid) {
 if(!uid||offline())return;
 for(const [id,entry] of Object.entries(cache(uid)).filter(([,entry])=>entry?.pending).slice(0,20)) {
  await owner(client,uid);
  await setLikeState(client,uid,id,!!entry.liked);
  const latest=cache(uid)[id];
  if(latest?.token===entry.token)remember(uid,id,{liked:!!entry.liked,countPending:true,countToken:Date.now()+':'+Math.random(),nextCountAt:0});
 }
 for(const [id,entry] of Object.entries(cache(uid)).filter(([,entry])=>entry?.countPending&&entry.nextCountAt<=Date.now()).slice(0,10)){
  await owner(client,uid);await syncLikeCount(client,uid,id);
 }
}
