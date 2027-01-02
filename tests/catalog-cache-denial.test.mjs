import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readAllPages} from '../src/lib/readPages.js';
const raw=fs.readFileSync(new URL('../src/lib/catalogCache.js',import.meta.url),'utf8').replace(/^import[^;]+;/gm,'');
let id=0;
async function setup({user={id:'member'},trackFilter,blockFilter=async()=>[],artistFilter=async()=>[],count=async()=>0}={}){
 const window=new EventTarget(),state={user,trackFilter,blockFilter,artistFilter,count},events=[];
 globalThis.__catalogQa={window,base44:{auth:{me:async()=>{if(state.user instanceof Error)throw state.user;return state.user;}},entities:{Block:{filter:(...a)=>state.blockFilter(...a)},Artist:{filter:(...a)=>state.artistFilter(...a)}}},playlistDatabase:{entities:{Track:{filter:(...a)=>state.trackFilter(...a),count:(...a)=>state.count(...a)}}},readAllPages};
 const prefix='const {window,base44,playlistDatabase,readAllPages}=globalThis.__catalogQa;const recovered={};const withRecoveredAlbumMetadata=t=>t;\n';
 const mod=await import('data:text/javascript;base64,'+Buffer.from(prefix+raw+'\n// case '+(++id)).toString('base64'));
 mod.subscribePublishedTracks(rows=>events.push(rows.map(x=>x.id)));
 return {mod,state,window,events};
}
const track=id=>({id,is_published:true,approval_status:'approved',audio_url:'fixture'});
const deny=status=>Object.assign(Error('denied'),{response:{status}});
test('denied refresh clears cache, subscriber snapshot and does not retry within cooldown',async()=>{
 let calls=0;const {mod,state,events}=await setup({trackFilter:async()=>{calls++;return [track('prior')];}});await mod.getPublishedTracks();assert.deepEqual(mod.peekPublishedTracks().map(t=>t.id),['prior']);
 state.trackFilter=async()=>{calls++;throw deny(403);};
 await assert.rejects(mod.getPublishedTracks(true),{status:403});assert.deepEqual(mod.peekPublishedTracks(),[]);assert.deepEqual(events.at(-1),[]);
 await assert.rejects(mod.getPublishedTracks(),{status:403});assert.equal(calls,2);
});
test('401 later page clears partial and older complete snapshot',async()=>{
 const {mod,state,events}=await setup({trackFilter:async()=>[track('old')]});await mod.getPublishedTracks();
 state.trackFilter=async(_q,o)=>o.cursor?Promise.reject(deny(401)):{items:[track('partial')],has_more:true,next_cursor:'next'};
 await assert.rejects(mod.getPublishedTracks(true),{status:401});assert.deepEqual(events.slice(-2),[['partial'],[]]);assert.deepEqual(mod.peekPublishedTracks(),[]);
});
test('disabled account and denied block lookup fail closed, do not fetch catalog again',async()=>{
 for(const condition of ['disabled','block']){let calls=0;const {mod,state}=await setup({trackFilter:async()=>{calls++;return [track('old')];}});await mod.getPublishedTracks();
 if(condition==='disabled')state.user={id:'member',disabled:true};else state.blockFilter=async()=>{throw deny(403);};
 await assert.rejects(mod.getPublishedTracks(true),{status:403});assert.equal(calls,1);assert.deepEqual(mod.peekPublishedTracks(),[]);}
});
test('transient partial failure restores known complete view, not incomplete catalogue',async()=>{
 const {mod,state}=await setup({trackFilter:async()=>[track('a'),track('b')]});await mod.getPublishedTracks();
 state.trackFilter=async(_q,o)=>o.cursor?Promise.reject(deny(503)):{items:[track('new-partial')],has_more:true,next_cursor:'next'};
 assert.deepEqual((await mod.getPublishedTracks(true)).map(t=>t.id),['a','b']);assert.deepEqual(mod.peekPublishedTracks().map(t=>t.id),['a','b']);
});
test('first transient page failure preserves legitimately obtained partial snapshot for picker but rejects complete read',async()=>{
 const {mod}=await setup({trackFilter:async(_q,o)=>o.cursor?Promise.reject(deny(503)):{items:[track('partial')],has_more:true,next_cursor:'next'}});
 await assert.rejects(mod.getPublishedTracks(),{status:503});assert.deepEqual(mod.peekPublishedTracks().map(t=>t.id),['partial']);
});
test('account invalidation stops obsolete pagination, shares new generation without publishing old rows',async()=>{
 let release;const first=new Promise(r=>release=r);let calls=0;const {mod,state,window,events}=await setup({trackFilter:async()=>{calls++;return first;}});
 const old=mod.getPublishedTracks();await new Promise(r=>setImmediate(r));assert.equal(calls,1);window.dispatchEvent(new Event('account:cleared'));
 state.trackFilter=async()=>{calls++;return [track('current')];};const now=mod.getPublishedTracks();await now;release({items:[track('obsolete')],has_more:true,next_cursor:'next'});await old;
 assert.equal(calls,2);assert.equal(events.flat().includes('obsolete'),false);assert.deepEqual(mod.peekPublishedTracks().map(t=>t.id),['current']);
});
test('signed-out 401 retains intended public guest path and approved predicate',async()=>{
 let query;const {mod}=await setup({user:Object.assign(Error('guest'),{status:401}),trackFilter:async(q)=>{query=q;return [track('public')];}});
 await mod.getPublishedTracks();assert.deepEqual(query.$and[0],{is_published:true,approval_status:'approved'});assert.equal(mod.peekPublishedTracks()[0].id,'public');
});
