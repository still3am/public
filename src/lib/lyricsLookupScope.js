import {publicCatalogInfoAllowed} from './trackFacts.js';

// Never infer publication from an audio URL, a queue entry, or a paired device.
// Full public records can use their existing approval flags; compact records
// need an exact, currently visible public metadata match before any lookup.
export async function resolvePublicLyricTrack(track,readPublic){
 if(publicCatalogInfoAllowed(track))return track;
 if(!track||track.is_published===false||
   (track.approval_status!==undefined&&track.approval_status!=='approved')||
   typeof track.id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(track.id)||
   typeof track.title!=='string'||!track.title.trim()||
   typeof track.artist!=='string'||!track.artist.trim()||
   typeof readPublic!=='function')return null;
 const page=await readPublic(track.id);
 const rows=Array.isArray(page)?page:Array.isArray(page?.items)?page.items:[];
 const confirmed=rows.find(row=>row?.id===track.id&&row.title===track.title&&row.artist===track.artist&&publicCatalogInfoAllowed(row));
 return confirmed?{...track,is_published:true,approval_status:'approved'}:null;
}
export function savedPrivateLyrics(track){
 const text=typeof track?.lyrics_text==='string'&&track.lyrics_text.length<=100000?track.lyrics_text.trim():'';
 return text?{text,record:null,source:'PUBLIC saved lyrics',available:true,instrumental:false}:null;
}
