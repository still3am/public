import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
if(!globalThis.crypto)globalThis.crypto=crypto.webcrypto;
const source=fs.readFileSync(new URL('../base44/actors/PublicMessages/entry.ts',import.meta.url),'utf8')
 .replace(/^import.*$/gm,'').replace('export default class PublicMessages','class PublicMessages');
class Actor{constructor(){this.client={asServiceRole:{entities:db,integrations:{Core:{CreateFileSignedUrl:async({file_uri})=>file_uri==='private/a/example.png'?{signed_url:'https://test.invalid/recipient-link'}:{}}}}};}}
class ActorError extends Error{constructor(status,message){super(message);this.status=status;}}
const createClientFromRequest=req=>({auth:{me:async()=>data.User.find(x=>x.id===req.uid)},integrations:{Core:{CreateFileSignedUrl:async({file_uri})=>file_uri==='private/a/example.png'?{signed_url:'https://test.invalid/short-lived'}:{}}}});
let serial=0, clock=Date.now()-20000;
const time=()=>new Date(clock+=100).toISOString();
const data={User:['a','b','c','d','e','f','g','h'].map(id=>({id,display_name:id.toUpperCase(),role:'user',disabled:id==='h'})),
 PublicProfile:['a','b','c','d','e','f','g','h'].map(id=>({id:'p_'+id,user_id:id,display_name:id.toUpperCase(),username:'listener_'+id,visible:true,profile_private:id==='d'})),
 Follow:[{follower_id:'a',following_id:'b'},{follower_id:'b',following_id:'a'},{follower_id:'a',following_id:'d'},{follower_id:'d',following_id:'a'}],
 Block:[],Conversation:[],Message:[],MessagePreference:[],MessageTyping:[],Report:[],
 Track:[{id:'song',title:'Synthetic Song',artist:'Test artist',album_artist:'Test artist',album_name:'Test album',is_published:true,approval_status:'approved',uploader_id:'g',audio_url:'https://private.invalid/song',audio_file_uri:'do-not-expose',lyrics_text:'not returned'},
 {id:'privateSong',title:'Private',approval_status:'private',is_published:false,uploader_id:'a'}],
 Album:[],Playlist:[{id:'playlist',is_public:true,name:'Test playlist',creator_id:'g',track_ids:['song']},{id:'secretList',is_public:false,name:'Private',creator_id:'a'}],
 Moment:[{id:'moment',status:'published',lifetime:'keep',user_id:'g',media:[{file_uri:'hidden',url:'private'}]},{id:'expired',status:'published',lifetime:'24h',expires_at:'2000-01-01',user_id:'g'},{id:'privateMoment',status:'published',lifetime:'keep',user_id:'d'}]};
const eq=(a,b)=>Array.isArray(a)?a.some(v=>eq(v,b)):a===b;
function compare(a,b){if(b&&typeof b==='object'&&!Array.isArray(b)){
 for(const [k,v] of Object.entries(b)){
  if(k==='$in'&&!v.some(i=>eq(a,i)))return false;
  if(k==='$all'&&!v.every(i=>eq(a,i)))return false;
  if(k==='$nin'&&v.some(i=>eq(a,i)))return false;
  if(k==='$ne'&&eq(a,v))return false;
  if(k==='$exists'&&(a!==undefined)!==v)return false;
  if(k==='$gte'&&!(a>=v))return false;
  if(k==='$gt'&&!(a>v))return false;
  if(k==='$lt'&&!(a<v))return false;
  if(k==='$regex'&&!new RegExp(v,b.$options||'').test(String(a||'')))return false;
 }
 return true;
}return eq(a,b);}
function match(row,q={}){return Object.entries(q).every(([k,v])=>k==='$or'?v.some(x=>match(row,x)):k==='$and'?v.every(x=>match(row,x)):compare(row[k],v));}
const db=Object.fromEntries(Object.keys(data).map(entity=>{
 const items=data[entity];return [entity,{
  get:async id=>{const r=items.find(r=>r.id===id);if(!r)throw Object.assign(Error('not found'),{status:404});return structuredClone(r);},
  filter:async(q,options='-created_date',limit=100,offset=0)=>{
   let sort=options, cursor=null;
   if(typeof options==='object'){sort=options.sort||'-created_date';limit=options.limit||100;cursor=options.cursor;offset=cursor?Number(cursor):0;}
   const field=sort.replace(/^-/,'');const dir=sort.startsWith('-')?-1:1;
   const result=items.filter(x=>match(x,q)).sort((a,b)=>dir*String(a[field]||'').localeCompare(String(b[field]||''))||a.id?.localeCompare(b.id||'')||0);
   const page=structuredClone(result.slice(offset,offset+limit));return typeof options==='object'?{items:page,next_cursor:offset+limit<result.length?String(offset+limit):null,has_more:offset+limit<result.length}:page;
  },
  create:async val=>{const row={id:entity+'_'+(++serial),created_date:time(),updated_date:time(),...structuredClone(val)};items.push(row);return structuredClone(row);},
  update:async(id,val)=>{const row=items.find(r=>r.id===id);if(!row)throw Object.assign(Error('not found'),{status:404});Object.assign(row,structuredClone(val),{updated_date:time()});return structuredClone(row);},
  updateMany:async(q,operation)=>{let modified=0;for(const row of items.filter(x=>match(x,q))){Object.assign(row,structuredClone(operation.$set),{updated_date:time()});modified++;}return {modified_count:modified};},
  delete:async id=>{const i=items.findIndex(x=>x.id===id);if(i<0)throw Object.assign(Error('not found'),{status:404});items.splice(i,1);return {ok:true};}
 }];
}));
const PublicMessages=new Function('Actor','ActorError','createClientFromRequest',source+'\nreturn PublicMessages;')(Actor,ActorError,createClientFromRequest);
const actor=new PublicMessages();
const call=(uid,action,rest={}, identity={type:'authenticated',userId:uid})=>actor.request({action,...rest},{identity,request:{uid}});
const reject=async(p,status)=>{await assert.rejects(p,e=>{assert.equal(e.status,status,e.message);return true;});};
const rid=()=>crypto.randomUUID();
const send=(uid,id,text,rest={})=>call(uid,'send',{id,text,requestId:rid(),...rest});
await reject(call('a','inbox',{}, {type:'anonymous'}),401);
await reject(call('a','inbox',{}, {type:'authenticated',userId:'b'}),403);
await reject(call('h','inbox'),403);
assert.equal((await call('a','inbox')).count,0);
const saved=(await call('a','start_self')).id;assert.equal((await call('a','start_self')).id,saved);
const savedMessage=await send('a',saved,'Note to self');assert.equal((await call('a','read',{id:saved})).chat.is_self,true);
assert.equal((await call('a','read',{id:saved})).messages[0].text,'Note to self');await reject(call('b','read',{id:saved}),404);
assert.equal((await call('a','badge')).count,0);data.Message.splice(data.Message.findIndex(m=>m.id===savedMessage.messageId),1);data.Conversation.splice(data.Conversation.findIndex(c=>c.id===saved),1);
assert.ok((await call('a','contacts')).people.some(x=>x.id==='b'));
assert.equal((await call('a','search_people',{query:'listener_c'})).people[0].id,'c');
assert.equal((await call('a','search_people',{query:'[.*'})).people.length,0);
const legacy=await db.Conversation.create({dm_enabled:true,participant_ids:['a','b'],dm_requester:'a',dm_status:'accepted',last_message_at:time()});
const direct=(await call('a','start',{recipientId:'b'})).id;assert.equal(legacy.id,direct,'legacy conversation without key must be reused');
assert.equal((await call('b','start',{recipientId:'a'})).id,direct);
assert.equal(data.Conversation.find(c=>c.id===direct).dm_status,'accepted');
assert.ok(!(await call('b','inbox')).conversations.some(c=>c.id===direct),'opening a blank thread must not notify the recipient');
await reject(call('c','read',{id:direct}),404);
await reject(send('c',direct,'unauthorized'),404);
const requestId=rid();
const first=await send('a',direct,'Hello',{requestId});
assert.equal((await send('a',direct,'Hello',{requestId})).messageId,first.messageId);
assert.equal(data.Message.length,1);
await reject(send('a',direct,'different',{requestId}),409);
const inbox=await call('b','inbox');assert.equal(inbox.count,1);assert.equal(inbox.conversations[0].last_message_text,'Hello');
let r=await call('b','read',{id:direct});assert.equal(r.messages[0].sender_id,'a');assert.equal(r.messages[0].read,false);
await call('b','mark_read',{id:direct,messageIds:[first.messageId]});
assert.equal((await call('a','read',{id:direct})).messages[0].read,true);
assert.equal((await call('b','badge')).count,0);
const reply=await send('b',direct,'Reply',{replyId:first.messageId});assert.equal((await call('a','read',{id:direct})).messages.at(-1).quote.text,'Hello');
await reject(call('b','edit',{id:direct,messageId:first.messageId,text:'spoof'}),403);
await call('a','edit',{id:direct,messageId:first.messageId,text:'Edited'});
assert.equal((await call('b','read',{id:direct})).messages[0].edited,true);
await call('b','react',{id:direct,messageId:first.messageId,emoji:'🔥'});
assert.equal((await call('a','read',{id:direct})).messages[0].reactions.b,'🔥');
await call('b','react',{id:direct,messageId:first.messageId,emoji:''});
assert.deepEqual((await call('a','read',{id:direct})).messages[0].reactions,{});
await reject(call('b','delete_message',{id:direct,messageId:first.messageId}),403);
await call('a','delete_message',{id:direct,messageId:first.messageId});
r=await call('b','read',{id:direct});assert.equal(r.messages[0].deleted,true);assert.equal(r.messages[0].text,'');assert.equal(r.messages.at(-1).quote.text,'Message removed');
await reject(send('a',direct,'',{share:{kind:'track',ref:'privateSong'}}),404);
const song=await send('a',direct,'Listen',{share:{kind:'track',ref:'song'}});
let card=(await call('b','resolve_share',{id:direct,messageId:song.messageId})).share;
assert.equal(card.title,'Synthetic Song');assert.ok(!JSON.stringify(card).includes('private.invalid'));assert.ok(!JSON.stringify(card).includes('do-not-expose'));
const stored=data.Message.find(m=>m.id===song.messageId);assert.ok(!JSON.stringify(stored).includes('private.invalid'));
await reject(send('a',direct,'',{share:{kind:'playlist',ref:'secretList'}}),404);
const playlist=await send('a',direct,'',{share:{kind:'playlist',ref:'playlist'}});
assert.equal((await call('b','resolve_share',{id:direct,messageId:playlist.messageId})).share.route,'/playlist/playlist');
const album=await send('a',direct,'',{share:{kind:'album',ref:'song',key:'["test artist","test album"]'}});
assert.equal((await call('b','resolve_share',{id:direct,messageId:album.messageId})).share.kind,'album');
await reject(send('a',direct,'',{share:{kind:'album',ref:'song',key:'["different","album"]'}}),422);
await reject(send('a',direct,'',{share:{kind:'moment',ref:'expired'}}),404);
await reject(send('a',direct,'',{share:{kind:'moment',ref:'privateMoment'}}),404);
const moment=await send('a',direct,'',{share:{kind:'moment',ref:'moment'}});
assert.equal((await call('b','resolve_share',{id:direct,messageId:moment.messageId})).share.route,'/moments/moment');
assert.ok(!JSON.stringify(data.Message.find(m=>m.id===moment.messageId)).includes('hidden'));
data.Moment.find(m=>m.id==='moment').status='expired';
await reject(call('b','resolve_share',{id:direct,messageId:moment.messageId}),404);
await call('a','pin',{id:direct,enabled:true});assert.equal((await call('a','inbox')).conversations[0].pinned,true);
assert.equal((await call('b','inbox')).conversations[0].pinned,false);
await call('b','mute',{id:direct,enabled:true});assert.equal((await call('b','badge')).count,0);
await call('b','archive',{id:direct,enabled:true});assert.equal((await call('b','inbox')).conversations[0].archived,true);
await send('a',direct,'New after archive');assert.equal((await call('b','inbox')).conversations[0].archived,false);
await call('a','typing',{id:direct,typing:true});assert.deepEqual((await call('b','read',{id:direct})).typing,['A']);
await call('a','typing',{id:direct,typing:false});assert.deepEqual((await call('b','read',{id:direct})).typing,[]);
await call('b','report',{id:direct,messageId:song.messageId,reason:'Synthetic report testing'});
assert.equal(data.Report.length,1);assert.equal(data.Report[0].target_id,'a');assert.match(data.Report[0].reason,/PUBLIC message/);
await reject(call('a','report',{id:direct,messageId:song.messageId,reason:'self'}),422);
const pending=(await call('a','start',{recipientId:'c'})).id;
assert.ok(!(await call('c','inbox')).conversations.some(c=>c.id===pending));assert.equal(data.Conversation.find(c=>c.id===pending).dm_status,'pending');
await reject(call('a','respond',{id:pending,accept:true}),403);
await reject(send('c',pending,'Before accepting'),403);
await send('a',pending,'Request');assert.ok((await call('c','inbox')).conversations.some(c=>c.id===pending&&c.unread));await reject(send('a',pending,'Spam'),403);
await call('c','respond',{id:pending,accept:true});await send('c',pending,'Accepted');
const privateThread=(await call('a','start',{recipientId:'d'})).id;assert.equal(data.Conversation.find(c=>c.id===privateThread).dm_status,'pending');
await call('e','set_preferences',{policy:'off'});await reject(call('a','start',{recipientId:'e'}),403);
await call('f','set_preferences',{policy:'mutual'});await reject(call('a','start',{recipientId:'f'}),403);
await call('b','block',{targetId:'a'});await reject(call('a','read',{id:direct}),404);await reject(send('a',direct,'blocked'),404);
assert.ok(!(await call('a','inbox')).conversations.some(c=>c.id===direct));
await call('b','unblock',{targetId:'a'});
const group=(await call('a','create_group',{name:'Synthetic Group',memberIds:['b','c'],requestId:rid()})).id;
assert.equal((await call('b','read',{id:group})).chat.invited,true);
await reject(send('b',group,'not yet'),403);
await reject(send('a',group,'no active peers'),403);
await call('b','group_respond',{id:group,accept:true});let early=await send('a',group,'Before C joined');
assert.deepEqual((await call('c','read',{id:group})).messages,[]);
await call('c','group_respond',{id:group,accept:true});
assert.deepEqual((await call('c','read',{id:group})).messages,[]);
await reject(call('c','react',{id:group,messageId:early.messageId,emoji:'🔥'}),404);
await reject(send('c',group,'Reply to hidden',{replyId:early.messageId}),404);
let after=await send('b',group,'Everyone now');
assert.equal((await call('c','read',{id:group})).messages[0].text,'Everyone now');
await reject(call('b','group_update',{id:group,name:'No admin'}),403);
await call('a','group_update',{id:group,name:'Renamed'});assert.equal((await call('c','read',{id:group})).chat.group_name,'Renamed');
await Promise.all([call('b','mute',{id:group,enabled:true}),call('c','mute',{id:group,enabled:true})]);assert.ok(data.Conversation.find(c=>c.id===group).muted_ids.includes('b')&&data.Conversation.find(c=>c.id===group).muted_ids.includes('c'));
await Promise.all([call('b','mark_read',{id:group,messageIds:[after.messageId]}),call('c','mark_read',{id:group,messageIds:[after.messageId]})]);assert.ok(JSON.parse(data.Conversation.find(c=>c.id===group).group_reads).c);
await call('a','group_admin',{id:group,memberId:'b'});assert.ok(data.Conversation.find(c=>c.id===group).admin_ids.includes('b'));
await call('a','group_invite',{id:group,memberId:'g'});assert.equal((await call('g','read',{id:group})).chat.invited,true);await call('g','group_respond',{id:group,accept:false});await reject(call('g','read',{id:group}),404);
await call('a','set_background',{id:direct,background:{type:'preset',value:'aurora'}});assert.equal((await call('b','read',{id:direct})).chat.background.value,'aurora');
await reject(call('a','set_background',{id:direct,background:{type:'color',value:'url(evil)'}}),422);
const media=await send('a',direct,'',{media:{type:'image',uri:'private/a/example.png'}});assert.equal((await call('b','read',{id:direct})).messages.at(-1).legacy_attachment,'image');assert.ok(!JSON.stringify((await call('b','read',{id:direct})).messages).includes('private/a/example.png'));assert.equal((await call('b','open_media',{id:direct,messageId:media.messageId})).url,'https://test.invalid/recipient-link');await reject(call('c','open_media',{id:direct,messageId:media.messageId}),404);
for(let i=0;i<55;i++)await db.Message.create({conversation_id:direct,sender_id:'b',recipient_id:'a',text:'Synthetic history '+i,read:true});const latest=await call('a','read',{id:direct});assert.equal(latest.messages.length,50);assert.ok(latest.nextCursor);const history=await call('a','history',{id:direct,cursor:latest.nextCursor});assert.ok(history.messages.length>0);assert.equal(new Set([...history.messages,...latest.messages].map(x=>x.id)).size,history.messages.length+latest.messages.length);await reject(call('c','history',{id:direct,cursor:latest.nextCursor}),404);
const mediaPage=await call('a','shared',{id:direct,kind:'media'});assert.equal(mediaPage.messages[0].id,media.messageId);
await call('a','group_remove',{id:group,memberId:'c'});await reject(call('c','read',{id:group}),404);
await call('b','group_leave',{id:group});await reject(call('b','read',{id:group}),404);
await reject(call('g','resolve_share',{id:direct,messageId:song.messageId}),404);
assert.ok(data.Message.every(m=>!Object.hasOwn(m,'audio_url')));
console.log('PUBLIC Messages actor: auth, requests, idempotency, scoped reads, privacy, groups, reactions, edit/delete, reports, typing, receipts, and public-only sharing passed.');
