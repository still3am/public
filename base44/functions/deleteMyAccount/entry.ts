import {createClientFromRequest} from 'npm:@base44/sdk';

const PUBLIC_ID='6a5676aa61ea8a51237aa4ef';
// Non-login catalog namespace. No user receives account permissions.
const CATALOG='public-catalog-v1';
const collections=[
 ['Track','uploader_id'],['Lyrics','uploader_id'],['Album','creator_id'],
 ['Playlist','creator_id'],['PlaylistCollaboration','owner_id']
];
async function inventory(entities,id){
 const pairs=await Promise.all(collections.map(async ([name,field])=>{
  const count=await entities[name].count({[field]:id});
  if(!Number.isSafeInteger(count)||count<0)throw Error('Catalog inventory unavailable');
  return [name,count];
 }));
 return Object.fromEntries(pairs);
}
async function preserve(entities){
 const source=await inventory(entities,PUBLIC_ID),prior=await inventory(entities,CATALOG);
 for(const [name,field] of collections){
  if(!source[name])continue;
  const result=await entities[name].updateMany({[field]:PUBLIC_ID},{$set:{[field]:CATALOG}});
  if(result?.success===false)throw Error('Catalog move incomplete');
 }
 const remaining=await inventory(entities,PUBLIC_ID),after=await inventory(entities,CATALOG);
 for(const [name] of collections){
  if(remaining[name]||after[name]!==prior[name]+source[name])throw Error('Catalog verification failed');
 }
 return after;
}

// Cleanup is ordered so a failed attempt can be retried: parent records survive
// until all of their references have been removed. Identity is always last.
export async function deleteAccountData(b,u){
 const s=b.asServiceRole,id=u.id;
 const protectedCatalog=id===PUBLIC_ID;
 if(protectedCatalog){
  const pending=await inventory(s.entities,id);
  if(Object.values(pending).some(Boolean))throw Error('Preserve the catalog first');
 }
 const rows=r=>Array.isArray(r)?r:r?.items||[];
 const collect=async(client,name,query)=>{
  const out=[];let cursor;
  for(let page=0;page<100;page++){
   const result=await client.entities[name].filter(query,{limit:500,sort:'id',...(cursor?{cursor}:{})});
   out.push(...rows(result));
   if(Array.isArray(result)||!result?.has_more)return out;
   if(!result.next_cursor||result.next_cursor===cursor)throw Error('Cleanup pagination stalled');
   cursor=result.next_cursor;
  }
  throw Error('Cleanup limit reached');
 };
 const erase=async(client,name,query)=>{
  for(let page=0;page<200;page++){
   const result=await client.entities[name].deleteMany(query);
   if(result?.success===false)throw Error('Cleanup was not confirmed');
   if(!result?.has_more&&!(result?.deleted>=500))return;
  }
  throw Error('Cleanup limit reached');
 };
 const [tracks,sessions]=await Promise.all([
  protectedCatalog?[]:collect(s,'Track',{uploader_id:id}),collect(s,'LoungeSession',{host_id:id})
 ]);
 const trackIds=tracks.map(t=>t.id);
 // Clean references while uploaded tracks, playlists and sessions still exist.
 for(let offset=0;offset<trackIds.length;offset+=100){
  const ids=trackIds.slice(offset,offset+100),q={track_id:{$in:ids}};
  for(const name of ['PlayEvent','LibraryItem','Like','Lyrics','TrackAnnotation','LoungeQueueItem','Notification'])await erase(s,name,q);
  await s.entities.Playlist.updateMany({track_ids:{$in:ids}},{$pull:{track_ids:{$in:ids}}});
  await s.entities.PublicProfile.updateMany({featured_track_id:{$in:ids}},{$set:{featured_track_id:''}});
  await s.entities.PublicProfile.updateMany({top_track_ids:{$in:ids}},{$pull:{top_track_ids:{$in:ids}}});
  const affected=await collect(s,'User',{$or:[{featured_track_id:{$in:ids}},{top_track_ids:{$in:ids}},{offline_track_ids:{$in:ids}}]});
  const removed=new Set(ids);
  for(const member of affected){
   const data={};
   if(removed.has(member.featured_track_id))data.featured_track_id='';
   if(Array.isArray(member.top_track_ids))data.top_track_ids=member.top_track_ids.filter(tid=>!removed.has(tid));
   if(Array.isArray(member.offline_track_ids))data.offline_track_ids=member.offline_track_ids.filter(tid=>!removed.has(tid));
   if(Object.keys(data).length)await s.entities.User.update(member.id,data);
  }
 }
 for(const room of sessions){
  await erase(s,'LoungeMember',{session_id:room.id});
  await erase(s,'LoungeQueueItem',{session_id:room.id});
 }
 // Owner-only collections use the caller's authenticated context, not a service identity.
 for(const name of ['LibraryItem','SavedPlaylist','UserGenre','OfflineSync','PlaybackState'])await erase(b,name,{user_id:id});
 const moments=await collect(s,'Moment',{user_id:id});
 for(let offset=0;offset<moments.length;offset+=100)await erase(s,'MomentComment',{moment_id:{$in:moments.slice(offset,offset+100).map(p=>p.id)}});
 await s.entities.Moment.updateMany({liker_ids:{$in:[id]}},{$pull:{liker_ids:id}});
 await s.entities.PlaylistCollaboration.updateMany({member_ids:{$in:[id]}},{$pull:{member_ids:id}});
 const queries={
  MelodyVoiceProfile:{user_id:id},ArtistApplication:{user_id:id},RecommendationDismissal:{user_id:id},ListeningSession:{created_by_id:id},PurePreset:{created_by_id:id},ArtistSubscription:{created_by_id:id},PlaylistCollaboration:{owner_id:id},
  Moment:{user_id:id},MomentComment:{user_id:id},
  PlayEvent:{user_id:id},Lyrics:{uploader_id:id},Like:{user_id:id},
  NoteReaction:{$or:[{user_id:id},{profile_id:id}]},PublicNote:{user_id:id},ProfileComment:{$or:[{author_id:id},{profile_id:id}]},TrackAnnotation:{author_id:id},
  Suggestion:{user_id:id},Follow:{$or:[{follower_id:id},{following_id:id}]},
  Notification:{$or:[{user_id:id},{actor_id:id}]},Report:{reporter_id:id},
  Message:{$or:[{sender_id:id},{recipient_id:id}]},Conversation:{participant_ids:{$in:[id]}},
  LoungeMember:{user_id:id},LoungeQueueItem:{added_by_id:id},
  Block:{$or:[{user_id:id},{blocked_user_id:id}]},SupportTicket:{user_id:id}
 };
 await s.entities.MusicRequest.updateMany({supporter_ids:{$in:[id]}},{$pull:{supporter_ids:id}});
 await s.entities.MusicRequest.updateMany({requester_id:id},{$set:{requester_id:''}});
 await s.entities.MusicRequest.updateMany({resolved_by:id},{$set:{resolved_by:''}});
 await s.entities.Suggestion.updateMany({voter_ids:{$in:[id]}},{$pull:{voter_ids:id}});
 for(const [name,query] of Object.entries(queries)){
  if(protectedCatalog&&['Lyrics','PlaylistCollaboration'].includes(name))continue;
  await erase(s,name,query);
 }
 // These are deleted only after reference cleanup, so retries retain their IDs.
 await erase(s,'LoungeSession',{host_id:id});
 if(!protectedCatalog){
  await erase(s,'Playlist',{creator_id:id});
  await erase(s,'Track',{uploader_id:id});
  await erase(s,'Album',{creator_id:id});
 }else if(Object.values(await inventory(s.entities,id)).some(Boolean)){
  throw Error('Uploads changed during cleanup');
 }
 await erase(s,'PublicProfile',{user_id:id});
 const result=await s.entities.User.delete(id);
 if(result?.success===false)throw Error('Account removal was not confirmed');
}
export default async function handleRequest(req){
 try{
  const b=createClientFromRequest(req),u=await b.auth.me();
  if(!u)return Response.json({error:'Sign in required'},{status:401});
  const body=await req.json().catch(()=>({}));
  if(body.action==='catalogStatus'||body.action==='preserveCatalog'){
   if(u.id!==PUBLIC_ID||u.disabled||u.is_blocked)return Response.json({error:'Official account required.'},{status:403});
   const entities=b.asServiceRole.entities;
   if(body.action==='preserveCatalog'){
    if(body.confirmation!=='KEEP MUSIC'||body.rights!==true)return Response.json({error:'Confirm catalog permissions.'},{status:422});
    await preserve(entities);
   }
   return Response.json({attached:await inventory(entities,PUBLIC_ID),protected:await inventory(entities,CATALOG)});
  }
  if(body.action)return Response.json({error:'Unknown action.'},{status:400});
  if((body.user_id||u.id)===PUBLIC_ID){
   if(u.id!==PUBLIC_ID||u.disabled||u.is_blocked)return Response.json({error:'Only the official account can close this profile.'},{status:403});
   if(body.confirmation!=='DELETE KEEP MUSIC'||Object.values(await inventory(b.asServiceRole.entities,PUBLIC_ID)).some(Boolean)){
    return Response.json({error:'Protect all music before closing PUBLIC.'},{status:409});
   }
   if(u.role==='admin'){
    const page=await b.asServiceRole.entities.User.filter({role:'admin'},'-created_date',100);
    if(!(Array.isArray(page)?page:page?.items||[]).some(a=>a.id&&a.id!==PUBLIC_ID&&a.role==='admin'&&!a.disabled&&!a.is_blocked))
     return Response.json({error:'Keep another active administrator before closing PUBLIC.'},{status:409});
   }
  }else if(body.confirmation!=='DELETE')return Response.json({error:'Type DELETE to confirm account deletion.'},{status:422});
  const controlId=typeof Deno!=='undefined'?Deno.env?.get('PUBLIC_CONTROL_ID'):null;
  if(controlId){
   const state=JSON.parse((await b.asServiceRole.entities.PlatformControl.get(controlId)).ledger);
   if([state.owner,state.pending?.to].includes(body.user_id||u.id))return Response.json({error:'Resolve platform ownership before deleting this account.'},{status:409});
  }
  if(body.user_id&&body.user_id!==u.id){
   if(u.role!=='admin'||u.is_blocked||u.disabled)return Response.json({error:'Administrator access required to remove another account.'},{status:403});
   if(typeof body.user_id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(body.user_id))return Response.json({error:'Choose a valid account.'},{status:422});
   const service=b.asServiceRole,target=await service.entities.User.get(body.user_id);
   if(!target?.id)return Response.json({error:'Account unavailable.'},{status:404});
   // Admin deletion performs the same ordered reference cleanup as self deletion.
   await deleteAccountData({asServiceRole:service,entities:service.entities},target);
  }else await deleteAccountData(b,u);
  return Response.json({success:true,deleted:true});
 }catch(error){
  console.error('Account deletion did not finish:',error?.message||'Unknown error');
  return Response.json({error:'Account deletion did not finish. Retry to complete it, or contact support if it keeps failing.'},{status:500});
 }
}
if(typeof Deno!=="undefined")Deno.serve(handleRequest);
