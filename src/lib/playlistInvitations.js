// Membership changes contain only account IDs. Playlist RLS/FLS independently
// limits these writes to its owner/admin; all other fields stay protected.
import {withReadTimeout} from './readTimeout.js';
import {readAllPages} from './readPages.js';
const rows=page=>{if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;throw Error('Collaborators could not load. Please retry.');};
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const locks=new Map();
const read=promise=>withReadTimeout(promise,12000,"Collaborators took too long to load.");
export function savePlaylistInvitation(database,playlistId,memberId,add,expectedOwner){
 if(typeof playlistId!=='string'||!playlistId||typeof memberId!=='string'||!memberId||memberId.length>100||typeof add!=='boolean'||typeof expectedOwner!=='string'||!expectedOwner)return Promise.reject(Error('Choose a collaborator from your own playlist.'));
 const key=JSON.stringify([expectedOwner,playlistId,memberId]),prior=locks.get(key);
 if(prior)return prior.add===add?prior.promise:Promise.reject(Error('This invitation is already saving.'));
 const promise=(async()=>{
  const actor=await read(database.auth.me());
  if(!actor?.id||actor.disabled||actor.is_blocked)fail('Sign in with an active account.',401);
  if(actor.id!==expectedOwner)fail('Your account changed. Reopen this playlist.',403);
  const check=async()=>{const now=await read(database.auth.me());if(now?.id!==actor.id||now.disabled||now.is_blocked)fail('Your account changed. Reopen this playlist.',403);};
  const {Playlist,PlaylistCollaboration,PublicProfile,Block}=database.entities;
  const get=async()=>{const result=await read(Playlist.get(playlistId));if(result?.id!==playlistId||result.creator_id!==actor.id)fail('Only the playlist owner can invite collaborators.',403);return result;};
  const playlist=await get();
  if(memberId===actor.id)fail('The owner already has access.');
  const checkTarget=async()=>{
   const targets=rows(await read(PublicProfile.filter({user_id:memberId,visible:true},'-updated_date',1)));
   if(!targets.some(row=>row.user_id===memberId))fail('This listener is no longer available.',404);
   const blocks=rows(await read(Block.filter({$or:[{user_id:actor.id,blocked_user_id:memberId},{user_id:memberId,blocked_user_id:actor.id}]},'-created_date',1)));
   if(blocks.length)fail('Invitations are unavailable between blocked accounts.',403);
  };
  if(add)await checkTarget();
  // Migrate legacy members once using complete pagination; do not truncate
  // membership or resurrect removals from an earlier legacy record.
  if(!Array.isArray(playlist.collaborator_ids)){
   const legacy=await read(readAllPages(opts=>PlaylistCollaboration.filter({playlist_id:playlistId},{...opts,sort:'-created_date'})));
   const ids=[...new Set(legacy.flatMap(row=>row.member_ids||[]))];
   if(ids.length>30)fail('The existing membership exceeds 30. No members were changed.',409);
   await check();
   let migrationError;try{await Playlist.updateMany({id:playlistId,creator_id:actor.id,collaborator_ids:{$exists:false}},{$set:{collaborator_ids:ids}});}catch(e){migrationError=e;}
   await check();
   if(!Array.isArray((await get()).collaborator_ids))throw migrationError||Error('Collaborators were not confirmed. Please retry.');
  }
  // The exact membership predicate makes the 30-member limit atomic even
  // when two devices add at once. Only an explicitly rejected conflict is
  // retried; an uncertain write is reconciled, never blindly replayed.
  for(let attempt=0;attempt<3;attempt++){
   const current=await get(),members=current.collaborator_ids;
   if(!Array.isArray(members))fail('Collaborators could not be confirmed.',409);
   if(members.includes(memberId)===add){await check();return {...current,collaboration_enabled:true};}
   if(add&&members.length>=30)fail('This playlist already has 30 collaborators.');
   if(add&&attempt>0)await checkTarget();
   await check();
   let failure,result;
   try{result=await Playlist.updateMany({id:playlistId,creator_id:actor.id,...(add?{collaborator_ids:{$eq:members}}:{})},add?{$addToSet:{collaborator_ids:memberId}}:{$pull:{collaborator_ids:memberId}});}catch(e){failure=e;}
   await check();
   const confirmed=await get();
   if(Array.isArray(confirmed.collaborator_ids)&&confirmed.collaborator_ids.includes(memberId)===add)return {...confirmed,collaboration_enabled:true};
   const conflict=!failure&&(result?.modified_count===0||result?.updated===0)&&JSON.stringify(confirmed.collaborator_ids)!==JSON.stringify(members);
   if(!conflict||attempt===2)throw failure||Error('This invitation was not saved. Please retry.');
  }
 })();
 locks.set(key,{add,promise});const cleanup=()=>{if(locks.get(key)?.promise===promise)locks.delete(key);};promise.then(cleanup,cleanup);return promise;
}
