import {offlineOrderRows,sameOfflineOrder,validOfflineReorder} from './offlinePresentation.js';
// Per-account IndexedDB audio. Signing out disconnects the active account;
// only explicit removal/account deletion erases its downloaded files.
const LEGACY_DB="public_offline",STORE="tracks",META_STORE="meta";
const connections=new Map();
let activeAccount=null,persistenceRequest=null;
export const getOfflineAccount=()=>activeAccount;
export function setOfflineAccount(userId){
 const next=userId||null;if(next===activeAccount)return;
 activeAccount=next;
 if(typeof window!=="undefined")window.dispatchEvent(new Event("offlinecache:account"));
}
export function rememberLegacyOfflineOwner(userId){
 if(!userId)return;
 try{if(!localStorage.getItem("public:offline:legacy-owner"))localStorage.setItem("public:offline:legacy-owner",userId);}catch{}
}
export function requestPersistentStorage(){
 if(persistenceRequest)return persistenceRequest;
 let request;
 request=(async()=>{try{const storage=typeof navigator!=="undefined"?navigator.storage:null;if(!storage)return false;if(await storage.persisted?.())return true;return storage.persist?await storage.persist():false;}catch{return false;}})().then(granted=>{if(!granted&&persistenceRequest===request)persistenceRequest=null;return granted;});
 persistenceRequest=request;return request;
}
function openNamed(name){
 if(connections.has(name))return connections.get(name);
 let attempt;
 attempt=new Promise((resolve,reject)=>{
  if(typeof indexedDB==="undefined"){reject(Error("Offline storage is unavailable"));return;}
  const req=indexedDB.open(name,2);
  req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:"id"});if(!db.objectStoreNames.contains(META_STORE))db.createObjectStore(META_STORE,{keyPath:"key"});};
  req.onsuccess=()=>{const db=req.result;const reset=()=>{if(connections.get(name)===attempt)connections.delete(name);};db.onversionchange=()=>{db.close();reset();};db.onclose=reset;resolve(db);};
  req.onerror=()=>reject(req.error||Error("Offline storage could not open"));
  req.onblocked=()=>reject(Error("Close other PUBLIC tabs and retry offline storage"));
 }).catch(error=>{if(connections.get(name)===attempt)connections.delete(name);throw error;});
 connections.set(name,attempt);return attempt;
}
function openDB(userId=activeAccount){
 if(!userId)return Promise.reject(Error("Sign in to access offline music"));
 return openNamed("public_offline_account_"+encodeURIComponent(userId));
}
const done=transaction=>new Promise((resolve,reject)=>{transaction.oncomplete=()=>resolve();transaction.onabort=()=>reject(transaction.error||Error("Offline storage write failed"));transaction.onerror=()=>reject(transaction.error||Error("Offline storage write failed"));});
const result=request=>new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||Error("Offline storage read failed"));});
async function read(store,key,userId){const db=await openDB(userId);return result(db.transaction(store,"readonly").objectStore(store).get(key));}
async function write(store,operation,userId){const db=await openDB(userId),transaction=db.transaction(store,"readwrite"),finished=done(transaction);operation(transaction.objectStore(store));await finished;}
export async function putTrack(track,blob,coverBlob,userId=activeAccount,canWrite=()=>true){
 if(!blob?.size)throw Error("Audio download was empty");
 const db=await openDB(userId);if(!canWrite())return false;
 const transaction=db.transaction(STORE,"readwrite"),finished=done(transaction);
 transaction.objectStore(STORE).put({id:track.id,title:track.title||"Unknown",artist:track.artist||track.uploader_name||"",uploader_id:track.uploader_id||"",uploader_name:track.uploader_name||"",cover_art_url:track.cover_art_url||"",audio_url:track.audio_url||"",_private_audio:!!track._private_audio,duration_seconds:track.duration_seconds||0,genre:track.genre||"",explicit:!!track.explicit,_blob:blob,_coverBlob:coverBlob||null,_size:blob.size,_savedAt:Date.now()});await finished;return true;
}
export async function putCoverArt(id,coverBlob,userId=activeAccount,canWrite=()=>true,expectedUrl=null){
 const db=await openDB(userId);if(!canWrite())return false;
 const transaction=db.transaction(STORE,"readwrite"),finished=done(transaction),store=transaction.objectStore(STORE),request=store.get(id);let saved=false;
 request.onsuccess=()=>{if(request.result&&canWrite()&&(!expectedUrl||request.result.cover_art_url===expectedUrl)){store.put({...request.result,_coverBlob:coverBlob});saved=true;}};
 await finished;return saved;
}
export async function getRecord(id,userId=activeAccount){
 if(!userId)return null;
 try{return await read(STORE,id,userId)||null;}catch{return null;}
}
export async function listRecords(userId=activeAccount){
 if(!userId)return [];
 const db=await openDB(userId);return await result(db.transaction(STORE,"readonly").objectStore(STORE).getAll())||[];
}
export async function deleteRecord(id,userId=activeAccount){await write(STORE,store=>store.delete(id),userId);}
export async function clearAll(userId=activeAccount){await write(STORE,store=>store.clear(),userId);}
export async function getOrderIds(userId=activeAccount){if(!userId)return null;return (await read(META_STORE,"order",userId))?.ids||null;}
export async function setOrderIds(ids,userId=activeAccount){await write(META_STORE,store=>store.put({key:"order",ids:[...new Set(ids)]}),userId);}
export async function clearMeta(userId=activeAccount){await write(META_STORE,store=>store.clear(),userId);}
// Merge a download/removal into the latest explicit saved order, never overwrite
// a concurrently committed manual reorder with a stale read.
export async function patchOfflineOrder(id,operation,userId=activeAccount,canWrite=()=>true){
 if(!userId||activeAccount!==userId||!canWrite()||!id||!['prepend','remove'].includes(operation))return false;
 const db=await openDB(userId);if(activeAccount!==userId||!canWrite())return false;
 const tx=db.transaction(META_STORE,"readwrite"),finished=done(tx),store=tx.objectStore(META_STORE),request=store.get("order");let changed=false;
 request.onsuccess=()=>{
  if(activeAccount!==userId||!canWrite())return;
  const ids=request.result?.ids;
  // Without an explicit order, newest-first already represents new downloads.
  if(!Array.isArray(ids))return;
  if(operation==='prepend'&&ids.includes(id))return;
  const next=ids.filter(value=>value!==id);
  if(operation==='prepend')next.unshift(id);
  store.put({key:"order",ids:[...new Set(next)]});changed=true;
 };
 await finished;return changed;
}
// Compare the complete displayed order and write its permutation in one local
// transaction. A new download, a removal, or another tab's reorder invalidates
// the gesture rather than silently moving the wrong recording.
export async function commitOfflineReorder(expected,next,userId=activeAccount,canWrite=()=>true){
 if(!userId||activeAccount!==userId||!canWrite()||!validOfflineReorder(expected,next))return false;
 const db=await openDB(userId);if(activeAccount!==userId||!canWrite())return false;
 const tx=db.transaction([STORE,META_STORE],"readwrite"),finished=done(tx),meta=tx.objectStore(META_STORE);
 const rows=tx.objectStore(STORE).getAll(),order=meta.get("order");
 let rowsReady=false,orderReady=false,saved=false;
 const commit=()=>{
  if(!rowsReady||!orderReady||activeAccount!==userId||!canWrite())return;
  const actual=offlineOrderRows((rows.result||[]).filter(row=>row?._blob?.size>0),order.result?.ids).map(row=>row.id);
  if(!sameOfflineOrder(expected,actual))return;
  meta.put({key:"order",ids:[...next]});saved=true;
 };
 rows.onsuccess=()=>{rowsReady=true;commit();};order.onsuccess=()=>{orderReady=true;commit();};
 await finished;return saved;
}


let migrationJob=null;
// The old unscoped cache is adopted only when the previous signed-in account
// proves its owner. Never assign unknown downloads to whichever person logs in.
export async function migrateLegacyOffline(userId,previousUserId){
 rememberLegacyOfflineOwner(previousUserId);
 let owner;try{owner=localStorage.getItem("public:offline:legacy-owner");}catch{return;}
 if(!userId||owner!==userId)return;
 if(migrationJob)return migrationJob;
 migrationJob=(async()=>{
  if(indexedDB.databases){const databases=await indexedDB.databases();if(!databases.some(db=>db.name===LEGACY_DB))return;}
  const old=await openNamed(LEGACY_DB);
  const records=await result(old.transaction(STORE,"readonly").objectStore(STORE).getAll());
  if(!records.length)return;
  const order=await result(old.transaction(META_STORE,"readonly").objectStore(META_STORE).get("order"));
  const db=await openDB(userId),transaction=db.transaction([STORE,META_STORE],"readwrite"),finished=done(transaction),store=transaction.objectStore(STORE);
  for(const record of records){const read=store.get(record.id);read.onsuccess=()=>{if(!read.result)store.put(record);};}
  if(order){const meta=transaction.objectStore(META_STORE),read=meta.get("order");read.onsuccess=()=>{if(!read.result)meta.put(order);};}
  await finished;
  const cleanup=old.transaction([STORE,META_STORE],"readwrite"),cleaned=done(cleanup);cleanup.objectStore(STORE).clear();cleanup.objectStore(META_STORE).clear();await cleaned;
 })().finally(()=>{migrationJob=null;});
 return migrationJob;
}
