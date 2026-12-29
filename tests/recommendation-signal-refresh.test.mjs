import test from 'node:test';
import assert from 'node:assert/strict';
import {createLikeSignalCache,mergeListeningSessions,rememberRecommendationSessions,peekRecommendationSessions,clearRecommendationSessions,listeningAffinities} from '../src/lib/recommendationSignals.js';
import {buildPersonalMixes} from '../src/lib/personalMixes.js';
test('same-account reads coalesce and latest Like event wins during fetch',async()=>{
 let release,reads=0;
 const cache=createLikeSignalCache(),pending=new Promise(r=>release=r);
 const read=()=>{reads++;return pending;};
 const a=cache.read('a',read),b=cache.read('a',read);
 await Promise.resolve();assert.equal(reads,1);
 cache.patch('a','old',false);cache.patch('a','new',true);
 // The server response was captured before the listener changed their choices.
 release(['old','other','other']);
 assert.deepEqual(await a,['other','new']);assert.deepEqual(await b,['other','new']);
 cache.patch('a','other',false);
 assert.deepEqual(await cache.read('a',read),['new']);assert.equal(reads,1);
});
test('account switch invalidates late response; private tastes never cross owners',async()=>{
 let release;const cache=createLikeSignalCache();
 const old=cache.read('a',()=>new Promise(r=>release=r));
 await Promise.resolve();
 cache.clear();assert.deepEqual(await cache.read('b',async()=>['b-song']),['b-song']);
 cache.patch('a','a-song',true);release(['a-song']);
 await assert.rejects(old,/Account changed/);
 assert.deepEqual(await cache.read('b',async()=>['x']),['b-song']);
});
test('transient read keeps confirmed choices and backs off requests',async()=>{
 let now=0,reads=0;const cache=createLikeSignalCache({ttl:100,retry:20,now:()=>now});
 const good=()=>{reads++;return ['song'];};const bad=()=>{reads++;throw new Error('offline');};
 await cache.read('a',good);now=100;
 assert.deepEqual(await cache.read('a',bad),['song']);assert.equal(reads,2);
 now=110;assert.deepEqual(await cache.read('a',bad),['song']);assert.equal(reads,2);
 now=121;assert.deepEqual(await cache.read('a',()=>['new']),['new']);
});
const day=Date.UTC(2026,11,29)/86400000,date=new Date(day*86400000).toISOString();
const session=(key,id,seconds,duration=100)=>({session_key:key,track_id:id,started_at:date,listened_seconds:seconds,duration_seconds:duration});
test('pending and persisted listen records merge by session, using greatest actual seconds',()=>{
 const a=session('same','song',12),b=session('same','song',87),other=session('other','song',30);
 const joined=mergeListeningSessions([a],[b,other]);assert.equal(joined.length,2);assert.equal(joined.find(r=>r.session_key==='same').listened_seconds,87);
 rememberRecommendationSessions('a',joined);assert.equal(peekRecommendationSessions('a').length,2);assert.deepEqual(peekRecommendationSessions('b'),[]);clearRecommendationSessions();assert.deepEqual(peekRecommendationSessions('a'),[]);
});
const track=(id,artist,genre)=>({id,title:id,artist,genre,is_published:true,audio_url:'synthetic',duration_seconds:100});
test('qualified repeat sessions provide capped positive evidence and skips/likes do not become saves',()=>{
 const catalog=[track('liked','A','Jazz'),track('similar','A','Jazz'),track('repeat','B','Soul'),track('B-new','B','Soul'),track('unrelated','C','Rock'),track('saved','D','Rock'),track('disliked','B','Soul')];
 const rows=Array.from({length:7},(_,i)=>session('r'+i,'repeat',90)).concat(session('short','unrelated',3),session('r0','repeat',20));
 const weights=listeningAffinities(rows,catalog,day);assert.equal(weights.get('repeat'),12);assert.equal(weights.has('unrelated'),false);
 const mixes=buildPersonalMixes(catalog,{uid:'a',favoriteTrackIds:['liked'],sessions:rows,savedIds:new Set(['saved']),dislikedTrackIds:['disliked'],day});
 const fresh=mixes.find(m=>m.id==='fresh').tracks.map(t=>t.id);
 assert.ok(!fresh.includes('liked')&&!fresh.includes('repeat')&&!fresh.includes('disliked')&&!fresh.includes('saved'));
 assert.ok(fresh.indexOf('B-new')<fresh.indexOf('unrelated'));
 assert.deepEqual(mixes.find(m=>m.id==='essentials').tracks.map(t=>t.id),['saved']);
 assert.ok(mixes.find(m=>m.id==='rotation').tracks.some(t=>t.id==='liked'));
});
