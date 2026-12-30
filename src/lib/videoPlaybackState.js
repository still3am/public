// A late file authorization must never interrupt a newer listening choice.
export function playerPlaybackIdentity(player){
 return JSON.stringify([player?.currentTrack?.id??null,player?.currentIndex??null,!!player?.isPlaying,player?.device?.kind??null]);
}
export function pauseForVideo(player){
 if(player?.isPlaying&&typeof player.pausePlayback==="function")player.pausePlayback();
}
export function validPlaybackVideoURL(value){
 try{const url=new URL(value);return typeof value==="string"&&url.protocol==="https:"&&!url.username&&!url.password?value:"";}catch{return "";}
}
export function videoPlaybackFailure(error){
 const status=Number(error?.response?.status??error?.status);
 const description=[error?.code,error?.message,error?.response?.data?.code,error?.response?.data?.message].filter(Boolean).join(" ");
 if(status===402||/credits? exhausted|integration credits?|quota exceeded/i.test(description))return "Video playback is temporarily unavailable. Your music can continue.";
 if([401,403,404].includes(status))return "This video is unavailable.";
 if(status===408||/timed out|too long/i.test(description))return "The video took too long to load. Your music can continue.";
 return "Video couldn’t load. Your music can continue.";
}
