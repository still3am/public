import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersonalMixSession} from '../src/lib/personalMixSession.js';
const defer=()=>{let resolve,reject;return {promise:new Promise((r,j)=>{resolve=r;reject=j}),resolve,reject};};
const tick=()=>new Promise(r=>setImmediate(r));
const result=(ids,warning=false)=>{const catalog=ids.map(id=>({id}));return {source:{catalog,library:{value:[]}},mix:{id:'fresh',tracks:catalog},warning};};
test('catalog invalidation hides prior mix immediately; stale responses cannot restore it',async()=>{
 const old=defer(),next=defer();let count=0,view;const s=createPersonalMixSession({read:()=>++count===1?result(['first']):count===2?old.promise:next.promise,notify:v=>view=v});
 await s.load();assert.equal(view.mix.tracks[0].id,'first');const request=s.load(true);await tick();const replacement=s.invalidate();assert.equal(view.mix,null);assert.equal(view.loading,true);
 await tick();old.resolve(result(['stale']));assert.equal(await request,false);assert.equal(view.mix,null);
 next.resolve(result(['fresh']));assert.equal(await replacement,true);assert.equal(view.mix.tracks[0].id,'fresh');
});
test('takedown before response stays removed and is excluded from cached taste source',async()=>{
 const first=defer();let seen,view,count=0;const s=createPersonalMixSession({read:({source,filter})=>{if(++count===1)return first.promise;seen=filter(source.catalog);return result(seen.map(t=>t.id));},notify:v=>view=v});
 const p=s.load();await tick();s.remove('withdrawn');first.resolve(result(['withdrawn','safe']));await p;
 assert.deepEqual(view.mix.tracks,[{id:'safe'}]);await s.load(false,true);assert.deepEqual(seen,[{id:'safe'}]);
 s.remove('safe');assert.deepEqual(view.mix.tracks,[]);
});
test('only current route and account publish; account clear blocks in-flight reads',async()=>{
 let current=true,view;const p=defer();const s=createPersonalMixSession({read:()=>p.promise,isCurrent:()=>current,notify:v=>view=v});
 const request=s.load();await tick();const before=view;current=false;p.resolve(result(['wrong']));assert.equal(await request,false);assert.equal(view,before);
 assert.equal(await s.load(),false);let v;const n=createPersonalMixSession({read:()=>result(['one']),notify:x=>v=x});await n.load();n.clear();assert.equal(v.mix,null);assert.equal(await n.load(),false);
});
test('transient failure keeps a valid current mix and reconnect is coalesced',async()=>{
 let count=0,available=false,view;const s=createPersonalMixSession({read:()=>{if(++count===2)throw Error('network');return result([String(count)]);},isAvailable:()=>available,notify:v=>view=v});
 await s.load();await s.load(true);assert.equal(view.mix.tracks[0].id,'1');assert.equal(view.recoverable,true);assert.equal(await s.reconnect(),false);
 available=true;const p=s.reconnect();assert.equal(await s.reconnect(),false);assert.equal(await p,true);assert.equal(count,3);assert.equal(view.mix.tracks[0].id,'3');
});
test('permission denial clears previous mix; quota failure is not retried automatically',async()=>{
 for(const code of [403,402]){let count=0,view;const s=createPersonalMixSession({read:()=>{if(++count===2)throw Object.assign(Error('blocked'),{status:code});return result(['safe']);},notify:v=>view=v});await s.load();await s.load(true);
 if(code===403)assert.equal(view.mix,null);else assert.equal(view.mix.tracks[0].id,'safe');
 assert.equal(view.recoverable,false);assert.equal(await s.reconnect(),false);assert.equal(count,2);}
});
test('taste refresh failure preserves last mix, and newer taste read defeats old one',async()=>{
 let count=0,view;const old=defer();const s=createPersonalMixSession({read:()=>{++count;return count===1?result(['one']):count===2?{keep:true}:count===3?old.promise:result(['four']);},notify:v=>view=v});
 await s.load();await s.load(false,true);assert.equal(view.mix.tracks[0].id,'one');assert.equal(view.warning,true);
 const prior=s.load(false,true);await tick();await s.load(false,true);old.resolve(result(['old']));assert.equal(await prior,false);assert.equal(view.mix.tracks[0].id,'four');
});
test('initial unavailable state is not an empty mix; disposal kills queued reads',async()=>{
 let called=0,view;const s=createPersonalMixSession({read:()=>{called++;throw Error('offline');},notify:v=>view=v});
 await s.load();assert.equal(view.mix,null);assert.equal(view.error,true);assert.equal(view.loading,false);assert.equal(view.recoverable,true);
 const next=s.load();s.dispose();assert.equal(await next,false);assert.equal(called,1);
});
