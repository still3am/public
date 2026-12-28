import { Actor, ActorError } from 'base44:runtime/actors';
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.72';

// This realtime relationship service has one callable operation. Authentication
// and the two-way block check live here, never in a client-supplied role or ID.
// The existing Follow entity stays administrator-created.
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
const deny=(status,message)=>{throw new ActorError(status,message);};
const rows=page=>{
 if(Array.isArray(page))return page;
 if(Array.isArray(page?.items))return page.items;
 deny(503,'Could not confirm relationship state.');
};
const statusOf=error=>Number(error?.response?.status??error?.status??error?.statusCode??0);
export default class FollowGraph extends Actor {
 static callable=['followPublicProfile'];
 // Clients use the supported method call rather than a presence connection.
 handleConnect(conn){conn.reject(4003,'Use an authenticated relationship action.');}
 async followPublicProfile(args,{identity,request}){
  if(identity?.type!=='authenticated'||!validId(identity.userId))deny(401,'Sign in first.');
  const uid=identity.userId,target=args?.targetId;
  if(!args||Object.keys(args).length!==1||!validId(target)||target===uid)deny(422,'Invalid follow target.');
  const scoped=createClientFromRequest(request);
  const service=this.client.asServiceRole.entities;
  const current=async()=>{
   const me=await scoped.auth.me().catch(error=>{
    if([401,403].includes(statusOf(error)))deny(401,'Sign in first.');
    throw error;
   });
   if(me?.id!==uid||me?.disabled||me?.is_blocked)deny(403,'Account unavailable.');
   return me;
  };
  const verify=async()=>{
   await current();
   const [blocks,person,profilePage]=await Promise.all([
    service.Block.filter({$or:[{user_id:uid,blocked_user_id:target},{user_id:target,blocked_user_id:uid}]},'-created_date',1),
    service.User.get(target).catch(error=>{if(statusOf(error)===404)return null;throw error;}),
    service.PublicProfile.filter({user_id:target},'-updated_date',1)
   ]);
   if(rows(blocks).length)deny(403,'Interaction is unavailable because a user is blocked.');
   const profile=rows(profilePage)[0];
   if(person?.id!==target||person.disabled||person.is_blocked||profile?.user_id!==target||profile.visible!==true||profile.profile_private===true)deny(403,'This account is unavailable for following.');
   await current();
  };
  const query={follower_id:uid,following_id:target},follows=service.Follow;
  const read=async()=>{
   const found=rows(await follows.filter(query,'-created_date',100));
   if(found.some(row=>!validId(row.id)||row.follower_id!==uid||row.following_id!==target))deny(503,'Could not confirm relationship state.');
   return found;
  };
  const response=row=>({id:row.id,follower_id:uid,following_id:target});
  await verify();
  const existing=await read();if(existing.length)return response(existing[0]);
  await verify();
  const saved=await follows.create(query);
  if(!validId(saved?.id)||saved.follower_id!==uid||saved.following_id!==target)deny(503,'Follow was not confirmed.');
  // A late block or disabled/private account cannot turn an in-flight request
  // into an unauthorized follow. Only remove the row created by this call.
  try{await verify();}catch(error){
   try{await follows.delete(saved.id);}catch(cleanup){if(statusOf(cleanup)!==404)deny(503,'Follow confirmation unavailable.');}
   throw error;
  }
  const confirmed=await read();
  if(!confirmed.length)deny(503,'Follow was not confirmed.');
  // Resolve concurrent attempts to the same exact pair deterministically.
  // No caller-supplied room identifier is used as authorization or attribution.
  const ordered=[...confirmed].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const chosen=ordered[0];
  for(const duplicate of ordered.slice(1)){
   try{await follows.delete(duplicate.id);}catch(error){if(statusOf(error)!==404)throw error;}
  }
  const final=await read();
  if(!final.some(row=>row.id===chosen.id))deny(503,'Follow was not confirmed.');
  return response(chosen);
 }
}
