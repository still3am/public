// Serialize preference writes within the current app instance, including
// conflicts cleared by Likes and explicit settings/skip changes.
let saving=Promise.resolve();
export function serializePreferenceWrite(write){
 const job=saving.catch(()=>{}).then(write);
 saving=job;
 return job;
}
const rows=page=>{if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;throw Error('Could not read recommendation preferences.');};
async function owner(client,uid){
 const user=await client.auth.me();
 if(user?.id!==uid||user.is_blocked||user.disabled)throw Error('Account changed. Try again.');
}
// Explicit Like is a positive signal; it should supersede an older dislike
// or skip without affecting saves/playlists or any other listener's data.
export function clearNegativePreference(client,uid,id){
 return serializePreferenceWrite(async()=>{
  await owner(client,uid);
  const record=rows(await client.entities.UserGenre.filter({user_id:uid},'-created_date',1))[0];
  if(!record)return;
  const patch={};
  for(const field of ['disliked_track_ids','recent_skip_ids']){
   if(Array.isArray(record[field])&&record[field].includes(id))patch[field]=record[field].filter(value=>value!==id);
  }
  if(!Object.keys(patch).length)return;
  await owner(client,uid);
  await client.entities.UserGenre.update(record.id,patch);
  const confirmed=rows(await client.entities.UserGenre.filter({user_id:uid},'-created_date',1))[0];
  await owner(client,uid);
  if(!confirmed||['disliked_track_ids','recent_skip_ids'].some(field=>confirmed[field]?.includes(id)))throw Error('Preference was not confirmed.');
  if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('recommendation:changed',{detail:{uid}}));
 });
}
