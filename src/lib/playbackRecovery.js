import {withReadTimeout} from './readTimeout.js';

// Recover once using a different source path. A failed local blob must not be
// recreated from the same cached bytes while an online stream is available.
export async function recoverPlaybackSource({track,failedUrl,online,getCached,getFresh,isCurrent,createObjectURL}) {
 if(!track?.id||!isCurrent())return null;
 const failedLocal=String(failedUrl||'').startsWith('blob:');
 if(!failedLocal){
  try{
   const cached=await withReadTimeout(getCached(),2500);
   if(!isCurrent())return null;
   if(cached?._blob?.size>0){const url=createObjectURL(cached._blob);return {url,blobUrl:url};}
  }catch{/* Continue with a fresh authorized stream. */}
 }
 if(!online||!isCurrent())return null;
 try{
  const fresh=await withReadTimeout(getFresh(),12000);
  if(!isCurrent()||typeof fresh?.audio_url!=='string'||!fresh.audio_url.trim())return null;
  return {url:fresh.audio_url,blobUrl:null};
 }catch{return null;}
}

export function playbackErrorMessage(error) {
 const status=Number(error?.response?.status??error?.status);
 const detail=[error?.response?.data?.error,error?.response?.data?.code,error?.response?.data?.message,error?.code,error?.message].filter(Boolean).join(" ");
 if(status===402||(![401,403].includes(status)&&/integration[ _-]credits?.*(limit|exhaust|reach|remain)|integration_credits_limit_reached/i.test(detail)))return 'Protected streaming is temporarily unavailable on PUBLIC. Downloaded songs and available public streams can still play.';
 if(status===401)return 'Sign in again to play this song.';
 if([403,404].includes(status))return 'This song is not available to your account.';
 if(error?.name==='NotAllowedError')return 'Tap Play to start this song.';
 if(error?.name==='NotSupportedError')return 'This audio file could not be played. Try another song or report it to PUBLIC.';
 return 'Playback could not start. Tap Play to retry.';
}
