import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync('src/lib/listeningHistory.js','utf8').replace(/^import[^;]+;\n/gm,'');
let clock=1000000,uid='listener',active=true,reads=0,creates=0,updates=0,lost=false,storageFails=false;
const store=new Map(),records=[],handlers=new Map();
globalThis.localStorage={getItem:key=>store.get(key)||null,setItem:(key,value)=>{if(storageFails)throw Error('storage full');store.set(key,value);}};
Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
globalThis.window={addEventListener:(key,handler)=>handlers.set(key,handler),dispatchEvent:()=>{}};
globalThis.document={hidden:false,addEventListener:()=>{}};
const api={auth:{me:async()=>({id:uid})},entities:{ListeningSession:{
 filter:async(query)=>{reads++;return {items:records.filter(row=>row.created_by_id===query.created_by_id&&query.session_key.$in.includes(row.session_key)),has_more:false};},
 create:async row=>{const saved={id:'session-'+(++creates),created_by_id:uid,...row};records.push(saved);if(lost){lost=false;throw Error('lost response');}return {...saved};},
 updateMany:async(query,patch)=>{updates++;const row=records.find(r=>r.id===query.id&&r.created_by_id===query.created_by_id&&r.track_id===query.track_id&&r.session_key===query.session_key);if(!row)return {updated:0};row.listened_seconds=Math.max(row.listened_seconds,patch.$max.listened_seconds);return {updated:1};},
 get:async id=>records.find(r=>r.id===id)
}}};
globalThis.__historyHarness={api,active:who=>active&&who===uid,readPages:async fn=>(await fn({limit:2000})).items};
const originalNow=Date.now;Date.now=()=>clock;
const stubs='const base44=globalThis.__historyHarness.api,deviceAccountActive=globalThis.__historyHarness.active,readAllPages=globalThis.__historyHarness.readPages; const withReadTimeout=p=>p,setTimeout=()=>1,clearTimeout=()=>{};const rememberRecommendationSessions=()=>{},peekRecommendationSessions=()=>[],mergeListeningSessions=(...x)=>x.flat(),clearRecommendationSessions=()=>{};';
const history=await import('data:text/javascript;base64,'+Buffer.from(stubs+source).toString('base64'));
try{
 const track={id:'song',duration_seconds:120};
 history.sampleListening(uid,track,0,true);clock+=6000;history.sampleListening(uid,track,6,true);await history.syncListeningHistory(uid);
 assert.equal(creates,1);assert.equal(records[0].listened_seconds,6);
 for(let i=1;i<=4;i++){clock+=10000;history.sampleListening(uid,track,6+i*10,true);}
 await history.syncListeningHistory(uid);
 assert.equal(creates,1,'one durable session');assert.equal(updates,1,'background sync is batched, not every ten seconds');assert.equal(reads,1,'known session reads are reused');
 const previous=records[0].listened_seconds;clock+=1000;history.sampleListening(uid,track,100,true);clock+=1000;history.sampleListening(uid,track,100,false);await history.syncListeningHistory(uid);assert.equal(records[0].listened_seconds,previous,'seek does not add seconds');
 clock+=60000;const second={id:'second',duration_seconds:120};history.sampleListening(uid,second,0,true);clock+=6000;lost=true;history.sampleListening(uid,second,6,true);await history.syncListeningHistory(uid);assert.equal(creates,2);assert.ok(history.pendingListening(uid).some(r=>r.track_id==='second'));
 clock+=121000;await history.syncListeningHistory(uid);assert.equal(creates,2,'uncertain create reconciles without duplicate');
 // A reload with no active song must recover the active account's own durable queue.
 handlers.get('account:cleared')();
 store.set('public:listening:listener',JSON.stringify([{session_key:'offline-reload',track_id:'third',started_at:new Date().toISOString(),listened_seconds:8,duration_seconds:99}]));
 records.push({id:'other-owner',created_by_id:'different',session_key:'offline-reload',track_id:'third',listened_seconds:900});
 await history.syncListeningHistory(uid);
 assert.equal(records.filter(r=>r.created_by_id===uid&&r.session_key==='offline-reload').length,1);
 assert.equal(records.find(r=>r.id==='other-owner').listened_seconds,900);
 // A backward scrub keeps a single session, and storage failure cannot mark a sample saved.
 clock+=31000;const fourth={id:'fourth',duration_seconds:120};history.sampleListening(uid,fourth,0,true);
 clock+=6000;storageFails=true;history.sampleListening(uid,fourth,6,true);
 assert.equal(history.pendingListening(uid).length,0);
 storageFails=false;history.sampleListening(uid,fourth,6,false);await history.syncListeningHistory(uid);
 assert.equal(records.filter(r=>r.track_id==='fourth').length,1);
 clock+=1000;history.sampleListening(uid,fourth,1,true);
 clock+=6000;history.sampleListening(uid,fourth,7,true);
 clock+=31000;history.sampleListening(uid,fourth,7,false);await history.syncListeningHistory(uid);
 assert.equal(records.filter(r=>r.track_id==='fourth').length,1);
 assert.equal(records.find(r=>r.track_id==='fourth').listened_seconds,12);
 active=false;handlers.get('account:cleared')();const counts=creates+updates;await history.syncListeningHistory('listener');assert.equal(creates+updates,counts,'signed-out account cannot write history');
 console.log('PASS batched personal listening history, cached IDs, monotonic updates, no seek counting, lost responses and account separation');
}finally{Date.now=originalNow;}
