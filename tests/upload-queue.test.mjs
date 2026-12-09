import {canUploadMusic} from '../src/lib/creatorAccess.js';
globalThis.__canUploadMusic=canUploadMusic;
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {ensureHighResCover} from '../src/lib/coverImage.js';
import {withReadTimeout} from '../src/lib/readTimeout.js';
import {findDuplicateTracks,hashAudioFile} from '../src/lib/duplicateCheck.js';
globalThis.crypto ??= webcrypto;
let simulateSaveTimeout=false;
globalThis.__readTimeout=(request,milliseconds)=>{
 if(milliseconds===30000&&simulateSaveTimeout){
  simulateSaveTimeout=false;
  Promise.resolve(request).catch(()=>{});
  return Promise.reject(Object.assign(Error('timeout'),{code:'READ_TIMEOUT'}));
 }
 return withReadTimeout(request,milliseconds);
};
let slots=[],index=0,effects=[],state={},lastCreate,uploads=0,covers=0,creates=0,failCreate=false,failCheck=false,analysisGate,aiResult=null;
const sdk={auth:{me:async()=>({id:'owner',creator_role:'uploader'})},entities:{Track:{filter:async()=>[],create:async data=>{lastCreate=data;creates++;if(failCreate){failCreate=false;throw Error('Connection lost before save');}return {id:'saved-'+creates,...data,approval_status:'pending'};},update:async()=>({})}},integrations:{Core:{InvokeLLM:async()=>await aiResult,UploadPrivateFile:async()=>{uploads++;return {file_uri:'private/test/audio'};},UploadFile:async()=>{covers++;return {file_url:'https://test/cover'};}}},functions:{invoke:async()=>{if(failCheck)throw Error('Verification unavailable');return {data:{result:{duplicate:false}}};}}};
globalThis.__deps={extractAlbumMetadata:async()=>({album_name:'Tagged Album',album_artist:'Artist A',track_number:2,disc_number:1,release_year:2026}),base44:sdk,findDuplicateTracks,hashAudioFile,readAllPages:fn=>fn({}),ensureHighResCover,getCoverImageDimensions:async f=>{if(f.broken)throw Error('Image decoder failure');return {width:1500,height:1500};},getAudioDuration:async f=>f.name==='Slow.mp3'?await analysisGate:180,deriveDefaultTitle:f=>f.name.replace(/\.mp3$/,''),extractEmbeddedCover:async f=>f.artwork||null,extractEmbeddedTitle:async()=>'',extractEmbeddedArtist:async f=>f.artist??'Artist A',isAudioFile:f=>f.type==='audio/mpeg',GENRES:['Pop']};
globalThis.__hooks={useRef:v=>{const i=index++;return slots[i]??=({current:v});},useState:v=>{const i=index++;if(!(i in state))state[i]=v;return [state[i],next=>{state[i]=typeof next==='function'?next(state[i]):next;queueMicrotask(()=>render());}];},useEffect:effect=>effects.push(effect)};
let code=fs.readFileSync('src/hooks/useUploadQueue.js','utf8').replace(/import[\s\S]*?from\s*["'][^"']+["'];?/g,'');
code='const withReadTimeout=globalThis.__readTimeout;const findSongInfo=async()=>null;const canUploadMusic=globalThis.__canUploadMusic;const {useEffect,useRef,useState}=globalThis.__hooks;const {base44,findDuplicateTracks,hashAudioFile,readAllPages,ensureHighResCover,getCoverImageDimensions,getAudioDuration,deriveDefaultTitle,extractEmbeddedCover,extractEmbeddedTitle,extractEmbeddedArtist,extractAlbumMetadata,isAudioFile,GENRES}=globalThis.__deps;\n'+code;
const {useUploadQueue}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const render=()=>{index=0;effects=[];return useUploadQueue({user:{id:'owner',creator_role:'uploader'},isAdmin:false});};
const file=(name,bytes,artist='Artist A')=>({name,type:'audio/mpeg',artist,arrayBuffer:async()=>Uint8Array.from(bytes).buffer});
const prepare=async(files)=>{let q=render();await q.addFiles(files);q=render();for(const it of q.items)q.patch(it.id,{rightsConfirmed:true,genre:'Pop',duplicateAcknowledged:true});return render();};
let q=await prepare([file('Home.mp3',[1,2,3])]),it=q.items[0];
failCreate=true;await q.uploadOne(it);q=render();assert.equal(q.items[0].status,'ready');assert.equal(uploads,1);
await q.uploadOne(q.items[0]);q=render();assert.equal(q.items[0].status,'done');assert.equal(uploads,1);assert.equal(creates,2);
console.log('PASS failed save resumes without uploading audio twice');
q=await prepare([file('Rain.mp3',[4,5,6])]);it=q.items.find(it=>it.title==='Rain');
await Promise.all([q.uploadOne(it),q.uploadOne(it)]);q=render();assert.equal(uploads,2);assert.equal(creates,3);
console.log('PASS double-click creates one upload');
q=await prepare([file('Renamed.mp3',[4,5,6],'Other Artist')]);it=q.items.find(it=>it.title==='Renamed');await q.uploadOne(it);q=render();assert.equal(creates,3);assert.equal(q.items.find(row=>row.id===it.id).status,'ready');assert.match(q.items.find(row=>row.id===it.id).error,/identical|same file|exact file/i);
console.log('PASS exact bytes in a batch cannot create a second track');
q=await prepare([file('New.mp3',[7,8,9])]);it=q.items.find(it=>it.title==='New');failCheck=true;await q.uploadOne(it);q=render();assert.equal(uploads,2);assert.equal(q.items.find(t=>t.id===it.id).status,'ready');failCheck=false;
console.log('PASS failed duplicate verification stops before storage upload');
let finishAnalysis,finishAI;
analysisGate=new Promise(resolve=>{finishAnalysis=resolve;});
aiResult=new Promise(resolve=>{finishAI=resolve;});
const adding=q.addFiles([file('Slow.mp3',[44,55,66])]);q=render();
let slow=q.items.find(row=>row.file.name==='Slow.mp3');
q.patch(slow.id,{title:'My corrected title',artist:'My artist',genre:'Pop',album_name:'Corrected Album',track_number:7});
finishAnalysis(123);await new Promise(resolve=>setImmediate(resolve));q=render();
assert.equal(q.items.find(row=>row.id===slow.id).artist,'My artist','file analysis preserves manual artist');
q.patch(slow.id,{title:'Final title',explicit:false});
finishAI({title:'AI title',artist:'AI artist',genre:'Pop',explicit:true});await adding;q=render();
slow=q.items.find(row=>row.id===slow.id);
assert.equal(slow.album_name,'Corrected Album');assert.equal(slow.track_number,7);assert.equal(slow.disc_number,1);assert.equal(slow.title,'Final title');assert.equal(slow.artist,'My artist');assert.equal(slow.duration,123);assert.equal(slow.explicit,false);assert.equal(slow.detecting,false);
console.log('PASS manual edits survive embedded-tag reading and delayed automatic AI results');
console.log(JSON.stringify({passed:5,environment:'actual upload hook with isolated React/SDK dependencies; no live data changed'}));

q=await prepare([file('Switched.mp3',[91,92,93])]);it=q.items.find(it=>it.title==='Switched');
const beforeUpload=uploads,beforeCreate=creates;
sdk.auth.me=async()=>({id:'another-account',creator_role:'uploader'});
await q.uploadOne(it);q=render();assert.equal(uploads,beforeUpload);assert.equal(creates,beforeCreate);assert.match(q.items.find(t=>t.id===it.id).error,/account changed/i);
console.log('PASS changed authenticated account stops a queued upload before any file transfer');

sdk.auth.me=async()=>({id:'owner',creator_role:'uploader'});
let genreCalls=0;
sdk.functions.invoke=async(name,body)=>{
 if(name==='detectGenre'){
  genreCalls++;
  assert.equal(body.action,'preview');
  assert.equal(body.artist,'Artist A');
  return {data:{matched:true,genre:'Pop'}};
 }
 return {data:{result:{duplicate:false}}};
};
q=render();
await q.addFiles([file('Untuned.mp3',[58,59,60])]);
q=render();
assert.equal(q.items.find(row=>row.title==='Untuned').genre,'Pop');
await q.addFiles([file('Untagged.mp3',[61,62,63],'')]);
q=render();
it=q.items.find(row=>row.title==='Untagged');
q.patch(it.id,{artist:'Artist A',rightsConfirmed:true,duplicateAcknowledged:true});
await Promise.resolve();
q=render();
await q.uploadOne(q.items.find(row=>row.id===it.id));
q=render();
assert.equal(q.items.find(row=>row.id===it.id).genre,'Pop');
assert.equal(genreCalls,2);
console.log('PASS automatic genre suggestions on file selection and before saving a track with a manually supplied artist');

const beforeAuto=render().items.length;
await render().addFiles([file('Needs consent.mp3',[36,89,91])],{autoUpload:true});
assert.equal(render().items.length,beforeAuto,'automatic upload still requires explicit consent');

sdk.functions.invoke=async(name)=>name==='detectGenre'?{data:{matched:false}}:{data:{result:{duplicate:false}}};
let finishTransfer;
const holdTransfer=new Promise(resolve=>{finishTransfer=resolve;});
const originalTransfer=sdk.integrations.Core.UploadPrivateFile;
sdk.integrations.Core.UploadPrivateFile=async args=>{await holdTransfer;return originalTransfer(args);};
await render().addFiles([file('New Band - New Recording.mp3',[62,75,86],''),Object.assign(new Blob(['fake cover'],{type:'image/jpeg'}),{name:'batch-cover.jpg'})],{autoUpload:true,rightsConfirmed:true,explicit:true});
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
let automatic=render().items.find(row=>row.title==='New Recording');
assert.equal(automatic.artist,'New Band');
assert.equal(automatic.genre,'Other');
assert.equal(automatic.status,'uploading');
assert.equal(automatic.phase,'transferring');
finishTransfer();
await new Promise(resolve=>setImmediate(resolve));
automatic=render().items.find(row=>row.title==='New Recording');
assert.equal(automatic.status,'done','automatic queue does not need a second Upload click');
assert.equal(lastCreate.genre,'Other');
assert.equal(lastCreate.explicit,true);
assert.equal(lastCreate.is_published,true);
assert.deepEqual(lastCreate.recording_tags.genres,[]);
sdk.integrations.Core.UploadPrivateFile=originalTransfer;
console.log('PASS automatic upload after consent, title/artist lookup, phase progress, cover transfer and unmatched genre fallback');

await render().addFiles([file('Unknown Artist Track.mp3',[121,122,123],'')],{autoUpload:true,rightsConfirmed:true});
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(render().items.find(row=>row.title==='Unknown Artist Track').status,'done');
assert.equal(lastCreate.approval_status,'private');
assert.equal(lastCreate.is_published,false);
assert.equal(lastCreate.genre,'Other');
console.log('PASS unmatched songs missing artist or artwork save privately without interrupting the batch');

let allowDuplicate=false;
sdk.functions.invoke=async(name)=>name==='detectGenre'?{data:{matched:false}}:{data:{result:{duplicate:!allowDuplicate}}};
await render().addFiles([file('Already There.mp3',[191,192,193])],{autoUpload:true,rightsConfirmed:true});
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
const duplicate=render().items.find(row=>row.title==='Already There');
assert.equal(duplicate.issue,'duplicate');
allowDuplicate=true;
render().retry(duplicate.id);
assert.equal(render().items.find(row=>row.id===duplicate.id).issue,'duplicate','exact duplicates cannot bypass verification by retrying');
console.log('PASS exact duplicates are held for the affected file');

const rejectedCover=Object.assign(new Blob(['undecodable cover'],{type:'image/jpeg'}),{broken:true});
const embeddedSong=Object.assign(file('Embedded Artwork.mp3',[161,162,163]),{artwork:rejectedCover});
const backupCover=Object.assign(new Blob(['backup cover'],{type:'image/jpeg'}),{name:'backup.jpg'});
await render().addFiles([embeddedSong,backupCover],{autoUpload:true,rightsConfirmed:true});
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
const fallback=render().items.find(row=>row.title==='Embedded Artwork');
assert.equal(fallback.status,'done');
assert.equal(fallback.coverFile,backupCover);
assert.equal(lastCreate.is_published,true);
console.log('PASS undecodable embedded artwork falls back to the batch cover');

await render().addFiles([Object.assign(file('Broken Audio.mp3',[]),{
 arrayBuffer:async()=>{throw new TypeError('Unexpected decoder stack at source.js:44');},
})],{autoUpload:true,rightsConfirmed:true});
const brokenAudio=render().items.find(row=>row.title==='Broken Audio');
assert.equal(brokenAudio.status,'error');
assert.doesNotMatch(brokenAudio.error,/source\.js|stack/);
render().clearSettled();
assert.ok(!render().items.some(row=>row.id===brokenAudio.id));
console.log('PASS failed analysis keeps a recoverable queue entry without exposing raw exceptions');

sdk.integrations.Core.UploadFile=async()=>{throw Error('Artwork upload service unavailable');};
const optionalCover=Object.assign(new Blob(['cover'],{type:'image/jpeg'}),{name:'optional.jpg'});
await render().addFiles([file('Optional Artwork.mp3',[153,154,155]),optionalCover],{autoUpload:true,rightsConfirmed:true});
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(render().items.find(row=>row.title==='Optional Artwork').status,'done');
assert.equal(lastCreate.cover_art_url,'');
assert.equal(lastCreate.approval_status,'private');
console.log('PASS artwork transfer failure still saves the audio as a private upload');

sdk.functions.invoke=async (name)=>{
 if(name==='detectGenre')return {data:{matched:false}};
 throw {response:{status:403,data:{message:'Backend functions cannot be accessed from the platform domain'}}};
};
const uploadsBeforePreview=uploads;
await render().addFiles([file('Preview Block.mp3',[164,165,166])],{autoUpload:true,rightsConfirmed:true});
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
const blockedPreview=render().items.find(row=>row.title==='Preview Block');
assert.equal(blockedPreview.issue,'preview-unavailable');
assert.match(blockedPreview.feedback,/Open PUBLIC outside the editor/);
assert.equal(uploads,uploadsBeforePreview);
render().retry(blockedPreview.id);
assert.equal(render().items.find(row=>row.id===blockedPreview.id).issue,'preview-unavailable');
console.log('PASS platform preview restrictions are identified before transfer and excluded from blind retries');


sdk.functions.invoke=async name=>name==='detectGenre'?{data:{matched:false}}:{data:{result:{duplicate:false}}};
const windowEvents=new EventTarget();
globalThis.window=windowEvents;
const previousOnline=Object.getOwnPropertyDescriptor(navigator,'onLine');
Object.defineProperty(navigator,'onLine',{value:false,configurable:true});
const beforeOffline=uploads;
await render().addFiles([file('Offline Song.mp3',[175,176,177])],{autoUpload:true,rightsConfirmed:true});
render();
const removeOnlineListener=effects.at(-2)();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(render().items.find(row=>row.title==='Offline Song').issue,'offline');
assert.equal(uploads,beforeOffline);
Object.defineProperty(navigator,'onLine',{value:true,configurable:true});
windowEvents.dispatchEvent(new Event('online'));
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(render().items.find(row=>row.title==='Offline Song').status,'done');
assert.equal(uploads,beforeOffline+1);
removeOnlineListener();
if(previousOnline)Object.defineProperty(navigator,'onLine',previousOnline);
else delete navigator.onLine;
console.log('PASS offline uploads wait and automatically resume once a connection returns');

let unblockSave;
const originalCreate=sdk.entities.Track.create;
sdk.entities.Track.create=async data=>{
 await new Promise(resolve=>{unblockSave=resolve;});
 return originalCreate(data);
};
const beforeSlowSave=uploads;
simulateSaveTimeout=true;
await render().addFiles([file('Slow Save.mp3',[221,222,223])],{autoUpload:true,rightsConfirmed:true});
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
let stalled=render().items.find(row=>row.title==='Slow Save');
assert.match(stalled.feedback,/Saving is taking longer/);
assert.equal(stalled.status,'ready');
const originalPendingSave=unblockSave;
render().retry(stalled.id);
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(unblockSave,originalPendingSave,'retry must join the original save instead of creating another track');
const beforeCompletion=creates;
unblockSave();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(render().items.find(row=>row.id===stalled.id).status,'done');
assert.equal(creates,beforeCompletion+1);
assert.equal(uploads,beforeSlowSave+1);
console.log('PASS a timed-out save retry joins the pending request without uploading or creating twice');


let supportsCatalogOnly=false;
sdk.functions.invoke=async (name,body)=>{
 if(name==='detectGenre')return {data:{matched:false}};
 const verify=body.args[0];
 assert.equal(verify.hide_from_release_feeds,true);
 return {data:{result:{duplicate:false,...(supportsCatalogOnly?{supports_hidden_release_feeds:true}:{})}}};
};
const beforeCatalogUpload=uploads;
await render().addFiles([file('Catalog Only Song.mp3',[230,231,232])],{autoUpload:true,rightsConfirmed:true,catalogOnly:true});
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
const catalogOnly=render().items.find(row=>row.title==='Catalog Only Song');
assert.match(catalogOnly.feedback,/Catalog-only uploads are unavailable/);
assert.equal(uploads,beforeCatalogUpload);
supportsCatalogOnly=true;
render().retry(catalogOnly.id);
render();
effects.at(-1)();
await new Promise(resolve=>setImmediate(resolve));
assert.equal(render().items.find(row=>row.id===catalogOnly.id).status,'done');
assert.equal(lastCreate.hide_from_release_feeds,true);
console.log('PASS catalog-only choice persists on retry and is never silently published by an older gateway');
