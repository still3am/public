import { createClientFromRequest } from 'npm:@base44/sdk';

const hour=3600000;
const validId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function requireThat(ok,message='Operation unavailable',status=403){
  if(!ok)throw Object.assign(Error(message),{publicStatus:status});
}
async function verify(publicKey,challenge,signature){
  try{
    const key=await crypto.subtle.importKey('raw',bytes(publicKey),'Ed25519',false,['verify']);
    return await crypto.subtle.verify('Ed25519',key,bytes(signature),new TextEncoder().encode(challenge));
  }catch{return false;}
}
export default async function handleRequest(req){
  try{
    requireThat(req.method==='POST','Use POST',405);
    const client=createClientFromRequest(req),me=await client.auth.me();
    requireThat(me?.id&&!me.disabled&&!me.is_blocked,'Active account required',401);
    const controlId=Deno.env.get('PUBLIC_CONTROL_ID');
    const identity=Deno.env.get('PUBLIC_IDENTITY_KEY'),legal=Deno.env.get('PUBLIC_RIGHTS_KEY');
    if(!controlId||!identity||!legal||identity.trim()===legal.trim())return Response.json({configured:false});
    requireThat(bytes(identity).length===32&&bytes(legal).length===32&&
      bytes(identity).some((value,index)=>value!==bytes(legal)[index]),'Invalid verification configuration',503);
    const {PlatformControl:table,User}=client.asServiceRole.entities;
    const row=await table.get(controlId);
    let state=JSON.parse(row.ledger);
    const {owner,pending:p}=state;
    requireThat(validId(owner)&&row.revision&&Array.isArray(state.history),'Invalid control record',503);
    const mine=me.id===owner, invited=me.id===p?.to;
    requireThat(mine||invited);
    const body=await req.json(),now=Date.now();
    const live=Deno.env.get('PUBLIC_TRANSFER_LIVE')==='enabled';
    const account=async id=>{
      const u=await User.get(id);
      requireThat(u?.id===id&&!u.disabled&&!u.is_blocked&&['admin','user'].includes(u.role),'Account ineligible');
      return u;
    };
    const current=await account(owner);
    requireThat(current.role==='admin','Operator review required',409);
    const view=()=>({configured:true,live,owner,mine,pending:p,revision:row.revision,
      history:mine?state.history.slice(-20):[],serverTime:now});
    if(body.action==='status')return Response.json(view());
    requireThat(body.revision===row.revision,'Refresh before continuing',409);
    const action=body.prepare===true?body.step:body.action;
    async function commit(event,pending,newOwner=owner){
      const revision=crypto.randomUUID();
      const transfer=pending||state.pending;
      const entry={event,actor:me.id,at:Date.now(),from:owner,to:transfer.to,caseId:transfer.caseId,
        request:transfer.id,previous:row.revision,revision};
      const next={owner:newOwner,pending,history:[...state.history,entry]};
      await table.updateMany({id:controlId,revision:row.revision},{$set:{revision,ledger:JSON.stringify(next)}});
      const saved=await table.get(controlId);
      requireThat(saved.revision===revision,'State changed. Refresh before continuing.',409);
      row.revision=revision;state=next;
    }
    if(action==='cancel'&&!body.prepare){
      requireThat(p&&p.phase!=='applying'&&body.confirm==='CANCEL');
      await commit(now>=p.expires?'expired':mine?'cancelled':'declined',null);
      return Response.json({ok:true});
    }
    const start=action==='initiate',accept=action==='accept',finish=action==='finalize';
    requireThat((start&&mine&&!p)||(accept&&invited&&p?.phase==='offered')||
      (finish&&mine&&p?.phase==='accepted'&&now>=p.ready&&live));
    if(p)requireThat(now<p.expires,'Expired. Cancel this request.',409);
    const to=start?body.to:p.to,caseId=start?body.caseId:p.caseId;
    requireThat(validId(to)&&to!==owner&&validId(caseId),'Check recipient and review reference',422);
    const target=await account(to);
    requireThat(target.role==='user','Choose an active standard user');
    if(body.prepare===true)body.issued=now;
    const challenge=JSON.stringify(['PUBLIC-operator-v1',controlId,row.revision,action,me.id,owner,to,caseId,body.issued]);
    if(body.prepare===true)return Response.json({challenge,issued:now,name:target.display_name||target.username||to,to,caseId});
    requireThat(Number.isSafeInteger(body.issued)&&body.issued<=now+30000&&now-body.issued<10*60000,'Refresh verification',422);
    requireThat(body.confirm===action.toUpperCase()+' '+to&&body.consent===true,'Confirmation required',422);
    requireThat(await verify(identity,challenge,body.proof),'Identity verification required');
    if(start){
      await commit('initiated',{id:crypto.randomUUID(),to,caseId,phase:'offered',expires:now+72*hour});
    }else if(accept){
      requireThat(now+24*hour<p.expires,'Insufficient time for review. Cancel and restart.',409);
      await commit('accepted',{...p,phase:'accepted',ready:now+24*hour});
    }else{
      requireThat(await verify(legal,challenge,body.clearance),'Independent licensing and legal clearance required');
      // Claim this exact revision before touching roles. An interrupted application
      // stays locked for operator reconciliation, never automatic replay.
      await commit('applying',{...p,phase:'applying'});
      requireThat((await account(owner)).role==='admin'&&(await account(to)).role==='user','Operator review required',409);
      try{
        await User.update(to,{role:'admin'});
      requireThat((await account(to)).role==='admin','Verify recipient access',409);
      await User.update(owner,{role:'user'});
      requireThat((await account(owner)).role==='user'&&(await account(to)).role==='admin','Verify role changes',409);
        await commit('completed',null,to);
      }catch{
        // Compensate only when the original operator still has verified access
        // and this is still our lock. Never demote the only remaining admin.
        const locked=await table.get(controlId);
        if(locked.revision===row.revision&&state.pending?.phase==='applying'&&(await account(owner)).role==='admin'){
          if((await account(to)).role==='admin')await User.update(to,{role:'user'});
          if((await account(to)).role==='user')await commit('roles_restored',state.pending);
        }
        requireThat(false,'Transfer interrupted. Operator reconciliation required.',503);
      }
    }
    return Response.json({ok:true});
  }catch(e){
    return Response.json({error:e.publicStatus?e.message:'Transfer unavailable. Check status before retrying.'},{status:e.publicStatus||503});
  }
}
if(typeof Deno!=='undefined')Deno.serve(handleRequest);
