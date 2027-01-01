import {eligibleSongMomentTrack,validSongMomentId,validateSongMomentInput,projectAuthorizedSongMoments,songMomentReactionBuckets,isSongMomentQuickComment} from './songMoments.js';
export class SongMomentError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new SongMomentError(status,message);};
const statusOf=error=>Number(error?.response?.status??error?.status??0);
const rows=page=>{if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;fail(503,'Song Moments could not be confirmed.');};
const get=async(entity,id)=>entity.get(id).catch(e=>{if(statusOf(e)===404)return null;throw e;});
const fields={list:['action','track_id'],create:['action','input'],remove:['action','track_id','moment_id'],report:['action','track_id','moment_id','reason']};
const newest=(a,b)=>String(b.created_date||'').localeCompare(String(a.created_date||''))||String(a.id).localeCompare(String(b.id));
const canonical=group=>[...group].sort((a,b)=>String(a.created_date||'').localeCompare(String(b.created_date||''))||String(a.id).localeCompare(String(b.id)))[0];
const sameInput=(r,input,uid)=>r.author_id===uid&&r.track_id===input.track_id&&r.request_id===input.request_id&&r.kind===input.kind&&r.timestamp_ms===input.timestamp_ms&&r.bucket_ms===input.bucket_ms&&r.emoji===input.emoji&&r.body===input.body&&['published','private'].includes(r.status)&&(r.kind==='reaction'||r.moderation_status==='approved');
// Keep pagination bounded and fail closed if complete audience state cannot
// be established. SDK object pagination is not inferred from a full array.
async function all(entity,query,cap=4000){
 const out=[],seen=new Set(),limit=500;
 for(let skip=0;skip<cap;skip+=limit){
  const page=rows(await entity.filter(query,'id',Math.min(limit,cap-skip),skip));
  if(page.some(row=>!validSongMomentId(row?.id)||seen.has(row.id)))fail(503,'Song Moments could not be confirmed.');
  for(const row of page){seen.add(row.id);out.push(row);}
  if(page.length<Math.min(limit,cap-skip))return out;
 }
 fail(503,'This audience is too large to confirm. Please try again later.');
}
export async function executeSongMoment({scoped,service,uid,moderate},d){
 if(!validSongMomentId(uid))fail(401,'Sign in first.');
 if(!d||typeof d!=='object'||Array.isArray(d)||!Object.hasOwn(fields,d.action)||Object.keys(d).some(k=>!fields[d.action].includes(k)))fail(422,'Invalid Song Moments action.');
 const current=async()=>{const me=await scoped.auth.me();if(me?.id!==uid)fail(401,'Account changed.');if(me.disabled||me.is_blocked)fail(403,'Account unavailable.');return me;};
 await current();
 const entity=service.SongMoment;
 const verifyOwn=(r,tid)=>r&&validSongMomentId(r.id)&&r.author_id===uid&&r.track_id===tid;
 if(d.action==='remove'){
  if(!validSongMomentId(d.track_id)||!validSongMomentId(d.moment_id))fail(422,'Invalid Song Moment.');
  const row=await get(entity,d.moment_id);
  if(!verifyOwn(row,d.track_id))fail(404,'Song Moment unavailable.');
  if(row.status==='deleted')return {success:true};
  await current();
  // Remove only the caller's content. Keep an empty tombstone for replay and
  // rate checks; account and track deletion must erase these records too.
  const query={track_id:row.track_id,author_id:uid,status:{$in:['published','private']},...(row.kind==='reaction'?{kind:'reaction',bucket_ms:row.bucket_ms}:{kind:'comment',request_id:row.request_id})};
  await entity.updateMany(query,{$set:{status:'deleted',emoji:'',body:''}});
  const residual=rows(await entity.filter(query,'id',1));
  const confirmed=await get(entity,row.id);
  await current();
  if(residual.length||!verifyOwn(confirmed,d.track_id)||confirmed.status!=='deleted')fail(503,'Song Moment removal was not confirmed.');
  return {success:true};
 }
 const tid=d.action==='create'?d.input?.track_id:d.track_id;
 if(!validSongMomentId(tid))fail(422,'Invalid song.');
 const blocked=async()=>new Set((await all(service.Block,{$or:[{user_id:uid},{blocked_user_id:uid}]})).flatMap(row=>row.user_id===uid?[row.blocked_user_id]:row.blocked_user_id===uid?[row.user_id]:[]));
 let hidden=await blocked();
 const freshTrack=async()=>{
  const track=await get(service.Track,tid);
  if(!eligibleSongMomentTrack(track,tid)||hidden.has(track.uploader_id))fail(404,'Song Moments are unavailable on this song.');
  return track;
 };
 let track=await freshTrack();
 const visiblePerson=async id=>{
  if(!validSongMomentId(id)||hidden.has(id))return null;
  const [person,pages]=await Promise.all([get(service.User,id),service.PublicProfile.filter({user_id:id},'-updated_date',1)]);
  const profile=rows(pages)[0];
  if(person?.id!==id||person.disabled||person.is_blocked||profile?.user_id!==id||profile.visible!==true||profile.profile_private===true)return null;
  return {display_name:String(profile.display_name||profile.username||'PUBLIC listener').slice(0,100),username:String(profile.username||'').slice(0,100),avatar_url:typeof profile.avatar_url==='string'&&profile.avatar_url.startsWith('https://')?profile.avatar_url:'',user_id:id};
 };
 // Private profiles may record their own timed activity. A distinct stored
 // status keeps it self-only even after the profile goes public or an old reader runs.
 const postingStatus=async()=>{
  const profile=rows(await service.PublicProfile.filter({user_id:uid},'-updated_date',1))[0];
  if(profile?.user_id!==uid||profile.visible!==true)return null;
  return profile.profile_private===false?'published':'private';
 };
 const followedViewer=async()=>{
  const graph=await all(service.Follow,{following_id:uid});
  return new Set(graph.filter(r=>r.following_id===uid&&validSongMomentId(r.follower_id)).map(r=>r.follower_id));
 };
 if(d.action==='report'){
  const reason=d.reason;
  if(!validSongMomentId(d.moment_id)||!['Harassment','Spam','Privacy concern','Other inappropriate content'].includes(reason))fail(422,'Choose a report reason.');
  const row=await get(entity,d.moment_id);
  if(row?.track_id!==tid||row.author_id===uid||row.status!=='published')fail(404,'Song Moment unavailable.');
  const verify=async()=>{
   await current();hidden=await blocked();track=await freshTrack();
   const follows=await followedViewer(),person=await visiblePerson(row.author_id);
   const fresh=await get(entity,row.id);
   if(!person||!projectAuthorizedSongMoments([fresh],{track,viewerId:uid,authorsWhoFollowViewer:follows,visibleAuthors:new Set([row.author_id]),blockedIds:hidden}).length)fail(404,'Song Moment unavailable.');
  };
  await verify();
  const query={reporter_id:uid,target_type:'song_moment',target_id:row.id,track_id:tid,status:'pending'};
  const previous=rows(await service.Report.filter(query,'-created_date',1));
  if(previous.length)return {success:true};
  const recent=rows(await service.Report.filter({reporter_id:uid,created_date:{$gte:new Date(Date.now()-60000).toISOString()}},'-created_date',5));
  if(recent.length>=5)fail(429,'Please wait a minute before reporting again.');
  await verify();
  await service.Report.create({...query,reason});
  if(!rows(await service.Report.filter(query,'-created_date',1)).length)fail(503,'Report was not confirmed.');
  return {success:true};
 }
 if(d.action==='list'){
  // Only read records by the caller or authors who follow the caller. We never
  // return a global list or exact engagement from people outside this audience.
  const follows=await followedViewer(),authors=[...new Set([uid,...follows])].filter(id=>!hidden.has(id));
  let recent=[];
  for(let i=0;i<authors.length;i+=100){
   const group=authors.slice(i,i+100);
   const page=rows(await entity.filter({track_id:tid,author_id:{$in:group},$or:[{status:'published'},{status:'private',author_id:uid}]},'-created_date',100));
   recent.push(...page.filter(r=>r.track_id===tid&&group.includes(r.author_id)));
  }
  recent=[...new Map(recent.sort(newest).map(r=>[r.id,r])).values()].slice(0,100);
  // Re-check audience, current user and current track immediately before
  // projection; a changed block/follow/profile never exposes an earlier row.
  await current();hidden=await blocked();track=await freshTrack();
  const nowFollows=await followedViewer(),candidates=[...new Set(recent.map(r=>r.author_id))].filter(id=>id===uid||nowFollows.has(id)&&!hidden.has(id));
  const publicProfiles=new Map();
  for(let i=0;i<candidates.length;i+=5){const people=await Promise.all(candidates.slice(i,i+5).map(visiblePerson));for(const person of people)if(person)publicProfiles.set(person.user_id,person);}
  const scope=await postingStatus();
  await current();hidden=await blocked();track=await freshTrack();
  const finalFollows=await followedViewer();
  const items=projectAuthorizedSongMoments(recent,{track,viewerId:uid,authorsWhoFollowViewer:finalFollows,visibleAuthors:new Set(publicProfiles.keys()),blockedIds:hidden}).map(row=>({...row,author:publicProfiles.get(row.author_id)||null}));
  return {items,buckets:songMomentReactionBuckets(items),coverage:'recent_authorized',has_more:recent.length===100,posting_visibility:scope==='private'?'private':scope==='published'?'followed':null};
 }
 const input=validateSongMomentInput(d.input,track.duration_seconds);
 if(!input)fail(422,'Choose a valid timestamp and reaction or comment.');
 const visibility=await postingStatus();
 if(!visibility)fail(403,'An active profile is required to post a Song Moment.');
 const reply=row=>({success:true,id:row.id,visibility:row.status==='private'?'private':'followed'});
 const byRequest={author_id:uid,request_id:input.request_id};
 const priorRequest=async()=>rows(await entity.filter(byRequest,'created_date',20));
 let prior=await priorRequest();
 if(prior.length){
  if(!prior.every(row=>sameInput(row,input,uid)))fail(409,'This request was already used. Make a new selection.');
  return {...reply(canonical(prior)),replayed:true};
 }
 const quotaRows=rows(await entity.filter({author_id:uid,created_date:{$gte:new Date(Date.now()-60000).toISOString()}},'-created_date',30));
 const last10=quotaRows.filter(r=>Date.parse(r.created_date)>=Date.now()-10000).length;
 if(quotaRows.length>=30||last10>=5)fail(429,'Give it a moment, then try again.');
 const reactionQuery=input.kind==='reaction'?{author_id:uid,track_id:tid,kind:'reaction',bucket_ms:input.bucket_ms,status:{$in:['published','private']}}:null;
 if(reactionQuery){
  const existing=rows(await entity.filter(reactionQuery,'created_date',20));
  if(existing.length)fail(409,'You already reacted around this time. Remove your reaction to choose another.');
 }else if(!isSongMomentQuickComment(input.body)){
  if(typeof moderate!=='function')fail(503,'Comment moderation is temporarily unavailable. Your draft was not posted.');
  // The caller cannot supply approval; this is the existing server moderation
  // integration and may legitimately be unavailable when provider quota is out.
  if(await moderate(input.body)!==true)fail(422,'This comment cannot be posted. Try rewording it.');
 }
 await current();hidden=await blocked();track=await freshTrack();
 if(await postingStatus()!==visibility||!validateSongMomentInput(d.input,track.duration_seconds))fail(409,'This song or your profile changed.');
 prior=await priorRequest();
 if(prior.length){if(!prior.every(row=>sameInput(row,input,uid)))fail(409,'This request was already used.');return {...reply(canonical(prior)),replayed:true};}
 const clearOwn=async id=>{if(!validSongMomentId(id))return;await entity.updateMany({id,author_id:uid,track_id:tid,status:{$in:['published','private']}},{$set:{status:'deleted',emoji:'',body:''}});};
 let saved;
 try{saved=await entity.create({...input,author_id:uid,status:visibility,moderation_status:input.kind==='comment'?'approved':'not_required'});}
 catch(error){
  prior=await priorRequest();
  if(!prior.length||!prior.every(row=>sameInput(row,input,uid)))throw error;
  if(prior.some(row=>row.status!==visibility)){
   // A lost response must never silently turn a private attempt into a social post.
   if(visibility==='private')for(const row of prior)if(row.status==='published')await clearOwn(row.id);
   fail(409,'This song or your profile changed.');
  }
 }
 try{
  if(saved&&(!validSongMomentId(saved.id)||!sameInput(saved,input,uid)||saved.status!==visibility))fail(503,'Song Moment was not confirmed.');
  await current();hidden=await blocked();track=await freshTrack();
  if(await postingStatus()!==visibility||!validateSongMomentInput(d.input,track.duration_seconds))fail(409,'This song or your profile changed.');
  prior=await priorRequest();
  if(!prior.length||!prior.every(row=>sameInput(row,input,uid)))fail(409,'Song Moment could not be confirmed.');
  // Deterministic reconciliation limits duplicate rows from concurrent calls,
  // without suggesting the non-transactional database is a unique constraint.
  const competing=reactionQuery?rows(await entity.filter(reactionQuery,'created_date',20)):prior;
  if(!competing.length)fail(503,'Song Moment was not confirmed.');
  const chosen=canonical(competing);
  if(!sameInput(chosen,input,uid)||chosen.status!==visibility){if(saved)await clearOwn(saved.id);fail(409,'A reaction already exists at this point.');}
  for(const duplicate of competing)if(duplicate.id!==chosen.id&&duplicate.author_id===uid)await clearOwn(duplicate.id);
  const confirmed=await get(entity,chosen.id);await current();
  if(!confirmed||!sameInput(confirmed,input,uid)||confirmed.status!==visibility)fail(503,'Song Moment was not confirmed.');
  return reply(chosen);
 }catch(error){if(saved)await clearOwn(saved.id);throw error;}
}
