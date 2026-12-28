import {createClientFromRequest} from 'npm:@base44/sdk@0.8.72';
// Older clients share the same records and permission checks as the new app.
// No separate privileged legacy message implementation remains callable.
Deno.serve(async request=>{
 try {
  const client=createClientFromRequest(request),me=await client.auth.me();
  if(!me?.id||me.disabled||me.is_blocked)return Response.json({error:'Sign in to use Messages.'},{status:401});
  const data=await request.json();
  if(!data||typeof data.action!=='string')return Response.json({error:'Choose a Messages action.'},{status:400});
  if(data.gifId||data.lyrics)return Response.json({error:'Use the updated PUBLIC Messages composer.'},{status:422});
  const input={...data,...(data.trackId&&!data.share?{share:{kind:'track',ref:data.trackId}}:{})};
  const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
  const room=valid(input.id)?'chat-'+input.id:input.action==='start'&&valid(input.recipientId)?'pair-'+[me.id,input.recipientId].sort().join('-'):'listener-'+me.id;
  const result=await client.actors.PublicMessages(room).request(input);
  return Response.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch(error){
  const status=Number(error?.status??error?.response?.status??error?.statusCode)||503;
  return Response.json({error:status<500&&typeof error?.message==='string'?error.message:'Messages are temporarily unavailable.'},{status:status>=400&&status<=599?status:503,headers:{'Cache-Control':'no-store'}});
 }
});
