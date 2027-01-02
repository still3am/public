import {clearAll,clearMeta,getOfflineAccount,setOfflineAccount,rememberLegacyOfflineOwner} from '@/lib/offlineCache';
import {clearAllCommentDrafts} from '@/lib/momentCommentDraft';
import {clearMemberDrafts} from '@/lib/memberDraft';
import {clearDevicePlaylistData} from '@/lib/devicePlaylists';
import {ACCOUNT_SESSIONS_KEY} from '@/lib/accountSessions';
export async function clearPersonalData({deleteOffline=false,userId=getOfflineAccount()}={}) {
 let legacyOwner=userId;try{legacyOwner=legacyOwner||localStorage.getItem("public:active-account");}catch{}
 rememberLegacyOfflineOwner(legacyOwner);
 setOfflineAccount(null);
 clearMemberDrafts();clearAllCommentDrafts();
 // Invalidate pending downloads and playback before clearing session state.
 window.dispatchEvent(new Event('account:cleared'));
 try{
  if(deleteOffline&&userId){try{await clearAll(userId);await clearMeta(userId);}finally{await clearDevicePlaylistData(userId);}}
 }finally{
  try{for(const key of Object.keys(localStorage)){
   if(!key.startsWith('public:')||key==='public:device_id'||key===ACCOUNT_SESSIONS_KEY)continue;
   if(key.startsWith('public:service-cooldown:'))continue;
   // Keep legacy account pets until they can migrate; never display another account’s cache.
   if(key.startsWith('public:pet:v1:')||key.startsWith('public:pet:legacy:')||key.startsWith('public:pet:egg:')||key.startsWith('public:pet:pending:')){if(deleteOffline&&userId&&(key==='public:pet:v1:'+userId||key==='public:pet:legacy:'+userId||key==='public:pet:egg:'+userId||key==='public:pet:pending:'+userId))localStorage.removeItem(key);continue;}
   if(key.startsWith('public:music-request-draft:')){if(deleteOffline&&key==='public:music-request-draft:'+userId)localStorage.removeItem(key);continue;}
   if(key.startsWith('public:pending-plays:')){if(deleteOffline&&key==='public:pending-plays:'+encodeURIComponent(userId))localStorage.removeItem(key);continue;}
   if(key.startsWith('public:listening:')){if(deleteOffline&&key==='public:listening:'+userId)localStorage.removeItem(key);continue;}
   if(key.startsWith('public:offline:')){
    if(deleteOffline&&(key==="public:offline:likes:"+encodeURIComponent(userId)||key==="public:offline:player-tips:"+encodeURIComponent(userId)||key==="public:offline:artist-draft:"+encodeURIComponent(userId)||key==="public:offline:suppressed:"+userId||(key==="public:offline:legacy-owner"&&localStorage.getItem(key)===userId)))localStorage.removeItem(key);
    continue;
   }
   localStorage.removeItem(key);
  }}catch{}
  for(const event of ['offlinecache:change','recentplays:change','catalog:invalidate','transitions:change'])window.dispatchEvent(new Event(event));
 }
}

