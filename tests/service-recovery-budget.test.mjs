import assert from 'node:assert/strict';
import fs from 'node:fs';
const client=fs.readFileSync('src/api/base44Client.js','utf8');
const create=client.slice(client.indexOf('export function createServiceAwareInvoke'),client.indexOf('const serviceInvoke='));
const {createServiceAwareInvoke}=await import('data:text/javascript;base64,'+Buffer.from(create).toString('base64'));
let time=1000,attempts=0,mode='credit',resolve;
const run=createServiceAwareInvoke(async(name)=>{
 attempts++;
 if(mode==='credit')throw {response:{status:402,data:{error:'integration_credits_limit_reached'}}};
 if(mode==='denied')throw {response:{status:403,data:{error:'Access denied'}}};
 if(mode==='probe')return new Promise(r=>{resolve=r;});
 return {data:{result:name}};
},{now:()=>time,cooldownMs:120000});
await assert.rejects(run('moments'),e=>(e.response?.status??e.status)===402);
for(const name of ['securityGateway','musicRequests','support','melody'])await assert.rejects(run(name),e=>e.status===402);
assert.equal(attempts,1,'one quota failure stops other backend functions from repeating the billable request');
time+=120000;mode='probe';const first=run('moments');await assert.rejects(run('securityGateway'),e=>e.status===402);
assert.equal(attempts,2,'only one service probe may run after a cooldown');
resolve({data:{result:'ok'}});await first;
mode='ok';assert.equal((await run('securityGateway')).data.result,'securityGateway');
mode='denied';await assert.rejects(run('private'),e=>e.response.status===403);mode='ok';
assert.equal((await run('public')).data.result,'public','an access denial is never converted into a quota-wide outage');
const auto=fs.readFileSync('src/components/AutoRecover.jsx','utf8');
const source=auto.slice(auto.indexOf('const QUIET='),auto.indexOf('if(typeof window'));
const {recoveryDelay}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
assert.equal(recoveryDelay(null,0),2000);
assert.equal(recoveryDelay({at:0,count:1},0),5000);
assert.equal(recoveryDelay({at:0,count:2},0),15000);
assert.equal(recoveryDelay({at:0,count:3},10000),290000);
assert.match(auto,/account:cleared/);
assert.match(client,/if\(name==='functions'\)return \{\.\.\.target\.functions,invoke:serviceInvoke\}/);
console.log('PASS cross-page quota circuit, one probe, authorization isolation, and bounded recovery backoff');

// A reload or second tab should respect an already-confirmed service outage.
const values=new Map(),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
let clock=20000,sent=0,exhausted=true;
const invoke=async()=>{sent++;if(exhausted)throw Object.assign(Error('integration credits limit'),{status:402});return {data:{result:true}};};
let tabA=createServiceAwareInvoke(invoke,{now:()=>clock,storage,storageKey:'app'});
await assert.rejects(tabA('moments'),e=>e.status===402);
let tabB=createServiceAwareInvoke(invoke,{now:()=>clock,storage,storageKey:'app'});
await assert.rejects(tabB('securityGateway'),e=>e.status===402);
assert.equal(sent,1,'persisted cooldown prevents a new tab or reload from repeating the outage');
clock+=120001;exhausted=false;assert.equal((await tabB('securityGateway')).data.result,true);assert.equal(sent,2);
assert.equal(values.has('app'),false,'successful probe clears an expired marker');
console.log('PASS service cooldown survives tab reload without suppressing restored service');

// A prolonged confirmed quota outage backs off without sending new calls every
// two minutes; only one tab can perform the next recovery probe.
clock=500000;sent=0;exhausted=true;values.clear();
tabA=createServiceAwareInvoke(invoke,{now:()=>clock,storage,storageKey:'extended'});
tabB=createServiceAwareInvoke(invoke,{now:()=>clock,storage,storageKey:'extended'});
await assert.rejects(tabA('first'),e=>e.status===402);clock+=120001;
await assert.rejects(tabA('second'),e=>e.status===402);clock+=120001;
await assert.rejects(tabB('too soon'),e=>e.status===402);assert.equal(sent,2);
clock+=120001;let renew;
const probeA=createServiceAwareInvoke(async()=>{sent++;return new Promise(resolve=>{renew=resolve});},{now:()=>clock,storage,storageKey:'extended'});
const p=probeA('probe');await Promise.resolve();await assert.rejects(tabB('parallel probe'),e=>e.status===402);assert.equal(sent,3);
renew({data:{result:true}});await p;
assert.equal(values.has('extended'),false);assert.equal(values.has('extended:streak'),false);
assert.match(client,/export async function readTrackMetadata[\s\S]*?trackAudience\.read\(\)[\s\S]*?nativeEntities\.Track\.filter[\s\S]*?assertCurrent\(\)/,'metadata reads remain account-scoped and native');
console.log('PASS exponential credit cooldown and shared recovery probe lease');
