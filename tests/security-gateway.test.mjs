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
 globalThis.__client={integrations:{Core:{CreateFileSignedUrl:async()=>({signed_url:'https://signed.example.test/audio'})}},auth:{me:async()=>user?clone(user):null},entities:handlers,asServiceRole:{entities:handlers,integrations:{Core:{InvokeLLM:async()=>({allowed:true,reason:''}),CreateFileSignedUrl:async({file_uri})=>({signed_url:"https://signed.example.test/"+file_uri})}}}};
};
const resolveSocialImports=code=>code.replace(/from '(?:\.\.\/){2}shared\/(freeSocialCaption|noteScope)\.js'/g,(_,module)=>'from '+JSON.stringify(new URL('../base44/shared/'+module+'.js',import.meta.url).href));
const load=async path=>{
 let code=resolveSocialImports(fs.readFileSync(new URL('../'+path,import.meta.url),'utf8')).replace(/import\s*\{\s*createClientFromRequest\s*\}\s*from\s*[^;]+;/,"const createClientFromRequest=()=>globalThis.__client;");
 code=code.replace(/import .*retainCatalogFile.*?;/,()=>fs.readFileSync('base44/shared/catalogStorage.ts','utf8'));
 code=ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 return (await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
};
const platformFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>options?.headers?.Range?new Response('x',{status:206,headers:{'content-range':'bytes 0-0/500'}}):platformFetch(url,options);
const gateway=await load('base44/functions/securityGateway/entry.ts');
const deletion=await load('base44/functions/deleteMyAccount/entry.ts');
const invoke=async(fn,body)=>{const r=await fn(new Request('https://example.test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,data:await r.json()};};
let passed=0;const check=async(name,run)=>{reset();await run();passed++;console.log('PASS '+name);};
const publicId='6a5676aa61ea8a51237aa4ef';
const enroll=()=>invoke(gateway,{entity:'User',action:'initializePublicFollow',args:[{user_id:'other',following_id:'other'}]});
const official=()=>db.User.push({id:publicId,role:'admin'});
await check('automatic Public follow is caller scoped and runs once',async()=>{
 official();const results=await Promise.all([enroll(),enroll()]);
 assert.ok(results.every(r=>r.status===200));assert.equal(db.Follow.length,1);
 assert.equal(db.Follow[0].follower_id,'owner');assert.equal(db.Follow[0].following_id,publicId);
 assert.equal(db.User[0].public_follow_initialized,true);
 db.Follow=[];await enroll();assert.equal(db.Follow.length,0,'later unfollow is preserved');
 assert.equal(db.Notification.length,1,'automatic enrollment sends no notifications');
});
await check('existing Public follow is not duplicated',async()=>{
 official();db.Follow=[{id:'existing',follower_id:'owner',following_id:publicId}];
 const r=await enroll();assert.equal(r.status,200);assert.equal(r.data.result.changed,false);assert.equal(db.Follow.length,1);
});
await check('Public enrollment respects blocks in both directions',async()=>{
 official();for(const block of [{user_id:'owner',blocked_user_id:publicId},{user_id:publicId,blocked_user_id:'owner'}]){
 db.User[0].public_follow_initialized=false;db.Block=[block];assert.equal((await enroll()).status,200);assert.equal(db.Follow,undefined);
 }
});
await check('Public enrollment rejects guests and suspended accounts',async()=>{
 official();user=null;assert.equal((await enroll()).status,401);
 user={id:'owner',is_blocked:true};assert.equal((await enroll()).status,403);assert.equal(writes.length,0);
});
await check('Public never follows itself',async()=>{
 official();user={id:publicId,role:'admin'};assert.equal((await enroll()).status,200);assert.equal(writes.length,0);
});
await check('failed follow remains eligible for retry',async()=>{
 official();const follows=globalThis.__client.asServiceRole.entities.Follow;
 globalThis.__client.asServiceRole.entities=new Proxy(globalThis.__client.asServiceRole.entities,{get:(target,name)=>name==='Follow'?{...follows,create:async()=>{throw Error('offline');}}:target[name]});
 assert.equal((await enroll()).status,500);assert.equal(db.User[0].public_follow_initialized,undefined);
 globalThis.__client.asServiceRole.entities.Follow=follows;
});
const followBack=()=>invoke(gateway,{entity:'User',action:'initializePublicFollower',args:[{user_id:'other'}]});
await check('Public follows the authenticated member, never an arbitrary target',async()=>{
 official();db.User[0].public_follow_initialized=true;
 const responses=await Promise.all([followBack(),followBack()]);
 assert.ok(responses.every(r=>r.status===200));assert.equal(db.Follow.length,1);
 assert.equal(db.Follow[0].follower_id,publicId);assert.equal(db.Follow[0].following_id,'owner');
 assert.equal(db.User[0].public_follower_initialized,true);
 await followBack();assert.equal(db.Follow.length,1);
 assert.equal(db.Notification.length,1,'enrollment does not send notifications');
});
await check('Public follow-back avoids an existing relationship',async()=>{
 official();db.Follow=[{id:'existing',follower_id:publicId,following_id:'owner'}];
 const r=await followBack();assert.equal(r.status,200);assert.equal(r.data.result.changed,false);assert.equal(db.Follow.length,1);
});
await check('Public follow-back respects blocks in both directions',async()=>{
 official();for(const block of [{user_id:'owner',blocked_user_id:publicId},{user_id:publicId,blocked_user_id:'owner'}]){
 db.User[0].public_follower_initialized=false;db.Block=[block];
 assert.equal((await followBack()).status,200);assert.equal(db.Follow,undefined);
 }
});
await check('Public follow-back rejects guest and suspended callers',async()=>{
 official();user=null;assert.equal((await followBack()).status,401);
 user={id:'owner',disabled:true};assert.equal((await followBack()).status,403);assert.equal(writes.length,0);
});
await check('Public follow-back never creates a self follow',async()=>{
 official();user={id:publicId,role:'admin'};assert.equal((await followBack()).status,200);assert.equal(writes.length,0);
});
await check('anonymous mutation rejected',async()=>{user=null;assert.equal((await invoke(gateway,{entity:'Track',action:'create',args:[{}]})).status,401);});
await check('incomplete owner publication rejected',async()=>{const r=await invoke(gateway,{entity:'Track',action:'create',args:[{title:'Song',rights_confirmed:true,is_published:true,approval_status:'approved'}]});assert.equal(r.status,422);assert.equal(writes.length,0);});
await check('missing rights rejected before write',async()=>{assert.equal((await invoke(gateway,{entity:'Track',action:'create',args:[{title:'Song'}]})).status,422);assert.equal(writes.length,0);});
await check('complete owner upload remains private',async()=>{const r=await invoke(gateway,{entity:'Track',action:'create',args:[{title:'Song',audio_file_uri:'private/test.mp3',rights_confirmed:true,artist:'A',genre:'Pop',cover_art_url:'https://example.test/cover'}]});assert.equal(r.status,200);assert.equal(r.data.result.approval_status,'private');assert.equal(r.data.result.is_published,false);assert.equal(r.data.result.uploader_id,'owner');});
await check('track uploads normalize file tags on the backend', async () => {
 const response = await invoke(gateway, { entity: 'Track', action: 'create', args: [{
  title: 'Recording', artist: 'Artist', genre: 'Pop', audio_file_uri: 'private/test.mp3',
  rights_confirmed: true, cover_art_url: 'https://example.test/cover',
  recording_tags: { bpm: 122.23, genres: ['Dance', 'Dance', '<script>'], isrcs: ['us-abc-24-00001'] },
  catalog_metadata: { isrc: 'forged' }, bpm: 999,
 }] });
 assert.equal(response.status, 200);
 assert.deepEqual(response.data.result.catalog_metadata, { isrc: 'USABC2400001', genres: ['Dance'] });
 assert.equal(response.data.result.bpm, 122.2);
 assert.equal(response.data.result.genre, 'Pop');
});
await check('published edits require a new review',async()=>{const r=await invoke(gateway,{entity:'Track',action:'update',args:['public',{title:'New'}]});assert.equal(r.status,409);assert.equal(db.Track[1].title,'Old');assert.equal(db.Track[1].is_published,true);});
await check('published lyrics cannot be replaced directly',async()=>{globalThis.__client.asServiceRole.integrations.Core.InvokeLLM=async()=>{throw Error('AI unavailable');};const r=await invoke(gateway,{entity:'Track',action:'update',args:['public',{lyrics_text:'First line\\nSecond line'}]});assert.equal(r.status,409);assert.equal(db.Track[1].title,'Old');assert.equal(db.Track[1].is_published,true);});
await check('manual lyrics cannot modify another owners song',async()=>{const r=await invoke(gateway,{entity:'Track',action:'update',args:['foreign',{lyrics_text:'New'}]});assert.equal(r.status,403);assert.equal(writes.length,0);});
await check('manual lyrics reject malformed or oversized text',async()=>{for(const lyrics_text of [42,null,'x'.repeat(100001)]){const r=await invoke(gateway,{entity:'Track',action:'update',args:['private',{lyrics_text}]});assert.equal(r.status,422);assert.equal(writes.length,0);}});
await check('mixed lyrics and metadata keep moderation',async()=>{globalThis.__client.asServiceRole.integrations.Core.InvokeLLM=async()=>{throw Error('AI unavailable');};const r=await invoke(gateway,{entity:'Track',action:'update',args:['public',{lyrics_text:'New',title:'Changed'}]});assert.notEqual(r.status,200);assert.equal(writes.length,0);});
await check('another uploader cannot edit',async()=>{assert.equal((await invoke(gateway,{entity:'Track',action:'update',args:['foreign',{title:'New'}]})).status,403);});
await check('private ID cannot be read by guest',async()=>{user=null;assert.equal((await invoke(gateway,{entity:'Track',action:'read',args:['get','private']})).status,404);});
await check('guest catalog includes published explicit songs but excludes private uploads',async()=>{user=null;const r=await invoke(gateway,{entity:'Track',action:'read',args:['filter',{},{}]});assert.equal(r.status,200);assert.deepEqual(r.data.result.items.map(t=>t.id),['public','explicit','foreign']);});
await check('timing approved song text does not invoke AI',async()=>{db.Track[1].lyrics_text='First line\nSecond line';globalThis.__client.asServiceRole.integrations.Core.InvokeLLM=async()=>{throw Error('AI unavailable');};const r=await invoke(gateway,{entity:'Lyrics',action:'create',args:[{track_id:'public',lines:[{text:'First line',start_time_ms:0,end_time_ms:1000},{text:'Second line',start_time_ms:1000,end_time_ms:2000}]}]});assert.equal(r.status,200);});
await check('new synced lyric text retains moderation',async()=>{globalThis.__client.asServiceRole.integrations.Core.InvokeLLM=async()=>{throw Error('AI unavailable');};const r=await invoke(gateway,{entity:'Lyrics',action:'create',args:[{track_id:'public',lines:[{text:'New text',start_time_ms:0,end_time_ms:1000}]}]});assert.notEqual(r.status,200);assert.equal(writes.length,0);});
await check('lyrics require track ownership',async()=>{assert.equal((await invoke(gateway,{entity:'Lyrics',action:'create',args:[{track_id:'foreign',lines:[]}]})).status,403);});
await check('guests cannot self-approve lounge membership',async()=>{const r=await invoke(gateway,{entity:'LoungeMember',action:'create',args:[{session_id:'room',role:'host',status:'approved'}]});assert.equal(r.status,200);assert.equal(r.data.result.role,'guest');assert.equal(r.data.result.status,'pending');});
await check('unapproved guest cannot insert queue items',async()=>{assert.equal((await invoke(gateway,{entity:'LoungeQueueItem',action:'create',args:[{session_id:'room',track_id:'public'}]})).status,403);});
await check('host cannot approve foreign-session member',async()=>{assert.equal((await invoke(gateway,{entity:'LoungeMember',action:'update',args:['other-room-member',{session_id:'owned-room',status:'approved'}]})).status,403);});
await check('host approves own lounge members through the shared gateway',async()=>{db.LoungeMember.push({id:'own-guest',session_id:'owned-room',user_id:'other',status:'pending'});const r=await invoke(gateway,{entity:'LoungeMember',action:'update',args:['own-guest',{status:'approved'}]});assert.equal(r.status,200);assert.equal(db.LoungeMember.find(m=>m.id==='own-guest').status,'approved');});
await check('host cannot set an unsupported membership status',async()=>{db.LoungeMember.push({id:'own-guest',session_id:'owned-room',user_id:'other',status:'pending'});const r=await invoke(gateway,{entity:'LoungeMember',action:'update',args:['own-guest',{status:'host'}]});assert.equal(r.status,422);assert.equal(writes.length,0);});
await check('queue removal uses the existing lounge, not a forged session',async()=>{db.LoungeQueueItem=[{id:'foreign-item',session_id:'room',added_by_id:'third'}];const r=await invoke(gateway,{entity:'LoungeQueueItem',action:'delete',args:['foreign-item']});assert.equal(r.status,403);assert.equal(db.LoungeQueueItem.length,1);});
await check('host can remove a guest item from own lounge',async()=>{db.LoungeQueueItem=[{id:'own-item',session_id:'owned-room',added_by_id:'other'}];const r=await invoke(gateway,{entity:'LoungeQueueItem',action:'delete',args:['own-item']});assert.equal(r.status,200);assert.equal(db.LoungeQueueItem.length,0);});
await check('explicit catalog is visible without adult declaration',async()=>{user.show_explicit=true;user.adult_confirmed=false;const r=await invoke(gateway,{entity:'Track',action:'read',args:['filter',{is_published:true},{}]});assert.equal(r.status,200);assert.ok(r.data.result.items.some(t=>t.id==='explicit'));});
await check('confirmed explicit listener sees explicit published catalog',async()=>{user.show_explicit=true;user.adult_confirmed=true;const r=await invoke(gateway,{entity:'Track',action:'read',args:['filter',{is_published:true},{}]});assert.equal(r.status,200);assert.ok(r.data.result.items.some(t=>t.id==='explicit'));});
await check('legacy disabled explicit preference cannot hide published songs',async()=>{user.show_explicit=false;user.adult_confirmed=true;const r=await invoke(gateway,{entity:'Track',action:'read',args:['filter',{is_published:true},{}]});assert.ok(r.data.result.items.some(t=>t.id==='explicit'));});
await check('explicit preference requires adult declaration',async()=>{assert.equal((await invoke(gateway,{entity:'User',action:'update',args:['owner',{show_explicit:true}]})).status,422);});
await check('recipient update cannot alter message text',async()=>{const r=await invoke(gateway,{entity:'Notification',action:'update',args:['note',{read:true,comment:'Forged'}]});assert.equal(r.status,200);assert.equal(r.data.result.comment,'Original');assert.equal(r.data.result.read,true);});
await check('foreign playlist edits denied',async()=>{assert.equal((await invoke(gateway,{entity:'Playlist',action:'update',args:['other-playlist',{name:'Hacked'}]})).status,403);});
await check('suspended account cannot write',async()=>{user.is_blocked=true;assert.equal((await invoke(gateway,{entity:'Track',action:'create',args:[{}]})).status,403);});
await check('onboarding username normalized and mirrored',async()=>{const r=await invoke(gateway,{entity:'User',action:'update',args:['owner',{username:'@My_Sound',display_name:'Listener'}]});assert.equal(r.status,200);assert.equal(r.data.result.username,'my_sound');assert.equal(db.PublicProfile[0].username,'my_sound');});
await check('taken username rejected before writing',async()=>{db.User[1].username='taken';const r=await invoke(gateway,{entity:'User',action:'update',args:['owner',{username:'taken'}]});assert.equal(r.status,409);assert.equal(writes.length,0);});
await check('invalid username rejected before writing',async()=>{const r=await invoke(gateway,{entity:'User',action:'update',args:['owner',{username:'bad name'}]});assert.equal(r.status,422);assert.equal(writes.length,0);});
await check('identity update cannot promote listener',async()=>{const r=await invoke(gateway,{entity:'User',action:'update',args:['owner',{username:'my_sound',role:'admin'}]});assert.equal(r.status,200);assert.equal(r.data.result.role,undefined);});
await check('repeated follow returns confirmed response',async()=>{db.Follow=[{id:'follow',follower_id:'owner',following_id:'other'}];const r=await invoke(gateway,{entity:'Follow',action:'create',args:[{following_id:'other'}]});assert.equal(r.status,200);assert.equal(r.data.result.id,'follow');assert.equal(db.Follow.length,1);});
await check('cleanup failure does not claim account deleted',async()=>{failCleanup=true;const r=await invoke(deletion,{confirmation:'DELETE'});assert.equal(r.status,500);assert.equal(deleted,false);assert.notEqual(r.data.success,true);});
await check('complete cleanup removes identity',async()=>{const r=await invoke(deletion,{confirmation:'DELETE'});assert.equal(r.status,200);assert.equal(r.data.deleted,true);assert.equal(deleted,true);});
await check('authorized playback signs private audio',async()=>{db.Track[1].audio_file_uri='private/owner/audio.mp3';db.Track[1].audio_url='';const r=await invoke(gateway,{entity:'Track',action:'read',args:['get','public']});assert.equal(r.status,200);assert.equal(r.data.result._private_audio,true);assert.match(r.data.result.audio_url,/^https:\/\/signed/);});
await check('public catalog hides private storage URI',async()=>{db.Track[1].audio_file_uri='private/owner/audio.mp3';user=null;const r=await invoke(gateway,{entity:'Track',action:'read',args:['filter',{},{}]});assert.equal(r.status,200);assert.equal(r.data.result.items[0].audio_file_uri,undefined);assert.equal(r.data.result.items[0].audio_url,'');});
await check('malformed lyric timing is rejected',async()=>{const r=await invoke(gateway,{entity:'Lyrics',action:'create',args:[{track_id:'public',lines:[{text:'One',start_time_ms:200,end_time_ms:100}]}]});assert.equal(r.status,422);});
await check('mutual block prevents sharing',async()=>{db.Block=[{user_id:'other',blocked_user_id:'owner'}];const r=await invoke(gateway,{entity:'Notification',action:'create',args:[{user_id:'other',type:'track_shared',track_id:'public'}]});assert.equal(r.status,403);});
const safety=await load('base44/functions/safety/entry.ts');
await check('support receipt cannot be opened with another token',async()=>{const r=await invoke(safety,{action:'contact',subject:'Playback issue',message:'The track stops while I am listening.'});assert.equal(r.status,200);const denied=await invoke(safety,{action:'ticket',id:r.data.id,token:'wrong'});assert.equal(denied.status,403);const allowed=await invoke(safety,{action:'ticket',id:r.data.id,token:r.data.token});assert.equal(allowed.status,200);assert.equal(allowed.data.ticket.access_hash,undefined);});
await check('approved creators can create catalog-only tracks that remain publicly readable',async()=>{
 const verification=await invoke(gateway,{entity:'Track',action:'checkDuplicate',args:[{audio_sha256:'a'.repeat(64),hide_from_release_feeds:true}]});
 assert.equal(verification.data.result.supports_hidden_release_feeds,true);
 const response=await invoke(gateway,{entity:'Track',action:'create',args:[{
  title:'Catalog track',artist:'Artist',genre:'Pop',cover_art_url:'https://example.test/cover',audio_file_uri:'private/test.mp3',
  rights_confirmed:true,hide_from_release_feeds:true,
 }]});
 assert.equal(response.status,200);
 const track=response.data.result;
 assert.equal(track.hide_from_release_feeds,true);
 assert.equal(track.is_published,false);
 user=null;
 const publicTrack=await invoke(gateway,{entity:'Track',action:'read',args:['get',track.id]});
 assert.equal(publicTrack.status,404);
 assert.equal(db.Track.find(t=>t.id===track.id).hide_from_release_feeds,true);
});
await check('anonymous checksum lookup rejected',async()=>{user=null;assert.equal((await invoke(gateway,{entity:'Track',action:'checkDuplicate',args:[{audio_sha256:'a'.repeat(64)}]})).status,401);});
await check('invalid checksum rejected',async()=>{assert.equal((await invoke(gateway,{entity:'Track',action:'checkDuplicate',args:[{audio_sha256:'bad'}]})).status,400);});
await check('private foreign checksum never reported',async()=>{db.Track.push({id:'secret',uploader_id:'other',is_published:false,approval_status:'private',audio_sha256:'a'.repeat(64)});const r=await invoke(gateway,{entity:'Track',action:'checkDuplicate',args:[{audio_sha256:'a'.repeat(64)}]});assert.equal(r.status,200);assert.equal(r.data.result.duplicate,false);});
await check('identical public file rejected on create',async()=>{db.Track[1].audio_sha256='a'.repeat(64);const r=await invoke(gateway,{entity:'Track',action:'create',args:[{title:'Changed tags',rights_confirmed:true,audio_sha256:'a'.repeat(64)}]});assert.equal(r.status,409);assert.equal(writes.length,0);});
await check('upload retry reuses the original record',async()=>{db.Track[0].upload_request_id='retry-key';const r=await invoke(gateway,{entity:'Track',action:'create',args:[{upload_request_id:'retry-key',rights_confirmed:true}]});assert.equal(r.status,200);assert.equal(r.data.result.id,'private');assert.equal(writes.length,0);});
await check('mark all read affects only current recipient',async()=>{db.Notification.push({id:'someone-else',user_id:'other',read:false});const r=await invoke(safety,{action:'markAllRead',user_id:'other'});assert.equal(r.status,200);assert.equal(db.Notification[0].read,true);assert.equal(db.Notification[1].read,false);});
await check('playlist owner can add without duplicate IDs',async()=>{db.Playlist.push({id:'owned',creator_id:'owner',track_ids:['public']});const r=await invoke(gateway,{entity:'Playlist',action:'playlistAdd',args:['owned',['foreign','foreign']]});assert.equal(r.status,200);assert.deepEqual(r.data.result.track_ids,['public','foreign']);});
await check('concurrent playlist additions both survive',async()=>{db.Playlist.push({id:'owned',creator_id:'owner',track_ids:[]});await Promise.all(['public','foreign'].map(id=>invoke(gateway,{entity:'Playlist',action:'playlistAdd',args:['owned',[id]]})));assert.deepEqual(db.Playlist.find(p=>p.id==='owned').track_ids.sort(),['foreign','public']);});
await check('foreign playlist song mutation denied',async()=>{assert.equal((await invoke(gateway,{entity:'Playlist',action:'playlistAdd',args:['other-playlist',['public']]})).status,403);});
await check('stale playlist reorder cannot overwrite newer order',async()=>{db.Playlist.push({id:'owned',creator_id:'owner',track_ids:['public','foreign']});const r=await invoke(gateway,{entity:'Playlist',action:'playlistReorder',args:['owned',['foreign','public'],['public']]});assert.equal(r.status,409);assert.deepEqual(db.Playlist.find(p=>p.id==='owned').track_ids,['public','foreign']);});
await check('playlist reorder retains all songs',async()=>{db.Playlist.push({id:'owned',creator_id:'owner',track_ids:['public','foreign']});assert.equal((await invoke(gateway,{entity:'Playlist',action:'playlistReorder',args:['owned',['public'],['public','foreign']]})).status,400);const r=await invoke(gateway,{entity:'Playlist',action:'playlistReorder',args:['owned',['foreign','public'],['public','foreign']]});assert.equal(r.status,200);assert.deepEqual(r.data.result.track_ids,['foreign','public']);});
await check('playlist removal deletes only associations',async()=>{db.Playlist.push({id:'owned',creator_id:'owner',track_ids:['public','foreign']});const before=db.Track.length;const r=await invoke(gateway,{entity:'Playlist',action:'playlistRemove',args:['owned',['public']]});assert.equal(r.status,200);assert.deepEqual(r.data.result.track_ids,['foreign']);assert.equal(db.Track.length,before);});
await check('playlist deletion cleans saved references but preserves songs',async()=>{db.Playlist.push({id:'owned',creator_id:'owner',track_ids:['public']});db.SavedPlaylist=[{playlist_id:'owned',user_id:'other'}];const before=db.Track.length;assert.equal((await invoke(gateway,{entity:'Playlist',action:'delete',args:['owned']})).status,200);assert.equal(db.SavedPlaylist.length,0);assert.equal(db.Track.length,before);});
await check('shared song keeps the authenticated sender and intended recipient',async()=>{const r=await invoke(gateway,{entity:'Notification',action:'create',args:[{user_id:'other',type:'track_shared',actor_id:'spoofed',track_id:'public',comment:'Listen to this'}]});assert.equal(r.status,200);assert.equal(r.data.result.actor_id,'owner');assert.equal(r.data.result.user_id,'other');assert.equal(r.data.result.track_id,'public');});
await check('album metadata persists through the protected owner save',async()=>{const r=await invoke(gateway,{entity:'Track',action:'update',args:['private',{album_name:' Views ',album_artist:'Drake',disc_number:2,track_number:10,release_year:2016}]});assert.equal(r.status,200);assert.equal(r.data.result.album_name,'Views');assert.equal(r.data.result.track_number,10);assert.equal(r.data.result.approval_status,'private');});
await check('malformed album metadata is rejected before write',async()=>{for(const metadata of [{album_name:['Bad']},{disc_number:-1},{track_number:1.5},{album_artist:'x'.repeat(301)}]){const r=await invoke(gateway,{entity:'Track',action:'update',args:['private',metadata]});assert.equal(r.status,422);assert.equal(writes.length,0);}});

await check('profile crop fields, custom title and ordered Top 8 persist to public mirror',async()=>{const patch={banner_url:'https://test/banner.jpg',banner_mobile_url:'https://test/mobile.jpg',top_tracks_label:'Night drives',location:'Brooklyn',pronouns:'they/them',website:'https://example.com/',top_track_ids:['public','foreign']};const r=await invoke(gateway,{entity:'User',action:'update',args:['owner',patch]});assert.equal(r.status,200);assert.equal(r.data.result.top_tracks_label,patch.top_tracks_label);assert.equal(db.PublicProfile[0].banner_mobile_url,patch.banner_mobile_url);assert.deepEqual(db.PublicProfile[0].top_track_ids,patch.top_track_ids);});
await check('profile editor rejects unsafe URLs, overlong title and duplicate or oversized Top 8',async()=>{for(const patch of [{banner_mobile_url:'javascript:bad'},{website:'javascript:alert(1)'},{top_tracks_label:'x'.repeat(41)},{top_track_ids:['public','public']},{top_track_ids:Array.from({length:9},(_,i)=>'id'+i)}]){const r=await invoke(gateway,{entity:'User',action:'update',args:['owner',patch]});assert.equal(r.status,422);assert.equal(writes.length,0);}});

await check('profile motion survives save and public mirror',async()=>{const patch={avatar_url:'https://test/avatar.jpg',avatar_video_url:'https://test/clip.mp4',avatar_gif_url:'',banner_url:'https://test/banner.jpg',banner_mobile_url:'https://test/banner.jpg',banner_video_url:'',banner_gif_url:'https://test/loop.gif',banner_use_default:false};const r=await invoke(gateway,{entity:'User',action:'update',args:['owner',patch]});assert.equal(r.status,200);for(const [key,value]of Object.entries(patch)){assert.equal(r.data.result[key],value);assert.equal(db.PublicProfile[0][key],value);}});
await check('profile media rejects unsafe URLs, ambiguous sources and missing poster',async()=>{for(const patch of [{avatar_video_url:'javascript:bad'},{banner_gif_url:'data:text/html,bad'},{avatar_url:'https://test/poster.jpg',avatar_video_url:'https://test/a.mp4',avatar_gif_url:'https://test/a.gif'},{avatar_video_url:'https://test/clip.mp4'}]){const r=await invoke(gateway,{entity:'User',action:'update',args:['owner',patch]});assert.equal(r.status,422);assert.equal(writes.length,0);}});
await check('static photo replacement clears prior animation',async()=>{user.avatar_video_url='https://test/old.mp4';user.avatar_url='https://test/old.jpg';const r=await invoke(gateway,{entity:'User',action:'update',args:['owner',{avatar_url:'https://test/new.jpg'}]});assert.equal(r.status,200);assert.equal(r.data.result.avatar_video_url,'');assert.equal(db.PublicProfile[0].avatar_gif_url,'');});
await check('profile motion cannot modify another account',async()=>{const r=await invoke(gateway,{entity:'User',action:'update',args:['other',{avatar_url:'https://test/poster.jpg',avatar_video_url:'https://test/clip.mp4'}]});assert.equal(r.status,403);assert.equal(writes.length,0);});
await check('support recovery is account scoped and excludes receipt secrets',async()=>{
 db.SupportTicket=[{id:'mine',user_id:'owner',subject:'My request',access_hash:'secret',email:'private@example.test'},{id:'theirs',user_id:'other',subject:'Private'}];
 let result=await invoke(safety,{action:'myTickets',user_id:'other'});assert.equal(result.status,200);assert.deepEqual(result.data.tickets.map(t=>t.id),['mine']);assert.equal(result.data.tickets[0].access_hash,undefined);assert.equal(result.data.tickets[0].email,undefined);
 assert.equal((await invoke(safety,{action:'ticket',id:'mine'})).status,200);assert.equal((await invoke(safety,{action:'ticket',id:'theirs'})).status,403);user=null;assert.equal((await invoke(safety,{action:'myTickets'})).status,401);
});
await check('support reply notifies once and keeps private reply out of activity',async()=>{
 db.SupportTicket=[{id:'ticket',user_id:'owner',subject:'Private topic',reply:''}];user={id:'other',role:'admin'};
 for(let i=0;i<2;i++)assert.equal((await invoke(safety,{action:'reply',id:'ticket',reply:'Private answer'})).status,200);
 const notes=db.Notification.filter(n=>n.type==='support_reply');assert.equal(notes.length,1);assert.equal(notes[0].user_id,'owner');assert.equal(notes[0].target_path,'/support?ticket=ticket');assert.ok(!JSON.stringify(notes).includes('Private answer'));
 user={id:'owner',role:'user'};assert.equal((await invoke(safety,{action:'reply',id:'ticket',reply:'Untrusted answer'})).status,403);
});
await check('completed idea notifies author and supporters with retry deduplication',async()=>{
 db.Suggestion=[{id:'idea',user_id:'owner',title:'Better music',status:'planned',voter_ids:['owner','other','other']}];
 let result=await invoke(gateway,{entity:'Suggestion',action:'update',args:['idea',{status:'in_progress'}]});assert.equal(result.status,403);
 user={id:'admin',role:'admin'};db.User.push(user);
 result=await invoke(gateway,{entity:'Suggestion',action:'update',args:['idea',{status:'in_progress'}]});assert.equal(result.status,200);assert.equal(db.Notification.filter(n=>n.type==='suggestion_shipped').length,0);
 for(let i=0;i<2;i++)assert.equal((await invoke(gateway,{entity:'Suggestion',action:'update',args:['idea',{status:'done'}]})).status,200);
 const notes=db.Notification.filter(n=>n.type==='suggestion_shipped');assert.equal(notes.length,2);assert.deepEqual(notes.map(n=>n.user_id).sort(),['other','owner']);assert.equal(notes[0].target_path,'/suggestions?idea=idea');
});
console.log(JSON.stringify({passed,total:passed,environment:'isolated mocked SDK; no live data changed'}));

let backendFiles=0,syntaxErrors=0;
for(const name of fs.readdirSync(new URL('../base44/functions/',import.meta.url))){const path=new URL('../base44/functions/'+name+'/entry.ts',import.meta.url);if(!fs.existsSync(path))continue;backendFiles++;const r=ts.transpileModule(fs.readFileSync(path,'utf8'),{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});syntaxErrors+=(r.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length;}
assert.equal(syntaxErrors,0);console.log(JSON.stringify({backend_files:backendFiles,syntax_errors:syntaxErrors}));
await check('listeners must supply a protected file',async()=>{db.User[0].creator_role='listener';db.User[0].is_artist=true;const result=await invoke(gateway,{entity:'Track',action:'create',args:[{title:'Song',rights_confirmed:true}]});assert.equal(result.status,422);assert.equal(writes.length,0);});
await check('creator access cannot be self-assigned through profile updates',async()=>{for(const patch of [{is_artist:true},{creator_role:'artist'},{creator_role:'uploader'}]){const result=await invoke(gateway,{entity:'User',action:'update',args:['owner',patch]});assert.equal(result.status,403);}assert.equal(writes.length,0);});

await check('regular and suspended admin callers cannot delete another account',async()=>{
 assert.equal((await invoke(deletion,{confirmation:'DELETE',user_id:'other'})).status,403);assert.equal(deleted,false);assert.equal(writes.length,0);
 user={id:'owner',role:'admin',is_blocked:true};assert.equal((await invoke(deletion,{confirmation:'DELETE',user_id:'other'})).status,403);assert.equal(deleted,false);
});
await check('admin deletion cleans target data and retains the acting account',async()=>{
 user={id:'owner',role:'admin'};db.ArtistApplication=[{id:'target-app',user_id:'other'},{id:'my-app',user_id:'owner'}];
 db.LibraryItem=[{user_id:'other',track_id:'foreign'},{user_id:'owner',track_id:'public'}];
 const result=await invoke(deletion,{confirmation:'DELETE',user_id:'other'});assert.equal(result.status,200);assert.equal(result.data.deleted,true);
 assert.ok(db.User.some(row=>row.id==='owner'));assert.ok(!db.User.some(row=>row.id==='other'));assert.ok(db.Track.every(row=>row.uploader_id!=='other'));assert.deepEqual(db.ArtistApplication.map(row=>row.id),['my-app']);assert.deepEqual(db.LibraryItem.map(row=>row.user_id),['owner']);
});
await check('failed admin cleanup keeps identity available for retry',async()=>{
 user={id:'owner',role:'admin'};failCleanup=true;const result=await invoke(deletion,{confirmation:'DELETE',user_id:'other'});assert.equal(result.status,500);assert.equal(deleted,false);assert.ok(db.User.some(row=>row.id==='other'));
});

await check('profile image comments have a separate validated immutable thread',async()=>{
 const mediaKey='avatar:gif:1234567812345678';
 const request={entity:'ProfileComment',action:'create',args:[{profile_id:'other',message:'Image comment',media_key:mediaKey,request_id:'request-one'}]};
 let result=await invoke(gateway,request);
 assert.equal(result.status,200);assert.equal(result.data.result.media_key,mediaKey);
 assert.equal(result.data.result.author_id,'owner');
 const id=result.data.result.id;
 result=await invoke(gateway,request);assert.equal(result.status,200);assert.equal(db.ProfileComment.length,1,'retry is idempotent within the media thread');
 result=await invoke(gateway,{entity:'ProfileComment',action:'update',args:[id,{message:'Updated',media_key:''}]});
 assert.equal(result.status,422,'comments cannot be moved into page comments');
 result=await invoke(gateway,{entity:'ProfileComment',action:'create',args:[{profile_id:'other',message:'Page comment',request_id:'page-one'}]});
 assert.equal(result.status,200);assert.equal(result.data.result.media_key,'');
 result=await invoke(gateway,{entity:'ProfileComment',action:'create',args:[{profile_id:'other',message:'Bad scope',media_key:'arbitrary'}]});
 assert.equal(result.status,422);
});
const originalFetch=globalThis.fetch;
const cdn='https://media.base44.com/images/public/6a5676aa61ea8a51237aa4ee/';
const uploads=new Map();
let corrupt=false,retention=false;
function storage(){
 const core=globalThis.__client.asServiceRole.integrations.Core;
 core.UploadPrivateFile=async({file})=>{const file_uri='private/vault/'+file.name;uploads.set('https://signed.example.test/'+file_uri,file);return {file_uri};};
 core.UploadFile=async({file})=>{const file_url=cdn+file.name;uploads.set(file_url,file);return {file_url};};
 globalThis.fetch=async url=>{
  if(uploads.has(url))return new Response(corrupt?'corrupt':uploads.get(url),{headers:{'content-type':uploads.get(url).type}});
  const type=url.endsWith('.png')?'image/png':url.endsWith('.mp4')?'video/mp4':'audio/wav';
  return new Response('source-'+url,{headers:{'content-type':type}});
 };
 globalThis.Deno={env:{get:key=>key==='PUBLIC_VAULT_RETENTION_VERIFIED'&&retention?'yes':undefined}};
}
async function copyAll(){
 const status=await invoke(deletion,{action:'catalogStatus'});
 assert.equal(status.status,200);
 for(const task of status.data.vault.queue){
  const prepared=await invoke(deletion,{...keepMusic,...task,action:'vaultPrepare'});
  assert.equal(prepared.status,200,JSON.stringify(prepared.data));
  const commit={...keepMusic,...task,action:'vaultCommit',receipt:prepared.data.receipt,loaded:true};
  assert.equal((await invoke(deletion,commit)).status,200);
  assert.equal((await invoke(deletion,commit)).status,409);
 }
}
const keepMusic={action:'preserveCatalog',confirmation:'KEEP MUSIC',rights:true};
const closePublic={confirmation:'DELETE KEEP MUSIC'};
await check('PUBLIC catalog survives profile deletion and remains playable',async()=>{
 official();user={id:publicId,role:'admin'};db.User[0].role='admin';
 db.Track.push({id:'keep',uploader_id:publicId,is_published:true,approval_status:'approved',audio_file_uri:'private/music.wav',music_video_file_uri:'private/music.mp4',cover_art_url:cdn+'cover.png',title:'Retained',artist:'Artist',play_count:12},{id:'draft',audio_file_uri:'private/draft.wav',uploader_id:publicId,is_published:false,approval_status:'private'});
 db.Album=[{id:'record',creator_id:publicId,track_ids:['keep']}];
 db.Lyrics=[{id:'words',uploader_id:publicId,track_id:'keep',lines:['retained']}];
 db.Playlist=[{id:'mix',creator_id:publicId,track_ids:['keep']},{id:'saved',creator_id:'other',track_ids:['keep']}];
 db.PlaylistCollaboration=[{id:'members',owner_id:publicId,playlist_id:'mix',member_ids:['other']}];
 db.LibraryItem=[{user_id:'other',track_id:'keep'}];
 db.PlayEvent=[{user_id:'other',track_id:'keep'}];
 assert.equal((await invoke(deletion,{confirmation:'DELETE'})).status,409);
 assert.equal((await invoke(deletion,closePublic)).status,409);
 assert.equal((await invoke(deletion,{...keepMusic,rights:false})).status,422);
 assert.equal(writes.length,0);
 storage();
 assert.equal((await invoke(deletion,keepMusic)).status,409);
 await copyAll();
 assert.equal((await invoke(deletion,keepMusic)).data.protected.Track,2);
 assert.equal((await invoke(deletion,keepMusic)).data.protected.Track,2);
 db.Track.push({id:'late',audio_file_uri:'private/late.wav',uploader_id:publicId});
 assert.equal((await invoke(deletion,closePublic)).status,409);
 await copyAll();
 await invoke(deletion,keepMusic);
 assert.equal((await invoke(deletion,closePublic)).status,409,'independent retention verification required');
 retention=true;
 assert.equal((await invoke(deletion,closePublic)).status,200);
 assert.ok(!db.User.some(u=>u.id===publicId));
 assert.equal(db.Track.find(t=>t.id==='keep').play_count,12);
 for(const name of ['Playlist','Album','LibraryItem','PlayEvent','Lyrics','PlaylistCollaboration'])assert.ok(db[name].length,name);
 assert.deepEqual(db.Playlist.map(p=>p.track_ids),[['keep'],['keep']]);
 assert.deepEqual(db.Lyrics[0].lines,['retained']);
 user={id:'other',role:'user'};
 const read=id=>invoke(gateway,{entity:'Track',action:'read',args:['get',id]});
 const song=await read('keep');
 assert.equal(song.status,200);
 assert.ok(uploads.has(song.data.result.audio_url));
 assert.equal(await uploads.get(song.data.result.audio_url).text(),'source-https://signed.example.test/private/music.wav');
 assert.equal((await read('draft')).status,404);
});
await check('another admin cannot remove PUBLIC or take its music',async()=>{
 official();user={id:'owner',role:'admin'};
 assert.equal((await invoke(deletion,{...closePublic,user_id:publicId})).status,403);
 assert.equal((await invoke(deletion,keepMusic)).status,403);
 assert.equal(writes.length,0);
});
await check('partial protection blocks closure and safely retries',async()=>{
 official();user={id:publicId,role:'admin'};
 db.Track.push({id:'still',uploader_id:publicId,audio_file_uri:'private/still.wav'});storage();await copyAll();db.Album=[{id:'album',creator_id:publicId}];
 const original=globalThis.__client.asServiceRole.entities;
 globalThis.__client.asServiceRole.entities=new Proxy(original,{get:(target,k)=>k==='Album'?{...target[k],updateMany:async()=>({success:false})}:target[k]});
 assert.equal((await invoke(deletion,keepMusic)).status,500);
 assert.equal((await invoke(deletion,closePublic)).status,409);
 globalThis.__client.asServiceRole.entities=original;
 assert.equal((await invoke(deletion,keepMusic)).status,200);
 assert.equal((await invoke(deletion,closePublic)).status,409,'last admin stays active');
 assert.equal(db.Track.filter(t=>t.id==='still').length,1);
});
await check('Vault blocks corrupt copies, missing playback, foreign references, stale media and external URLs',async()=>{
 official();user={id:publicId,role:'admin'};storage();
 const track={id:'vault',uploader_id:publicId,audio_file_uri:'private/test.wav'};
 db.Track.push(track);
 const task={...keepMusic,action:'vaultPrepare',collection:'Track',record:track.id,field:'audio_file_uri'};
 assert.equal((await invoke(deletion,{...task,record:'foreign'})).status,409);
 corrupt=true;
 assert.equal((await invoke(deletion,task)).status,409);
 assert.equal(track.audio_file_uri,'private/test.wav');
 corrupt=false;
 const prepared=await invoke(deletion,task);
 const commit={...task,action:'vaultCommit',receipt:prepared.data.receipt};
 assert.equal((await invoke(deletion,commit)).status,409);
 track.audio_file_uri='private/replaced.wav';
 assert.equal((await invoke(deletion,{...commit,loaded:true})).status,409);
 assert.equal(track.audio_file_uri,'private/replaced.wav');
 track.cover_art_url='https://untrusted.example/file.png';
 assert.equal((await invoke(deletion,{...task,field:'cover_art_url'})).status,409);
});
globalThis.fetch=originalFetch;delete globalThis.Deno;