// One private draft per current tab, kept in memory only. Local media is never uploaded here.
let stored=null,activeOwner=null;

export function getMomentDraft(owner){
 return owner&&stored?.owner===owner?stored.draft:null;
}

function trackSummary(track){
 if(!track?.id)return null;
 return {
  id:track.id,title:track.title,artist:track.artist,uploader_id:track.uploader_id,
  cover_art_url:track.cover_art_url,duration_seconds:track.duration_seconds
 };
}

export function keepMomentDraft(owner,draft){
 if(!isCurrentMomentOwner(owner)||!draft?.requestId)return false;
 const {media,track,originals,originalTracks,requestId,style,caption,excerpt,lyricStyle,layout,start,duration,
  musicVolume,originalVolume,photoAutoplay,lifetime,flow,promotion}=draft;
 stored={owner,draft:{
  requestId,style,caption,excerpt,lyricStyle,layout,start,duration,musicVolume,originalVolume,
  photoAutoplay,lifetime,flow,promotion,track:trackSummary(track),originals:[...(originals||[])],originalTracks:(originalTracks||[]).map(trackSummary),
  media:(media||[]).map(({file,size,type,duration,track})=>({file,size,type,duration,track:trackSummary(track)}))
 }};
 return true;
}

export function forgetMomentDraft(owner,requestId){
 if(!requestId||getMomentDraft(owner)?.requestId!==requestId)return false;
 stored=null;
 return true;
}

// Switches and sign-out release the preceding account's media immediately.
export function scopeMomentDraft(owner){
 activeOwner=owner||null;
 if(stored&&stored.owner!==activeOwner)stored=null;
}

export function isCurrentMomentOwner(owner){
 return !!owner&&owner===activeOwner;
}
