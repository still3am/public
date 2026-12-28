import {Actor, ActorError} from 'base44:runtime/actors';
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.72';

// PUBLIC Messages: the actor is a first-party, authenticated data service.
// It never trusts a room id, sender, role, message snapshot, or attachment
// metadata supplied by the browser. Private reads and writes are scoped here.
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const fail=(status,message)=>{throw new ActorError(status,message);};
const rows=page=>{if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;fail(503,'Could not confirm message data.');};
const list=v=>Array.isArray(v)?v:[];
const unique=v=>[...new Set(v)];
const str=(v,n=2000)=>typeof v==='string'?v.slice(0,n):'';
const clean=(v,n=2000)=>str(v,n).trim();
const now=()=>new Date().toISOString();
const timestamp=v=>{const d=Date.parse(v||'');return Number.isFinite(d)?d:0;};
const json=v=>{try{const o=JSON.parse(v||'{}');return o&&typeof o==='object'&&!Array.isArray(o)?o:{};}catch{return {};}};
const personId=p=>p?.user_id;
const statusOf=e=>Number(e?.status??e?.response?.status??e?.statusCode??0);
const reactionsAllowed=['❤️','👍','😂','🔥','😢','‼️','❓','👎'];
const policies=['requests','following','mutual','off'];
const member=(chat,uid)=>chat?.dm_enabled===true&&list(chat.participant_ids).includes(uid);
const invited=(chat,uid)=>chat.is_group&&list(chat.invited_ids).includes(uid);
const active=chat=>list(chat.participant_ids).filter(id=>!list(chat.invited_ids).includes(id));
const directPeer=(chat,uid)=>chat.is_self===true?uid:list(chat.participant_ids).find(id=>id!==uid);
const audience=(message,uid)=>message?.sender_id===uid||message?.recipient_id===uid||list(message?.recipient_ids).includes(uid);
const audienceQuery=uid=>({$or:[{sender_id:uid},{recipient_id:uid},{recipient_ids:uid}]});
const escaped=q=>q.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&');
const safeCover=v=>{if(typeof v!=='string'||v.length>2048)return '';if(/^\/(?:avatars|banners|covers)\/[A-Za-z0-9._-]+$/.test(v))return v;try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}};
const person=p=>({id:p.user_id,display_name:clean(p.display_name||p.full_name||p.username,80)||'PUBLIC listener',username:clean(p.username,32),avatar_url:safeCover(p.avatar_url),avatar_preset:clean(p.avatar_preset,100),avatar_gif_url:safeCover(p.avatar_gif_url),is_public_admin:p.is_public_admin===true,is_artist:p.is_artist===true,creator_role:p.creator_role==='uploader'?'uploader':p.creator_role==='artist'?'artist':'',friends_family_badge:p.friends_family_badge===true});
const reactionMap=m=>Object.fromEntries(Object.entries({...((m.sender_reaction&&m.sender_id)?{[m.sender_id]:m.sender_reaction}:{}),...((m.recipient_reaction&&m.recipient_id)?{[m.recipient_id]:m.recipient_reaction}:{}),...json(m.reactions)}).filter(([id,emoji])=>validId(id)&&reactionsAllowed.includes(emoji)));
const messageSummary=m=>clean(m?.text,160)||(m?.share_kind==='playlist'?'Shared a playlist':m?.share_kind==='album'?'Shared an album':m?.share_kind==='moment'?'Shared a Moment':m?.track_id?'Shared a song':m?.media_type?'Shared an attachment':'Message');
const artistKey=v=>String(v||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
const albumKey=(artist,title)=>JSON.stringify([artistKey(artist),String(title||'').trim().replace(/\s+/g,' ').toLowerCase()]);
const firstArtist=v=>String(v||'').split(/\s*(?:,|&|;|\/| x |[\[(]?\b(?:feat(?:uring)?\.?|ft\.?)\s+)\s*/i)[0]?.trim();

export default class PublicMessages extends Actor {
 static callable=['request'];
 handleConnect(conn){conn.reject(4003,'Use authenticated Messages calls.');}
 async request(args,{identity,request}){
  try{
   if(identity?.type!=='authenticated'||!validId(identity.userId))fail(401,'Sign in to use Messages.');
   if(!args||typeof args!=='object'||Array.isArray(args)||typeof args.action!=='string')fail(400,'Choose a Messages action.');
   const uid=identity.userId,scoped=createClientFromRequest(request),db=this.client.asServiceRole.entities;
   const current=async()=>{
    const me=await scoped.auth.me().catch(e=>{if([401,403].includes(statusOf(e)))fail(401,'Sign in to use Messages.');throw e;});
    if(me?.id!==uid||me.disabled||me.is_blocked)fail(403,'This account cannot use Messages.');
    return me;
   };
   const me=await current();
   const get=async(entity,id)=>{
    if(!validId(id))return null;
    const row=await db[entity].get(id).catch(e=>{if(statusOf(e)===404)return null;throw e;});
    return row?.id===id?row:null;
   };
   const profile=async(id)=>{
    if(!validId(id))return null;
    const r=rows(await db.PublicProfile.filter({user_id:id},'-updated_date',1))[0];
    return r?.user_id===id&&r.visible===true?r:null;
   };
   const denySet=async(ids)=>{
    const peers=unique(ids.filter(id=>validId(id)&&id!==uid));
    if(!peers.length)return new Set();
    const denied=new Set();
    // Bounded batches keep large inboxes from exhausting native list limits.
    for(let i=0;i<peers.length;i+=80){
     const batch=peers.slice(i,i+80);
     const page=await db.Block.filter({$or:[{user_id:uid,blocked_user_id:{$in:batch}},{blocked_user_id:uid,user_id:{$in:batch}}]},'-created_date',500);
     const blockRows=rows(page);
     if(blockRows.length>=500||page?.has_more)fail(503,'Could not confirm privacy permissions.');
     for(const b of blockRows){
      if(b.user_id===uid&&batch.includes(b.blocked_user_id))denied.add(b.blocked_user_id);
      if(b.blocked_user_id===uid&&batch.includes(b.user_id))denied.add(b.user_id);
     }
    }
    return denied;
   };
   const blocked=async(id)=>(await denySet([id])).has(id);
   const availablePeer=async(id)=>{
    if(!validId(id)||id===uid)fail(404,'This listener is unavailable.');
    const [p,u,b]=await Promise.all([profile(id),get('User',id),blocked(id)]);
    if(!p||!u||u.disabled||u.is_blocked||b)fail(404,'This listener is unavailable.');
    return p;
   };
   const peopleFor=async(ids)=>{
    const all=unique(ids.filter(validId)),out=new Map();
    for(let i=0;i<all.length;i+=80){
     const batch=all.slice(i,i+80);
     const result=rows(await db.PublicProfile.filter({user_id:{$in:batch}},'-updated_date',250));
     const seen=new Set();
     for(const p of result){if(batch.includes(personId(p))&&!seen.has(personId(p))){seen.add(personId(p));if(p.visible===true)out.set(personId(p),person(p));}}
    }
    return out;
   };
   const preference=async(id)=>{
    const pref=rows(await db.MessagePreference.filter({user_id:id},'-updated_date',1))[0];
    return pref?.user_id===id&&policies.includes(pref.policy)?pref.policy:'requests';
   };
   const follows=async(target)=>{
    const [out,back]=await Promise.all([
     db.Follow.filter({follower_id:uid,following_id:target},'-created_date',1),
     db.Follow.filter({follower_id:target,following_id:uid},'-created_date',1)
    ]);
    return {out:rows(out).some(x=>x.follower_id===uid&&x.following_id===target),back:rows(back).some(x=>x.follower_id===target&&x.following_id===uid)};
   };
   const permission=async(target,p)=>{
    const [f,policy]=await Promise.all([follows(target),preference(target)]);
    if(policy==='off'||policy==='following'&&!f.back||policy==='mutual'&&!(f.out&&f.back))fail(403,'This listener is not accepting new messages from you.');
    return f.out&&f.back&&p.profile_private!==true?'accepted':'pending';
   };
   const checkChat=async(id,{allowBlocked=false}={})=>{
    const chat=await get('Conversation',id);
    if(!member(chat,uid)||!list(chat.participant_ids).every(validId)||list(chat.participant_ids).length>20)fail(404,'Conversation unavailable.');
    if(chat.is_self===true?chat.is_group||chat.participant_ids.length!==1||chat.participant_ids[0]!==uid:!chat.is_group&&(chat.participant_ids.length!==2||new Set(chat.participant_ids).size!==2))fail(404,'Conversation unavailable.');
    if(!allowBlocked&&(await denySet(chat.participant_ids)).size)fail(404,'Conversation unavailable.');
    return chat;
   };
   const canInteract=chat=>{
    if(invited(chat,uid)||chat.dm_status==='declined')fail(403,'This conversation is not active.');
    if(chat.dm_status!=='accepted'&&!chat.is_group)fail(403,'Accept the message request first.');
   };
   // Compare-and-swap metadata updates preserve concurrent pin/mute/read and group membership changes.
   const change=async(id,compute,{allowInvited=false,allowBlocked=false}={})=>{
    for(let attempt=0;attempt<6;attempt++){
     const chat=await checkChat(id,{allowBlocked});
     if(invited(chat,uid)&&!allowInvited)fail(403,'Accept the group invitation first.');
     const patch=await compute(chat);
     if(!Object.keys(patch).length)return chat;
     const rev=crypto.randomUUID(),before=chat.group_revision;
     const match=before==null?{$or:[{group_revision:{$exists:false}},{group_revision:null}]}:{group_revision:before};
     const operations=[...list(chat.group_operations).slice(-31),rev];
     await db.Conversation.updateMany({id,...match},{$set:{...patch,group_revision:rev,group_operations:operations}});
     const saved=await get('Conversation',id);
     if(saved&&list(saved.group_operations).includes(rev))return saved;
    }
    fail(409,'The conversation changed. Try again.');
   };
   const updatePreview=async(id,unarchive=false)=>change(id,async chat=>{
    const latest=rows(await db.Message.filter({conversation_id:id},'-created_date',1))[0];
    if(latest?.conversation_id!==id)return {};
    if(timestamp(chat.last_message_at)>timestamp(latest.created_date)&&chat.last_sender_id)return {};
    return {last_message_text:chat.is_group?'Group message':messageSummary(latest),last_message_at:latest.created_date||now(),last_sender_id:latest.sender_id,
      ...(unarchive&&latest.sender_id===uid?{archived_ids:list(chat.archived_ids).filter(person=>person===uid||!audience(latest,person))}:{})};
   });
   const chatProjection=(chat,people,last,unread=false)=>{
    const isInvited=invited(chat,uid),peer=directPeer(chat,uid),isGroup=chat.is_group===true;
    const fallback=id=>({id,display_name:'PUBLIC listener',username:'',avatar_url:''});
    const visibleIds=isInvited?[uid,chat.dm_requester].filter(validId):list(chat.participant_ids);
    const memberPeople=unique(visibleIds).map(id=>people.get(id)||fallback(id));
    return {id:chat.id,is_group:isGroup,is_self:chat.is_self===true,group_name:isGroup?clean(chat.group_name,80)||'Group':undefined,
     participant_ids:visibleIds,invited_ids:isInvited?[uid]:list(chat.invited_ids),admin_ids:isInvited?[]:list(chat.admin_ids),
     dm_status:chat.dm_status||'pending',dm_requester:chat.dm_requester,peer:isGroup?null:chat.is_self?{...(people.get(uid)||fallback(uid)),display_name:'Saved for later',username:''}:(people.get(peer)||fallback(peer)),
     members:isGroup?memberPeople:undefined,invited:isInvited,pinned:list(chat.pinned_ids).includes(uid),
     archived:list(chat.archived_ids).includes(uid),muted:list(chat.muted_ids).includes(uid),
     last_message_text:isInvited?'Group invitation':last?messageSummary(last):isGroup?'Group conversation':clean(chat.last_message_text,160),
     last_message_at:isInvited?chat.created_date:last?.created_date||chat.last_message_at||chat.created_date,
     last_sender_id:last?.sender_id||(!isGroup?chat.last_sender_id:''),
     background:isInvited?{type:'none'}:['none','preset','color','gradient'].includes(chat.background?.type)?{type:chat.background.type,...(typeof chat.background.value==='string'?{value:chat.background.value.slice(0,1024)}:{})}:{type:'none'},
     unread:!list(chat.muted_ids).includes(uid)&&unread};
   };
   const allChats=async(offset=0)=>{
    const chatPage=await db.Conversation.filter({participant_ids:uid,dm_enabled:true},'-last_message_at',101,offset);
    const chats=rows(chatPage).filter(c=>member(c,uid)&&list(c.participant_ids).every(validId)&&list(c.participant_ids).length<=20);
    const denied=await denySet(chats.flatMap(c=>c.participant_ids));
    return {chats:chats.slice(0,100).filter(c=>!c.participant_ids.some(id=>denied.has(id))&&
      (c.is_group||c.is_self===true&&c.participant_ids.length===1&&c.participant_ids[0]===uid||!c.is_self&&c.participant_ids.length===2&&new Set(c.participant_ids).size===2)),nextOffset:rows(chatPage).length>100?offset+100:null};
   };
   const inbox=async(onlyCount=false)=>{
    const offset=onlyCount?0:Number.isSafeInteger(args.offset)&&args.offset>=0?Math.min(1000,args.offset):0;
    const pageOfChats=await allChats(offset);let chats=pageOfChats.chats;const {nextOffset}=pageOfChats;
    const ids=chats.filter(c=>!invited(c,uid)).map(c=>c.id);
    const messages=ids.length?rows(await db.Message.filter({$and:[{conversation_id:{$in:ids}},audienceQuery(uid)]},'-created_date',300)).filter(m=>ids.includes(m.conversation_id)&&audience(m,uid)):[];
    const byChat=new Map();
    for(const m of messages){if(!byChat.has(m.conversation_id))byChat.set(m.conversation_id,m);}
    // Merely opening a profile's Message button must not send an empty request.
    chats=chats.filter(c=>c.is_group||c.dm_requester===uid||byChat.has(c.id)||!!c.last_sender_id);
    const directIds=chats.filter(c=>!c.is_group).map(c=>c.id);
    const unreadRows=directIds.length?rows(await db.Message.filter({conversation_id:{$in:directIds},recipient_id:uid,read:{$ne:true}},'-created_date',300)):[];
    const unreadDirect=new Set(unreadRows.filter(m=>directIds.includes(m.conversation_id)&&m.recipient_id===uid&&!m.read).map(m=>m.conversation_id));
    const needsAttention=c=>{
     if(c.is_self||list(c.muted_ids).includes(uid)||c.dm_status==='declined')return false;
     if(invited(c,uid)||(!c.is_group&&c.dm_status==='pending'&&c.dm_requester!==uid))return true;
     const last=byChat.get(c.id);
     if(c.is_group)return !!last&&last.sender_id!==uid&&timestamp(last.created_date)>timestamp(json(c.group_reads)[uid]);
     return unreadDirect.has(c.id);
    };
    if(onlyCount)return {count:chats.filter(needsAttention).length};
    const people=await peopleFor(chats.flatMap(c=>c.participant_ids));
    return {conversations:chats.map(c=>chatProjection(c,people,byChat.get(c.id),needsAttention(c))).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||timestamp(b.last_message_at)-timestamp(a.last_message_at)),count:chats.filter(needsAttention).length,nextOffset};
   };
   const action=args.action==='group_mute'?'mute':args.action;
   if(action==='inbox'||action==='badge'){const result=await inbox(action==='badge');await current();return result;}
   if(action==='preferences')return {policy:await preference(uid)};
   if(action==='blocked_list'){
    const records=rows(await db.Block.filter({user_id:uid},'-created_date',100)).filter(b=>b.user_id===uid&&validId(b.blocked_user_id));
    const ids=unique(records.map(b=>b.blocked_user_id)),people=await peopleFor(ids);return {people:ids.map(id=>people.get(id)||{id,display_name:'PUBLIC listener',username:'',avatar_url:''})};
   }
   if(action==='set_preferences'){
    if(!policies.includes(args.policy))fail(422,'Choose a valid privacy setting.');
    const found=rows(await db.MessagePreference.filter({user_id:uid},'-updated_date',10)).filter(p=>p.user_id===uid);
    await current();
    if(found.length)await db.MessagePreference.update(found[0].id,{policy:args.policy});
    else await db.MessagePreference.create({user_id:uid,policy:args.policy});
    if(await preference(uid)!==args.policy)fail(503,'Privacy setting was not confirmed.');
    return {policy:args.policy};
   }
   if(action==='contacts'||action==='search_people'){
    let ids=[];
    if(action==='contacts'){
     const offset=Number.isSafeInteger(args.offset)&&args.offset>=0?Math.min(args.offset,500):0;
     const [out,back]=await Promise.all([db.Follow.filter({follower_id:uid},'-created_date',51,offset),db.Follow.filter({following_id:uid},'-created_date',51,offset)]);
     ids=unique([...rows(out).filter(f=>f.follower_id===uid).slice(0,50).map(f=>f.following_id),...rows(back).filter(f=>f.following_id===uid).slice(0,50).map(f=>f.follower_id)]).filter(id=>validId(id)&&id!==uid);
     const [people,denied]=await Promise.all([peopleFor(ids),denySet(ids)]);return {people:ids.filter(id=>people.has(id)&&!denied.has(id)).map(id=>people.get(id)),nextOffset:rows(out).length>50||rows(back).length>50?offset+50:null};
    }
    const query=clean(args.query,60).replace(/^@/,'');
    if(query.length<2)return {people:[]};
    // Escape every metacharacter; bounded exact substring search, public identity only.
    const found=rows(await db.PublicProfile.filter({visible:true,$or:[{username:{$regex:escaped(query),$options:'i'}},{display_name:{$regex:escaped(query),$options:'i'}}]},'-updated_date',30));
    ids=unique(found.map(personId)).filter(id=>validId(id)&&id!==uid);
    const [people,denied]=await Promise.all([peopleFor(ids),denySet(ids)]);
    return {people:ids.filter(id=>people.has(id)&&!denied.has(id)).map(id=>people.get(id))};
   }
   if(action==='start_self'){
    const key='self:'+uid;
    const read=async()=>rows(await db.Conversation.filter({dm_key:key,is_self:true,dm_enabled:true},'created_date',10)).filter(c=>member(c,uid)&&!c.is_group&&c.participant_ids.length===1&&c.participant_ids[0]===uid);
    let existing=await read();if(existing.length)return {id:existing[0].id};
    await current();await db.Conversation.create({dm_enabled:true,dm_key:key,is_self:true,participant_ids:[uid],participant_names:[clean(me.display_name||me.full_name,80)||'PUBLIC listener'],dm_requester:uid,dm_status:'accepted',last_message_at:now(),last_message_text:''});
    existing=await read();if(!existing.length)fail(503,'Saved conversation was not confirmed.');return {id:existing[0].id};
   }
   if(action==='start'){
    const target=args.recipientId,p=await availablePeer(target);
    const pair=[uid,target].sort(),key=pair.join(':');
    const lookup=async()=>{const exact=c=>c?.dm_enabled===true&&!c.is_group&&!c.is_self&&list(c.participant_ids).length===2&&pair.every(id=>c.participant_ids.includes(id));const canonical=rows(await db.Conversation.filter({dm_key:key,dm_enabled:true},'created_date',30)).filter(exact);if(canonical.length)return canonical;return rows(await db.Conversation.filter({$and:[{dm_enabled:true,is_group:{$ne:true}},{participant_ids:pair[0]},{participant_ids:pair[1]}]},'created_date',30)).filter(exact);};
    const existing=await lookup();if(existing.length){await current();return {id:existing[0].id};}
    const recent=rows(await db.Conversation.filter({dm_requester:uid,created_date:{$gte:new Date(Date.now()-3600000).toISOString()}},'-created_date',25));
    if(recent.length>=25)fail(429,'Please wait before starting another conversation.');
    const state=await permission(target,p);await availablePeer(target);await current();
    const created=await db.Conversation.create({dm_enabled:true,dm_key:key,participant_ids:pair,participant_names:pair.map(id=>id===uid?clean(me.display_name||me.full_name,80)||'PUBLIC listener':person(p).display_name),dm_requester:uid,dm_status:state,last_message_at:now(),last_message_text:''});
    if(!validId(created?.id)||!member(created,uid))fail(503,'Conversation creation was not confirmed.');
    try{await availablePeer(target);}catch(e){await db.Conversation.delete(created.id).catch(()=>{});throw e;}
    const confirmed=await lookup();if(!confirmed.length)fail(503,'Conversation creation was not confirmed.');
    // Never remove an older conversation containing messages. Select the canonical oldest pair.
    return {id:confirmed[0].id};
   }
   if(action==='create_group'){
    const ids=list(args.memberIds),name=clean(args.name,81);
    if(!uuid(args.requestId)||!name||name.length>80||ids.length<2||ids.length>19||new Set(ids).size!==ids.length||ids.some(id=>!validId(id)||id===uid))fail(422,'Choose a group name and 2–19 listeners.');
    const key='group:'+uid+':'+args.requestId;
    const old=rows(await db.Conversation.filter({dm_key:key,is_group:true},'created_date',1))[0];
    if(old&&member(old,uid))return {id:old.id};
    const recent=rows(await db.Conversation.filter({dm_requester:uid,created_date:{$gte:new Date(Date.now()-3600000).toISOString()}},'-created_date',25));
    if(recent.length>=25)fail(429,'Please wait before starting another conversation.');
    const profiles=[];
    for(const id of ids){const p=await availablePeer(id);await permission(id,p);profiles.push(p);}
    await current();
    const chat=await db.Conversation.create({dm_enabled:true,dm_key:key,is_group:true,group_name:name,participant_ids:[uid,...ids],participant_names:[clean(me.display_name||me.full_name,80)||'PUBLIC listener',...profiles.map(p=>person(p).display_name)],admin_ids:[uid],invited_ids:ids,dm_status:'accepted',dm_requester:uid,last_message_at:now(),last_message_text:'Group invitation',last_sender_id:uid});
    if(!validId(chat?.id)||!member(chat,uid))fail(503,'Group creation was not confirmed.');
    if((await denySet(ids)).size){await db.Conversation.delete(chat.id).catch(()=>{});fail(403,'One of these listeners is unavailable.');}
    return {id:chat.id};
   }
   if(action==='block'||action==='unblock'){
    const target=args.targetId;
    if(!validId(target)||target===uid)fail(422,'Choose another listener.');
    const exists=rows(await db.Block.filter({user_id:uid,blocked_user_id:target},'-created_date',100)).filter(r=>r.user_id===uid&&r.blocked_user_id===target);
    await current();
    if(action==='block'){
     if(!await get('User',target))fail(404,'Listener unavailable.');
     if(!exists.length)await db.Block.create({user_id:uid,blocked_user_id:target});
    }else for(const b of exists)await db.Block.delete(b.id);
    const check=rows(await db.Block.filter({user_id:uid,blocked_user_id:target},'-created_date',1)).some(r=>r.user_id===uid&&r.blocked_user_id===target);
    if(check!==(action==='block'))fail(503,'Block state was not confirmed.');
    return {blocked:check};
   }

   // Resolve only existing approved public catalog items. Never attach an
   // audio URL, protected file URI, private playlist, or actual Moment media.
   const verifyShare=async(input,recipientIds=[])=>{
    if(!input||typeof input!=='object'||Array.isArray(input)||!['track','album','playlist','moment'].includes(input.kind)||!validId(input.ref))fail(422,'Choose a PUBLIC item to share.');
    const kind=input.kind,ref=input.ref;let card,owner;
    if(kind==='track'||kind==='album'){
     const song=await get('Track',ref);
     if(!song||song.is_published!==true||song.approval_status!=='approved'||song.library_status==='private')fail(404,'Only approved public songs can be shared.');
     owner=song.uploader_id;
     if(kind==='track')card={kind,ref,title:clean(song.title,180)||'Song',subtitle:clean(song.artist||song.uploader_name,160),cover:safeCover(song.cover_art_url),route:'/track/'+ref};
     else{
      const album=validId(song.album_id)?await get('Album',song.album_id):null;
      const title=clean(song.album_name||song.album_title||song.album||album?.title,180),artist=clean(song.album_artist||album?.artisan||firstArtist(song.artist),180);
      if(!title||!artist)fail(404,'This album is unavailable.');
      const key=albumKey(artist,title);
      if(input.key!==undefined&&input.key!==key)fail(422,'This song does not belong to that album.');
      card={kind,ref,key,title,subtitle:artist,cover:safeCover(album?.cover_art_url||song.cover_art_url),route:'/album/'+encodeURIComponent(key)};
     }
    }else if(kind==='playlist'){
     const p=await get('Playlist',ref);
     if(!p||p.is_public!==true)fail(404,'Private playlists cannot be shared.');
     owner=p.creator_id;card={kind,ref,title:clean(p.name,180)||'Playlist',subtitle:'PUBLIC playlist',cover:safeCover(p.cover_art_url),route:'/playlist/'+ref};
    }else{
     const moment=await get('Moment',ref);
     if(!moment||moment.status!=='published'||(moment.lifetime==='24h'&&timestamp(moment.expires_at)<=Date.now()))fail(404,'This Moment is no longer available.');
     owner=moment.user_id;
     const p=await profile(owner);
     if(!p||p.profile_private===true)fail(404,'This Moment is not public.');
     // No caption, media URL, private upload reference, or song excerpt.
     card={kind,ref,title:'PUBLIC Moment',subtitle:'Open in Moments',cover:'',route:'/moments/'+ref};
    }
    if(validId(owner)){
     if(owner!==uid&&await blocked(owner))fail(404,'This item is unavailable.');
     const peers=unique(recipientIds.filter(id=>validId(id)&&id!==owner&&id!==uid));
     if(peers.length){
      const denied=rows(await db.Block.filter({$or:[{user_id:owner,blocked_user_id:{$in:peers}},{blocked_user_id:owner,user_id:{$in:peers}}]},'-created_date',1));
      if(denied.length)fail(403,'This item cannot be shared with everyone in the conversation.');
     }
    }
    return card;
   };
   if(action==='share_preview')return {share:await verifyShare(args.share)};
   if(action==='search_music'){
    const q=clean(args.query,80);
    if(q.length<2)return {songs:[]};
    const result=rows(await db.Track.filter({is_published:true,approval_status:'approved',$or:[{title:{$regex:escaped(q),$options:'i'}},{artist:{$regex:escaped(q),$options:'i'}}]},'-created_date',35));
    const denied=await denySet(result.map(t=>t.uploader_id));
    return {songs:result.filter(t=>validId(t.id)&&t.is_published===true&&t.approval_status==='approved'&&t.library_status!=='private'&&!denied.has(t.uploader_id)).map(t=>({kind:'track',ref:t.id,title:clean(t.title,180),subtitle:clean(t.artist||t.uploader_name,160),cover:safeCover(t.cover_art_url),route:'/track/'+t.id}))};
   }
   const id=args.id;
   if(!validId(id))fail(422,'Choose a conversation.');
   const leaveAction=action==='group_leave'||action==='group_remove'||action==='group_respond'&&args.accept===false;
   let chat=await checkChat(id,{allowBlocked:leaveAction});
   const peer=directPeer(chat,uid);
   const findMessage=async(messageId)=>{
    if(!validId(messageId))fail(422,'Choose a message.');
    const m=await get('Message',messageId);
    if(!m||m.conversation_id!==id||!audience(m,uid))fail(404,'Message unavailable.');
    return m;
   };
   const messageProjection=(m,people,original)=>{
    const mDeleted=m.deleted===true;
    let share=null;
    if(!mDeleted){
     const saved=json(m.share_snapshot),legacy=json(m.track);
     const kind=m.share_kind|| (m.track_id?'track':'');
     const ref=m.share_ref||m.track_id;
     if(validId(ref)&&['track','album','playlist','moment'].includes(kind)){
      const title=kind==='moment'?'PUBLIC Moment':clean(saved.title||legacy.title,180)||'Shared '+kind;
      share={kind,ref,title,subtitle:kind==='moment'?'Open in Moments':clean(saved.subtitle||legacy.artist,160),cover:kind==='moment'?'':safeCover(saved.cover||legacy.cover_art_url)};
     }
    }
    const quote=original&&audience(original,uid)&&original.conversation_id===id?{id:original.id,sender_name:people.get(original.sender_id)?.display_name||'PUBLIC listener',text:original.deleted?'Message removed':messageSummary(original)}:m.reply_to_id?{id:m.reply_to_id,text:'Original message unavailable'}:null;
    return {id:m.id,conversation_id:id,sender_id:m.sender_id,recipient_id:m.recipient_id||'',created_date:m.created_date||'',updated_date:m.updated_date||'',sender:people.get(m.sender_id)||{id:m.sender_id,display_name:clean(m.sender_name,80)||'PUBLIC listener'},
     text:mDeleted?'':str(m.text),deleted:mDeleted,edited:!mDeleted&&m.edited===true,read:m.read===true,seen_count:chat.is_group?active(chat).filter(p=>p!==m.sender_id&&audience(m,p)&&timestamp(json(chat.group_reads)[p])>=timestamp(m.created_date)).length:undefined,share,quote,
     legacy_attachment:!mDeleted&&!share&&m.media_type?clean(m.media_type,20):'',reactions:mDeleted?{}:reactionMap(m),send_request_id:m.sender_id===uid?clean(m.send_request_id,36):''};
   };
   if(action==='group_respond'){
    if(!chat.is_group||typeof args.accept!=='boolean')fail(422,'Choose accept or decline.');
    await current();
    const saved=await change(id,c=>{
     if(!invited(c,uid)){if(args.accept&&active(c).includes(uid))return {};fail(409,'The invitation is no longer pending.');}
     if(args.accept)return {invited_ids:list(c.invited_ids).filter(x=>x!==uid),group_reads:JSON.stringify({...json(c.group_reads),[uid]:now()}),last_message_text:'Group conversation',...(!active(c).length?{admin_ids:[uid]}:{})};
     return {invited_ids:list(c.invited_ids).filter(x=>x!==uid),participant_ids:list(c.participant_ids).filter(x=>x!==uid),participant_names:list(c.participant_names).filter((_,i)=>c.participant_ids[i]!==uid)};
    },{allowInvited:true,allowBlocked:!args.accept});
    return {ok:true,accepted:args.accept&&!invited(saved,uid)};
   }
   if(action==='respond'){
    if(chat.is_self||chat.is_group||typeof args.accept!=='boolean'||chat.dm_requester===uid)fail(403,'Only the recipient can respond to this request.');
    await current();
    const saved=await change(id,c=>{
     if(c.dm_requester===uid||c.is_group)fail(403,'Only the recipient can respond.');
     if(c.dm_status===(args.accept?'accepted':'declined'))return {};
     if(c.dm_status!=='pending')fail(409,'The request is no longer pending.');
     return {dm_status:args.accept?'accepted':'declined'};
    });
    return {ok:true,status:saved.dm_status};
   }
   if(action==='set_background'){
    canInteract(chat);const background=args.background;
    if(!background||typeof background!=='object'||Array.isArray(background)||Object.keys(background).some(k=>!['type','value'].includes(k)))fail(422,'Choose a conversation theme.');
    const presets=['sky','water','aurora','dawn','sunset','dusk','flow'];
    const valid=background.type==='none'&&background.value===undefined||background.type==='preset'&&presets.includes(background.value)||background.type==='color'&&typeof background.value==='string'&&/^#[0-9a-f]{6}$/i.test(background.value);
    const g=background.type==='gradient'?json(background.value):{};
    const gradient=background.type==='gradient'&&Array.isArray(g.colors)&&g.colors.length>=1&&g.colors.length<=5&&g.colors.every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c))&&['flow','still'].includes(g.motion)&&Number.isFinite(g.speed)&&g.speed>=.35&&g.speed<=1.6;
    if(!valid&&!gradient)fail(422,'Choose a valid conversation theme.');
    const saved=await change(id,()=>({background}));return {ok:true,background:saved.background};
   }
   if(['pin','mute','archive'].includes(action)){
    if(typeof args.enabled!=='boolean')fail(422,'Choose a setting.');
    const field=({pin:'pinned_ids',mute:'muted_ids',archive:'archived_ids'})[action];
    const c=await change(id,current=>({[field]:unique([...list(current[field]).filter(x=>x!==uid),...(args.enabled?[uid]:[])])}),{allowInvited:true});
    return {ok:list(c[field]).includes(uid)===args.enabled};
   }
   if(chat.is_group&&['group_update','group_invite','group_remove','group_admin','group_leave'].includes(action)){
    if(action!=='group_leave')canInteract(chat);
    const target=args.memberId,groupName=clean(args.name,81);
    let targetProfile;
    if(action==='group_invite'){
     targetProfile=await availablePeer(target);await permission(target,targetProfile);
    }
    const changed=await change(id,c=>{
     const pending=list(c.invited_ids),members=list(c.participant_ids),admins=list(c.admin_ids);
     if(action!=='group_leave'&&(!admins.includes(uid)||invited(c,uid)))fail(403,'Only a group admin can do that.');
     if(action==='group_update'){
      if(!groupName||groupName.length>80)fail(422,'Give the group a name up to 80 characters.');
      return {group_name:groupName};
     }
     if(action==='group_invite'){
      if(members.includes(target))return {};
      if(members.length>=20)fail(422,'This group is full.');
      return {participant_ids:[...members,target],participant_names:[...list(c.participant_names),person(targetProfile).display_name],invited_ids:[...pending,target],last_message_text:'Group conversation'};
     }
     if(action==='group_admin'){
      if(!active(c).includes(target)||target===uid)fail(422,'Choose another active member.');
      return {admin_ids:unique([...admins,target])};
     }
     const remove=action==='group_leave'?uid:target;
     if(!validId(remove))fail(422,'Choose a member.');
     if(!members.includes(remove))return {};
     const remaining=members.filter(x=>x!==remove),nextAdmins=admins.filter(x=>x!==remove);
     if(!nextAdmins.length){const next=remaining.find(x=>!pending.includes(x));if(next)nextAdmins.push(next);}
     return {participant_ids:remaining,participant_names:list(c.participant_names).filter((_,i)=>members[i]!==remove),invited_ids:pending.filter(x=>x!==remove),admin_ids:nextAdmins,muted_ids:list(c.muted_ids).filter(x=>x!==remove),pinned_ids:list(c.pinned_ids).filter(x=>x!==remove),archived_ids:list(c.archived_ids).filter(x=>x!==remove)};
    },{allowInvited:action==='group_leave',allowBlocked:action==='group_leave'||action==='group_remove'});
    return {ok:true,id:changed.id};
   }
   if(action==='read'||action==='history'||action==='shared'){
    if(invited(chat,uid)){const people=await peopleFor([chat.dm_requester,uid]);return {chat:chatProjection(chat,people,null,true),messages:[],nextCursor:null,typing:[]};}
    if(args.cursor!=null&&(typeof args.cursor!=='string'||!args.cursor||args.cursor.length>8192))fail(422,'Choose a valid history page.');
    if(action==='history'&&!args.cursor)fail(422,'Choose a valid history page.');
    const mediaFilter={media_type:{$in:['image','video']},media_url:{$exists:true,$nin:['',null]}};
    const musicFilter={$or:[{share_kind:{$in:['track','album','playlist','moment']}},{track_id:{$exists:true,$nin:['',null]}}]};
    if(action==='shared'&&args.kind!==undefined&&!['music','media','photos','gifs','all'].includes(args.kind))fail(422,'Choose shared music or media.');
    const shareOnly=action==='shared'?{$and:[{deleted:{$ne:true}},...(args.kind==='media'||args.kind==='photos'||args.kind==='gifs'?[mediaFilter]:args.kind==='all'?[{$or:[musicFilter,mediaFilter]}]:[musicFilter])]}:null;
    const query={$and:[{conversation_id:id},audienceQuery(uid),...(shareOnly?[shareOnly]:[])]};
    const page=await db.Message.filter(query,args.cursor&&action!=='read'?{cursor:args.cursor,limit:50}:{sort:'-created_date',limit:50});
    const result=rows(page);
    // Never trust an opaque cursor or a partial client-side membership filter.
    if(result.some(m=>m.conversation_id!==id||!audience(m,uid)))fail(403,'History is unavailable.');
    if(action==='shared'&&result.some(m=>m.deleted||!(['media','photos','gifs'].includes(args.kind)?m.media_url&&['image','video'].includes(m.media_type):args.kind==='all'?m.share_ref||m.track_id||m.media_url:m.share_ref||m.track_id)))fail(403,'This shared items page is unavailable.');
    const replyIds=unique(result.map(m=>m.reply_to_id).filter(validId));
    const originals=replyIds.length?rows(await db.Message.filter({$and:[{conversation_id:id,id:{$in:replyIds}},audienceQuery(uid)]},'-created_date',50)).filter(m=>m.conversation_id===id&&audience(m,uid)&&replyIds.includes(m.id)):[];
    const originalMap=new Map(originals.map(m=>[m.id,m]));
    const people=await peopleFor([...chat.participant_ids,...result.map(m=>m.sender_id),...originals.map(m=>m.sender_id)]);
    const others=active(chat).filter(x=>x!==uid);
    let typing=[];
    if(action==='read'&&chat.dm_status==='accepted'&&others.length){
     const types=rows(await db.MessageTyping.filter({conversation_id:id,user_id:{$in:others}},'-updated_at',40));
     const seen=new Set();typing=types.filter(t=>{if(t.conversation_id!==id||!others.includes(t.user_id)||seen.has(t.user_id))return false;seen.add(t.user_id);const age=Date.now()-timestamp(t.updated_at);return t.typing===true&&age>=-1000&&age<6000;}).map(t=>people.get(t.user_id)?.display_name||'Someone');
    }
    await current();chat=await checkChat(id);
    if(invited(chat,uid))fail(403,'Accept the invitation before reading messages.');
    return {chat:chatProjection(chat,people,result[0],false),messages:result.slice().reverse().map(m=>messageProjection(m,people,originalMap.get(m.reply_to_id))),nextCursor:typeof page?.next_cursor==='string'?page.next_cursor:null,typing};
   }
   if(action==='mark_read'){
    if(invited(chat,uid))fail(403,'Accept the invitation first.');
    const ids=unique(list(args.messageIds));if(!ids.length)return {ok:true};
    if(ids.length>100||ids.some(x=>!validId(x)))fail(422,'Choose valid messages.');
    const found=rows(await db.Message.filter({$and:[{id:{$in:ids},conversation_id:id},audienceQuery(uid)]},'-created_date',100)).filter(m=>m.conversation_id===id&&ids.includes(m.id)&&audience(m,uid));
    if(chat.is_group){
     const newest=found.reduce((v,m)=>timestamp(m.created_date)>timestamp(v)?m.created_date:v,'');
     if(newest)await change(id,c=>{const reads=json(c.group_reads);return timestamp(reads[uid])>=timestamp(newest)?{}:{group_reads:JSON.stringify({...reads,[uid]:newest})};});
    }else{
     const unread=found.filter(m=>m.recipient_id===uid&&!m.read).map(m=>m.id);
     if(unread.length)await db.Message.updateMany({id:{$in:unread},conversation_id:id,recipient_id:uid,read:{$ne:true}},{$set:{read:true}});
    }
    return {ok:true};
   }
   if(action==='typing'){
    if(chat.is_self)return {ok:true};canInteract(chat);if(typeof args.typing!=='boolean')fail(422,'Invalid typing state.');
    const found=rows(await db.MessageTyping.filter({conversation_id:id,user_id:uid},'-updated_at',1))[0];
    // Skip redundant low-value churn within a short window.
    if(found?.conversation_id===id&&found.user_id===uid&&found.typing===args.typing&&Date.now()-timestamp(found.updated_at)<3000)return {ok:true};
    const patch={typing:args.typing,updated_at:now(),recipient_ids:active(chat).filter(x=>x!==uid)};
    if(found?.conversation_id===id&&found.user_id===uid)await db.MessageTyping.update(found.id,patch);
    else if(args.typing)await db.MessageTyping.create({conversation_id:id,user_id:uid,...patch});
    return {ok:true};
   }
   if(action==='open_media'){
    const m=await findMessage(args.messageId);if(invited(chat,uid)||m.deleted||!['image','video'].includes(m.media_type)||!m.media_url)fail(404,'Attachment unavailable.');
    if(m.media_type==='image'&&/^https:\/\/media\.giphy\.com\/media\/[A-Za-z0-9]+\/giphy\.gif$/.test(m.media_url))return {url:m.media_url,type:'image'};
    // Only platform-verified private file handles are signed, for this recipient and fifteen minutes.
    if(/^[a-z][a-z0-9+.-]*:/i.test(m.media_url)||m.media_url.length>2048)fail(404,'Attachment unavailable.');
    const signed=await this.client.asServiceRole.integrations.Core.CreateFileSignedUrl({file_uri:m.media_url,expires_in:900});
    if(!signed?.signed_url?.startsWith('https://'))fail(503,'Attachment service unavailable.');
    await current();await checkChat(id);return {url:signed.signed_url,type:m.media_type};
   }
   if(action==='resolve_share'){
    const m=await findMessage(args.messageId);if(invited(chat,uid)||m.deleted)fail(404,'Shared item unavailable.');
    const saved=json(m.share_snapshot);
    return {share:await verifyShare({kind:m.share_kind||(m.track_id?'track':''),ref:m.share_ref||m.track_id,...(saved.key?{key:saved.key}:{})})};
   }
   if(action==='report'){
    const m=await findMessage(args.messageId);
    const reason=clean(args.reason,1501);
    if(invited(chat,uid)||m.sender_id===uid||!validId(m.sender_id)||reason.length<3||reason.length>1500)fail(422,'Tell us why you are reporting this message.');
    // Report only the selected message to moderators, not the conversation.
    const existing=rows(await db.Report.filter({reporter_id:uid,target_type:'user',target_id:m.sender_id,status:'pending'},'-created_date',30));
    const marker='[PUBLIC message '+m.id+']';
    if(existing.some(r=>typeof r.reason==='string'&&r.reason.startsWith(marker)))return {ok:true};
    await db.Report.create({reporter_id:uid,target_type:'user',target_id:m.sender_id,status:'pending',reason:marker+' '+reason+'\nReported message: '+messageSummary(m)});
    return {ok:true};
   }
   if(action==='edit'||action==='delete_message'||action==='react'){
    const m=await findMessage(args.messageId);
    if(invited(chat,uid))fail(403,'Accept the invitation first.');
    if(action!=='react'&&m.sender_id!==uid)fail(403,'You can only change your own messages.');
    if(action==='delete_message'){
     if(!m.deleted){
      await db.Message.update(m.id,{deleted:true,text:'',track_id:'',track:'',share_kind:'',share_ref:'',share_snapshot:'',media_url:'',media_type:'',reply_to_id:'',reply_preview:'',reactions:'',sender_reaction:'',recipient_reaction:''});
      await db.Message.updateMany({conversation_id:id,reply_to_id:m.id},{$set:{reply_preview:''}});
     }
     await updatePreview(id);return {ok:true};
    }
    if(m.deleted)fail(404,'Message unavailable.');
    canInteract(chat);
    if(action==='edit'){
     if(typeof args.text!=='string'||args.text.length>2000||(!args.text.trim()&&!m.track_id&&!m.share_ref&&!m.media_type))fail(422,'Write a message up to 2000 characters.');
     await db.Message.update(m.id,{text:args.text.trim(),edited:true});
     await updatePreview(id);return {ok:true};
    }
    if(args.emoji!==''&&!reactionsAllowed.includes(args.emoji))fail(422,'Choose a reaction.');
    for(let attempt=0;attempt<6;attempt++){
     const latest=await findMessage(m.id);if(latest.deleted)fail(404,'Message unavailable.');
     const reactions=reactionMap(latest);
     if(args.emoji)reactions[uid]=args.emoji;else delete reactions[uid];
     const pre=latest.reactions==null?{$or:[{reactions:{$exists:false}},{reactions:null}]}:{reactions:latest.reactions};
     const patch={reactions:JSON.stringify(reactions),...(latest.sender_id===uid?{sender_reaction:args.emoji}:latest.recipient_id===uid?{recipient_reaction:args.emoji}:{})};
     await db.Message.updateMany({id:m.id,conversation_id:id,...pre},{$set:patch});
     const saved=await findMessage(m.id);
     if((reactionMap(saved)[uid]||'')===args.emoji)return {ok:true,reactions:reactionMap(saved),messageId:m.id};
    }
    fail(409,'Reaction changed. Try again.');
   }
   if(action!=='send')fail(404,'This Messages action is unavailable.');
   if(invited(chat,uid)||chat.dm_status==='declined')fail(403,'This conversation is not active.');
   if(typeof args.text!=='string'||args.text.length>2000||!uuid(args.requestId)||(!args.text.trim()&&!args.share&&!args.media))fail(422,'Write a message or choose an attachment.');
   if(args.replyId&&!validId(args.replyId))fail(422,'Choose a valid reply.');
   if(args.media&&(!['image','video'].includes(args.media.type)||typeof args.media.uri!=='string'||!args.media.uri.trim()||args.media.uri.length>2048||/^[a-z][a-z0-9+.-]*:/i.test(args.media.uri)||args.share))fail(422,'Choose a valid photo or video.');
   const text=args.text.trim();
   const previous=async()=>rows(await db.Message.filter({conversation_id:id,sender_id:uid,send_request_id:args.requestId},'created_date',20)).filter(m=>m.conversation_id===id&&m.sender_id===uid&&m.send_request_id===args.requestId);
   const old=await previous();
   if(old.length){
    const prior=old[0],kind=prior.share_kind||(prior.track_id?'track':''),ref=prior.share_ref||prior.track_id||'';
    if(prior.deleted||prior.text!==text||(prior.reply_to_id||'')!==(args.replyId||'')||kind!==(args.share?.kind||'')||ref!==(args.share?.ref||'')||(prior.media_url||'')!==(args.media?.uri||'')||(prior.media_type||'')!==(args.media?.type||''))fail(409,'This send request already belongs to another message.');
    await updatePreview(id);return {ok:true,messageId:prior.id};
   }
   if(!chat.is_group&&chat.dm_status!=='accepted'){
    if(chat.dm_status!=='pending'||chat.dm_requester!==uid)fail(403,'Accept the message request first.');
    if(rows(await db.Message.filter({conversation_id:id},'-created_date',1)).length)fail(403,'Wait for this listener to accept your message request.');
    const p=await availablePeer(peer);await permission(peer,p);
   }
   const recent=rows(await db.Message.filter({sender_id:uid,created_date:{$gte:new Date(Date.now()-60000).toISOString()}},'-created_date',25));
   if(recent.length>=25)fail(429,'Slow down, then send again.');
   if(!chat.is_group&&!chat.is_self)await availablePeer(peer);
   const recipients=active(chat).filter(x=>x!==uid);
   if(chat.is_group&&!recipients.length)fail(403,'Wait for someone to accept the group invitation.');
   if(chat.is_group&&recipients.length){const users=rows(await db.User.filter({id:{$in:recipients}},'-created_date',20));if(recipients.some(x=>!users.some(u=>u.id===x&&!u.disabled&&!u.is_blocked)))fail(403,'A group member is unavailable.');}
   const shared=args.share?await verifyShare(args.share,recipients):null;
   if(args.media){const signed=await scoped.integrations.Core.CreateFileSignedUrl({file_uri:args.media.uri,expires_in:60});if(!signed?.signed_url?.startsWith('https://'))fail(422,'Could not verify your attachment.');}
   const reply=args.replyId?await findMessage(args.replyId):null;
   if(reply?.deleted)fail(404,'The original message was removed.');
   // Re-check membership, requests, and blocks immediately before commit.
   await current();const fresh=await checkChat(id);
   if(invited(fresh,uid)||fresh.dm_status==='declined'||!fresh.is_group&&fresh.dm_status!=='accepted'&&fresh.dm_requester!==uid)fail(403,'Conversation unavailable.');
   if(fresh.dm_status==='pending'){
    const reserved=await change(id,async c=>{
     if(c.dm_status==='accepted')return {};
     if(c.dm_status!=='pending'||c.dm_requester!==uid||rows(await db.Message.filter({conversation_id:id},'-created_date',1)).length)fail(403,'Wait for the request to be accepted.');
     if(c.pending_send_id&&c.pending_send_id!==args.requestId&&Date.now()-timestamp(c.pending_send_at)<300000)fail(409,'Your first request is still being sent. Retry that draft.');
     return {pending_send_id:args.requestId,pending_send_at:now()};
    });
    if(reserved.dm_status!=='accepted'&&reserved.pending_send_id!==args.requestId)fail(409,'Your first request is still being sent.');
   }
   const actual=active(fresh).filter(x=>x!==uid);
   if(actual.length!==recipients.length||!actual.every(x=>recipients.includes(x)))fail(409,'Group membership changed. Try again.');
   // Immutable sender and exact active recipients; no caller-supplied identity.
   const created=await db.Message.create({conversation_id:id,sender_id:uid,recipient_id:chat.is_group?'':peer,recipient_ids:chat.is_group?actual:[],
     sender_name:clean(me.display_name||me.full_name,80)||'PUBLIC listener',text,send_request_id:args.requestId,read:chat.is_self===true,
     ...(shared?{share_kind:shared.kind,share_ref:shared.ref,share_snapshot:JSON.stringify(shared),...(shared.kind==='track'?{track_id:shared.ref,track:JSON.stringify({title:shared.title,artist:shared.subtitle,cover_art_url:shared.cover})}:{})}:{}),
     ...(args.media?{media_type:args.media.type,media_url:args.media.uri}:{}),
     ...(reply?{reply_to_id:reply.id,reply_preview:JSON.stringify({sender_name:clean(reply.sender_name,80),text:messageSummary(reply)})}:{})});
   if(!validId(created?.id)||created.conversation_id!==id||created.sender_id!==uid)fail(503,'Message was not confirmed.');
   try{
    const confirmed=await checkChat(id);
    if(invited(confirmed,uid)||confirmed.dm_status==='declined'||active(confirmed).filter(x=>x!==uid).sort().join(':')!==actual.slice().sort().join(':'))fail(409,'Group membership changed.');
   }catch(error){await db.Message.delete(created.id).catch(()=>{});throw error;}
   const matches=await previous();if(!matches.length)fail(503,'Message was not confirmed.');
   const canonical=matches[0];
   // Idempotency on lost responses; delete only duplicate records of this exact sender/request.
   for(const duplicate of matches.slice(1)){
    if(duplicate.text===canonical.text&&(duplicate.share_ref||'')===(canonical.share_ref||'')&&(duplicate.reply_to_id||'')===(canonical.reply_to_id||''))await db.Message.delete(duplicate.id).catch(error=>{if(statusOf(error)!==404)throw error;});
   }
   await updatePreview(id,true);return {ok:true,messageId:canonical.id};
  }catch(error){
   const status=statusOf(error);
   if(error instanceof ActorError)throw error;
   if([400,401,403,404,409,422,429].includes(status))fail(status,status===429?'Please slow down and try again.':'Messages request could not be completed.');
   fail(503,'Messages are temporarily unavailable. Your draft is safe.');
  }
 }
}
