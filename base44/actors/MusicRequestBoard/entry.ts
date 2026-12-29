import {Actor,ActorError} from 'base44:runtime/actors';
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.72';
import {readMusicRequestBoard,setMusicRequestSupport,MusicBoardError} from '../../shared/musicRequestBoard.js';
export default class MusicRequestBoard extends Actor{
 static callable=['listRequests','setSupport'];
 handleConnect(conn){conn.reject(4003,'Use an authenticated board action.');}
 async listRequests(args,context){return this.perform('list',args,context);}
 async setSupport(args,context){return this.perform('support',args,context);}
 async perform(action,args,{identity,request}){
  if(identity?.type!=='authenticated')throw new ActorError(401,'Sign in to use Music Requests.');
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(key=>!(action==='support'?['requestKey','support']:[]).includes(key)))throw new ActorError(422,'Invalid board action.');
  try{
   const scoped=createClientFromRequest(request),service=this.client.asServiceRole.entities,uid=identity.userId;
   return action==='list'?await readMusicRequestBoard(scoped,service,uid):await setMusicRequestSupport(scoped,service,uid,args.requestKey,args.support);
  }catch(error){if(error instanceof MusicBoardError)throw new ActorError(error.status,error.message);const status=Number(error?.response?.status??error?.status??0);throw new ActorError([401,402,403,404,409,422,429].includes(status)?status:503,'Music Requests could not be confirmed.');}
 }
}
