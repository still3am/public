// Narrow authenticated operations that do not require external integrations.
// The existing entity permissions, moderation, guest receipt and admin reply
// paths remain unchanged. No support record or voter list is made public here.
export class MemberServiceError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new MemberServiceError(status,message);};
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const statusOf=error=>Number(error?.response?.status??error?.status??0);
const fields=['id','subject','status','created_date','user_id'];
const detailsFields=[...fields,'message','reply'];
const rows=page=>{const value=Array.isArray(page)?page:page?.items;if(!Array.isArray(value))fail(503,'Could not load saved records.');return value;};
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(b=>b.toString(16).padStart(2,'0')).join('');
const clean=(value,max)=>typeof value==='string'&&value.length<=max?value.trim():'';
export async function activeMember(scoped,service,uid){
 if(!validId(uid))fail(401,'Sign in first.');
 const user=await scoped.auth.me();
 if(user?.id!==uid||user.disabled||user.is_blocked)fail(403,'Your account is unavailable.');
 const confirmed=await service.User.get(uid);
 if(confirmed?.id!==uid||confirmed.disabled||confirmed.is_blocked)fail(403,'Your account is unavailable.');
 return confirmed;
}
export async function setSuggestionVote(scoped,service,uid,id,voted){
 if(!validId(id)||typeof voted!=='boolean')fail(422,'Invalid vote.');
 await activeMember(scoped,service,uid);
 // Scoped read, not an unrestricted service-role lookup.
 let visible;try{visible=await scoped.entities.Suggestion.get(id);}catch(error){if([403,404].includes(statusOf(error)))fail(404,'This idea is unavailable.');throw error;}
 if(visible?.id!==id)fail(404,'This idea is unavailable.');
 await service.Suggestion.updateMany({id},voted?{$addToSet:{voter_ids:uid}}:{$pull:{voter_ids:uid}});
 const latest=await scoped.entities.Suggestion.get(id);
 if(latest?.id!==id)fail(404,'This idea is unavailable.');
 const voters=new Set(Array.isArray(latest.voter_ids)?latest.voter_ids.filter(validId):[]);
 if(voters.has(uid)!==voted)fail(409,'The vote could not be confirmed.');
 await activeMember(scoped,service,uid);
 return {voted,vote_count:voters.size};
}
const summary=t=>({id:t.id,subject:t.subject,status:t.status,created_date:t.created_date});
export async function listOwnTickets(scoped,service,uid,cursor){
 await activeMember(scoped,service,uid);
 if(cursor!==undefined&&(typeof cursor!=='string'||!cursor||cursor.length>4096))fail(422,'Invalid request page.');
 const page=await service.SupportTicket.filter({user_id:uid},{sort:'-created_date',limit:50,...(cursor?{cursor}:{}),fields});
 const tickets=rows(page).filter(t=>t.user_id===uid&&validId(t.id)).map(summary);
 if(page.has_more&&typeof page.next_cursor!=='string')fail(503,'Could not load more requests.');
 await activeMember(scoped,service,uid);
 return {tickets,has_more:!!page.has_more,next_cursor:page.next_cursor||null};
}
export async function readOwnTicket(scoped,service,uid,id){
 if(!validId(id))fail(422,'Invalid request reference.');
 await activeMember(scoped,service,uid);
 // Owner filter required even when the caller is a platform administrator.
 const page=await service.SupportTicket.filter({id,user_id:uid},{limit:1,fields:detailsFields});
 const ticket=rows(page).find(t=>t.id===id&&t.user_id===uid);
 if(!ticket)fail(404,'This request is unavailable for your account.');
 await activeMember(scoped,service,uid);
 return {ticket:{...summary(ticket),message:ticket.message,reply:ticket.reply}};
}
export async function createOwnTicket(scoped,service,uid,args){
 await activeMember(scoped,service,uid);
 const subject=clean(args.subject,160),message=clean(args.message,5000),email=clean(args.email,254);
 if(subject.length<3||message.length<10)fail(422,'Enter a subject and a message of 10–5000 characters.');
 if(args.email&&(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))fail(422,'Check your email address.');
 const token=args.token;
 if(typeof token!=='string'||!/^[a-f0-9-]{72}$/i.test(token))fail(422,'Invalid request receipt.');
 const access_hash=await digest(token);
 const existing=rows(await service.SupportTicket.filter({user_id:uid,access_hash},{limit:1,fields:['id','user_id','subject','message','email','status']}));
 if(existing.length){
  const t=existing[0];
  if(t.user_id!==uid||t.subject!==subject||t.message!==message||t.email!==email)fail(409,'Your request changed; create a new receipt.');
  return {id:t.id,token,status:t.status,owned:true};
 }
 const recent=rows(await service.SupportTicket.filter({user_id:uid,created_date:{$gte:new Date(Date.now()-600000).toISOString()}},{limit:5,fields:['id','user_id']}));
 if(recent.filter(t=>t.user_id===uid).length>=5)fail(429,'Please wait a few minutes before sending another request.');
 await activeMember(scoped,service,uid);
 const ticket=await service.SupportTicket.create({user_id:uid,subject,message,email,access_hash,status:'open',reply:''});
 if(!validId(ticket?.id))fail(503,'Your request could not be confirmed.');
 return {id:ticket.id,token,status:'open',owned:true};
}
