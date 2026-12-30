import {readLibraryRows} from './libraryRows.js';
// Add-only: retries retain songs already saved, including a partially completed album.
export async function saveAlbumToLibrary(handler,userId,tracks,isCurrent=()=>true){
 let added=0;
 for(const track of [...new Map(tracks.filter(t=>t?.id).map(t=>[t.id,t])).values()]){
  if(!isCurrent())return {added,cancelled:true};
  const saved=await readLibraryRows(handler,{user_id:userId,track_id:track.id},{one:true});
  if(!isCurrent())return {added,cancelled:true};
  if(saved.length)continue;
  try{
   const row=await handler.create({user_id:userId,track_id:track.id});
   if(!row?.id)throw Error('The library save was not confirmed');
  }catch(error){
   // A transport failure may follow a committed write. Reconcile, never replay.
   if(!isCurrent())return {added,cancelled:true};
   let confirmed;
   try{confirmed=await readLibraryRows(handler,{user_id:userId,track_id:track.id},{one:true,isCurrent});}catch{throw error;}
   if(!isCurrent())return {added,cancelled:true};
   if(!confirmed.some(row=>row.track_id===track.id))throw error;
  }
  added++;
  if(isCurrent()&&typeof window!=='undefined'){
   window.dispatchEvent(new CustomEvent('library:added',{detail:{uid:userId,id:track.id}}));
   window.dispatchEvent(new Event('library:changed'));
  }
 }
 return {added,cancelled:!isCurrent()};
}
