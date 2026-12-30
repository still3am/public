import {withReadTimeout} from './readTimeout.js';

// Only the current signed-in owner's visible profile records. No public
// visibility fallback, no automatic write replay, and no timeouts on writes.
const pending=new Set();
function checkCurrent(uid,current){if(!uid||!current())throw Error('Your account changed. Reopen Settings.');}
async function verifyOwner(client,uid,current){
 checkCurrent(uid,current);
 const user=await withReadTimeout(client.auth.me(),12000);
 checkCurrent(uid,current);
 if(user?.id!==uid||user.disabled||user.is_blocked)throw Error('Your account changed. Reopen Settings.');
}
export function profilePrivacyState(rows){
 const privateCount=rows.filter(row=>row.profile_private===true).length;
 return privateCount===rows.length?true:privateCount===0?false:'mixed';
}
export async function readProfilePrivacy(client,uid,current=()=>true){
 checkCurrent(uid,current);
 const page=await withReadTimeout(client.entities.PublicProfile.filter({user_id:uid,visible:true},'-updated_date',100),12000);
 checkCurrent(uid,current);
 const rows=Array.isArray(page)?page:page?.items;
 if(!Array.isArray(rows)||!rows.length||rows.length>=100||page?.has_more||page?.hasMore||rows.some(row=>!row.id||row.user_id!==uid))throw Error('Profile unavailable');
 return {rows,state:profilePrivacyState(rows)};
}
export async function saveProfilePrivacy(client,uid,enabled,current=()=>true){
 if(typeof enabled!=='boolean')throw Error('Choose a visibility setting.');
 checkCurrent(uid,current);
 if(pending.has(uid))throw Error('A visibility change is still being confirmed.');
 pending.add(uid);
 try{
  await verifyOwner(client,uid,current);
  const {rows}=await readProfilePrivacy(client,uid,current);
  for(const row of rows){
   if(row.profile_private===enabled)continue;
   await verifyOwner(client,uid,current);
   try{
    // A lost response may still be a successful write. Verify, never replay.
    await client.entities.PublicProfile.update(row.id,{profile_private:enabled});
   }catch(failure){
    await verifyOwner(client,uid,current);
    const tested=await readProfilePrivacy(client,uid,current);
    if(tested.rows.find(item=>item.id===row.id)?.profile_private!==enabled)throw failure;
   }
  }
  await verifyOwner(client,uid,current);
  const saved=await readProfilePrivacy(client,uid,current);
  if(saved.rows.some(row=>row.profile_private!==enabled))throw Error('Privacy change could not be confirmed.');
  return saved.state;
 }finally{pending.delete(uid);}
}
