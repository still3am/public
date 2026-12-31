import {retainCatalogFile} from '../../shared/catalogStorage.ts';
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
// Each receipt covers one specific catalog field. Source files are never removed.
const vaultScope='public-catalog-v1';
const app='6a5676aa61ea8a51237aa4ee';
const limitBytes=96*1024*1024;
const mediaKinds={Track:['audio_file_uri','audio_url','music_video_file_uri','cover_file_uri','cover_art_url'],Album:['cover_art_url'],Playlist:['cover_art_url']};
const ownerKey=name=>name==='Track'?'uploader_id':'creator_id';
const isPrivate=field=>field.endsWith('_file_uri');
const mediaType=field=>field.startsWith('audio')?'audio':field.startsWith('music_video')?'video':'image';
const requireVault=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{vault:true});};
function publicFile(value){
 const url=new URL(value);
 const hosted=['base44.app','publicmusic.base44.app','publicnet.base44.app'].includes(url.hostname)&&
   url.pathname.startsWith('/api/apps/'+app+'/files/public/');
 const cdn=url.hostname==='media.base44.com'&&['images','files','audio','videos'].some(type=>url.pathname.startsWith('/'+type+'/public/'+app+'/'));
 requireVault(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&(hosted||cdn),'External media needs manual review.');
 return url.href;
}
async function locationFor(core,field,value){
 if(!isPrivate(field))return publicFile(value);
 requireVault(typeof value==='string'&&value.startsWith('private/')&&!value.includes('..'),'Invalid private file reference.');
 const {signed_url}=await core.CreateFileSignedUrl({file_uri:value,expires_in:600});
 requireVault(typeof signed_url==='string'&&signed_url.startsWith('https://'),'Could not sign file.');
 return signed_url;
}
async function readMedia(url,kind){
 const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(60000)});
 requireVault(res.status===200&&res.body,'File unavailable.');
 const type=(res.headers.get('content-type')||'application/octet-stream').split(';')[0].toLowerCase();
 requireVault(type.startsWith(kind+'/')||type==='application/octet-stream','Unexpected media type.');
 requireVault(!['image/svg+xml','image/svg'].includes(type),'Review vector artwork manually.');
 requireVault(Number(res.headers.get('content-length')||0)<=limitBytes,'File exceeds the 96 MiB transfer limit.');
 const reader=res.body.getReader(),chunks=[];
 let size=0;
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  size+=value.length;
  if(size>limitBytes){await reader.cancel();requireVault(false,'File exceeds the 96 MiB transfer limit.');}
  chunks.push(value);
 }
 requireVault(size>0,'Empty file.');
 const blob=new Blob(chunks,{type});
 const hash=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 return {blob,digest,size};
}
async function vaultRows(table,query,fields){
 const result=[];let cursor;
 for(let i=0;i<500;i++){
  const page=await table.filter(query,{sort:'id',limit:500,fields,...(cursor?{cursor}:{})});
  requireVault(Array.isArray(page?.items),'Catalog page unavailable.');
  result.push(...page.items);
  if(page.has_more===false){
   requireVault(result.length===await table.count(query)&&new Set(result.map(r=>r.id)).size===result.length,'Catalog changed. Refresh and retry.');
   return result;
  }
  requireVault(page.next_cursor&&page.next_cursor!==cursor,'Catalog pagination interrupted.');
  cursor=page.next_cursor;
 }
 throw Error('Catalog too large');
}
async function vaultPlan(entities){
 const receipts=await vaultRows(entities.VaultReceipt,{scope:vaultScope},['id','record','collection','field','destination','digest','bytes','checked']);
 const key=(collection,record,field,value)=>JSON.stringify([collection,record,field,value]);
 const done=new Map(receipts.filter(r=>r.checked&&r.bytes>0&&/^[a-f0-9]{64}$/.test(r.digest)).map(r=>[key(r.collection,r.record,r.field,r.destination),r]));
 const queue=[];let verified=0;
 for(const [collection,fields] of Object.entries(mediaKinds)){
  const records=await vaultRows(entities[collection],{[ownerKey(collection)]:{$in:[PUBLIC_ID,CATALOG]}},
   ['id',...fields,...(collection==='Track'?['audio_sha256']:[])]);
  for(const row of records){
   if(collection==='Track'&&!row.audio_file_uri&&!row.audio_url)requireVault(false,'Missing audio on track '+row.id+'. Repair it before continuing.');
   for(const field of fields){
    if(!row[field])continue;
    const proof=done.get(key(collection,row.id,field,row[field]));
    if(proof&&(!field.startsWith('audio')||!row.audio_sha256||row.audio_sha256===proof.digest))verified++;
    else queue.push({collection,record:row.id,field});
   }
  }
 }
 return {verified,queue};
}
async function vaultStep(service,body){
 const {collection,record,field}=body;
 requireVault(Object.hasOwn(mediaKinds,collection)&&mediaKinds[collection].includes(field)&&typeof record==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(record),'Invalid media selection.');
 const table=service.entities[collection],receipts=service.entities.VaultReceipt;
 const row=await table.get(record),owner=ownerKey(collection);
 requireVault(row?.id===record&&[PUBLIC_ID,CATALOG].includes(row[owner])&&row[field],'Catalog item unavailable.');
 const source=row[field],core=service.integrations.Core,kind=mediaType(field);
 const scope={scope:vaultScope,collection,record,field};
 if(body.action==='vaultCommit'){
  requireVault(typeof body.receipt==='string'&&/^[\w-]{1,100}$/.test(body.receipt)&&body.loaded===true,'Playback check required.');
  const receipt=await receipts.get(body.receipt);
  requireVault(receipt&&Object.keys(scope).every(k=>receipt[k]===scope[k])&&receipt.source===source&&receipt.destination!==source&&receipt.bytes>0&&
   receipt.prepared>Date.now()-600000&&(!field.startsWith('audio')||!row.audio_sha256||row.audio_sha256===receipt.digest),'Stale verification. Retry.');
  await receipts.update(receipt.id,{checked:true});
  await table.updateMany({id:record,[owner]:row[owner],[field]:source},{$set:{[field]:receipt.destination}});
  requireVault((await table.get(record))[field]===receipt.destination,'File changed. Refresh the catalog.');
  return {ok:true};
 }
 const existing=await receipts.filter({...scope,destination:source,checked:true},'-created_date',1);
 requireVault(Array.isArray(existing)&&!existing.length,'File already protected. Refresh the catalog.');
 const original=await readMedia(await locationFor(core,field,source),kind);
 if(kind==='audio'&&row.audio_sha256)requireVault(original.digest===row.audio_sha256,'Audio differs from the upload checksum.');
 const prior=await receipts.filter({...scope,source,digest:original.digest},'-created_date',1);
 let receipt=prior[0],destination=receipt?.destination;
 if(!destination){
  const suffix=source.split(/[?#]/)[0].match(/\.(mp3|wav|ogg|oga|aac|m4a|flac|mp4|webm|mov|m4v|aiff|opus|jpe?g|png|gif|webp|avif)$/i)?.[1]||'bin';
  const file=new File([original.blob],'public-vault-'+crypto.randomUUID()+'.'+suffix,{type:original.blob.type});
  destination=isPrivate(field)?(await core.UploadPrivateFile({file})).file_uri:(await core.UploadFile({file})).file_url;
 }
 requireVault(destination&&destination!==source,'Storage did not create a separate copy.');
 const url=await locationFor(core,field,destination);
 const copy=await readMedia(url,kind);
 requireVault(copy.digest===original.digest&&copy.size===original.size,'Vault copy did not match the original.');
 const metadata={...scope,source,destination,digest:copy.digest,bytes:copy.size,prepared:Date.now(),checked:false};
 receipt=receipt?await receipts.update(receipt.id,metadata):await receipts.create(metadata);
 requireVault(receipt?.id,'Missing verification receipt.');
 return {receipt:receipt.id,kind,url};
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
 // Preserve existing approved releases in place before collecting private deletions.
 // If any copy cannot be verified, stop before deleting the account or references.
 if(!protectedCatalog){
  const releases=await collect(s,'Track',{uploader_id:id,is_published:true,approval_status:'approved'});
  for(const track of releases){
   const patch={};
   for(const field of ['audio_file_uri','music_video_file_uri','cover_file_uri'])if(track[field])patch[field]=await retainCatalogFile(s.integrations.Core,track[field],track.title||'catalog-media');
   await s.entities.Track.update(track.id,{...patch,uploader_id:CATALOG,uploader_name:'PUBLIC',platform_preserved:true});
  }
  // Published album IDs and playlist references remain stable.
  const albumIds=[...new Set(releases.map(t=>t.album_id).filter(Boolean))];
  if(albumIds.length)await s.entities.Album.updateMany({creator_id:id,id:{$in:albumIds}},{$set:{creator_id:CATALOG}});
  if(releases.length)await s.entities.Lyrics.updateMany({uploader_id:id,track_id:{$in:releases.map(t=>t.id)}},{$set:{uploader_id:CATALOG}});
 }
 await s.entities.CatalogSubmission.updateMany({owner_id:id,status:'pending'},{$set:{status:'withdrawn',review_note:'Account removed before publication.'}});
 const [tracks,sessions]=await Promise.all([
  protectedCatalog?[]:collect(s,'Track',{uploader_id:id}),collect(s,'LoungeSession',{host_id:id})
 ]);
 const trackIds=tracks.map(t=>t.id);
 // Clean references while uploaded tracks, playlists and sessions still exist.
 for(let offset=0;offset<trackIds.length;offset+=100){
  const ids=trackIds.slice(offset,offset+100),q={track_id:{$in:ids}};
  for(const name of ['PlayEvent','LibraryItem','Like','Lyrics','TrackAnnotation','SongMoment','LoungeQueueItem','Notification'])await erase(s,name,q);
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
 await s.entities.Moment.updateMany({'emoji_reactions.user_id':id},{$pull:{emoji_reactions:{user_id:id}},$set:{reaction_revision:globalThis.crypto.randomUUID()}});
 await s.entities.PlaylistCollaboration.updateMany({member_ids:{$in:[id]}},{$pull:{member_ids:id}});
 // A departing listener cannot delete the rest of a group's conversation.
 // Remove only their membership, private typing state, and message references.
 const groups=await collect(s,'Conversation',{is_group:true,participant_ids:{$in:[id]}});
 for(const original of groups){
  const sent=await collect(s,'Message',{conversation_id:original.id,sender_id:id});
  for(let i=0;i<sent.length;i+=100)await s.entities.Message.updateMany({conversation_id:original.id,reply_to_id:{$in:sent.slice(i,i+100).map(m=>m.id)}},{$set:{reply_preview:''}});
  let removed=false;
  for(let attempt=0;attempt<6;attempt++){
   const current=await s.entities.Conversation.get(original.id);
   if(!current?.participant_ids?.includes(id)){removed=true;break;}
   const members=current.participant_ids.filter(member=>member!==id),pending=(current.invited_ids||[]).filter(member=>member!==id),admins=(current.admin_ids||[]).filter(member=>member!==id);
   if(!admins.length){const next=members.find(member=>!pending.includes(member));if(next)admins.push(next);}
   let reads={};try{const value=JSON.parse(current.group_reads||'{}');if(value&&typeof value==='object'&&!Array.isArray(value))reads=value;}catch{}delete reads[id];
   const rev=globalThis.crypto.randomUUID(),before=current.group_revision,match=before==null?{$or:[{group_revision:{$exists:false}},{group_revision:null}]}:{group_revision:before};
   await s.entities.Conversation.updateMany({id:current.id,...match},{$set:{participant_ids:members,participant_names:(current.participant_names||[]).filter((_,i)=>current.participant_ids[i]!==id),participant_avatars:(current.participant_avatars||[]).filter((_,i)=>current.participant_ids[i]!==id),invited_ids:pending,admin_ids:admins,muted_ids:(current.muted_ids||[]).filter(member=>member!==id),pinned_ids:(current.pinned_ids||[]).filter(member=>member!==id),archived_ids:(current.archived_ids||[]).filter(member=>member!==id),group_reads:JSON.stringify(reads),last_message_text:'Group conversation',...(current.last_sender_id===id?{last_sender_id:''}:{}),group_revision:rev,group_operations:[...(current.group_operations||[]).slice(-31),rev]}});
   const saved=await s.entities.Conversation.get(original.id);
   if(!saved?.participant_ids?.includes(id)){removed=true;break;}
  }
  if(!removed)throw Error('Group membership cleanup was not confirmed.');
  await s.entities.Message.updateMany({conversation_id:original.id,recipient_ids:{$in:[id]}},{$pull:{recipient_ids:id}});
 }
 await s.entities.MessageTyping.updateMany({recipient_ids:{$in:[id]}},{$pull:{recipient_ids:id}});
 const queries={
  MelodyVoiceProfile:{user_id:id},ArtistApplication:{user_id:id},RecommendationDismissal:{user_id:id},ListeningSession:{created_by_id:id},PurePreset:{created_by_id:id},ArtistSubscription:{created_by_id:id},PlaylistCollaboration:{owner_id:id},
  MomentView:{user_id:id},Moment:{user_id:id},MomentComment:{$or:[{user_id:id},{note_owner:id}]},
  PlayEvent:{user_id:id},Lyrics:{uploader_id:id},Like:{user_id:id},
  NoteReaction:{$or:[{user_id:id},{profile_id:id}]},PublicNote:{user_id:id},ProfileComment:{$or:[{author_id:id},{profile_id:id}]},TrackAnnotation:{author_id:id},SongMoment:{author_id:id},
  Suggestion:{user_id:id},Follow:{$or:[{follower_id:id},{following_id:id}]},
  Notification:{$or:[{user_id:id},{actor_id:id}]},Report:{reporter_id:id},
  Message:{$or:[{sender_id:id},{recipient_id:id}]},Conversation:{participant_ids:{$in:[id]},is_group:{$ne:true}},MessagePreference:{user_id:id},MessageTyping:{user_id:id},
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
  await erase(s,'Track',{uploader_id:id,is_published:{$ne:true}});
  if((await collect(s,'Track',{uploader_id:id})).length)throw Error('Catalog changed. Retry account removal.');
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
  if(['catalogStatus','preserveCatalog','vaultPrepare','vaultCommit'].includes(body.action)){
   if(u.id!==PUBLIC_ID||u.disabled||u.is_blocked)return Response.json({error:'Official account required.'},{status:403});
   const entities=b.asServiceRole.entities;
   if(body.action!=='catalogStatus'&&(body.confirmation!=='KEEP MUSIC'||body.rights!==true))return Response.json({error:'Confirm catalog permissions.'},{status:422});
   if(body.action==='vaultPrepare'||body.action==='vaultCommit'){
    return Response.json(await vaultStep(b.asServiceRole,body),{headers:{'Cache-Control':'no-store'}});
   }
   const vault=await vaultPlan(entities);
   if(body.action==='preserveCatalog'){
    requireVault(!vault.queue.length,'Verify all media files first.');
    await preserve(entities);
   }
   return Response.json({vault,attached:await inventory(entities,PUBLIC_ID),protected:await inventory(entities,CATALOG)});
  }
  if(body.action)return Response.json({error:'Unknown action.'},{status:400});
  if((body.user_id||u.id)===PUBLIC_ID){
   if(u.id!==PUBLIC_ID||u.disabled||u.is_blocked)return Response.json({error:'Only the official account can close this profile.'},{status:403});
   if(body.confirmation!=='DELETE KEEP MUSIC'||Object.values(await inventory(b.asServiceRole.entities,PUBLIC_ID)).some(Boolean)){
    return Response.json({error:'Protect all music before closing PUBLIC.'},{status:409});
   }
   const vault=await vaultPlan(b.asServiceRole.entities);
   requireVault(!vault.queue.length,'Verify all Public Vault files before closing the profile.');
   if(vault.verified)requireVault(typeof Deno!=='undefined'&&Deno.env?.get('PUBLIC_VAULT_RETENTION_VERIFIED')==='yes','Storage retention needs independent verification before profile deletion.');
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
  if(error?.vault)return Response.json({error:error.message},{status:409});
  console.error('Account deletion did not finish:',error?.message||'Unknown error');
  return Response.json({error:'Account deletion did not finish. Retry to complete it, or contact support if it keeps failing.'},{status:500});
 }
}
if(typeof Deno!=="undefined")Deno.serve(handleRequest);
