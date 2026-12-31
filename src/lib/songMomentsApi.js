import {base44} from '@/api/base44Client';
const status=error=>Number(error?.response?.status??error?.status??0);
const missingActor=error=>[404,501].includes(status(error))&&/actor.*(?:not found|not available|unsupported)/i.test(String(error?.response?.data?.error??error?.message??''));
export function makeSongMomentsService(uid,client=base44){
 if(!uid)return null;
 async function action(data,trackId){
  const before=await client.auth.me();
  if(before?.id!==uid||before.disabled||before.is_blocked)throw Object.assign(Error('Account unavailable.'),{status:403});
  let result,handled=false;
  if(typeof client.actors?.SongMomentDiscussion==='function'){
   try{result=await client.actors.SongMomentDiscussion(trackId).interact(data);handled=true;}
   catch(error){if(!missingActor(error))throw error;}
  }
  // Only fall back for documented actor unavailability; never bypass an access
  // denial, quota failure or unconfirmed mutation with a second write.
  if(!handled){const response=await client.functions.invoke('songMoments',data);result=response?.data;}
  if((await client.auth.me())?.id!==uid)throw Object.assign(Error('Account changed.'),{status:401});
  if(data.action==='list'){
   if(!Array.isArray(result?.items)||!Array.isArray(result?.buckets))throw Error('Song Moments were not confirmed.');
  }else if(result?.success!==true)throw Error('Song Moment action was not confirmed.');
  return result;
 }
 return {list:input=>action({action:'list',track_id:input.track_id},input.track_id),
 create:input=>action({action:'create',input},input.track_id),
 remove:input=>action({action:'remove',track_id:input.track_id,moment_id:input.moment_id},input.track_id),
 report:input=>action({action:'report',track_id:input.track_id,moment_id:input.moment_id,reason:input.reason},input.track_id)};
}
