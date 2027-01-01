import {Actor,ActorError} from 'base44:runtime/actors';
import {createClientFromRequest} from 'npm:@base44/sdk@0.8.72';
import {executeSongMoment,SongMomentError} from '../../shared/songMomentsService.js';
import {moderateSongMoment} from '../../shared/songMomentModeration.js';
export default class SongMomentDiscussion extends Actor {
 static callable=['interact'];
 pending=new Map();
 handleConnect(conn){conn.reject(4003,'Use an authenticated song discussion action.');}
 async interact(data,{identity,request}){
  if(identity?.type!=='authenticated')throw new ActorError(401,'Sign in first.');
  const scoped=createClientFromRequest(request),uid=identity.userId,privileged=this.client.asServiceRole;
  // Serialize one author's writes in a song discussion. Room id is never an
  // auth claim, and durable readback/canonical dedupe remains in the service.
  const previous=this.pending.get(uid)||Promise.resolve();
  const next=previous.catch(()=>{}).then(()=>executeSongMoment({scoped,service:privileged.entities,uid,moderate:text=>moderateSongMoment(privileged,text)},data));
  this.pending.set(uid,next);
  try{return await next;}
  catch(error){const status=Number(error?.response?.status??error?.status??0);throw new ActorError([400,401,402,403,404,409,422,429,503].includes(status)?status:503,error instanceof SongMomentError?error.message:status===402?'This action is temporarily unavailable. Your draft was not posted.':'Song Moments could not be confirmed.');}
  finally{if(this.pending.get(uid)===next)this.pending.delete(uid);}
 }
}

// Revision: private-profile self-only Song Moments; fixed quick comments remain, arbitrary comments moderated.
