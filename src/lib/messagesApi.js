import {base44} from '@/api/base44Client';
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
let generation=0;
if(typeof window!=='undefined')window.addEventListener('account:cleared',()=>{generation++;});
export const messageError=error=>{
 const value=error?.response?.data?.error||error?.message||'Messages are temporarily unavailable.';
 const status=Number(error?.response?.status??error?.status??error?.statusCode);
 if(status===402)return 'Message or attachment service is temporarily unavailable. Your draft is safe.';
 if(/platform domain/i.test(String(value)))return 'Messages is available on the published PUBLIC site.';
 if(status===401)return 'Sign in again to use Messages.';
 if(status===429)return 'Please slow down. Your draft is safe.';
 return typeof value==='string'&&value.length<240?value:'Messages are temporarily unavailable. Your draft is safe.';
};
export async function messagesApi(action,data={},uid){
 // The ID selects a room for serialization only. Server identity always comes
 // from the signed-in request, never from this argument.
 const started=generation;
 if(!validId(uid))throw Object.assign(Error('Sign in to use Messages.'),{status:401});
 if(typeof base44.actors?.PublicMessages!=='function')throw Error('Messages is temporarily unavailable.');
 const room=validId(data.id)?'chat-'+data.id:action==='start'&&validId(data.recipientId)?'pair-'+[uid,data.recipientId].sort().join('-'):'listener-'+uid;
 const result=await base44.actors.PublicMessages(room).request({...data,action});
 if(started!==generation)throw Object.assign(Error('Account changed.'),{status:401});
 if(!result||typeof result!=='object'||result.error)throw Error(result?.error||'Messages request was not confirmed.');
 return result;
}
export function messagesChanged(uid){
 if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('public:messages-change',{detail:{uid}}));
}
export const isMessageId=validId;
