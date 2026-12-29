import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync('src/lib/listeningHistory.js','utf8').replace(/^import[^;]+;\n/gm,'');
let clock=1000000,uid='listener',active=true,reads=0,creates=0,updates=0,lost=false;
const store=new Map(),records=[],handlers=new Map();
globalThis.localStorage={getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value)};
Object.defineProperty(globalThis,'navigator',{value:{onLine:true},configurable:true});
globalThis.window={addEventListener:(key,handler)=>handlers.set(key,handler),dispatchEvent:()=>{}};
globalThis.document={hidden:false,addEventListener:()=>{}};
const api={auth:{me:async()=>({id:uid})},entities:{ListeningSession:{
 filter:async(query)=>{reads++;return {items:records.filter(row=>query.session_key.$in.includes(row.session_key)),has_more:false};},
 create:async row=>{const saved={id:'session-'+(++creates),...row};records.push(saved);if(lost){lost=false;throw Error('lost response');}return {...saved};},
 updateMany:async(query,patch)=>{updates++;const row=records.find(r=>r.id===query.id&&r.session_key===query.session_key);if(!row)return {updated:0};row.listened_seconds=Math.max(row.listened_seconds,patch.$max.listened_seconds);return {updated:1};},
 get:async id=>records.find(r=>r.id===id)
}}};
globalThis.__historyHarness={api,active:who=>active&&who===uid,readPages:async fn=>(await fn({limit:2000})).items};
const originalNow=Date.now;Date.now=()=>clock;
const stubs='const base44=globalThis.__historyHarness.api,deviceAccountActive=globalThis.__historyHarness.active,readAllPages=globalThis.__historyHarness.readPages; const setTimeout=()=>1,clearTimeout=()=>{};';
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
 active=false;handlers.get('account:cleared')();const counts=creates+updates;await history.syncListeningHistory('listener');assert.equal(creates+updates,counts,'signed-out account cannot write history');
 console.log('PASS batched personal listening history, cached IDs, monotonic updates, no seek counting, lost responses and account separation');
}finally{Date.now=originalNow;}
