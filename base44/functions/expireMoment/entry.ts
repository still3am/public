import {createClientFromRequest} from 'npm:@base44/sdk@0.8.54';
// The workflow's app-admin identity is required. Each run can expire only its
// original, explicitly temporary Moment after the server-assigned deadline.
export async function expireMoment(b,id,now=Date.now()){
 if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))throw Object.assign(Error('Invalid Moment.'),{status:400});
 const s=b.asServiceRole,p=await s.entities.Moment.get(id).catch(e=>{if((e.status??e.response?.status)===404)return null;throw e;});
 if(!p||p.lifetime!=='24h'||!['published','expired'].includes(p.status))return {expired:false};
 const expiry=Date.parse(p.expires_at);if(!Number.isFinite(expiry)||expiry>now)return {expired:false};
 await s.entities.Moment.updateMany({id,lifetime:'24h',expires_at:p.expires_at,status:{$in:['published','expired']}},{$set:{status:'expired',caption:'',lyric_excerpt:'',media:[],liker_ids:[],emoji_reactions:[]}});
 await s.entities.MomentComment.deleteMany({moment_id:id});
 await s.entities.MomentView.deleteMany({moment_id:id});
 return {expired:true};
}
export default async function(req){try{const b=createClientFromRequest(req),user=await b.auth.me().catch(e=>{if((e.status??e.response?.status)===401)return null;throw e;});if(!user)return Response.json({error:'Sign in required.'},{status:401});if(user.role!=='admin'||user.disabled||user.is_blocked)return Response.json({error:'Administrator access required.'},{status:403});const {moment_id}=await req.json();return Response.json(await expireMoment(b,moment_id));}catch(e){return Response.json({error:e.message||'Expiry failed.'},{status:e.status??e.response?.status??500});}}
