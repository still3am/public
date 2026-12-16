const shown=new Set();
const storageKey=uid=>'public:recommend-less-explained:'+encodeURIComponent(uid);
// Account-specific fallback avoids repeating education if storage or a save is
// temporarily unavailable. The account preference carries it to other devices.
export function claimRecommendLessExplanation(uid,alreadyExplained=false){
 if(!uid||alreadyExplained||shown.has(uid))return false;
 try{if(localStorage.getItem(storageKey(uid))==='true')return false;}catch{}
 shown.add(uid);try{localStorage.setItem(storageKey(uid),'true');}catch{}
 return true;
}
