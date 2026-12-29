import { Actor, ActorError } from 'base44:runtime/actors';
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.72';

// Shared discussion state for one permanent, public Moment. The caller never
// receives raw entity rows or reaction identities. Expiring/protected media,
// Notes and text/GIF moderation remain on the original service.
const fail=(status,message)=>{throw new ActorError(status,message);};
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
const requestId=id=>typeof id==='string'&&/^[A-Za-z0-9-]{8,100}$/.test(id);
const statusOf=e=>Number(e?.response?.status??e?.status??0);
const rows=page=>{if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;fail(503,'Discussion could not be confirmed.');};
const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
const emojiPattern=/^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*|[\u{1F3F4}][\u{E0020}-\u{E007E}]+\u{E007F})$/u;
const oneEmoji=value=>typeof value==='string'&&value.length<=80&&[...segmenter.segment(value)].length===1&&emojiPattern.test(value);
const emojiComment=value=>typeof value==='string'&&value.length<=1000&&!!value.trim()&&[...segmenter.segment(value)].every(({segment})=>/^\s+$/u.test(segment)||emojiPattern.test(segment));
const allowed={
 react:['action','id','emoji'],
 comments:['action','id','offset'],
 replies:['action','id','parent_id','offset'],
 comment:['action','id','body','request_id','parent_id'],
 delete_comment:['action','id','comment_id']
};
const unsupported='Use the regular Moments discussion service for this content.';
class UnsupportedDiscussion extends Error {}
const permanent=p=>p&&(p.lifetime===undefined||p.lifetime===null||p.lifetime==='keep')&&(!p.expires_at||Number.isFinite(Date.parse(p.expires_at))&&Date.parse(p.expires_at)>Date.now())&&Array.isArray(p.media)&&p.media.every(item=>item&&!item.file_uri);
const offsetOf=v=>v===undefined?0:Number.isSafeInteger(v)&&v>=0&&v<=100000?v:fail(422,'Invalid discussion page.');
const get=async(entity,id)=>entity.get(id).catch(e=>{if(statusOf(e)===404)return null;throw e;});
async function all(entity,query){
 const result=[];let cursor;
 for(let page=0;page<100;page++){
  const next=await entity.filter(query,{limit:500,...(cursor?{cursor}:{})});
  result.push(...rows(next));
  if(Array.isArray(next)||!next.has_more)return result;
  if(!next.next_cursor||next.next_cursor===cursor)fail(503,'Discussion could not be confirmed.');
  cursor=next.next_cursor;
 }
 fail(503,'Discussion could not be confirmed.');
}
function reactionState(post,uid,blocked){
 const choices=new Map((post.liker_ids||[]).filter(id=>validId(id)&&!blocked.has(id)).map(id=>[id,'❤️']));
 for(const row of post.emoji_reactions||[])if(validId(row?.user_id)&&!blocked.has(row.user_id)&&oneEmoji(row.emoji))choices.set(row.user_id,row.emoji);
 const counts=new Map();
 for(const emoji of choices.values())counts.set(emoji,(counts.get(emoji)||0)+1);
 const mine=choices.get(uid)||'';
 return {liked:mine==='❤️',like_count:counts.get('❤️')||0,reactions:{mine,total:choices.size,counts:[...counts].map(([emoji,count])=>({emoji,count}))}};
}

export default class PublicMomentDiscussion extends Actor {
 static callable=['interact'];
 handleConnect(connection){connection.reject(4003,'Use an authenticated discussion action.');}
 async interact(d,context){
  try{return await this.performDiscussion(d,context);}
  catch(error){if(error instanceof UnsupportedDiscussion)return {nativeUnsupported:true};throw error;}
 }
 async performDiscussion(d,{identity,request}){
  if(identity?.type!=='authenticated'||!validId(identity.userId))fail(401,'Sign in to join Moments.');
  if(!d||Array.isArray(d)||typeof d!=='object'||!Object.hasOwn(allowed,d.action)||!validId(d.id)||Object.keys(d).some(key=>!allowed[d.action].includes(key)))fail(422,'Choose a valid Moment discussion action.');
  const uid=identity.userId,scoped=createClientFromRequest(request),s=this.client.asServiceRole.entities;
  const current=async()=>{const me=await scoped.auth.me();if(me?.id!==uid||me.disabled||me.is_blocked)fail(403,'Account unavailable.');return me;};
  const blocks=async()=>new Set((await all(s.Block,{$or:[{user_id:uid},{blocked_user_id:uid}]})).map(row=>row.user_id===uid?row.blocked_user_id:row.user_id));
  let me=await current(),blocked=await blocks();
  const personCache=new Map();
  const lookupPerson=async id=>{
   if(!validId(id)||blocked.has(id))return null;
   const [user,profileRows]=await Promise.all([get(s.User,id),s.PublicProfile.filter({user_id:id,visible:true},'-updated_date',1)]);
   const profile=rows(profileRows)[0];
   if(user?.id!==id||user.disabled||user.is_blocked||profile?.user_id!==id||profile.visible!==true)return null;
   const badge=user.role==='admin'?'admin':user.creator_role==='artist'?'artist':user.creator_role==='uploader'?'uploader':null;
   return {user_id:id,display_name:profile.display_name?.trim()||profile.username?.trim()||profile.full_name?.trim()||'PUBLIC listener',username:profile.username||'',avatar_url:profile.avatar_url||'',avatar_preset:profile.avatar_preset||'',avatar_video_url:profile.avatar_video_url||'',avatar_gif_url:profile.avatar_gif_url||'',profile_badge:badge,moment_badge:user.friends_family_badge?'friends_family':badge,is_artist:badge==='artist',friends_family_badge:user.friends_family_badge===true};
  };
  const person=id=>{if(!personCache.has(id))personCache.set(id,lookupPerson(id));return personCache.get(id);};
  const post=async()=>{
   const value=await get(s.Moment,d.id);
   if(value?.id!==d.id||value.status!=='published'||!await person(value.user_id))fail(404,'Moment unavailable.');
   if(!permanent(value))throw new UnsupportedDiscussion(unsupported);
   return value;
  };
  let target=await post();
  const verify=async()=>{
   me=await current();blocked=await blocks();personCache.clear();
   const fresh=await post();
   if(fresh.user_id!==target.user_id)fail(404,'Moment unavailable.');
   return fresh;
  };
  if(d.action==='react'){
   if(target.user_id===uid)fail(403,'React to someone else’s Moment.');
   if(d.emoji!==''&&!oneEmoji(d.emoji))fail(422,'Choose one emoji from the picker.');
   for(let attempt=0;attempt<5;attempt++){
    target=await verify();
    const before=reactionState(target,uid,blocked);
    if(before.reactions.mine===d.emoji)return before;
    const custom=(target.emoji_reactions||[]).filter(row=>row.user_id!==uid);
    if(d.emoji&&d.emoji!=='❤️')custom.push({user_id:uid,emoji:d.emoji});
    const revision=crypto.randomUUID();
    // Same compare-and-set revision as the existing function, preventing
    // concurrent reaction choices from overwriting other listeners' choices.
    const gate={id:target.id,status:'published',lifetime:{$ne:'24h'},...(typeof target.reaction_revision==='string'&&target.reaction_revision?{reaction_revision:target.reaction_revision}:{$or:[{reaction_revision:{$exists:false}},{reaction_revision:null},{reaction_revision:''}]})};
    await s.Moment.updateMany(gate,{$set:{emoji_reactions:custom,reaction_revision:revision},...(d.emoji==='❤️'?{$addToSet:{liker_ids:uid}}:{$pull:{liker_ids:uid}})});
    const confirmed=await verify(),state=reactionState(confirmed,uid,blocked);
    if(state.reactions.mine===d.emoji)return state;
   }
   fail(409,'Reactions changed. Please try again.');
  }
  const isComment=c=>c?.moment_id===target.id&&c.status==='published'&&!c.note_owner&&!c.note_key&&validId(c.id)&&validId(c.user_id);
  const parent=async id=>{
   if(!validId(id))fail(404,'Comment unavailable.');
   const row=await get(s.MomentComment,id);
   if(!isComment(row)||row.parent_id||!await person(row.user_id))fail(404,'Comment unavailable.');
   return row;
  };
  const canDelete=c=>me.role==='admin'||c.user_id===uid||target.user_id===uid;
  const present=async c=>{
   if(!isComment(c))return null;
   const author=await person(c.user_id);
   return author?{id:c.id,body:typeof c.body==='string'?c.body:'',gif_id:typeof c.gif_id==='string'&&/^[a-zA-Z0-9]{1,64}$/.test(c.gif_id)?c.gif_id:'',created_date:c.created_date,author:{...author,moment_comment_id:c.id},can_delete:canDelete(c)}:null;
  };
  if(d.action==='comments'||d.action==='replies'){
   const root=d.action==='replies'?await parent(d.parent_id):null;
   let cursor=offsetOf(d.offset),hasMore=true;
   const items=[];
   // Scan a bounded window, preserving offset for skipped/blocked records.
   for(let batch=0;batch<6;batch++){
    const page=rows(await s.MomentComment.filter({moment_id:target.id,status:'published',...(root?{parent_id:root.id}:{})},root?'created_date':'-created_date',50,cursor));
    let complete=false;
    // Resolve only public author data for visible, matching discussion rows.
    const eligible=page.filter(c=>isComment(c)&&(root?c.parent_id===root.id:!c.parent_id)&&!blocked.has(c.user_id));
    const projected=new Map();
    for(let i=0;i<eligible.length;i+=5){
     const group=await Promise.all(eligible.slice(i,i+5).map(present));
     for(const row of group)if(row)projected.set(row.id,row);
    }
    for(const c of page){
     const row=projected.get(c.id);
     if(row&&items.length===20){complete=true;break;}
     if(row)items.push(row);
     cursor++;
    }
    if(complete)break;
    if(page.length<50){hasMore=false;break;}
   }
   // Root comments expose only a visible-reply flag, not raw reply rows.
   if(!root&&items.length){
    const replyRows=await all(s.MomentComment,{moment_id:target.id,status:'published',parent_id:{$in:items.map(row=>row.id)}});
    const seen=new Set();
    for(const reply of replyRows){
     if(!isComment(reply)||seen.has(reply.parent_id)||!await person(reply.user_id))continue;
     seen.add(reply.parent_id);
    }
    for(const item of items)item.has_replies=seen.has(item.id);
   }
   await verify();
   // Re-check block and profile state at response time; never expose a row
   // if its author became hidden during this request.
   const visible=[];
   for(let i=0;i<items.length;i+=5){
    for(const item of await Promise.all(items.slice(i,i+5).map(async item=>await person(item.author.user_id)?item:null)))if(item)visible.push(item);
   }
   if(root)await parent(root.id);
   await current();
   return {items:visible,has_more:hasMore,next_offset:cursor};
  }
  if(d.action==='comment'){
   // The regular service still moderates arbitrary text and verifies GIFs.
   if(!emojiComment(d.body))throw new UnsupportedDiscussion(unsupported);
   if(!requestId(d.request_id))fail(422,'Please retry your comment.');
   if(!await person(uid))fail(422,'Finish setting up your public profile before commenting.');
   const root=d.parent_id===undefined?null:await parent(d.parent_id),body=d.body.trim(),parentId=root?.id||'';
   const matches=c=>isComment(c)&&c.user_id===uid&&c.request_id===d.request_id&&c.body===body&&(c.parent_id||'')===parentId&&!c.gif_id;
   const prior=async()=>rows(await s.MomentComment.filter({user_id:uid,moment_id:target.id,request_id:d.request_id},'-created_date',20));
   let rowsBefore=await prior(),existing=rowsBefore.filter(c=>c.status==='published'),created;
   if(rowsBefore.length&&!existing.length||existing.some(c=>!matches(c)))fail(409,'This comment was already submitted.');
   if(!existing.length){
    if(rows(await s.MomentComment.filter({user_id:uid,created_date:{$gte:new Date(Date.now()-60000).toISOString()}},'-created_date',20)).length>=20)fail(429,'Give it a moment, then try again.');
    await verify();if(root)await parent(root.id);
    if(!await person(uid))fail(403,'Account unavailable.');
    // Serialize same-room writes with request-id confirmation; do not make an
    // optimistic local post or accept a supplied user or moderation state.
    created=await s.MomentComment.create({moment_id:target.id,user_id:uid,body,parent_id:parentId,request_id:d.request_id,status:'published'});
    if(!matches(created))fail(503,'Comment was not confirmed.');
   }
   try{await verify();if(root)await parent(root.id);if(!await person(uid))fail(403,'Account unavailable.');}
   catch(error){if(created&&matches(created))await s.MomentComment.update(created.id,{status:'deleted',body:'',gif_id:''});throw error;}
   existing=(await prior()).filter(c=>c.status==='published');
   if(!existing.length||!existing.every(matches))fail(503,'Comment was not confirmed.');
   const ordered=[...existing].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
   for(const duplicate of ordered.slice(1))await s.MomentComment.update(duplicate.id,{status:'deleted',body:'',gif_id:''});
   return {success:true};
  }
  if(d.action==='delete_comment'){
   if(!validId(d.comment_id))fail(404,'Comment unavailable.');
   const c=await get(s.MomentComment,d.comment_id);
   if(!isComment(c)||!canDelete(c))fail(403,'Comment access denied.');
   await verify();
   const fresh=await get(s.MomentComment,c.id);
   if(!isComment(fresh)||!canDelete(fresh))fail(403,'Comment access denied.');
   await s.MomentComment.update(fresh.id,{status:'deleted',body:'',gif_id:''});
   const confirmed=await get(s.MomentComment,fresh.id);
   if(confirmed?.status!=='deleted')fail(503,'Comment removal was not confirmed.');
   return {success:true};
  }
  fail(422,'Choose a valid discussion action.');
 }
}
