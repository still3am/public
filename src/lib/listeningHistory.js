import {base44} from "@/api/base44Client";
import {readAllPages} from "@/lib/readPages";
import {withReadTimeout} from "@/lib/readTimeout";
import {deviceAccountActive} from "@/lib/devicePlaylists";
import {rememberRecommendationSessions,peekRecommendationSessions,mergeListeningSessions,clearRecommendationSessions} from "@/lib/recommendationSignals";
const prefix="public:listening:",FLUSH_INTERVAL=30000,FAIL_INTERVAL=120000,MAX_BATCH=30;
let current=null,generation=0;
const syncing=new Map(),known=new Map(),nextSync=new Map(),timers=new Map();
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
const scope=(uid,key)=>uid+':'+key;
const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
const active=(uid,epoch=generation)=>epoch===generation&&deviceAccountActive(uid);
function read(uid){try{const records=JSON.parse(localStorage.getItem(prefix+uid)||"[]");return Array.isArray(records)?records.filter(row=>row&&validId(row.session_key)&&validId(row.track_id)&&Number.isFinite(row.listened_seconds)&&row.listened_seconds>=0&&Number.isFinite(Date.parse(row.started_at))):[];}catch{return [];}}
function save(uid,rows){try{localStorage.setItem(prefix+uid,JSON.stringify(rows));return true;}catch{return false;}}
function remember(uid,key,row){
 known.set(scope(uid,key),{id:row.id,seconds:Number(row.listened_seconds)||0});
 if(known.size>150)known.delete(known.keys().next().value);
}
function stopTimer(uid){const timer=timers.get(uid);if(timer!==undefined){clearTimeout(timer);timers.delete(uid);}}
function schedule(uid){
 stopTimer(uid);if(!active(uid)||!online()||!read(uid).length)return;
 const delay=Math.max(1000,(nextSync.get(uid)||0)-Date.now());
 timers.set(uid,setTimeout(()=>{timers.delete(uid);void syncListeningHistory(uid);},delay));
}
function rows(page){if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;throw Error("Listening history could not load.");}
function cleaned(uid,row){
 save(uid,read(uid).filter(item=>item.session_key!==row.session_key||item.listened_seconds>row.listened_seconds));
}
export function syncListeningHistory(uid){
 if(!uid||!active(uid)||!online()||!read(uid).length)return Promise.resolve();
 if(syncing.has(uid))return syncing.get(uid);
 const now=Date.now();if(now<(nextSync.get(uid)||0)){schedule(uid);return Promise.resolve();}
 stopTimer(uid);nextSync.set(uid,now+FLUSH_INTERVAL);
 const epoch=generation;
 let job;job=(async()=>{
  try{await flush(uid,epoch);}
  catch{if(active(uid,epoch))nextSync.set(uid,Date.now()+FAIL_INTERVAL);}
  finally{if(syncing.get(uid)===job){syncing.delete(uid);if(active(uid,epoch))schedule(uid);}}
 })();
 syncing.set(uid,job);return job;
}
async function flush(uid,epoch){
 const pending=read(uid).slice(0,MAX_BATCH);
 if(!pending.length||!active(uid,epoch))return;
 const identity=await withReadTimeout(base44.auth.me(),12000);
 if(!active(uid,epoch)||identity?.id!==uid||identity.disabled||identity.is_blocked)return;
 const entity=base44.entities.ListeningSession;
 const unknown=pending.filter(row=>!known.has(scope(uid,row.session_key))).map(row=>row.session_key);
 if(unknown.length){
  // Resolve all pending session keys in one owner-scoped native read, not
  // one query and multiple identity round trips on every playback tick.
  const found=await withReadTimeout(readAllPages(options=>entity.filter({created_by_id:uid,session_key:{$in:unknown}},{...options,fields:['id','created_by_id','track_id','session_key','listened_seconds']})),12000);
  if(!active(uid,epoch))return;
  for(const row of found)if(validId(row.id)&&row.created_by_id===uid&&pending.some(item=>item.session_key===row.session_key&&item.track_id===row.track_id)){
   const prior=known.get(scope(uid,row.session_key));
   if(!prior||prior.seconds<(Number(row.listened_seconds)||0))remember(uid,row.session_key,row);
  }
 }
 for(const row of pending){
  if(!active(uid,epoch))return;
  const key=scope(uid,row.session_key),prior=known.get(key);
  if(prior){
   if(prior.seconds>=row.listened_seconds){cleaned(uid,row);continue;}
   // $max prevents another tab's older progress from lowering the time
   // already recorded for this native, user-owned listening session.
   try{
    const response=await entity.updateMany({id:prior.id,created_by_id:uid,track_id:row.track_id,session_key:row.session_key},{$max:{listened_seconds:row.listened_seconds}});
    if(!active(uid,epoch))return;
    if(response?.updated===0||response?.success===false){known.delete(key);throw Error("Listening history update not confirmed.");}
    if(response?.updated!==1&&response?.success!==true){
     const confirmed=await withReadTimeout(entity.get(prior.id),12000);
     if(confirmed?.created_by_id!==uid||confirmed.track_id!==row.track_id||confirmed.session_key!==row.session_key||!Number.isFinite(Number(confirmed.listened_seconds))||Number(confirmed.listened_seconds)<row.listened_seconds)throw Error("Listening history update not confirmed.");
    }
    if(!active(uid,epoch))return;known.set(key,{id:prior.id,seconds:row.listened_seconds});cleaned(uid,row);
   }catch(error){known.delete(key);throw error;}
  }else{
   // Reconfirm identity immediately before creating a record attributed
   // by the platform to the signed-in account.
   const identity=await withReadTimeout(base44.auth.me(),12000);
   if(!active(uid,epoch)||identity?.id!==uid||identity.disabled||identity.is_blocked)return;
   const created=await entity.create(row);
   if(!active(uid,epoch))return;
   if(!validId(created?.id)||created.created_by_id!==uid||created.track_id!==row.track_id||created.session_key!==row.session_key||!Number.isFinite(Number(created.listened_seconds))||Number(created.listened_seconds)<row.listened_seconds)throw Error("Listening history save not confirmed.");
   remember(uid,row.session_key,created);cleaned(uid,row);
  }
 }
 if(pending.length&&active(uid,epoch))window.dispatchEvent(new CustomEvent("listening:changed",{detail:{uid}}));
}
function persist(entry,playing,force=false){
 const now=Date.now();
 if(entry.seconds<5||!force&&entry.lastSave!==null&&now-entry.lastSave<10000&&playing)return;
 const seconds=Math.round(entry.seconds);
 if(entry.savedSeconds===seconds)return;
 const row={session_key:entry.key,track_id:entry.track,started_at:entry.start,listened_seconds:seconds,duration_seconds:entry.duration};
 const records=read(entry.uid).filter(item=>item.session_key!==row.session_key);records.push(row);
 if(!save(entry.uid,records))return;
 entry.savedSeconds=seconds;entry.lastSave=now;
 if(active(entry.uid)){
  rememberRecommendationSessions(entry.uid,mergeListeningSessions(peekRecommendationSessions(entry.uid),read(entry.uid)));
  window.dispatchEvent(new CustomEvent("listening:local",{detail:{uid:entry.uid}}));
  void syncListeningHistory(entry.uid);
 }
}
export function sampleListening(uid,track,position,playing){
 const now=Date.now();if(!uid||!track?.id||!active(uid)){current=null;return;}
 if(!Number.isFinite(position)||position<0)return;
 // Ordinary backward seeks are not new listening sessions. A real repeat must
 // cross the end-to-start boundary during playback, not merely scrub back.
 const repeated=current?.uid===uid&&current.track===track.id&&current.duration>0&&current.position>=Math.max(0,current.duration-3)&&position<=2&&current.position-position>2&&current.playing&&playing;
 if(!current||current.uid!==uid||current.track!==track.id||repeated){
  if(current?.uid===uid)persist(current,false,true);
  current={uid,track:track.id,position,now,playing:!!playing,seconds:0,lastSave:null,key:globalThis.crypto?.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join(""),start:new Date().toISOString(),duration:Number.isFinite(Number(track.duration_seconds))?Math.max(0,Number(track.duration_seconds)):0};return;
 }
 const delta=position-current.position,elapsed=(now-current.now)/1000;
 if(playing&&current.playing&&delta>0&&elapsed>0&&elapsed<=20&&delta<=elapsed+.35)current.seconds+=Math.min(delta,elapsed);
 current.position=position;current.now=now;current.playing=!!playing;
 persist(current,playing);
}
export function pendingListening(uid){return active(uid)?read(uid):[];}
window.addEventListener("account:cleared",()=>{clearRecommendationSessions();current=null;generation++;syncing.clear();known.clear();nextSync.clear();for(const timer of timers.values())clearTimeout(timer);timers.clear();});
window.addEventListener("online",()=>{if(current?.uid&&active(current.uid))void syncListeningHistory(current.uid);});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&current?.uid&&active(current.uid))void syncListeningHistory(current.uid);});
