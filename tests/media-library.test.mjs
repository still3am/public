import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const clone=x=>structuredClone(x);
const matches=(r,q)=>Object.entries(q||{}).every(([k,v])=>{
 if(k==='$and')return v.every(x=>matches(r,x));if(k==='$or')return v.some(x=>matches(r,x));
 const value=r[k];
 if(Array.isArray(v))return JSON.stringify(value)===JSON.stringify(v);
 if(v&&typeof v==='object'){if('$eq'in v)return JSON.stringify(value)===JSON.stringify(v.$eq);if('$exists'in v)return (value!==undefined)===v.$exists;if('$in'in v)return Array.isArray(value)?value.some(x=>v.$in.includes(x)):v.$in.includes(value);if('$nin'in v)return !v.$nin.includes(value);if('$ne'in v)return value!==v.$ne;if('$gte'in v)return value>=v.$gte;}
 return value===v;
});
let db={},writes=[],user={id:'owner',role:'user',is_blocked:false},deleted=false,failCleanup=false;
const reset=()=>{
 db={Track:[{id:'private',uploader_id:'owner',approval_status:'private',is_published:false,rights_confirmed:true,artist:'Artist',genre:'Pop',cover_art_url:'https://example.test/cover',explicit:false},{id:'public',uploader_id:'owner',approval_status:'approved',is_published:true,rights_confirmed:true,artist:'Artist',genre:'Pop',cover_art_url:'https://example.test/cover',title:'Old',explicit:false},{id:'explicit',uploader_id:'other',approval_status:'approved',is_published:true,explicit:true},{id:'foreign',uploader_id:'other',approval_status:'approved',is_published:true,explicit:false}],
 User:[{id:'owner',is_blocked:false,creator_role:'uploader'},{id:'other',is_blocked:false}],LoungeSession:[{id:'room',host_id:'other',is_active:true},{id:'owned-room',host_id:'owner',is_active:true}],LoungeMember:[{id:'other-room-member',session_id:'room',user_id:'third',status:'pending'}],Notification:[{id:'note',user_id:'owner',actor_id:'other',comment:'Original',read:false}],Playlist:[{id:'other-playlist',creator_id:'other'}],Block:[]};writes=[];deleted=false;failCleanup=false;user={id:'owner',role:'user',is_blocked:false};
 const handlers=new Proxy({},{get:(_,name)=>({
  async get(id){const row=(db[name]||[]).find(r=>r.id===id);if(!row)throw Error('Not found');return clone(row);},
  async filter(q,opts){const rows=clone((db[name]||[]).filter(r=>matches(r,q)));return opts&&typeof opts==='object'?{items:rows,has_more:false}:rows;},
  async list(){return clone(db[name]||[]);},
  async create(data){const row={id:name+'-'+crypto.randomUUID(),...clone(data)};(db[name]??=[]).push(row);writes.push([name,'create']);return clone(row);},
  async update(id,data){const r=(db[name]||[]).find(r=>r.id===id);if(!r)throw Error('Not found');Object.assign(r,clone(data));writes.push([name,'update']);return clone(r);},
  async delete(id){db[name]=(db[name]||[]).filter(r=>r.id!==id);if(name==='User')deleted=true;writes.push([name,'delete']);return {id};},
  async deleteMany(q){if(failCleanup&&name==='LibraryItem')throw Error('Cleanup failed');db[name]=(db[name]||[]).filter(r=>!matches(r,q));},
  async updateMany(q,ops){for(const r of db[name]||[])if(matches(r,q)){
 if(ops.$set)Object.assign(r,clone(ops.$set));
 for(const [key,val]of Object.entries(ops.$addToSet||{})){const add=val&&typeof val==='object'&&'$each'in val?val.$each:[val];r[key]=[...new Set([...(r[key]||[]),...add])];}
 for(const [key,val]of Object.entries(ops.$pull||{})){r[key]=(r[key]||[]).filter(x=>val&&typeof val==='object'&&'$in'in val?!val.$in.includes(x):x!==val);}
}return {};},async count(q){return (db[name]||[]).filter(r=>matches(r,q)).length;}
 })});
 globalThis.__client={auth:{me:async()=>user?clone(user):null},entities:handlers,asServiceRole:{entities:handlers,integrations:{Core:{InvokeLLM:async()=>({allowed:true,reason:''}),CreateFileSignedUrl:async({file_uri})=>({signed_url:"https://signed.example.test/"+file_uri})}}}};
};
const resolveSocialImports=code=>code.replace(/from '(?:\.\.\/){2}shared\/(freeSocialCaption|noteScope)\.js'/g,(_,module)=>'from '+JSON.stringify(new URL('../base44/shared/'+module+'.js',import.meta.url).href));
const load=async path=>{
 let code=resolveSocialImports(fs.readFileSync(new URL('../'+path,import.meta.url),'utf8')).replace(/import\s*\{\s*createClientFromRequest\s*\}\s*from\s*[^;]+;/,"const createClientFromRequest=()=>globalThis.__client;");
 code=code.replace(/import .*retainCatalogFile.*?;/,()=>fs.readFileSync('base44/shared/catalogStorage.ts','utf8'));
 code=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 return (await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
};
const gateway=await load('base44/functions/securityGateway/entry.ts');
const deletion=await load('base44/functions/deleteMyAccount/entry.ts');
const invoke=async(fn,body)=>{const r=await fn(new Request('https://example.test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,data:await r.json()};};
let passed=0;const check=async(name,run)=>{reset();await run();passed++;console.log('PASS '+name);};

const media=await load('base44/functions/mediaLibrary/entry.ts');
const call=(action,id,extra={})=>invoke(media,{action,id,...extra});
const track=(action,...args)=>invoke(gateway,{entity:'Track',action,args});
reset();
db.User[0].creator_role='listener';
db.Artist=[{id:'artist',name:'Canonical',created_by_id:'someone'}];
const core=globalThis.__client.asServiceRole.integrations.Core;
globalThis.__client.integrations={Core:core};
let corrupt=false,copies=0;
core.UploadPrivateFile=async()=>({file_uri:'private/catalog-'+(++copies)});
globalThis.fetch=async url=>new Response(corrupt&&String(url).includes('catalog-')?'bad':'song',{headers:{'content-length':'4','content-type':'audio/mpeg'}});
const input={title:'My track',artist:'Demo',genre:'Pop',audio_file_uri:'private/song.mp3',cover_file_uri:'private/art.jpg',rights_confirmed:true,upload_request_id:'unique',file_size:0};
const created=await track('create',input);
assert.equal(created.status,200,JSON.stringify(created.data));const file=created.data.result;
assert.equal(file.file_size,4);assert.equal(file.is_published,false);
assert.equal((await track('create',input)).data.result.id,file.id);
assert.equal((await track('update',file.id,{is_published:true,approval_status:'approved'})).status,403);
assert.equal((await invoke(gateway,{entity:'Playlist',action:'create',args:[{name:'Shared',track_ids:[file.id]}]})).status,422);
assert.equal((await invoke(gateway,{entity:'Playlist',action:'create',args:[{name:'Mine',is_public:false,track_ids:[file.id]}]})).status,200);
console.log('PASS listener private upload, measured size, retry, publication gate and playlist visibility');
user={id:'other',role:'user'};
assert.equal((await track('read','get',file.id)).status,404);
assert.equal((await call('submit',file.id,{rights_confirmed:true})).status,403);
user.id='owner';
const submit=async()=>{const r=await call('submit',file.id,{artist_id:'artist',rights_confirmed:true});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.submission.id;};
let request=await submit();assert.equal(await submit(),request);
assert.equal((await call('approve',request)).status,403);
assert.equal((await call('withdraw',request)).data.submission.status,'withdrawn');
request=await submit();user.role='admin';
assert.ok((await call('preview',request)).data.track.audio_url);
assert.equal((await call('reject',request,{note:'Fix title'})).data.submission.review_note,'Fix title');
user.role='user';request=await submit();
assert.equal((await track('update',file.id,{title:'Private revision'})).status,200);
user.role='admin';corrupt=true;assert.equal((await call('approve',request)).status,500);corrupt=false;
const approved=await call('approve',request);assert.equal(approved.status,200,JSON.stringify(approved.data));
const catalog=approved.data.submission.catalog_track_id;
const release=db.Track.find(t=>t.id===catalog);assert.equal(release.title,'My track');assert.equal(release.artist,'Canonical');assert.equal(db.Artist[0].created_by_id,'someone');assert.notEqual(release.audio_file_uri,input.audio_file_uri);
assert.equal((await call('approve',request)).data.submission.catalog_track_id,catalog);
user.role='user';request=await submit();user.role='admin';assert.equal((await call('approve',request)).data.submission.catalog_track_id,catalog);assert.equal(release.title,'Private revision');
console.log('PASS account isolation, withdrawal, rejection, snapshot, failed integrity check, retry, association and revision');
user.role='user';assert.equal((await track('delete',file.id)).status,200);
assert.ok(db.Track.some(t=>t.id===catalog));assert.equal((await invoke(deletion,{confirmation:'DELETE'})).status,200);
assert.ok(db.Track.some(t=>t.id===catalog));assert.equal(db.Track.find(t=>t.id==='public').uploader_id,'public-catalog-v1');
console.log('PASS private deletion and account cleanup retain new and legacy approved releases');
