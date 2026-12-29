import assert from 'node:assert/strict';
import {createNativeReadGuard} from '../src/lib/nativeReadGuard.js';
const jobs=[],calls=[],native={Track:{filter(...args){calls.push(args);return new Promise((resolve,reject)=>jobs.push({resolve,reject}));},create(value){calls.push(['write',value]);return Promise.resolve(value);},get:async id=>({id})}};
const next=()=>new Promise(r=>setTimeout(r,0));
const guard=createNativeReadGuard(native,{concurrency:2,softLimit:3,hardLimit:4,windowMs:100,maxWaitMs:25});
const {Track}=guard.entities;
const large={limit:50};
const A=Track.filter({a:1},large),same=Track.filter({a:1},large),B=Track.filter({a:2},large),C=Track.filter({a:3},large);
assert.equal(A,same);await next();assert.equal(calls.length,2);assert.equal(guard.snapshot().queued,1);
await Track.create({id:'new'});assert.deepEqual(calls.at(-1),['write',{id:'new'}],'writes do not wait');
jobs[0].resolve(['a']);assert.deepEqual(await A,['a']);await next();assert.equal(calls.length,4);
jobs[1].resolve(['b']);await B;
jobs[2].resolve(['c']);await C;
const denied=Track.filter({a:4},large);
const confirmation=Track.filter({id:'new'},'-created_date',1);
const reject=assert.rejects(denied,e=>e.status===429);
await next();assert.equal(calls.at(-1)[0].id,'new','reserved slot enables verification');
jobs[3].resolve([{id:'new'}]);await confirmation;await reject;
assert.equal(await Track.get('x').then(x=>x.id),'x');
const guard2=createNativeReadGuard(native,{concurrency:1,maxWaitMs:100});
const x=guard2.entities.Track.filter({a:5},large),y=guard2.entities.Track.filter({a:6},large);
const xReject=assert.rejects(x,e=>e.code==='PUBLIC_ACCOUNT_CHANGED'),yReject=assert.rejects(y,e=>e.code==='PUBLIC_ACCOUNT_CHANGED');
await next();guard2.reset();jobs.at(-1).resolve(['old']);await Promise.all([xReject,yReject]);
const z=guard2.entities.Track.filter({a:7},large);await next();jobs.at(-1).reject({response:{status:429,headers:{'retry-after':'2'}}});await assert.rejects(z);await assert.rejects(guard2.entities.Track.filter({a:8},large),e=>e.status===429);
console.log('PASS native read coalescing, bounded concurrency, verification reserve, write independence, account reset and provider cooldown');

// Record reads have their own provider budget, dedupe identical in-flight gets,
// and never retain a completed result or block small-list confirmation.
const getJobs=[],getCalls=[],getNative={Track:{get(id){getCalls.push(id);return new Promise((resolve,reject)=>getJobs.push({resolve,reject}));},filter:async()=>['list'],update:async(id,patch)=>({id,...patch})}};
const guard3=createNativeReadGuard(getNative,{getLimit:2,maxWaitMs:35,windowMs:100,concurrency:2});
const G=guard3.entities.Track;
const g1=G.get('x'),g2=G.get('x');assert.equal(g1,g2);await next();assert.deepEqual(getCalls,['x']);
await G.update('x',{title:'changed'});const g3=G.get('x');assert.notEqual(g1,g3,'write invalidates in-flight get');await next();assert.deepEqual(getCalls,['x','x']);
getJobs[0].resolve({id:'x',title:'old'});getJobs[1].resolve({id:'x',title:'changed'});await Promise.all([g1,g3]);
const blockedGet=G.get('y');const rejectGet=assert.rejects(blockedGet,e=>e.status===429);assert.deepEqual(await G.filter({}, {limit:1}),['list'],'record budget does not stop list confirmations');await rejectGet;
await new Promise(r=>setTimeout(r,110));const g4=G.get('y');await next();getJobs.at(-1).reject({status:429});await assert.rejects(g4);await assert.rejects(G.get('z'),e=>e.status===429);assert.deepEqual(await G.filter({}, {limit:1}),['list'],'get cooldown does not block list reads');
console.log('PASS independent get budget, in-flight ID coalescing and mutation isolation');
