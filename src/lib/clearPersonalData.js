import {clearAll,clearMeta,getOfflineAccount,setOfflineAccount,rememberLegacyOfflineOwner} from '@/lib/offlineCache';
import {ACCOUNT_SESSIONS_KEY} from '@/lib/accountSessions';
export async function clearPersonalData({deleteOffline=false,userId=getOfflineAccount()}={}) {
 let legacyOwner=userId;try{legacyOwner=legacyOwner||localStorage.getItem("public:active-account");}catch{}
 rememberLegacyOfflineOwner(legacyOwner);
 setOfflineAccount(null);
 // Invalidate pending downloads and playback before clearing session state.
 window.dispatchEvent(new Event('account:cleared'));
 try{
  if(deleteOffline&&userId){await clearAll(userId);await clearMeta(userId);}
 }finally{
  try{for(const key of Object.keys(localStorage)){
   if(!key.startsWith('public:')||key==='public:device_id'||key===ACCOUNT_SESSIONS_KEY)continue;
   if(key.startsWith('public:metadata:v1:'))continue;
   if(key.startsWith('public:melody-replies:')){if(deleteOffline&&key==='public:melody-replies:'+userId)localStorage.removeItem(key);continue;}
   if(key.startsWith('public:listening:')){if(deleteOffline&&key==='public:listening:'+userId)localStorage.removeItem(key);continue;}
   if(key.startsWith('public:offline:')){
    if(deleteOffline&&(key==="public:offline:likes:"+encodeURIComponent(userId)||key==="public:offline:suppressed:"+userId||(key==="public:offline:legacy-owner"&&localStorage.getItem(key)===userId)))localStorage.removeItem(key);
    continue;
   }
   localStorage.removeItem(key);
  }}catch{}
  for(const event of ['offlinecache:change','recentplays:change','catalog:invalidate','transitions:change'])window.dispatchEvent(new Event(event));
 }
}

