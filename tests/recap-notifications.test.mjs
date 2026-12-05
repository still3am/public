import {releasedRecapYear, recapNoticeFilter} from '../src/lib/recapRelease.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const notices=[];
const recapClient={
 auth:{me:async()=>({id:"viewer"})},
 asServiceRole:{entities:{
  Notification:{filter:async filter=>notices.filter(row=>row.user_id===filter.user_id&&row.source_key===filter.source_key),create:async row=>{notices.push(row);return {id:"notice"};}},
  ListeningSession:{filter:async filter=>{assert.equal(filter.created_by_id,"viewer");return [{id:"session"}];}},
  PlayEvent:{filter:async()=>[]},
 }},
};
globalThis.__registrationClient=recapClient;
const source=fs.readFileSync(new URL('../base44/functions/recapReady/entry.ts',import.meta.url),'utf8')
 .replace(/import\s*\{createClientFromRequest\}\s*from\s*[^;]+;/,'const createClientFromRequest=()=>globalThis.__registrationClient;');
const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {default:handler,releasedYear}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const before=new Date('2027-12-01T04:59:59Z');
const opening=new Date('2027-12-01T05:00:00Z');
assert.equal(releasedYear(before),null);
assert.equal(releasedYear(opening),2027);
assert.equal(releasedRecapYear(before),releasedYear(before));
assert.equal(releasedRecapYear(opening),releasedYear(opening));
assert.deepEqual(recapNoticeFilter(before),{type:{$ne:'recap_ready'}});
const request=body=>new Request('https://example.test',{method:'POST',body:JSON.stringify(body)});
const RealDate=globalThis.Date;
let now=before.getTime();
globalThis.Date=class extends RealDate {
 constructor(...args){super(...(args.length ? args : [now]));}
};
assert.deepEqual(await (await handler(request({}))).json(),{ready:false,year:null});
assert.equal(notices.length,0);
now=opening.getTime();
const results=await Promise.all([handler(request({user_id:"other",year:2099})),handler(request({}))]);
const first=await results[0].json();
assert.equal(first.ready,true);
assert.equal(results[1].status,200);
assert.equal(notices.length,1);
assert.equal(notices[0].user_id,"viewer");
assert.equal(notices[0].target_path,"/recap/"+first.year);
assert.equal((await handler(request({}))).status,200);
assert.equal(notices.length,1);
recapClient.auth.me=async()=>({id:"new-listener"});
recapClient.asServiceRole.entities.ListeningSession.filter=async()=>[];
assert.equal((await (await handler(request({}))).json()).ready,false);
assert.equal(notices.length,1);
recapClient.auth.me=async()=>({id:"blocked",is_blocked:true});
assert.equal((await handler(request({}))).status,403);
console.log("PASS recap notifications are account scoped and repeat calls reuse the yearly notification");

globalThis.Date=RealDate;
