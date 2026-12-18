import assert from 'node:assert/strict';
import fs from 'node:fs';
const socialImports='import {readNoteScope} from '+JSON.stringify(new URL('../base44/shared/noteScope.js',import.meta.url).href)+'; import {isFreeSocialCaption} from '+JSON.stringify(new URL('../base44/shared/freeSocialCaption.js',import.meta.url).href)+';\n';
const code=socialImports+fs.readFileSync('base44/functions/moments/entry.ts','utf8').replace(/^import[^;]+;/gm,'');
const {momentsAction}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
let store,seq,allowed=true;
const clone=x=>structuredClone(x);
function matches(row,q){return Object.entries(q).every(([k,v])=>{if(k==='$or')return v.some(x=>matches(row,x));if(k==='$and')return v.every(x=>matches(row,x));const actual=row[k];if(v&&typeof v==='object'&&!Array.isArray(v))return Object.entries(v).every(([op,w])=>op==='$exists'?(actual!==undefined)===w:op==='$in'?(Array.isArray(actual)?actual.some(x=>w.includes(x)):w.includes(actual)):op==='$nin'?!w.includes(actual):op==='$gte'?actual>=w:op==='$gt'?actual>w:op==='$lte'?actual<=w:op==='$ne'?actual!==w:false);return actual===v;});}
function entity(name){return {get:async id=>{const r=store[name].find(r=>r.id===id);if(!r)throw Object.assign(Error('Not found'),{status:404});return clone(r);},filter:async(q={},sort='-created_date',limit=500,skip=0)=>{assert.notEqual(name,'User','Base44 does not support bulk User queries');if(typeof sort==='object'){limit=sort.limit||500;skip=0;}return clone(store[name].filter(r=>matches(r,q)).sort((a,b)=>String(b.created_date).localeCompare(String(a.created_date))).slice(skip,skip+limit));},create:async data=>{const r={...clone(data),id:name+'-'+(++seq),created_date:new Date().toISOString()};store[name].push(r);return clone(r);},update:async(id,data)=>{const r=store[name].find(r=>r.id===id);if(!r)throw Error('missing');Object.assign(r,clone(data));return clone(r);},updateMany:async(q,patch)=>{for(const r of store[name].filter(r=>matches(r,q)))for(const [op,values]of Object.entries(patch))for(const [key,value]of Object.entries(values)){if(op==='$addToSet')r[key]=[...new Set([...(r[key]||[]),value])];if(op==='$pull')r[key]=(r[key]||[]).filter(x=>x!==value);if(op==='$set')r[key]=value;}return {success:true};},deleteMany:async q=>{store[name]=store[name].filter(r=>!matches(r,q));return {success:true};}};}
function reset(){seq=0;allowed=true;store={User:[{id:'me'},{id:'artist'},{id:'other'},{id:'third'}],PublicProfile:['me','artist','other','third'].map(user_id=>({id:'p-'+user_id,user_id,visible:true,display_name:user_id})),Track:[{id:'song',uploader_id:'artist',is_published:true,approval_status:'approved',title:'Song',artist:'Artist',duration_seconds:120,audio_url:'PRIVATE_AUDIO',audio_file_uri:'SECRET'}],Block:[],Follow:[],Moment:[],MomentComment:[],MomentView:[]};}
const s={entities:new Proxy({},{get:(_,n)=>entity(n)}),integrations:{Core:{InvokeLLM:async()=>({allowed,reason:'Rejected text'})}}};const b={asServiceRole:s};const me={id:'me',role:'admin'},other={id:'other',role:'admin'};
const input=()=>({action:'publish',request_id:'request-'+(++seq),rights_confirmed:true,caption:'A good day',media:[{url:'https://media.base44.com/photo.jpg',type:'image',size:1000}],track_id:'song',clip_start:12,clip_duration:15,music_volume:.8,original_volume:0,user_id:'forged'});
const call=(u,d)=>momentsAction(b,u,d);const rejects=(u,d,status)=>assert.rejects(call(u,d),e=>e.status===status);
reset();await rejects(null,input(),401);await rejects({...me,disabled:true},input(),403);
await rejects(me,{...input(),rights_confirmed:false},400);await rejects(me,{...input(),media:[{url:'javascript:alert(1)',type:'image',size:10}]},400);await rejects(me,{...input(),clip_start:-1},400);await rejects(me,{...input(),clip_start:115,clip_duration:15},400);await rejects(me,{...input(),music_volume:2},400);
await rejects(me,{...input(),media:[{url:'https://media.base44.com/a.mp4',type:'video',size:1000,duration:75}]},400);
const request=input(),created=(await call(me,request)).post;assert.equal(store.Moment[0].user_id,'me');assert.equal(created.caption,'A good day');assert.equal(created.track.audio_url,undefined);assert.equal(created.track.audio_file_uri,undefined);assert.equal(created.liker_ids,undefined);
await call(me,request);assert.equal(store.Moment.length,1,'retry reuses the confirmed post');
assert.equal((await call(me,{action:'feed'})).items.length,1);assert.equal((await call(other,{action:'feed',scope:'mine'})).items.length,0);
await call(other,{action:'like',id:created.id,liked:true});await call(other,{action:'like',id:created.id,liked:true});assert.equal((await call(other,{action:'get',id:created.id})).post.like_count,1);await call(other,{action:'like',id:created.id,liked:false});assert.equal(store.Moment[0].liker_ids.length,0);
await call(other,{action:'like',id:created.id,liked:true});
const reacted=await call(other,{action:'react',id:created.id,emoji:'🔥',user_id:'third'});
assert.deepEqual(reacted.reactions,{mine:'🔥',total:1,counts:[{emoji:'🔥',count:1}]});
assert.equal(reacted.like_count,0,'replacing a legacy heart with an emoji counts once');
assert.equal(store.Moment[0].emoji_reactions[0].user_id,'other');
await Promise.all([call(other,{action:'react',id:created.id,emoji:'😂'}),call({id:'third'},{action:'react',id:created.id,emoji:'👏'})]);
const aggregate=(await call(other,{action:'get',id:created.id})).post;
assert.equal(aggregate.reactions.mine,'😂');
assert.equal(aggregate.reactions.total,2,'concurrent reactions do not overwrite each other');
assert.equal(aggregate.emoji_reactions,undefined,'other reactors are not exposed');
await rejects(other,{action:'react',id:created.id,emoji:'❤️🔥'},422);
await rejects(other,{action:'react',id:created.id,emoji:'arbitrary'},422);
await rejects(me,{action:'react',id:created.id,emoji:'❤️'},403);
await rejects(null,{action:'react',id:created.id,emoji:'❤️'},401);
store.Block.push({user_id:'third',blocked_user_id:'other'});
assert.equal((await call(other,{action:'get',id:created.id})).post.reactions.total,1);
store.Block=[];
assert.equal((await call(other,{action:'react',id:created.id,emoji:''})).reactions.mine,'');
await rejects({...other,role:'user'},{action:'delete' ,id:created.id},403);
await call(other,{action:'comment',id:created.id,body:'Love this',request_id:'comment-request-1'});await call(other,{action:'comment',id:created.id,body:'Love this',request_id:'comment-request-1'});assert.equal(store.MomentComment.length,1);
assert.equal((await call(me,{action:'comments',id:created.id})).items[0].author.user_id,'other');await rejects({id:'third'},{action:'delete_comment',id:created.id,comment_id:store.MomentComment[0].id},403);
await call(me,{action:'delete_comment',id:created.id,comment_id:store.MomentComment[0].id});assert.equal((await call(me,{action:'comments',id:created.id})).items.length,0);
allowed=false;await rejects(other,{action:'comment',id:created.id,body:'Rejected',request_id:'comment-request-2'},422);await rejects(other,input(),422);allowed=true;
store.Block.push({user_id:'other',blocked_user_id:'me'});assert.equal((await call(other,{action:'feed'})).items.length,0);await rejects(other,{action:'get',id:created.id},404);store.Block=[];
store.Follow.push({follower_id:'other',following_id:'me'});assert.equal((await call(other,{action:'feed',scope:'following'})).items.length,1);
const authorProfile=store.PublicProfile.find(x=>x.user_id==='me');authorProfile.visible=false;assert.equal((await call(other,{action:'feed'})).items.length,0);await rejects(other,{action:'get',id:created.id},404);authorProfile.visible=true;
store.Track[0].is_published=false;assert.equal((await call(other,{action:'get',id:created.id})).post.track,null);await rejects(other,input(),400);store.Track[0].is_published=true;
await call(me,{action:'delete',id:created.id});await rejects(me,{action:'get',id:created.id},404);
reset();for(let i=0;i<16;i++)store.Moment.push({id:'post-'+i,user_id:'me',status:'published',media:input().media,track_id:'song',created_date:new Date(Date.now()-i*1000).toISOString(),liker_ids:[]});const first=await call(me,{action:'feed'}),second=await call(me,{action:'feed',offset:first.next_offset});assert.equal(first.items.length,12);assert.equal(first.has_more,true);assert.equal(second.items.length,4);assert.equal(second.has_more,false);assert.equal(new Set([...first.items,...second.items].map(x=>x.id)).size,16);
// Published Moments stay readable by signed-in viewers; every write, and all
// comment access, stays admin-only. 24-hour Moments are never readable directly.
const momentSchema=JSON.parse(fs.readFileSync('base44/entities/Moment.jsonc','utf8'));
assert.deepEqual(momentSchema.rls.read,{$and:[{'data.status':'published'},{'data.lifetime':{$ne:'24h'}}]});
for(const op of ['create','update','delete'])assert.deepEqual(momentSchema.rls[op],{user_condition:{role:'admin'}});
const commentSchema=JSON.parse(fs.readFileSync('base44/entities/MomentComment.jsonc','utf8'));
for(const op of ['create','read','update','delete'])assert.deepEqual(commentSchema.rls[op],{user_condition:{role:'admin'}});
console.log('PASS Moments publishing, authenticated ownership, media/audio bounds, retries, private-field exclusion, pagination, following, likes, comments, moderation, blocks, suspension, unavailable songs and deletion');

store.Report=[];let actor={...me,role:'user'};
globalThis.__momentSafety={auth:{me:async()=>actor},asServiceRole:s,entities:s.entities};
const safetySource=socialImports+fs.readFileSync('base44/functions/safety/entry.ts','utf8').replace(/^import[^;]+;/gm,'');
const safety=(await import('data:text/javascript;base64,'+Buffer.from('const createClientFromRequest=()=>globalThis.__momentSafety;'+safetySource).toString('base64'))).default;
const safetyCall=async data=>{const response=await safety(new Request('https://test.invalid/safety',{method:'POST',body:JSON.stringify(data)}));return {status:response.status,data:await response.json()};};
let result=await safetyCall({action:'report',target_type:'moment',target_id:'post-0',reason:'Unsafe content'});assert.equal(result.status,200);assert.equal(store.Report[0].target_type,'moment');
result=await safetyCall({action:'moderate',id:store.Report[0].id,remove:true});assert.equal(result.status,403,'only admins can remove reported posts');
actor={id:'admin',role:'admin'};result=await safetyCall({action:'moderate',id:store.Report[0].id,remove:true});assert.equal(result.status,200);assert.equal(store.Moment[0].status,'deleted');
actor=other;store.MomentComment.push({id:'reported-comment',moment_id:'post-1',user_id:'third',body:'Reported text',status:'published'});
result=await safetyCall({action:'report',target_type:'moment_comment',target_id:'reported-comment',reason:'Harassment'});assert.equal(result.status,200);const report=store.Report.at(-1);assert.equal(report.moment_id,'post-1');actor={id:'admin',role:'admin'};result=await safetyCall({action:'moderate',id:report.id,remove:true});assert.equal(result.status,200);assert.equal(store.MomentComment.at(-1).status,'deleted');
console.log('PASS Moments reports enter the existing inbox, comment reports link to their parent, non-admin moderation is denied and admin removal hides posts/comments');

// Public browsing and private actions have different access rules.
reset();
assert.deepEqual((await call(null,{action:'feed'})).items,[]);
await rejects(null,{action:'feed',scope:'following'},401);
await rejects(null,{action:'feed',scope:'mine'},401);
await rejects(null,input(),401);
await rejects({...me,disabled:true},{action:'feed'},403);
console.log('PASS public Moments browsing and authenticated personal feeds');

reset();
const artwork=(await call(me,{...input(),moment_style:'artwork',media:[]})).post;
assert.equal(artwork.moment_style,'artwork');assert.deepEqual(artwork.media,[]);
const lyricsInput={...input(),moment_style:'lyrics',lyric_excerpt:'Original words from the creator',media:[]};
const lyrics=(await call(me,lyricsInput)).post;
assert.equal(lyrics.lyric_excerpt,lyricsInput.lyric_excerpt);
const photo=(await call(me,{...input(),moment_style:'media'})).post;
assert.equal(photo.moment_style,'media');assert.equal(photo.media.length,1);
await rejects(me,{...input(),moment_style:'artwork'},400);
await rejects(me,{...input(),moment_style:'lyrics',media:[],lyric_excerpt:'a\nb\nc\nd\ne'},400);
await rejects(me,{...input(),moment_style:'lyrics',media:[],lyric_excerpt:'   '},400);
allowed=false;
await rejects(me,{...input(),moment_style:'lyrics',media:[],lyric_excerpt:'Original line'},422);
allowed=true;
store.Track[0].is_published=false;
assert.equal((await call(other,{action:'get',id:lyrics.id})).post.lyric_excerpt,'');
store.Track[0].is_published=true;
await call(me,{action:'delete',id:lyrics.id});
assert.equal(store.Moment.find(post=>post.id===lyrics.id).lyric_excerpt,'');
console.log('PASS all three styles, no phantom uploads, excerpt limits, moderation, revoked tracks and cleanup');

reset();store.Report=[];store.NoteReaction=[];
actor={...other,role:'user'};
const future=new Date(Date.now()+120000).toISOString();
store.PublicNote=[{id:'report-note',user_id:'me',caption:'A favorite',expires_at:future}];
const noteKey=JSON.stringify(['report-note',future]);
assert.equal((await safetyCall({action:'report',target_type:'note',target_id:'me',note_key:'stale',reason:'Report this content'})).status,404);
assert.equal((await safetyCall({action:'report',target_type:'note',target_id:'me',note_key:noteKey,reason:'Report this content'})).status,200);
assert.equal(store.Report[0].note_key,noteKey);
actor={id:'reviewer',role:'admin'};
assert.equal((await safetyCall({action:'moderate',id:store.Report[0].id,remove:true})).status,200);
assert.equal(store.PublicNote.length,0);
console.log('PASS exact-version Note report and moderator removal');

reset();
for(let i=0;i<16;i++)store.Moment.push({id:'anchor-'+i,user_id:i===14?'artist':'me',status:'published',media:[],track_id:'song',created_date:new Date(Date.now()-i*1000).toISOString(),liker_ids:[]});
store.Follow.push({follower_id:'other',following_id:'me'});
const anchored=await call(other,{action:'feed',scope:'following',start_id:'anchor-15'});
assert.equal(anchored.items[0].id,'anchor-15','selected Home post can open from beyond the first page');
assert.equal(anchored.next_offset,12,'anchor does not shift pagination');
assert.equal((await call(other,{action:'feed',scope:'following',start_id:'anchor-14'})).items.some(post=>post.id==='anchor-14'),false,'anchor cannot bypass Following');
assert.equal((await call(other,{action:'feed',scope:'following',offset:12,start_id:'anchor-0'})).items.some(post=>post.id==='anchor-0'),false,'next pages do not re-insert the initial post');
console.log('PASS Home anchors preserve tab permissions and feed pagination');
assert.equal((await call(other,{action:'get',id:'anchor-15',feed_scope:'following'})).post.id,'anchor-15');
await rejects(other,{action:'get',id:'anchor-14',feed_scope:'following'},404);
await rejects(other,{action:'get',id:'anchor-15',feed_scope:'mine'},404);


reset();
await rejects(me,{...input(),flow_enabled:'off'},400);
await rejects(me,{...input(),lyric_style:'classic'},400);
await rejects(me,{...input(),moment_style:'lyrics',media:[],lyric_excerpt:'Synthetic excerpt',lyric_style:'invalid'},400);
const stillLyric=(await call(me,{...input(),moment_style:'lyrics',media:[],lyric_excerpt:'Synthetic excerpt',lyric_style:'classic',flow_enabled:false})).post;
const movingPhoto=(await call(me,{...input(),flow_enabled:true})).post;
const legacy=(await call(me,input())).post;
assert.equal((await call(other,{action:'get',id:stillLyric.id})).post.lyric_style,'classic');
assert.equal((await call(other,{action:'get',id:stillLyric.id})).post.flow_enabled,false);
assert.equal((await call(other,{action:'get',id:movingPhoto.id})).post.flow_enabled,true);
assert.equal((await call(other,{action:'get',id:legacy.id})).post.flow_enabled,undefined);
console.log('PASS visual preferences round-trip and legacy Moment behavior');