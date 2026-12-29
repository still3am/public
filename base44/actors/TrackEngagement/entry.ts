import { Actor, ActorError } from 'base44:runtime/actors';
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.72';
import { performTrackEngagement, EngagementError } from '../../shared/trackEngagement.js';

// Shared live track statistics, one callable service. Never accept a supplied
// user, counter, role, timestamp or admin credential. Entity permissions remain
// unchanged; the artist's aggregate is calculated on the server.
export default class TrackEngagement extends Actor {
 static callable=['recountLike','recordPlay'];
 handleConnect(conn){conn.reject(4003,'Use a verified song engagement action.');}
 async recountLike(args,context){return this.perform('recountLike',args,context);}
 async recordPlay(args,context){return this.perform('recordPlay',args,context);}
 async perform(action,args,{identity,request}){
  if(identity?.type!=='authenticated')throw new ActorError(401,'Sign in first.');
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(key=>!(action==='recordPlay'?['trackId','requestKey']:['trackId']).includes(key)))throw new ActorError(422,'Invalid song engagement.');
  try{return await performTrackEngagement({scoped:createClientFromRequest(request),service:this.client.asServiceRole.entities,uid:identity.userId,trackId:args.trackId,requestKey:args.requestKey,action});}
  catch(error){if(error instanceof EngagementError)throw new ActorError(error.status,error.message);const status=Number(error?.status??error?.response?.status??0);if([401,402,403,404,409,422,429].includes(status))throw new ActorError(status,'Song engagement is temporarily unavailable.');throw new ActorError(503,'Song engagement could not be confirmed.');}
 }
}
