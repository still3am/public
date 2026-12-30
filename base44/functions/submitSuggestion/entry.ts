import {createClientFromRequest} from 'npm:@base44/sdk@0.8.72';
import {createMemberSuggestion} from '../../shared/suggestionSubmission.js';
import {MemberServiceError} from '../../shared/memberServices.js';
export default async function(req){
 try{
  const scoped=createClientFromRequest(req),user=await scoped.auth.me().catch(e=>{if(Number(e?.status??e?.response?.status)===401)return null;throw e;});
  if(!user)return Response.json({error:"Sign in first."},{status:401});
  const body=await req.json().catch(()=>null);
  const suggestion=await createMemberSuggestion(scoped,scoped.asServiceRole.entities,user.id,body);
  return Response.json({suggestion});
 }catch(error){
  if(error instanceof MemberServiceError)return Response.json({error:error.message},{status:error.status});
  const status=Number(error?.response?.status??error?.status);
  return Response.json({error:"The idea could not be confirmed."},{status:[401,402,403,409,422,429].includes(status)?status:503});
 }
}
