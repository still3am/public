import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const client={auth:{me:async()=>({id:'viewer',role:'user'})},asServiceRole:{entities:{
 User:{filter:async()=>[{id:'other',display_name:'Listener',avatar_url:''}]},
 Track:{get:async()=>({id:'song',uploader_id:'viewer',title:'Song',audio_url:'https://example.test/song.mp3',is_published:true,approval_status:'approved'})}
}}};
globalThis.__registrationClient=client;
let registered;
globalThis.Deno={serve:handler=>{assert.equal(typeof handler,'function');assert.equal(registered,undefined,'exactly one handler per entry');registered=handler;}};
const handlers={};
for(const name of fs.readdirSync(new URL('../base44/functions/',import.meta.url))){
 const path=new URL('../base44/functions/'+name+'/entry.ts',import.meta.url);
 if(!fs.existsSync(path))continue;
 let source=fs.readFileSync(path,'utf8').replace(/import\s*\{\s*createClientFromRequest\s*\}\s*from\s*[^;]+;/,'const createClientFromRequest=()=>globalThis.__registrationClient;');
 const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 registered=undefined;
 const module=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 assert.equal(registered,module.default,name+' registers its actual exported request handler');
 handlers[name]=registered;
}
const request=body=>new Request('https://example.test',{method:'POST',body:JSON.stringify(body)});
const search=await handlers.searchUsers(request({q:'Listener'}));
assert.equal(search.status,200);assert.equal((await search.json()).results[0].id,'other');
const track=await handlers.securityGateway(request({entity:'Track',action:'read',args:['get','song']}));
assert.equal(track.status,200);assert.equal((await track.json()).result.id,'song');
console.log('PASS '+Object.keys(handlers).length+' HTTP entry registrations; registered people-search and track-read handlers accept requests');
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
const results=await Promise.all([handlers.recapReady(request({user_id:"other",year:2099})),handlers.recapReady(request({}))]);
const first=await results[0].json();
assert.equal(first.ready,true);
assert.equal(results[1].status,200);
assert.equal(notices.length,1);
assert.equal(notices[0].user_id,"viewer");
assert.equal(notices[0].target_path,"/recap/year/"+first.year);
assert.equal((await handlers.recapReady(request({}))).status,200);
assert.equal(notices.length,1);
recapClient.auth.me=async()=>({id:"blocked",is_blocked:true});
assert.equal((await handlers.recapReady(request({}))).status,403);
console.log("PASS recap notifications are account scoped and repeat calls reuse the yearly notification");
delete globalThis.Deno;
