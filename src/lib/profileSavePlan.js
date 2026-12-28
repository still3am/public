// Group independent profile edits so an unavailable moderation service does not
// prevent structured changes from reaching their existing authorized paths.
const sections=[
 ["Profile songs",["featured_track_id","top_track_ids"]],
 ["Social links",["website","instagram","twitter","soundcloud"]],
 ["Avatar",["avatar_url","avatar_video_url","avatar_gif_url"]],
 ["Banner",["banner_use_default","banner_url","banner_mobile_url","banner_video_url","banner_gif_url"]],
 ["Profile appearance",["profile_background_mode","profile_background_colors","profile_background_motion","profile_background_speed"]]
];
export function planProfileChanges(changes){
 const remaining={...changes},groups=[];
 for(const [label,keys] of sections){
  const patch={};
  for(const key of keys)if(Object.hasOwn(remaining,key)){patch[key]=remaining[key];delete remaining[key];}
  if(Object.keys(patch).length)groups.push({label,patch});
 }
 if(Object.keys(remaining).length)groups.push({label:"Profile text",patch:remaining});
 return groups;
}
export async function saveProfileGroups(client,uid,changes,readForm){
 const owner=async()=>{
  const account=await client.auth.me();
  if(!uid||account?.id!==uid||account.disabled||account.is_blocked)
   throw Object.assign(Error("Your account changed or is unavailable. Reopen your profile."),{status:403,accountChanged:true});
  return account;
 };
 const completed={},failures=[];
 for(const group of planProfileChanges(changes)){
  await owner();
  try{
   await client.auth.updateMe(group.patch);
   const confirmed=await owner(),form=readForm(confirmed);
   if(Object.entries(group.patch).some(([key,value])=>JSON.stringify(form[key])!==JSON.stringify(value)))
    throw Error("Changes were not confirmed.");
   Object.assign(completed,group.patch);
  }catch(error){
   // Never continue on a different account or a lost authorization.
   if(error?.accountChanged)throw error;
   await owner();
   const status=Number(error?.response?.status??error?.status);
   if(status===401||status===403)throw error;
   failures.push({label:group.label,error});
  }
 }
 return {completed,failures,account:await owner()};
}
export function profileGroupError(failures,completed,formatError){
 const labels=failures.map(f=>f.label).join(", ");
 const limited=failures.some(f=>(f.error?.response?.status??f.error?.status)===402);
 const detail=limited?"Some changes need PUBLIC’s safety service, which is temporarily unavailable.":formatError(failures[0]?.error,"Your profile changes could not save.");
 return (Object.keys(completed).length?"Other changes were saved. ":"")+labels+" not confirmed. "+detail+" Your unsaved edits are still here.";
}

const pendingNameKey=uid=>"public:pending-onboarding-name:"+uid;
export function rememberPendingProfileName(uid,name,storage=globalThis.localStorage){
 if(typeof uid!=="string"||!uid||typeof name!=="string"||name.trim().length<2||name.trim().length>60)return;
 try{storage?.setItem(pendingNameKey(uid),name.trim());}catch{}
}
export function readPendingProfileName(uid,storage=globalThis.localStorage){
 try{const value=uid&&storage?.getItem(pendingNameKey(uid));return typeof value==="string"&&value.trim().length>=2&&value.trim().length<=60?value.trim():"";}catch{return "";}
}
export function clearPendingProfileName(uid,storage=globalThis.localStorage){
 try{if(uid)storage?.removeItem(pendingNameKey(uid));}catch{}
}
