// Single-flight audience check for concurrent Track metadata reads. Do not
// retain an authorization result once the request completes; a block, account
// switch or sign-out invalidates outstanding work immediately.
const changed=()=>Object.assign(Error('Your account changed while loading.'),{status:401,code:'PUBLIC_ACCOUNT_CHANGED'});
export function createTrackAudienceResolver(readIdentity,readBlocks){
 let generation=0,pending=null;
 const reset=()=>{generation++;pending=null;};
 const read=()=>{
  if(pending)return pending;
  const version=generation;let task;
  task=(async()=>{
   const current=await readIdentity();
   if(generation!==version)throw changed();
   if(current?.disabled||current?.is_blocked)throw Object.assign(Error('Account unavailable'),{status:403});
   if(!current?.id||current.role==='admin')return {hidden:[],assertCurrent:()=>{if(generation!==version)throw changed();}};
   const rows=await readBlocks(current.id);
   if(generation!==version)throw changed();
   if(!Array.isArray(rows))throw Error('Your music privacy settings could not load.');
   const hidden=[...new Set(rows.filter(row=>row&&(row.user_id===current.id||row.blocked_user_id===current.id)).map(row=>row.user_id===current.id?row.blocked_user_id:row.user_id).filter(Boolean))];
   return {hidden,assertCurrent:()=>{if(generation!==version)throw changed();}};
  })().finally(()=>{if(pending===task)pending=null;});
  pending=task;return task;
 };
 return {read,reset};
}
