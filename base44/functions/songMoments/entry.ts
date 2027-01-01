import {createClientFromRequest} from 'npm:@base44/sdk';
import {executeSongMoment,SongMomentError} from '../../shared/songMomentsService.js';
import {moderateSongMoment} from '../../shared/songMomentModeration.js';
export default async function handleRequest(req){
 try{
  const scoped=createClientFromRequest(req),me=await scoped.auth.me(),privileged=scoped.asServiceRole;
  const data=await req.json();
  const result=await executeSongMoment({scoped,service:privileged.entities,uid:me?.id,moderate:text=>moderateSongMoment(privileged,text)},data);
  return Response.json(result);
 }catch(error){
  const status=Number(error?.response?.status??error?.status??0);
  return Response.json({error:error instanceof SongMomentError?error.message:status===402?'This action is temporarily unavailable. Your draft was not posted.':'Song Moments could not be confirmed.'},{status:[400,401,402,403,404,409,422,429,503].includes(status)?status:503});
 }
}
if(typeof Deno!=='undefined')Deno.serve(handleRequest);

// Revision: private-profile self-only Song Moments; fixed quick comments remain, arbitrary comments moderated.
