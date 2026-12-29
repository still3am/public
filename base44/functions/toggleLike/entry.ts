import { createClientFromRequest } from 'npm:@base44/sdk@0.8.72';
import { performTrackEngagement, EngagementError } from '../../shared/trackEngagement.js';
export default async function handleRequest(req){
 try{
  const client=createClientFromRequest(req),user=await client.auth.me().catch(()=>null);
  if(!user?.id)return Response.json({error:'Unauthorized'},{status:401});
  const {track_id,liked,recount_only}=await req.json();
  const result=await performTrackEngagement({scoped:client,service:client.asServiceRole.entities,uid:user.id,trackId:track_id,action:recount_only===true?'recountLike':'setLike',liked});
  return Response.json(result);
 }catch(error){const status=error instanceof EngagementError?error.status:Number(error?.response?.status??error?.status??503);return Response.json({error:error instanceof EngagementError?error.message:'Like count unavailable'},{status:[400,401,402,403,404,409,422,429,500,503].includes(status)?status:503});}
}
if(typeof Deno!=='undefined')Deno.serve(handleRequest);
