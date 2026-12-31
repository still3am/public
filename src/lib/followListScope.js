// Only the active viewer's block relationships and the requested follow list
// are read. Missing/hidden profiles are never substituted with raw User data.
export async function loadFollowList({viewerId,targetId,type,isCurrent,readBlocks,readFollows,lookup}){
 if(!viewerId||!targetId||!["followers","following"].includes(type)||!isCurrent())return null;
 const blocks=await readBlocks();
 if(!isCurrent())return null;
 if(!Array.isArray(blocks))throw Error("Block status unavailable");
 const denied=new Set();
 for(const row of blocks){
  if(row.user_id===viewerId&&row.blocked_user_id)denied.add(row.blocked_user_id);
  if(row.blocked_user_id===viewerId&&row.user_id)denied.add(row.user_id);
 }
 if(denied.has(targetId))return {users:[],partial:false,unavailable:true};
 const incoming=type==="followers";
 const filter=incoming?{following_id:targetId}:{follower_id:targetId};
 const follows=await readFollows(filter);
 if(!isCurrent())return null;
 if(!Array.isArray(follows))throw Error("Follow list unavailable");
 const ids=[...new Set(follows.filter(row=>incoming?row.following_id===targetId:row.follower_id===targetId).map(row=>incoming?row.follower_id:row.following_id).filter(id=>typeof id==="string"&&id&&!denied.has(id)))];
 if(!ids.length)return {users:[],partial:false,unavailable:follows.length>0};
 let partial=false;
 const details=await lookup(ids,()=>{partial=true;});
 if(!isCurrent())return null;
 if(!Array.isArray(details))throw Error("Profile lookup unavailable");
 const byId=new Map(details.filter(row=>ids.includes(row?.id)&&!denied.has(row.id)).map(row=>[row.id,row]));
 const users=ids.map(id=>byId.get(id)).filter(Boolean);
 return {users,partial,unavailable:!partial&&!users.length};
}
export function followListEmptyText({type,partial,unavailable,query=false}){
 if(query)return partial?"No matches among loaded profiles.":"No matches in this list.";
 if(partial)return "No profiles loaded yet.";
 if(unavailable)return "No profiles are available to display.";
 return type==="followers"?"No followers yet.":"Not following anyone yet.";
}
