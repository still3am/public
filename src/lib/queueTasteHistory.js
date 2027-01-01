import {mergeListeningSessions} from './recommendationSignals.js';

// Warm local history wins. A cold direct player visit can read a single
// bounded page of this listener's existing native ListeningSession records.
// No polling, no timers, no integration invocation, and no cross-owner cache.
export function createQueueTasteHistory({peek,pending,fetchRows,now=()=>Date.now(),retryMs=120000}){
 let slot=null;
 const reset=()=>{slot=null;};
 const local=uid=>mergeListeningSessions(peek(uid),pending(uid));
 async function read(uid){
  if(!uid)return [];
  if(slot?.uid!==uid)slot={uid,rows:[],retryAt:0,inflight:null};
  const current=slot;
  const warm=local(uid);
  if(warm.length)return mergeListeningSessions(warm,current.rows);
  if(current.inflight)return current.inflight;
  if(now()<current.retryAt)return mergeListeningSessions(current.rows,local(uid));
  current.retryAt=now()+retryMs;
  let work;work=Promise.resolve().then(()=>fetchRows(uid)).then(rows=>{
   if(slot!==current)throw Error('Account changed.');
   // Explicit creator identity is required, even though the query is owner scoped.
   current.rows=mergeListeningSessions((Array.isArray(rows)?rows:[]).filter(row=>row?.created_by_id===uid));
   return mergeListeningSessions(current.rows,local(uid));
  }).catch(error=>{
   if(slot!==current)throw error;
   return mergeListeningSessions(current.rows,local(uid));
  }).finally(()=>{if(current.inflight===work)current.inflight=null;});
  current.inflight=work;return work;
 }
 return {read,reset};
}
