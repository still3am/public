import {entityRows} from "@/lib/entityRows";
import {base44} from "@/api/base44Client";
const prefix="public:listening:";
let current=null, generation=0;
const syncing=new Map();
function read(uid){try{const rows=JSON.parse(localStorage.getItem(prefix+uid)||"[]");return Array.isArray(rows)?rows.filter(row=>row&&typeof row.session_key==="string"&&typeof row.track_id==="string"&&Number.isFinite(row.listened_seconds)&&row.listened_seconds>=0):[];}catch{return [];}}
function save(uid,rows){try{localStorage.setItem(prefix+uid,JSON.stringify(rows));}catch{}}
export function syncListeningHistory(uid){
 if(!uid||!navigator.onLine)return Promise.resolve();
 const existing=syncing.get(uid);
 if(existing)return existing.promise;
 const job={dirty:false};
 const epoch=generation;
 syncing.set(uid,job);
 job.promise=Promise.resolve().then(async()=>{
  try{do{
   job.dirty=false;
   await flush(uid,epoch);
  }while(job.dirty&&generation===epoch&&navigator.onLine);
  }finally{if(syncing.get(uid)===job)syncing.delete(uid);}
 });
 return job.promise;
}
async function flush(uid,epoch){
 try{
  const pending=read(uid);
  if(!pending.length||epoch!==generation||(await base44.auth.me())?.id!==uid||epoch!==generation)return;
  for(const row of pending){
   if(epoch!==generation)return;
   const page=await base44.entities.ListeningSession.filter({session_key:row.session_key},"-created_date",1);
   const found=(Array.isArray(page)?page:entityRows(page)||[])[0];
   if((await base44.auth.me())?.id!==uid||epoch!==generation)return;
   if(found)await base44.entities.ListeningSession.update(found.id,{listened_seconds:Math.max(found.listened_seconds||0,row.listened_seconds)});
   else await base44.entities.ListeningSession.create(row);
   if(epoch!==generation)return;
   save(uid,read(uid).filter(item=>item.session_key!==row.session_key||item.listened_seconds>row.listened_seconds));
  }
  if(pending.length)window.dispatchEvent(new Event("listening:changed"));
 }catch{/* Account-scoped outbox retries during playback or the next recap load. */}

}
export function sampleListening(uid,track,position,playing){
 const now=Date.now();
 if(!uid||!track?.id){current=null;return;}
 if(!Number.isFinite(position)||position<0)return;
 if(!current||current.uid!==uid||current.track!==track.id||position+2<current.position){
  current={uid,track:track.id,position,now,seconds:0,lastSave:null,key:globalThis.crypto?.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join(''),start:new Date().toISOString()};return;
 }
 const delta=position-current.position,elapsed=(now-current.now)/1000;
 if(playing&&delta>0&&delta<=8&&elapsed>0&&elapsed<=8)current.seconds+=Math.min(delta,elapsed);
 current.position=position;current.now=now;
 if(current.seconds<5||current.lastSave!==null&&now-current.lastSave<10000&&playing)return;
 const seconds=Math.round(current.seconds);
 if(current.savedSeconds===seconds)return;
 current.savedSeconds=seconds;
 current.lastSave=now;
 const row={session_key:current.key,track_id:track.id,started_at:current.start,listened_seconds:seconds,duration_seconds:Number.isFinite(Number(track.duration_seconds))?Math.max(0,Number(track.duration_seconds)):0};
 const rows=read(uid).filter(item=>item.session_key!==row.session_key);rows.push(row);save(uid,rows);
 const job=syncing.get(uid);
 if(job)job.dirty=true;
 else syncListeningHistory(uid);
}
export function pendingListening(uid){return read(uid);}
window.addEventListener("account:cleared",()=>{current=null;generation++;syncing.clear();});
