// Native Note social actions are scoped to the server-confirmed song Note
// revision. Text/GIF moderation and legacy/server Notes use the existing path.
const statusOf=error=>Number(error?.response?.status??error?.status);
export function nativeNoteKey(owner,key){
 if(typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(owner)||typeof key!=='string'||key.length>350)return false;
 try{const value=JSON.parse(key);return Array.isArray(value)&&value.length===2&&typeof value[0]==='string'&&/^native:[A-Za-z0-9_-]{1,100}$/.test(value[0])&&typeof value[1]==='string'&&Number.isFinite(Date.parse(value[1]));}
 catch{return false;}
}
const supported=new Set(['note_reactions','react_note','comments','replies','comment','delete_comment']);
export async function requestNativeNoteSocial(client,action,owner,key,data={}){
 if(!supported.has(action)||!nativeNoteKey(owner,key)||typeof client.actors?.PublicNoteSocial!=='function')return null;
 const user=await client.auth.me();
 if(!user?.id||user.disabled||user.is_blocked)throw Object.assign(Error('Account unavailable.'),{status:403});
 if(Date.parse(JSON.parse(key)[1])<=Date.now())throw Object.assign(Error('This Note expired.'),{status:404});
 const payload={action,owner,key};
 for(const name of ['emoji','offset','parent_id','body','request_id','comment_id'])if(data[name]!==undefined)payload[name]=data[name];
 try{
  const result=await client.actors.PublicNoteSocial(owner).interact(payload);
  if(result?.nativeUnsupported===true)return null;
  if((await client.auth.me())?.id!==user.id)throw Object.assign(Error('Account changed.'),{status:401});
  if(Date.parse(JSON.parse(key)[1])<=Date.now())throw Object.assign(Error('This Note expired.'),{status:404});
  if(action==='react_note'||action==='note_reactions'){
   if(!Array.isArray(result?.counts)||typeof result.mine!=='string'||!Number.isFinite(result.total)||(action==='react_note'&&result.mine!==data.emoji))throw Error('Note reaction was not confirmed.');
  }
  if(['comment','delete_comment'].includes(action)&&result?.success!==true)throw Error('Your comment was not confirmed.');
  if(['comments','replies'].includes(action)&&(!Array.isArray(result?.items)||!Number.isSafeInteger(result.next_offset)))throw Error('Discussion could not be confirmed.');
  return result;
 }catch(error){
  const message=String(error?.response?.data?.error||error?.response?.data?.message||error?.message||'');
  if([404,501].includes(statusOf(error))&&/actor.*(?:not found|not available|unsupported)/i.test(message))return null;
  throw error;
 }
}
