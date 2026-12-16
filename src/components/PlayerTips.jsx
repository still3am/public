import {useEffect,useState} from 'react';
import {useAuth} from '@/lib/AuthContext';
import {PLAYER_TIP_IDS} from '@/lib/playerTips';
import store from '@/lib/playerTipsStore';
import PlayerTipCard from './PlayerTipCard';
import './player-tips.css';
export default function PlayerTips(){
 const {user}=useAuth(),uid=user?.id;
 const [progress,setProgress]=useState(store.snapshot),[candidate,setCandidate]=useState(null),[visible,setVisible]=useState(false);
 useEffect(()=>{const refresh=()=>setProgress({...store.snapshot()});const unsubscribe=store.subscribe(refresh);store.load(uid);return unsubscribe;},[uid]);
 useEffect(()=>{
  const used=e=>{if(PLAYER_TIP_IDS.includes(e.detail))store.complete(uid,e.detail);},replay=()=>store.replay(uid),online=()=>{store.load(uid);store.flush(uid);},clear=()=>store.reset();
  window.addEventListener('public:player-tip-used',used);window.addEventListener('public:player-tips-replay',replay);window.addEventListener('online',online);window.addEventListener('account:cleared',clear);
  return()=>{window.removeEventListener('public:player-tip-used',used);window.removeEventListener('public:player-tips-replay',replay);window.removeEventListener('online',online);window.removeEventListener('account:cleared',clear);};
 },[uid]);
 useEffect(()=>{
  if(!uid||progress.uid!==uid||!progress.ready){setCandidate(null);return;}
  let frame=0;
  const scan=()=>{frame=0;const shown=node=>node&&node.getClientRects().length&&node.getBoundingClientRect().bottom>0&&node.getBoundingClientRect().top<window.innerHeight&&getComputedStyle(node).visibility!=='hidden';const full=document.querySelector('[aria-label="Now playing"]');
   const blocked=document.hidden||document.activeElement?.matches?.('input,textarea,select,[contenteditable=true]')||document.querySelector('.player-tool-overlay')||Array.from(document.querySelectorAll('[role=menu]')).some(shown)||Array.from(document.querySelectorAll('[role=dialog][aria-modal=true]')).some(node=>shown(node)&&node!==full);
   let next=null;if(!blocked)for(const id of PLAYER_TIP_IDS){if(progress.done.includes(id))continue;const node=Array.from(document.querySelectorAll('[data-player-tip="'+id+'"]')).find(n=>shown(n)&&(!shown(full)||full.contains(n)));if(node){const rect=node.getBoundingClientRect();next={id,node,layout:[window.innerWidth,window.innerHeight,rect.top,rect.left,rect.width,rect.height].join("|")};break;}}
   setCandidate(old=>old?.id===next?.id&&old?.node===next?.node&&old?.layout===next?.layout?old:next);
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(scan);};
  const observer=new MutationObserver(schedule);observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden','aria-expanded']});
  window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);document.addEventListener('visibilitychange',schedule);document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);scan();
  return()=>{observer.disconnect();cancelAnimationFrame(frame);window.removeEventListener('resize',schedule);window.removeEventListener('scroll',schedule,true);document.removeEventListener('visibilitychange',schedule);document.removeEventListener('focusin',schedule);document.removeEventListener('focusout',schedule);};
 },[uid,progress.uid,progress.ready,progress.done.join('|')]);
 useEffect(()=>{setVisible(false);if(!candidate)return;const timer=setTimeout(()=>{candidate.node.setAttribute('data-player-tip-active','true');setVisible(true);},1300);return()=>{clearTimeout(timer);candidate.node.removeAttribute('data-player-tip-active');};},[candidate?.id,candidate?.node,candidate?.layout]);
 if(!visible||!candidate)return null;
 return <PlayerTipCard candidate={candidate} onDone={()=>store.complete(uid,candidate.id)} onSkip={()=>store.complete(uid,'all')}/>;
}
