// Like conflicts use the supplied authenticated client and the same private
// account record. No LibraryItem or playlist membership is ever changed.
export async function clearNegativePreference(client,uid,id){
 const page=await client.entities.UserGenre.filter({user_id:uid},'-created_date',1);
 const rows=Array.isArray(page)?page:page?.items;if(!Array.isArray(rows))throw Error('Could not read recommendation preferences.');
 const record=rows[0];if(!record?.disliked_track_ids?.includes(id))return;
 if((await client.auth.me())?.id!==uid)throw Error('Account changed. Try again.');
 const patch={disliked_track_ids:record.disliked_track_ids.filter(x=>x!==id)};
 await client.entities.UserGenre.update(record.id,patch);
 const after=await client.entities.UserGenre.filter({user_id:uid},'-created_date',1),confirmed=(Array.isArray(after)?after:after?.items)?.[0];
 if(!confirmed||confirmed.disliked_track_ids?.includes(id))throw Error('Preference was not confirmed.');
 window.dispatchEvent(new CustomEvent('recommendation:changed',{detail:{uid}}));
}
