const recovered=new Map(),MAX_RECOVERED=1000;
export const unknownAlbum=value=>!String(value||'').trim()||/^(unknown(?: album)?|untitled|n\/a)$/i.test(String(value).trim());
// A title, artist or duration correction defines a different recording lookup.
const signature=track=>JSON.stringify([track.id,track.title,track.artist,Number(track.duration_seconds)||0]);
export const canInferAlbum=track=>!!track?.id&&!!String(track.title||'').trim()&&!!String(track.artist||'').trim()&&Number(track.duration_seconds)>0&&unknownAlbum(track.album_name||track.album_title||track.album);
export function applyAlbumInfo(track){
 const entry=recovered.get(track.id);
 return entry?.signature===signature(track)&&unknownAlbum(track.album_name||track.album_title||track.album)?{...track,...entry.data}:track;
}
export function rememberAlbumInfo(track,info){
 if(!canInferAlbum(track)||!info?.album||unknownAlbum(info.album))return false;
 const sig=signature(track),data={album_name:info.album,album_title:info.album,album:info.album,album_artist:info.albumArtist||track.album_artist||track.artist,release_year:track.release_year||Number(info.releaseDate?.slice(0,4))||0};
 const previous=recovered.get(track.id);
 if(previous?.signature===sig&&JSON.stringify(previous.data)===JSON.stringify(data))return false;
 recovered.delete(track.id);recovered.set(track.id,{signature:sig,data});
 if(recovered.size>MAX_RECOVERED)recovered.delete(recovered.keys().next().value);
 return true;
}
