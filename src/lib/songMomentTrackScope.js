const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const validText=value=>typeof value==='string'&&!!value.trim()&&value.length<=1000;
const exactDuration=value=>Number.isSafeInteger(value)&&value>0&&value<=24*3600;
export function songMomentMetadataIdentity(uid,track){
 return JSON.stringify([uid,track?.id,track?.title,track?.artist,track?.is_published,track?.approval_status,track?.rights_confirmed,track?.is_private,track?.visibility,track?.duration_seconds]);
}
export function songMomentMetadataDenied(track){
 return !validId(track?.id)||!validText(track.title)||!validText(track.artist)||
   (track.is_published!==undefined&&track.is_published!==true)||
   (track.approval_status!==undefined&&track.approval_status!=='approved')||
   (track.rights_confirmed!==undefined&&track.rights_confirmed!==true)||
   track.is_private===true||track.visibility==='private';
}
export function confirmedSongMomentDuration(track){
 if(songMomentMetadataDenied(track))return null;
 return track.is_published===true&&track.approval_status==='approved'&&track.rights_confirmed===true&&exactDuration(track.duration_seconds)?track.duration_seconds:null;
}
export async function resolveSongMomentDuration(track,readPublic,isCurrent=()=>true){
 if(!isCurrent()||songMomentMetadataDenied(track))return null;
 const local=confirmedSongMomentDuration(track);
 if(local!==null)return local;
 const page=await readPublic({id:track.id,is_published:true,approval_status:'approved',rights_confirmed:true});
 if(!isCurrent())return null;
 const rows=Array.isArray(page)?page:Array.isArray(page?.items)?page.items:[];
 if(rows.length!==1)return null;
 const row=rows[0];
 return row?.id===track.id&&row.title===track.title&&row.artist===track.artist?confirmedSongMomentDuration(row):null;
}
export function songMomentPlayableDuration(actual,verified){
 // Compact local files can differ by fractional decoder rounding. A materially
 // different duration could mean another recording; don't attach social data.
 return Number.isFinite(actual)&&actual>0&&exactDuration(verified)&&Math.abs(actual-verified)<=2?Math.min(actual,verified):0;
}
