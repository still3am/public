import assert from 'node:assert/strict';
import fs from 'node:fs';
const socialImports='import {readNoteScope} from '+JSON.stringify(new URL('../base44/shared/noteScope.js',import.meta.url).href)+'; import {isFreeSocialCaption} from '+JSON.stringify(new URL('../base44/shared/freeSocialCaption.js',import.meta.url).href)+';\n';
const code=socialImports+fs.readFileSync('base44/functions/moments/entry.ts','utf8').replace(/^import[^;]+;/gm,'');
const {momentsAction}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
let store,seq,allowed=true;
const clone=x=>structuredClone(x);
function matches(row,q){return Object.entries(q).every(([k,v])=>{if(k==='$or')return v.some(x=>matches(row,x));if(k==='$and')return v.every(x=>matches(row,x));const actual=row[k];if(v&&typeof v==='object'&&!Array.isArray(v))return Object.entries(v).every(([op,w])=>op==='$in'?(Array.isArray(actual)?actual.some(x=>w.includes(x)):w.includes(actual)):op==='$nin'?!w.includes(actual):op==='$gte'?actual>=w:op==='$gt'?actual>w:op==='$lte'?actual<=w:op==='$ne'?actual!==w:false);return actual===v;});}
function entity(name){return {get:async id=>{const r=store[name].find(r=>r.id===id);if(!r)throw Object.assign(Error('Not found'),{status:404});return clone(r);},filter:async(q={},sort='-created_date',limit=500,skip=0)=>{assert.notEqual(name,'User','Base44 does not support bulk User queries');if(typeof sort==='object'){limit=sort.limit||500;skip=0;}return clone(store[name].filter(r=>matches(r,q)).sort((a,b)=>String(b.created_date).localeCompare(String(a.created_date))).slice(skip,skip+limit));},create:async data=>{const r={...clone(data),id:name+'-'+(++seq),created_date:new Date().toISOString()};store[name].push(r);return clone(r);},update:async(id,data)=>{const r=store[name].find(r=>r.id===id);if(!r)throw Error('missing');Object.assign(r,clone(data));return clone(r);},updateMany:async(q,patch)=>{for(const r of store[name].filter(r=>matches(r,q)))for(const [op,values]of Object.entries(patch))for(const [key,value]of Object.entries(values)){if(op==='$addToSet')r[key]=[...new Set([...(r[key]||[]),value])];if(op==='$pull')r[key]=(r[key]||[]).filter(x=>x!==value);if(op==='$set')r[key]=value;}return {success:true};},deleteMany:async q=>{store[name]=store[name].filter(r=>!matches(r,q));return {success:true};}};}
function reset(){seq=0;allowed=true;store={User:[{id:'me'},{id:'artist'},{id:'other'},{id:'third'}],PublicProfile:['me','artist','other','third'].map(user_id=>({id:'p-'+user_id,user_id,visible:true,display_name:user_id})),Track:[{id:'song',uploader_id:'artist',is_published:true,approval_status:'approved',title:'Song',artist:'Artist',duration_seconds:120,audio_url:'PRIVATE_AUDIO',audio_file_uri:'SECRET'}],Block:[],Follow:[],Moment:[],MomentComment:[],MomentView:[]};}
const s={entities:new Proxy({},{get:(_,n)=>entity(n)}),integrations:{Core:{InvokeLLM:async()=>({allowed,reason:'Rejected text'})}}};const b={asServiceRole:s};const me={id:'me',role:'admin'},other={id:'other',role:'admin'};
const input=()=>({action:'publish',request_id:'request-'+(++seq),rights_confirmed:true,caption:'A good day',media:[{url:'https://media.base44.com/photo.jpg',type:'image',size:1000}],track_id:'song',clip_start:12,clip_duration:15,music_volume:.8,original_volume:0,user_id:'forged'});
const call=(u,d)=>momentsAction(b,u,d);const rejects=(u,d,status)=>assert.rejects(call(u,d),e=>e.status===status);

reset();me.role='user';other.role='user';let signs=[];
s.integrations.Core.CreateFileSignedUrl=async({file_uri,expires_in})=>{signs.push({file_uri,expires_in});return {signed_url:'https://signed.example.test/'+file_uri};};
b.integrations={Core:{CreateFileSignedUrl:async({file_uri})=>{if(file_uri==='private/foreign')throw Object.assign(Error('Forbidden'),{status:403});return {signed_url:'https://owner.example.test/file'};}}};
const temporary=()=>({...input(),lifetime:'24h',media:[{type:'image',file_uri:'private/own-photo.jpg',size:1000}]});
await rejects(me,{...temporary(),lifetime:'week'},400);
await rejects(me,{...input(),lifetime:'24h'},400);
await rejects(me,{...temporary(),media:[{type:'image',file_uri:'private/foreign',size:1000}]},403);
const before=Date.now(),created=(await call(me,temporary())).post;
assert.equal(created.lifetime,'24h');assert.ok(Date.parse(created.expires_at)>=before+86400000);assert.ok(Date.parse(created.expires_at)<=Date.now()+86400000);
assert.ok(created.media[0].url.startsWith('https://signed.'));assert.equal(created.media[0].file_uri,undefined);assert.ok(signs.every(x=>x.expires_in<=3600));
await call(other,{action:'seen',id:created.id});await call(other,{action:'seen',id:created.id});assert.equal(store.MomentView.length,1);
let bubbles=(await call(other,{action:'bubbles'})).items;assert.equal(bubbles[0].user_id,'me');assert.equal(bubbles[0].posts[0].seen,true);assert.equal(bubbles[0].posts[0].media,undefined);
assert.equal((await call(null,{action:'bubbles'})).items[0].posts[0].seen,false,'guest cannot see account history');
const normal=(await call(other,input())).post;
store.Follow.push({follower_id:'third',following_id:'me'});
bubbles=(await call({id:'third'},{action:'bubbles'})).items;assert.equal(bubbles[0].user_id,'me','following comes first');
store.Block=[{user_id:'third',blocked_user_id:'me'}];assert.ok((await call({id:'third'},{action:'bubbles'})).items.every(x=>x.user_id!=='me'));await rejects({id:'third'},{action:'feed',scope:'author',user_id:'me',recent:true},404);store.Block=[];
store.User.find(x=>x.id==='me').disabled=true;assert.ok((await call(other,{action:'bubbles'})).items.every(x=>x.user_id!=='me'));store.User.find(x=>x.id==='me').disabled=false;
const row=store.Moment.find(x=>x.id===created.id);row.expires_at=new Date(Date.now()+1200).toISOString();signs=[];await call(me,{action:'get',id:created.id});assert.equal(signs.at(-1).expires_in,1,'signed media does not outlast the post');
row.expires_at=new Date(Date.now()-1).toISOString();
for(const action of ['get','like','comments','replies','comment','share','seen'])await rejects(me,{action,id:created.id,body:'late',liked:true,request_id:'late-comment'},404);
assert.ok((await call(me,{action:'feed'})).items.every(x=>x.id!==created.id));assert.ok((await call(me,{action:'bubbles'})).items.every(x=>x.user_id!=='me'));
assert.ok((await call(other,{action:'get',id:normal.id})).post.id);
console.log('PASS protected temporary uploads, server expiry, private view history, grouping, following, blocks, suspension and expired read/action denial');
const expiryCode=fs.readFileSync('base44/functions/expireMoment/entry.ts','utf8').replace(/^import[^;]+;/gm,'');
const {expireMoment}=await import('data:text/javascript;base64,'+Buffer.from(expiryCode).toString('base64'));
store.MomentComment.push({id:'comment',moment_id:row.id,status:'published'});
assert.equal((await expireMoment(b,normal.id)).expired,false,'permanent Moments are preserved');
assert.equal((await expireMoment(b,row.id)).expired,true);assert.equal(row.status,'expired');assert.deepEqual(row.media,[]);assert.equal(row.caption,'');assert.equal(store.MomentComment.length,0);assert.equal(store.MomentView.length,0);
assert.equal((await expireMoment(b,row.id)).expired,true,'cleanup can retry safely');
console.log('PASS exact-scope workflow cleanup, normal-post preservation, reference removal and retry');
