// Canonical song engagement. Actors and the legacy HTTP functions share this
// implementation. Only server-verified callers and existing entity permissions
// authorize a change; no client can set a counter or another listener's ID.
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
const validKey=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{8,100}$/.test(id);
const statusOf=e=>Number(e?.response?.status??e?.status??e?.statusCode??0);
const integer=n=>Number.isSafeInteger(n)&&n>=0?n:0;
export class EngagementError extends Error{
 constructor(status,message){super(message);this.status=status;}
}
const fail=(status,message)=>{throw new EngagementError(status,message);};
const get=async(entity,id)=>entity.get(id).catch(error=>{if(statusOf(error)===404)return null;throw error;});
const rows=page=>{if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;fail(503,'Could not confirm song engagement.');};
async function all(entity,query,fields){
 const result=[];let cursor;const seen=new Set();
 for(let index=0;index<100;index++){
  const page=await entity.filter(query,{limit:500,...(fields?{fields}:{}),...(cursor?{cursor}:{})});
  result.push(...rows(page));
  if(Array.isArray(page)||page.has_more===false)return result;
  if(page.has_more!==true||typeof page.next_cursor!=='string'||!page.next_cursor||seen.has(page.next_cursor))fail(503,'Could not finish counting song engagement.');
  cursor=page.next_cursor;seen.add(cursor);
 }
 fail(503,'Could not finish counting song engagement.');
}
async function countEvents(entity,trackId){
 const query={track_id:trackId};
 if(typeof entity.count==='function'){
  try{const result=await entity.count(query);const total=typeof result==='number'?result:result?.count;if(Number.isSafeInteger(total)&&total>=0)return total;}
  catch(error){if(![400,404,405,501].includes(statusOf(error)))throw error;}
 }
 return (await all(entity,query,['id'])).length;
}
async function likeTotal(entity,trackId){
 // Count unique listeners, not duplicate rows from a previous retry.
 const list=await all(entity,{track_id:trackId},['user_id']);
 return new Set(list.map(row=>row.user_id).filter(validId)).size;
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const lockQuery=(id,now)=>({id,$or:[{engagement_lock_token:{$exists:false}},{engagement_lock_token:null},{engagement_lock_token:''},{engagement_lock_until:{$lte:now}}]});
function lockMatch(id,token,now){return {id,engagement_lock_token:token,engagement_lock_until:{$gt:now}};}
const unlock={engagement_lock_token:'',engagement_lock_until:0};
export async function performTrackEngagement({scoped,service,uid,trackId,action,requestKey,liked,now=Date.now,sleep=delay,random=()=>crypto.randomUUID()}){
 if(!validId(uid))fail(401,'Sign in first.');
 if(!validId(trackId)||!['recordPlay','recountLike','setLike'].includes(action))fail(422,'Invalid song engagement.');
 if(action==='recordPlay'&&!validKey(requestKey))fail(422,'Invalid playback request.');
 if(action==='setLike'&&typeof liked!=='boolean')fail(422,'Choose a like state.');
 const current=async()=>{
  const me=await scoped.auth.me().catch(error=>{if([401,403].includes(statusOf(error)))fail(401,'Sign in first.');throw error;});
  if(me?.id!==uid||me.disabled||me.is_blocked)fail(403,'Account unavailable.');
  return me;
 };
 const verify=async()=>{
  const me=await current(),track=await get(scoped.entities.Track,trackId);
  if(track?.id!==trackId||!validId(track.uploader_id)||!(track.uploader_id===uid||track.is_published===true&&track.approval_status==='approved'||me.role==='admin'))fail(404,'Track unavailable.');
  if(track.uploader_id!==uid){
   const blocked=rows(await service.Block.filter({$or:[{user_id:uid,blocked_user_id:track.uploader_id},{user_id:track.uploader_id,blocked_user_id:uid}]},'-created_date',1));
   if(blocked.length)fail(403,'Interaction unavailable because a user is blocked.');
   if(track.uploader_id!=='public-catalog-v1'){
    const uploader=await get(service.User,track.uploader_id);
    if(uploader?.id!==track.uploader_id||uploader.disabled||uploader.is_blocked)fail(403,'Track uploader is unavailable.');
   }
  }
  await current();
  return track;
 };
 // A database compare-and-set lock, not a client-chosen room ID, serializes
 // writes even if someone invokes several actor rooms at the same time.
 await verify();
 const token=random();
 let locked=false,committed=false,createdPlay=null,createdLike=null;
 try{
  for(let attempt=0;attempt<4;attempt++){
   const at=now();
   await service.Track.updateMany(lockQuery(trackId,at),{$set:{engagement_lock_token:token,engagement_lock_until:at+30000}});
   const row=await get(service.Track,trackId);
   if(row?.id!==trackId)fail(404,'Track unavailable.');
   if(row.engagement_lock_token===token&&row.engagement_lock_until>now()){locked=true;break;}
   if(attempt<3)await sleep(80*(attempt+1));
  }
  if(!locked)fail(409,'Song engagement is busy. It will sync shortly.');
  const assertLock=async()=>{
   const row=await get(service.Track,trackId);
   if(row?.id!==trackId||row.engagement_lock_token!==token||row.engagement_lock_until<=now())fail(409,'Song engagement changed. Try again.');
   return row;
  };
  let track=await assertLock();await verify();
  const likes=service.Like,plays=service.PlayEvent,query={user_id:uid,track_id:trackId};
  const finish=async patch=>{
   await verify();await assertLock();
   await service.Track.updateMany(lockMatch(trackId,token,now()),{$set:{...patch,...unlock}});
   const confirmed=await get(service.Track,trackId);
   if(confirmed?.id!==trackId||confirmed.engagement_lock_token===token)fail(503,'Song engagement was not confirmed.');
   if(patch.play_count!==undefined&&integer(confirmed.play_count)<patch.play_count)fail(503,'Play count was not confirmed.');
   if(patch.like_count!==undefined&&integer(confirmed.like_count)!==patch.like_count)fail(503,'Like count was not confirmed.');
   committed=true;return confirmed;
  };
  if(action==='recountLike'||action==='setLike'){
   let own=await all(likes,query,['id','user_id','track_id']);
   if(own.some(row=>row.user_id!==uid||row.track_id!==trackId||!validId(row.id)))fail(503,'Could not confirm your like.');
   if(action==='setLike'){
    await verify();await assertLock();
    if(liked&&!own.length){
     createdLike=await likes.create(query);
     if(!validId(createdLike?.id)||createdLike.user_id!==uid||createdLike.track_id!==trackId)fail(503,'Like was not confirmed.');
    }else if(!liked&&own.length){await likes.deleteMany(query);}
    own=await all(likes,query,['id','user_id','track_id']);
    if((own.length>0)!==liked)fail(503,'Like was not confirmed.');
   }
   const total=await likeTotal(likes,trackId),confirmed=await finish({like_count:total});
   return {track_id:trackId,liked:own.length>0,like_count:integer(confirmed.like_count),play_count:integer(confirmed.play_count)};
  }
  const before=await countEvents(plays,trackId);
  // Preserve historical/imported counts not represented in the event ledger;
  // reconcile existing ledger events instead of resetting an established total.
  // Persist the baseline before creating a new event, so a crash after creation
  // can be repaired by a later idempotent request.
  const offset=Math.max(integer(track.engagement_play_offset),integer(track.play_count)-before,0);
  if(track.engagement_play_offset!==offset){
   await service.Track.updateMany(lockMatch(trackId,token,now()),{$set:{engagement_play_offset:offset}});
   track=await assertLock();if(track.engagement_play_offset!==offset)fail(503,'Play count baseline was not confirmed.');
  }
  const prior=rows(await plays.filter({...query,request_key:requestKey},'-created_date',1));
  const recent=prior.length?prior:rows(await plays.filter({...query,created_date:{$gte:new Date(now()-60000).toISOString()}},'-created_date',1));
  if(!recent.length){
   await verify();await assertLock();
   createdPlay=await plays.create({...query,request_key:requestKey});
   if(!validId(createdPlay?.id)||createdPlay.user_id!==uid||createdPlay.track_id!==trackId)fail(503,'Play event was not confirmed.');
  }
  const after=await countEvents(plays,trackId);
  if(createdPlay&&after<=before)fail(503,'Play event was not confirmed.');
  const total=Math.max(integer(track.play_count),offset+after);
  const confirmed=await finish({play_count:total,engagement_play_offset:offset});
  return {track_id:trackId,counted:!!createdPlay,play_count:integer(confirmed.play_count),like_count:integer(confirmed.like_count)};
 }catch(error){
  // If access was revoked during the request, remove only the event or like
  // that this invocation created. Transport/confirmation failures keep the
  // durable event for idempotent reconciliation rather than double-count it.
  if(!committed&&[401,403,404].includes(statusOf(error))){
   if(validId(createdPlay?.id))await service.PlayEvent.delete(createdPlay.id).catch(()=>{});
   if(validId(createdLike?.id))await service.Like.delete(createdLike.id).catch(()=>{});
  }
  throw error;
 }finally{
  if(locked&&!committed)await service.Track.updateMany({id:trackId,engagement_lock_token:token},{$set:unlock}).catch(()=>{});
 }
}
