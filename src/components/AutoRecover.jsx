import {useEffect,useRef} from 'react';

// Repeatable reads only; keep cooldowns through loading-state remounts. A
// failing page cannot spin indefinitely every few seconds or restart the
// counter on a tab focus event. Reconnect triggers one bounded recovery.
const recent=new Map();
const QUIET=300000,RETRY_DELAYS=[2000,5000,15000];
export function recoveryDelay(entry,now=Date.now()){
 if(!entry)return RETRY_DELAYS[0];
 if(entry.count>=RETRY_DELAYS.length)return Math.max(0,entry.at+QUIET-now);
 return Math.max(0,entry.at+RETRY_DELAYS[entry.count]-now);
}
if(typeof window!=="undefined")window.addEventListener("account:cleared",()=>recent.clear());
export default function AutoRecover({run,scope="read",disabled=false}){
 const callback=useRef(run);
 callback.current=run;
 const enabled=typeof run==="function"&&!disabled;
 useEffect(()=>{
  if(!enabled)return;
  const key=location.pathname+"|"+scope;
  let stopped=false,busy=false,timer;
  const schedule=()=>{
   clearTimeout(timer);
   if(stopped||busy||document.hidden||!navigator.onLine)return;
   timer=setTimeout(refresh,recoveryDelay(recent.get(key))+Math.random()*700);
  };
  async function refresh(){
   if(stopped||busy||document.hidden||!navigator.onLine)return;
   busy=true;
   const prev=recent.get(key);
   recent.set(key,{at:Date.now(),count:Math.min(RETRY_DELAYS.length,(prev?.count||0)+1)});
   if(recent.size>150)recent.delete(recent.keys().next().value);
   try{await callback.current?.();}catch{/* The caller owns the error state. */}
   finally{busy=false;schedule();}
  }
  const online=()=>{
   const previous=recent.get(key);
   if(previous&&Date.now()-previous.at>60000)recent.delete(key);
   schedule();
  };
  schedule();
  window.addEventListener("online",online);
  document.addEventListener("visibilitychange",schedule);
  return ()=>{stopped=true;clearTimeout(timer);window.removeEventListener("online",online);document.removeEventListener("visibilitychange",schedule);};
 },[enabled,scope]);
 return null;
}