import assert from 'node:assert/strict';
import {createQueueTasteHistory} from '../src/lib/queueTasteHistory.js';
const session=(uid,id,seconds=90)=>({created_by_id:uid,session_key:id,track_id:id,listened_seconds:seconds,started_at:'2026-12-31T00:00:00Z',duration_seconds:100});
let now=0,reads=0,resolve,cache=[],pending=[];
const h=createQueueTasteHistory({peek:()=>cache,pending:()=>pending,fetchRows:()=>{reads++;return new Promise(r=>resolve=r);},now:()=>now,retryMs:100});
const one=h.read('a'),two=h.read('a');await Promise.resolve();assert.equal(reads,1);
pending=[session('a','confirmed',95)];resolve([session('a','confirmed',40),session('b','wrong'),session('a','remote')]);
const result=await one;assert.deepEqual(await two,result);assert.equal(result.find(x=>x.track_id==='confirmed').listened_seconds,95);assert(!result.some(x=>x.track_id==='wrong'));
cache=[];pending=[];assert.equal((await h.read('a')).length,2);assert.equal(reads,1);
now=101;const old=h.read('a');await Promise.resolve();const late=resolve;h.reset();const next=h.read('b');await Promise.resolve();late([session('a','late')]);resolve([session('b','right')]);await assert.rejects(old,/Account changed/);assert.deepEqual((await next).map(x=>x.track_id),['right']);
cache=[session('b','warm')];assert((await h.read('b')).some(x=>x.track_id==='warm'));assert.equal(reads,3);
let count=0;const offline=createQueueTasteHistory({peek:()=>[],pending:()=>[],fetchRows:async()=>{count++;throw Error('offline');},now:()=>now,retryMs:100});
assert.deepEqual(await offline.read('c'),[]);assert.deepEqual(await offline.read('c'),[]);assert.equal(count,1);
console.log('PASS Smart Queue cold native history: bounded retry, coalescing, local progress, owner checks and stale-account rejection');

import fs from 'node:fs';
import {mergeListeningSessions,createLikeSignalCache,peekRecommendationSessions,queueListeningAffinities} from '../src/lib/recommendationSignals.js';
import {serializePreferenceWrite} from '../src/lib/preferenceFeedback.js';
const asFunction=source=>source.replace(/^import[^;]+;\s*$/gm,'').replace(/^export\s+/gm,'');
let identity='a',historyCalls=0;
const listeners=new Map(),windowMock={addEventListener:(event,fn)=>listeners.set(event,fn),dispatchEvent(){}};
const client={auth:{me:async()=>({id:identity})},entities:{
 UserGenre:{filter:async()=>[{genres:['Soul'],favorite_track_ids:['favorite']}]},
 Like:{filter:async()=>[{track_id:'liked'}]},
 ListeningSession:{filter:async(q,options)=>{
  historyCalls++;assert.equal(q.created_by_id,identity);assert.equal(options.limit,120);
  return [session(identity,'repeat-'+identity),session('other','other-song')].map(row=>({...row,started_at:new Date().toISOString()}));
 }}
}};
const dependencies={createQueueTasteHistory,mergeListeningSessions,createLikeSignalCache,peekRecommendationSessions,queueListeningAffinities,serializePreferenceWrite,pendingListening:()=>[],withReadTimeout:p=>p,base44:client,GENRES:['Soul'],window:windowMock};
const userGenres=new Function(...Object.keys(dependencies),asFunction(fs.readFileSync(new URL('../src/lib/userGenres.js',import.meta.url),'utf8'))+'\nreturn {getRecommendationTaste};')(...Object.values(dependencies));
assert.equal((await userGenres.getRecommendationTaste('a')).smart_queue_affinities,undefined);
assert.equal(historyCalls,0);
assert.deepEqual((await userGenres.getRecommendationTaste('a',{includeListening:true})).smart_queue_affinities.map(x=>x[0]),['repeat-a']);
await userGenres.getRecommendationTaste('a',{includeListening:true});assert.equal(historyCalls,1);
listeners.get('account:cleared')();identity='b';
assert.deepEqual((await userGenres.getRecommendationTaste('b',{includeListening:true})).smart_queue_affinities.map(x=>x[0]),['repeat-b']);
assert.equal(historyCalls,2);
let tasteReads=0,recentReads=0;
const buildAutoQueue=new Function('getPublishedTracks','getRecommendationTaste','getRecentPlays','rankSimilar',asFunction(fs.readFileSync(new URL('../src/lib/autoQueue.js',import.meta.url),'utf8'))+'\nreturn buildAutoQueue;')(async()=>[{id:'public',audio_url:'provided'},{id:'protected',_private_audio:true},{id:'missing'}],async(uid,options)=>{tasteReads++;assert.equal(uid,undefined);assert(options.includeListening);return {smart_queue_affinities:[['public',3]]};},()=>{recentReads++;return [{id:'recent'}];},(catalog,seed,options)=>({catalog,options}));
const local=await buildAutoQueue({id:'seed'});assert.equal(local.catalog.length,2);assert.deepEqual(local.options.preferences.smart_queue_affinities,[['public',3]]);
const paired=await buildAutoQueue({id:'seed'},[],15,[],{preferences:{genres:['Rock']}});
assert.equal(tasteReads,1);assert.equal(recentReads,1);assert.equal(paired.options.recent.length,0);assert.deepEqual(paired.options.preferences.genres,['Rock']);
console.log('PASS actual preference/autoQueue source: optional scoped native read only for local DNA and paired taste isolation');
