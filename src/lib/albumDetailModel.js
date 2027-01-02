import {groupAlbums,albumReferenceForTrack} from "./albumModel.js";
import {artistKey} from "./artistReleaseModel.js";
export function readAlbumRouteKey(value){
 try{const key=JSON.parse(value);return Array.isArray(key)&&key.length===2&&key.every(x=>typeof x==="string"&&x.trim()&&x.length<500)?key:null;}catch{return null;}
}
export function albumTitlePattern(title){
 // A narrow exact title match, allowing whitespace and case differences.
 return "^\\s*"+String(title).trim().split(/\s+/).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("\\s+")+"\\s*$";
}
export function albumViewScope(key,uid,blocked,revision=0){return JSON.stringify([key,uid??null,[...(blocked||[])].sort(),revision]);}
export function assertAlbumReadCurrent(isCurrent=()=>true){if(!isCurrent())throw Error('Album changed');}
export async function resolveCatalogAlbum(tracks,key,{linkedRecords,recordsByTitle,isCurrent=()=>true}){
 assertAlbumReadCurrent(isCurrent);
 const route=readAlbumRouteKey(key);if(!route)return null;
 const matching=tracks.filter(track=>albumReferenceForTrack(track)?.key===key);
 const known=groupAlbums(matching).find(a=>a.key===key);
 let titleRecords=[];
 try{titleRecords=await recordsByTitle(route[1],{isCurrent});}catch(error){assertAlbumReadCurrent(isCurrent);if(!known)throw error;}
 assertAlbumReadCurrent(isCurrent);
 titleRecords=titleRecords.filter(record=>!record.artisan||artistKey(record.artisan)===route[0]);
 const ids=new Set(titleRecords.map(a=>a.id));
 for(const track of known?.tracks||[])if(track.album_id)ids.add(track.album_id);
 const knownTrackIds=new Set((known?.tracks||[]).map(t=>t.id));
 const relevant=tracks.filter(t=>knownTrackIds.has(t.id)||ids.has(t.album_id)||albumReferenceForTrack(t)?.key===key);
 let linked=[];
 try{linked=await linkedRecords(relevant,{isCurrent});}catch(error){assertAlbumReadCurrent(isCurrent);if(!known&&!titleRecords.length)throw error;}
 assertAlbumReadCurrent(isCurrent);
 const unique=[...new Map([...titleRecords,...linked].map(row=>[row.id,row])).values()];
 return groupAlbums(relevant,unique).find(a=>a.key===key)||known||null;
}
export function artistAlbumCandidates(catalog,artistTracks,name){
 const keys=new Set(artistTracks.map(t=>albumReferenceForTrack(t)?.key).filter(Boolean));
 const ids=new Set(artistTracks.map(t=>t.album_id).filter(Boolean));
 const trackIds=new Set(artistTracks.map(t=>t.id));
 const target=artistKey(name);
 return catalog.filter(t=>trackIds.has(t.id)||ids.has(t.album_id)||keys.has(albumReferenceForTrack(t)?.key)||(target&&artistKey(albumReferenceForTrack(t)?.artist)===target));
}
export function playableReleaseTrack(t){
 return !!t?.id&&t.is_published===true&&(!t.approval_status||t.approval_status==="approved")&&!!(t.audio_url||t._private_audio);
}
