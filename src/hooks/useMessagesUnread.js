import {useEffect,useState} from 'react';
import {useAuth} from '@/lib/AuthContext';
import {base44} from '@/api/base44Client';
import {messagesApi} from '@/lib/messagesApi';

const channels=new Map();
function channel(uid){
 if(channels.has(uid))return channels.get(uid);
 const state={count:0,listeners:new Set(),inflight:false,timer:null,wait:null,unsubs:[],alive:true};
 const reload=async()=>{
  if(!state.alive||state.inflight||document.visibilityState==='hidden')return;
  state.inflight=true;
  try{const result=await messagesApi('badge',{},uid);if(!state.alive)return;state.count=Math.max(0,Number(result.count)||0);state.listeners.forEach(fn=>fn(state.count));}catch{/* Never fabricate a badge or a failure notification. */}finally{state.inflight=false;}
 };
 const schedule=()=>{clearTimeout(state.wait);state.wait=setTimeout(reload,900);};
 const changed=e=>{if(!e.detail?.uid||e.detail.uid===uid)schedule();};
 const clear=()=>{state.count=0;state.listeners.forEach(fn=>fn(0));};
 state.start=()=>{
  void reload();state.timer=setInterval(reload,45000);
  window.addEventListener('public:messages-change',changed);window.addEventListener('account:cleared',clear);
  document.addEventListener('visibilitychange',schedule);
  try{const sub=base44.entities.Message.subscribe(schedule);if(typeof sub==='function')state.unsubs.push(sub);}catch{}
  try{const sub=base44.entities.Conversation.subscribe(schedule);if(typeof sub==='function')state.unsubs.push(sub);}catch{}
 };
 state.stop=()=>{
  state.alive=false;clearTimeout(state.wait);clearInterval(state.timer);state.unsubs.forEach(fn=>fn());
  window.removeEventListener('public:messages-change',changed);window.removeEventListener('account:cleared',clear);document.removeEventListener('visibilitychange',schedule);channels.delete(uid);
 };
 channels.set(uid,state);return state;
}
export function useMessagesUnread(){
 const {user}=useAuth(),uid=user?.id;
 const [value,setValue]=useState({uid:null,count:0});
 useEffect(()=>{
  if(!uid||user?.disabled||user?.is_blocked)return;
  const c=channel(uid),fn=count=>setValue({uid,count}),first=!c.listeners.size;c.listeners.add(fn);fn(c.count);if(first)c.start();
  return()=>{c.listeners.delete(fn);if(!c.listeners.size)c.stop();};
 },[uid,user?.disabled,user?.is_blocked]);
 return value.uid===uid?value.count:0;
}
