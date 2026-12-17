// Derive a discussion key only from the owner's current, visible Note.
// A replaced or expired Note never inherits the previous Note's comments.
export async function readNoteScope(service,owner,key,now=Date.now()){
 if(typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(owner)||typeof key!=='string'||key.length>350)return null;
 const rows=page=>Array.isArray(page)?page:page?.items||[];
 const profile=rows(await service.entities.PublicProfile.filter({user_id:owner,visible:true},'-updated_date',1))[0];
 if(!profile)return null;
 const state=profile.public_song_note;
 let note;
 if(state?.mode==='song'){
  const until=Math.min(Date.parse(state.expires_at),Date.parse(profile.updated_date||profile.created_date)+86400000);
  if(state.track_id&&Number.isFinite(until)&&until>now)note={id:'native:'+profile.id,track_id:state.track_id,expires_at:new Date(until).toISOString(),caption:''};
 }else if(!state||state.mode==='server'){
  note=rows(await service.entities.PublicNote.filter({user_id:owner,expires_at:{$gt:new Date(now).toISOString()}},'-updated_date',1))[0];
 }
 if(!note||!Number.isFinite(Date.parse(note.expires_at))||Date.parse(note.expires_at)<=now||key!==JSON.stringify([note.id,note.expires_at]))return null;
 return {id:'note:'+owner+':'+key,sourceId:note.id,profileId:profile.id,profileUpdated:profile.updated_date,user_id:owner,expires_at:note.expires_at,track_id:note.track_id,caption:note.caption};
}
