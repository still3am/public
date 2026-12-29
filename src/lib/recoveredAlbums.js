// Restores tags recovered from legacy public audio files. Explicit user edits win.
export function recoveredTags(index,id){
 if(index?.version===1&&index.tracks&&Array.isArray(index.albums)&&Array.isArray(index.artists)){
  const row=Object.hasOwn(index.tracks,id)?index.tracks[id]:null;
  if(!Array.isArray(row)||row.length!==5)return undefined;
  const [album,artist,track,disc,year]=row;
  return {album_name:index.albums[album],album_artist:index.artists[artist],track_number:track,disc_number:disc,release_year:year};
 }
 return index&&Object.hasOwn(index,id)?index[id]:undefined;
}
export function withRecoveredAlbumMetadata(track,index){
 if(!track?.id||track.is_published!==true||track.approval_status!=='approved'||Object.hasOwn(track,'album_name'))return track;
 const tags=recoveredTags(index,track.id);if(!tags?.album_name)return track;
 const result={...track};
 for(const key of ['album_name','album_artist','track_number','disc_number','release_year'])if(!result[key]&&tags[key])result[key]=tags[key];
 return result;
}
export function recoveredAlbumResult(result,index){
 if(Array.isArray(result))return result.map(t=>withRecoveredAlbumMetadata(t,index));
 if(Array.isArray(result?.items))return {...result,items:result.items.map(t=>withRecoveredAlbumMetadata(t,index))};
 return withRecoveredAlbumMetadata(result,index);
}
