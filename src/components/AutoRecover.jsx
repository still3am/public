import {useEffect,useRef} from 'react';

// Only pass repeatable reads. Keep the cooldown through loading-state remounts.
const recent=new Map();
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
   const entry=recent.get(key);
   const delay=entry&&Date.now()-entry.at<120000?Math.min(60000,2000*2**entry.count):2000;
   timer=setTimeout(refresh,delay+Math.random()*700);
  };
  async function refresh(){
   if(stopped||busy||document.hidden||!navigator.onLine)return;
   busy=true;
   const prev=recent.get(key);
   recent.set(key,{at:Date.now(),count:prev&&Date.now()-prev.at<120000?Math.min(5,prev.count+1):1});
   if(recent.size>150)recent.delete(recent.keys().next().value);
   try{await callback.current?.();}catch{/* The caller retains its error state. */}
   finally{busy=false;schedule();}
  }
  const online=()=>{recent.delete(key);schedule();};
  schedule();
  window.addEventListener("online",online);
  document.addEventListener("visibilitychange",schedule);
  return ()=>{stopped=true;clearTimeout(timer);window.removeEventListener("online",online);document.removeEventListener("visibilitychange",schedule);};
 },[enabled,scope]);
 return null;
}