// Device playlists are real local collections, not cloud publications or
// pending moderation approvals. Only IDs belonging to this signed-in browser
// account and optional user-selected artwork are stored. Audio authorization
// remains with the existing PlayerContext and offline download cache.
import {getOfflineAccount,requestPersistentStorage} from './offlineCache.js';
const STORE='playlists',COVERS='covers',MAX_PLAYLISTS=200,MAX_TRACKS=5000,MAX_COVER=10*1024*1024;
const connections=new Map();
export const DEVICE_PLAYLIST_SIGNAL='public:device-playlists:changed';
const validAccount=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
const validTrack=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
export const isDevicePlaylistId=id=>typeof id==='string'&&/^device-[a-f0-9]{32}$/.test(id);
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export function deviceAccountActive(uid){
 if(!validAccount(uid)||getOfflineAccount()!==uid)return false;
 try{return typeof localStorage==='undefined'||localStorage.getItem('public:active-account')===uid;}catch{return false;}
}
function assertActive(uid){if(!deviceAccountActive(uid))fail('Sign in to the account that owns this device playlist.',403);}
export function validateDeviceDetails(input){
 const name=typeof input?.name==='string'?input.name.trim():'';
 const description=typeof input?.description==='string'?input.description.trim():'';
 if(!name||name.length>160)fail('Playlist name must be 1–160 characters.');
 if(description.length>2000)fail('Description must be at most 2000 characters.');
 if(input?.is_public===true)fail('A device playlist cannot be public. Save to your account to publish it.');
 const colors=input?.flow_colors??[];
 if(!Array.isArray(colors)||colors.length>5||colors.some(color=>typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)))fail('Invalid playlist colors.');
 return {name,description,flow_colors:[...new Set(colors)]};
}
function trackIds(values){
 if(!Array.isArray(values)||values.length>MAX_TRACKS||values.some(id=>!validTrack(id)))fail('Choose up to 5,000 valid songs.');
 return [...new Set(values)];
}
export function applyDeviceTrackChange(current,action,values,expected){
 const before=trackIds(current),ids=trackIds(values);
 if(action==='playlistAdd'){const next=[...new Set([...before,...ids])];if(next.length>MAX_TRACKS)fail('This playlist is full.');return next;}
 if(action==='playlistRemove'){const removed=new Set(ids);return before.filter(id=>!removed.has(id));}
 if(action==='playlistReorder'){
  if(!Array.isArray(expected)||JSON.stringify(before)!==JSON.stringify(expected))fail('This device playlist changed. Refresh before reordering.',409);
  if(values.length!==ids.length||ids.length!==before.length||before.some(id=>!ids.includes(id)))fail('Reordering must retain every song.');
  return ids;
 }
 fail('Invalid playlist change.');
}
function validateCover(blob){
 if(blob==null)return null;
 if(!(blob instanceof Blob)||!['image/jpeg','image/png','image/webp'].includes(blob.type)||blob.size<=0||blob.size>MAX_COVER)fail('Choose a JPEG, PNG or WebP image up to 10 MB.');
 return blob;
}
function randomId(){
 const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);
 return 'device-'+[...bytes].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function open(uid){
 if(!validAccount(uid))return Promise.reject(Error('Sign in to access device playlists.'));
 const name='public_device_playlists_'+encodeURIComponent(uid);
 if(connections.has(name))return connections.get(name);
 let pending;
 pending=new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(Error('Device storage is not available in this browser.'));return;}
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'});if(!db.objectStoreNames.contains(COVERS))db.createObjectStore(COVERS,{keyPath:'id'});};
  req.onsuccess=()=>{const db=req.result;const reset=()=>{if(connections.get(name)===pending)connections.delete(name);};db.onversionchange=()=>{db.close();reset();};db.onclose=reset;resolve(db);};
  req.onerror=()=>reject(req.error||Error('Could not open device playlists.'));
  req.onblocked=()=>reject(Error('Close other PUBLIC tabs and try device storage again.'));
 }).catch(error=>{if(connections.get(name)===pending)connections.delete(name);throw error;});
 connections.set(name,pending);return pending;
}
function request(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Device playlist could not load.'));});}
function emit(){
 if(typeof window==='undefined')return;
 window.dispatchEvent(new Event('playlists:changed'));
 try{localStorage.setItem(DEVICE_PLAYLIST_SIGNAL,Date.now()+':'+Math.random());}catch{}
}
function owned(row,uid,id){return row?.creator_id===uid&&row?.id===id&&row.device_only===true&&row.is_public===false&&isDevicePlaylistId(id);}
export async function listDevicePlaylists(uid=getOfflineAccount()){
 if(!uid)return [];
 assertActive(uid);const db=await open(uid);
 const rows=await request(db.transaction(STORE,'readonly').objectStore(STORE).getAll());
 assertActive(uid);return (rows||[]).filter(row=>owned(row,uid,row.id)).sort((a,b)=>String(b.updated_date).localeCompare(String(a.updated_date)));
}
export async function getDevicePlaylist(id,uid=getOfflineAccount()){
 assertActive(uid);if(!isDevicePlaylistId(id))fail('Device playlist unavailable.',404);
 const db=await open(uid),row=await request(db.transaction(STORE,'readonly').objectStore(STORE).get(id));assertActive(uid);
 if(!owned(row,uid,id))fail('This playlist isn’t saved on this device.',404);return row;
}
export async function getDevicePlaylistCover(id,uid=getOfflineAccount()){
 const row=await getDevicePlaylist(id,uid);if(!row.has_device_cover)return null;
 const db=await open(uid),cover=await request(db.transaction(COVERS,'readonly').objectStore(COVERS).get(id));assertActive(uid);
 return cover?.blob instanceof Blob?cover.blob:null;
}
function transaction(db,names,perform){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(names,'readwrite');let value,reason;
  const complete=result=>{value=result;};
  const abort=error=>{reason=error;try{tx.abort();}catch{}};
  tx.oncomplete=()=>resolve(value);
  tx.onerror=()=>{};
  tx.onabort=()=>reject(reason||tx.error||Error('Device storage could not save. Your playlist is unchanged.'));
  try{perform(tx,complete,abort);}catch(error){abort(error);}
 });
}
export async function createDevicePlaylist(uid,input,coverFile=null){
 assertActive(uid);const details=validateDeviceDetails(input),ids=trackIds(input?.track_ids??[]),blob=validateCover(coverFile);
 const now=new Date().toISOString(),id=randomId(),row={id,creator_id:uid,...details,track_ids:ids,is_public:false,device_only:true,cover_art_url:'',has_device_cover:!!blob,created_date:now,updated_date:now,revision:1};
 if(blob)row.flow_colors=[];
 const db=await open(uid);assertActive(uid);
 const saved=await transaction(db,[STORE,COVERS],(tx,complete,abort)=>{
  const s=tx.objectStore(STORE),count=s.count();
  count.onsuccess=()=>{try{assertActive(uid);if(count.result>=MAX_PLAYLISTS)fail('You’ve reached the device playlist limit. Remove a playlist before creating another.');s.add(row);if(blob)tx.objectStore(COVERS).put({id,blob});complete(row);}catch(error){abort(error);}};
 });
 assertActive(uid);void requestPersistentStorage();emit();return saved;
}
async function mutate(uid,id,change,cover=undefined){
 assertActive(uid);if(!isDevicePlaylistId(id))fail('Device playlist unavailable.',404);
 const blob=cover===undefined?undefined:validateCover(cover);const db=await open(uid);assertActive(uid);
 const saved=await transaction(db,[STORE,COVERS],(tx,complete,abort)=>{
  const s=tx.objectStore(STORE),req=s.get(id);
  req.onsuccess=()=>{try{
   assertActive(uid);const row=req.result;if(!owned(row,uid,id))fail('This playlist isn’t saved on this device.',404);
   const next=change(row);
   if(!next){s.delete(id);tx.objectStore(COVERS).delete(id);complete(null);return;}
   const updated={...row,...next,id,creator_id:uid,is_public:false,device_only:true,cover_art_url:'',updated_date:new Date().toISOString(),revision:(Number(row.revision)||0)+1};
   if(blob!==undefined){updated.has_device_cover=!!blob;if(blob){updated.flow_colors=[];tx.objectStore(COVERS).put({id,blob});}else tx.objectStore(COVERS).delete(id);}
   s.put(updated);complete(updated);
  }catch(error){abort(error);}};
 });
 assertActive(uid);emit();return saved;
}
export function updateDevicePlaylist(uid,id,patch,{expectedRevision,coverFile}={}){
 if(!patch||Object.keys(patch).some(key=>!['name','description','flow_colors','is_public'].includes(key)))return Promise.reject(Error('Invalid playlist details.'));
 return mutate(uid,id,row=>{
  if(expectedRevision!==undefined&&expectedRevision!==row.revision)fail('This playlist changed. Reopen details before saving.',409);
  return validateDeviceDetails({...row,...patch});
 },coverFile);
}
export function changeDevicePlaylistTracks(uid,id,action,values,expected){
 return mutate(uid,id,row=>({track_ids:applyDeviceTrackChange(row.track_ids,action,values,expected)}));
}
export function deleteDevicePlaylist(uid,id){return mutate(uid,id,()=>null);}
// Called only by explicit offline-data/account deletion; sign-out itself
// disconnects the owner without erasing their playlists or downloaded music.
export async function clearDevicePlaylistData(uid){
 if(!validAccount(uid))return;
 const db=await open(uid);
 await transaction(db,[STORE,COVERS],tx=>{tx.objectStore(STORE).clear();tx.objectStore(COVERS).clear();});
 emit();
}

// A device playlist can resolve only the requested IDs. When the network is
// unavailable, only actual downloads from the same account may substitute.
export async function resolveDevicePlaylistTracks({uid,ids,readTracks,readDownloads,blocked=new Set(),online=true}){
 const wanted=trackIds(ids),wantedSet=new Set(wanted),byId=new Map(),downloadMap=new Map();let partial=!online,loadedDownloads=false;
 const loadDownloads=async()=>{
  if(loadedDownloads)return;loadedDownloads=true;
  const downloads=await Promise.resolve().then(()=>readDownloads(uid)).catch(()=>[]);
  for(const row of downloads||[]){
   if(!row?.id||!wantedSet.has(row.id)||!row._blob?.size||blocked.has(row.uploader_id))continue;
   const {_blob,_coverBlob,...metadata}=row;downloadMap.set(row.id,{...metadata,_offline:true});
  }
 };
 for(let start=0;start<wanted.length;start+=200){
  const group=wanted.slice(start,start+200),allowed=new Set(group);
  if(online){
   try{
    const native=await readTracks(group);
    if(!Array.isArray(native))throw Error('Music could not load.');
    for(const row of native){if(!allowed.has(row?.id)||blocked.has(row.uploader_id))continue;
     if(row.uploader_id===uid||row.is_published===true&&row.approval_status==='approved')byId.set(row.id,row);
    }
    continue;
   }catch{partial=true;}
  }
  await loadDownloads();
  for(const id of group){if(downloadMap.has(id))byId.set(id,downloadMap.get(id));}
 }
 return {tracks:wanted.map(id=>byId.get(id)).filter(Boolean),partial};
}
