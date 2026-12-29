import {base44} from '@/api/base44Client';
const status=error=>Number(error?.response?.status??error?.status??error?.statusCode??0);
const unavailable=error=>status(error)===501||status(error)===404&&/actor|method|endpoint/i.test(String(error?.message||error?.response?.data?.error||''));
async function call(uid,method,args){
 if(!uid||typeof base44.actors?.MemberServices!=='function')return null;
 try{
  const room=base44.actors.MemberServices(uid);
  if(typeof room?.[method]!=='function')return null;
  return await room[method](args);
 }catch(error){if(unavailable(error))return null;throw error;}
}
export async function voteOnIdea(uid,id,voted){
 const result=await call(uid,'vote',{id,voted});
 if(result===null){
  // Older deployments retain their existing vote endpoint. Read the actual
  // state before using its toggle semantics to avoid a repeat flipping it.
  const current=await base44.entities.Suggestion.get(id);
  const voters=new Set(current?.voter_ids||[]);
  if(voters.has(uid)===voted)return {voted,vote_count:voters.size};
  const response=await base44.functions.invoke('voteSuggestion',{suggestion_id:id});
  if(!Array.isArray(response?.data?.voter_ids))throw Error('Vote was not confirmed.');
  const confirmed=new Set(response.data.voter_ids);
  if(confirmed.has(uid)!==voted)throw Error('Vote was not confirmed.');
  return {voted,vote_count:confirmed.size};
 }
 if(result?.voted!==voted||!Number.isSafeInteger(result.vote_count)||result.vote_count<0)throw Error('Vote was not confirmed.');
 return result;
}
export async function ownSupportAction(uid,action,values={}){
 const method={myTickets:'listTickets',ticket:'readTicket',contact:'createTicket'}[action];
 // Explicitly imported, token-bearing receipts remain on their original
 // capability path unless known to be created by the active account.
 if(uid&&method&&!(action==='ticket'&&values.token&&!values.owned)){
  const args=action==='myTickets'?(values.cursor?{cursor:values.cursor}:{}):action==='ticket'?{id:values.id}:{subject:values.subject,message:values.message,email:values.email,token:values.token};
  const result=await call(uid,method,args);
  if(result!==null)return result;
 }
 const {owned,token,...rest}=values;
 return (await base44.functions.invoke('safety',{action,...rest,...(action==='ticket'&&token?{token}:{})}))?.data;
}
