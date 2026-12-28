import {useEffect,useState} from 'react';
import {isFollowPending,cancelPendingFollow} from '@/lib/followActions';
export function usePendingFollows(uid){
 const [,update]=useState(0);
 useEffect(()=>{
  const refresh=event=>{if(event?.detail?.uid&&event.detail.uid!==uid)return;update(n=>n+1);};
  window.addEventListener('follows:pending',refresh);
  window.addEventListener('storage',refresh);
  window.addEventListener('account:cleared',refresh);
  return()=>{window.removeEventListener('follows:pending',refresh);window.removeEventListener('storage',refresh);window.removeEventListener('account:cleared',refresh);};
 },[uid]);
 return {isPending:target=>!!uid&&isFollowPending(uid,target),cancel:target=>!!uid&&cancelPendingFollow(uid,target)};
}
