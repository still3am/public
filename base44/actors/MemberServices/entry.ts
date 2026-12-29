import {Actor,ActorError} from 'base44:runtime/actors';
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.72';
import {MemberServiceError,setSuggestionVote,listOwnTickets,readOwnTicket,createOwnTicket} from '../../shared/memberServices.js';
export default class MemberServices extends Actor{
 static callable=['vote','listTickets','readTicket','createTicket'];
 handleConnect(conn){conn.reject(4003,'Use an authenticated member action.');}
 async vote(args,context){return this.perform('vote',args,context);}
 async listTickets(args,context){return this.perform('listTickets',args,context);}
 async readTicket(args,context){return this.perform('readTicket',args,context);}
 async createTicket(args,context){return this.perform('createTicket',args,context);}
 async perform(action,args,{identity,request}){
  if(identity?.type!=='authenticated')throw new ActorError(401,'Sign in first.');
  const fields={vote:['id','voted'],listTickets:['cursor'],readTicket:['id'],createTicket:['subject','message','email','token']}[action];
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(key=>!fields.includes(key)))throw new ActorError(422,'Invalid member action.');
  try{
   const scoped=createClientFromRequest(request),service=this.client.asServiceRole.entities,uid=identity.userId;
   if(action==='vote')return await setSuggestionVote(scoped,service,uid,args.id,args.voted);
   if(action==='listTickets')return await listOwnTickets(scoped,service,uid,args.cursor);
   if(action==='readTicket')return await readOwnTicket(scoped,service,uid,args.id);
   return await createOwnTicket(scoped,service,uid,args);
  }catch(error){if(error instanceof MemberServiceError)throw new ActorError(error.status,error.message);const status=Number(error?.response?.status??error?.status??0);throw new ActorError([401,402,403,404,409,422,429].includes(status)?status:503,'Your action could not be confirmed.');}
 }
}
