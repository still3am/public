// Native removal is intentionally limited to the signed-in follower's own
// existing records. Creation continues through server authorization; an app
// admin may use the native route only after both accounts and blocks are checked.
const invalid=message=>Object.assign(Error(message),{status:403});
const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id);
export async function followWrite(client, method, args, fallback) {
 const user=await client.auth.me();
 if(!validId(user?.id)||user.disabled||user.is_blocked)throw invalid("Account unavailable.");
 if(!["create","deleteMany"].includes(method))return fallback();
 const query=args[0];
 if(!query||Object.keys(query).length!==2||Object.keys(query).some(k=>!["follower_id","following_id"].includes(k))||
    query.follower_id!==user.id||!validId(query.following_id)||query.following_id===user.id)throw invalid("Invalid follow target.");
 const current=async()=>{
  const account=await client.auth.me();
  if(account?.id!==user.id||account.disabled||account.is_blocked)throw invalid("Account changed or unavailable.");
  return account;
 };
 const follows=client.entities.Follow;
 if(method==="deleteMany"){
  // The native server's ownership rule permits removal but not creation or
  // modification. No blocked user's consent is needed to stop following.
  // Delete only the exact confirmed pair, at most 100 rows per batch.
  const removed=[];
  for(let batch=0;batch<20;batch++){
   await current();
   const page=rows(await follows.filter(query,"-created_date",100));
   if(!page.length)return removed;
   for(const row of page){
    if(!row.id||row.follower_id!==user.id||row.following_id!==query.following_id)throw invalid("Invalid follow record.");
    await current();
    try{await follows.delete(row.id);}
    catch(error){const status=error?.response?.status??error?.status;if(status===403){await current();return fallback();}if(status!==404)throw error;}
    removed.push(row.id);
   }
   const remaining=rows(await follows.filter(query,"-created_date",1));
   if(!remaining.length)return removed;
   if(remaining.some(row=>removed.includes(row.id)))throw Error("Follow removal was not confirmed.");
  }
  throw Error("Follow removal could not be confirmed.");
 }
 // The first-party realtime relationship service verifies the authenticated
 // follower and target on the server, including both directions of blocks.
 // It never accepts a caller-supplied role or writes a foreign follow.
 if(typeof client.actors?.FollowGraph==="function"){
  try{
   await current();
   const result=await client.actors.FollowGraph(user.id+"-"+query.following_id).followPublicProfile({targetId:query.following_id});
   await current();
   if(!validId(result?.id)||result.follower_id!==user.id||result.following_id!==query.following_id)throw Error("Follow was not confirmed.");
   return result;
  }catch(error){
   // Only an explicitly unavailable actor endpoint permits the legacy route.
   // Authorization denials, quota failures and uncertain writes do not bypass it.
   const status=Number(error?.response?.status??error?.status??error?.statusCode??0);
   if(![404,501].includes(status))throw error;
  }
 }
 if(user.role!=="admin")return fallback();
 const available=async()=>{
  if((await current()).role!=="admin")throw invalid("Account changed or unavailable.");
  const blocks=rows(await client.entities.Block.filter({$or:[
   {user_id:user.id,blocked_user_id:query.following_id},
   {user_id:query.following_id,blocked_user_id:user.id}
  ]},"-created_date",1));
  if(blocks.length)throw invalid("Interaction is unavailable because a user is blocked.");
  const target=await client.entities.User.get(query.following_id);
  if(!target?.id||target.id!==query.following_id||target.disabled||target.is_blocked)throw invalid("Account unavailable.");
  if((await current()).role!=="admin")throw invalid("Account changed or unavailable.");
 };
 await available();
 const existing=rows(await follows.filter(query,"-created_date",1));
 if(existing.length)return existing[0];
 await available();
 return follows.create({follower_id:user.id,following_id:query.following_id});
}
// Confirm persistence before showing success; share a lock across all entry points.
const pending=new Map();
const rows=page=>{if(Array.isArray(page))return page;if(Array.isArray(page?.items))return page.items;throw Error('Could not confirm follow status.');};
export function followError(error){
 if(error?.code==='FOLLOW_QUEUED')return error.message;
 const status=error?.response?.status??error?.status;
 if(status===402)return 'Couldn’t save this follow right now. Please try again later.';
 if(status===401)return 'Sign in again to follow this listener.';
 if(status===403){
  const reason=String(error?.response?.data?.error||error?.response?.data?.message||error?.message||'');
  if(/user is blocked|account is unavailable|account unavailable|suspended/i.test(reason))return 'This account is unavailable for following.';
  if(/platform domain/i.test(reason))return 'Following is unavailable in this preview. Open the published PUBLIC site and retry.';
  return 'PUBLIC could not authorize this follow. Please sign in again and retry.';
 }
 return error?.message==='Follow change already in progress.'?error.message:'Your follow change could not be confirmed. Refresh the profile and try again.';
}
export function setFollowState(client,uid,target,desired,{canWrite=()=>true}={}){
 if(!uid||!target||uid===target)return Promise.reject(Error('Invalid follow target.'));
 const key=uid+':'+target;
 const active=pending.get(key);
 if(active)return active.desired===desired?active.promise:Promise.reject(Error('Follow change already in progress.'));
 const promise=(async()=>{
  const current=await client.auth.me();
  if(current?.id!==uid||current.is_blocked||current.disabled)throw Object.assign(Error('Account unavailable.'),{status:401});
  const query={follower_id:uid,following_id:target};
  const read=async()=>rows(await client.entities.Follow.filter(query,'-created_date',1)).length>0;
  const before=await read();
  if(before===desired)return {following:before,changed:false};
  if(!canWrite())throw Error('Follow request cancelled.');
  const confirmedAccount=await client.auth.me();
  if(confirmedAccount?.id!==uid||confirmedAccount.disabled||confirmedAccount.is_blocked||!canWrite())throw invalid('Account changed or unavailable.');
  try{
   if(desired){const saved=await client.entities.Follow.create(query);if(!saved?.id)throw Error('Follow was not confirmed.');}
   else await client.entities.Follow.deleteMany(query);
  }catch(error){
   // A lost response can still represent a committed write. A read reconciles it.
   if(await read().catch(()=>!desired)===desired)return {following:desired,changed:true};
   throw error;
  }
  if(await read()!==desired)throw Error('Follow was not confirmed.');
  return {following:desired,changed:true};
 })();
 pending.set(key,{desired,promise});
 const cleanup=()=>{if(pending.get(key)?.promise===promise)pending.delete(key);};
 promise.then(cleanup,cleanup);
 return promise;
}

// A suspended integration service must not lose an explicit Follow tap.
// This is a private, account-scoped device outbox, never an actual Follow row.
// Only the original server-authorized path can commit a queued relationship.
const FOLLOW_PENDING_PREFIX='public:follow-pending:';
const EXPIRES=7*24*60*60*1000,RETRY=15*60*1000,MAX_PENDING=40;
const FOLLOW_ROUTE_VERSION='realtime-v1';
const keyFor=uid=>FOLLOW_PENDING_PREFIX+encodeURIComponent(uid);
const statusOf=e=>Number(e?.response?.status??e?.status??0);
function pendingStore(uid,now=Date.now()){
 if(!validId(uid)||typeof localStorage==='undefined')return {};
 try{
  const data=JSON.parse(localStorage.getItem(keyFor(uid))||'{}');
  if(!data||typeof data!=='object'||Array.isArray(data))return {};
  return Object.fromEntries(Object.entries(data).filter(([id,item])=>validId(id)&&id!==uid&&item&&typeof item.token==='string'&&Number.isFinite(item.created)&&item.created<=now&&now-item.created<EXPIRES&&Number.isFinite(item.next)));
 }catch{return {};}
}
function pendingEvent(uid,target,state,message){
 if(typeof window!=='undefined'&&typeof CustomEvent==='function')window.dispatchEvent(new CustomEvent('follows:pending',{detail:{uid,followingId:target,state,message}}));
}
function writePending(uid,data){
 try{
  if(Object.keys(data).length)localStorage.setItem(keyFor(uid),JSON.stringify(data));
  else localStorage.removeItem(keyFor(uid));
  return true;
 }catch{return false;}
}
export function isFollowPending(uid,target){return !!pendingStore(uid)[target];}
export function cancelPendingFollow(uid,target){
 const list=pendingStore(uid);
 if(!list[target])return false;
 if(Number(list[target].processingUntil)>Date.now())return false;
 delete list[target];
 if(!writePending(uid,list))return false;
 pendingEvent(uid,target,'cancelled','Pending follow cancelled.');
 return true;
}
async function queueFollow(client,uid,target){
 const current=await client.auth.me();
 if(current?.id!==uid||current.disabled||current.is_blocked)throw invalid('Account changed or unavailable.');
 const list=pendingStore(uid),now=Date.now();
 if(!list[target]&&Object.keys(list).length>=MAX_PENDING)throw Error('Too many pending follows. Cancel one before adding another.');
 list[target]={token:now+':'+Math.random(),created:now,next:now+RETRY,routeVersion:FOLLOW_ROUTE_VERSION};
 if(!writePending(uid,list))return false;
 pendingEvent(uid,target,'queued','Follow pending on this device. It will sync automatically when PUBLIC can confirm it.');
 return true;
}
// A queued operation doesn't report success. The calling page explicitly
// renders a pending state with a cancel action independently of its counts.
export async function requestFollowState(client,uid,target,desired){
 if(!validId(uid)||!validId(target)||uid===target||typeof desired!=='boolean')throw invalid('Invalid follow target.');
 if(!desired)cancelPendingFollow(uid,target);
 try{return await setFollowState(client,uid,target,desired);}
 catch(error){
  if(desired&&statusOf(error)===402&&await queueFollow(client,uid,target)){
   throw Object.assign(Error('Follow pending on this device. It will sync automatically when PUBLIC can confirm it.'),{code:'FOLLOW_QUEUED'});
  }
  throw error;
 }
}
const syncJobs=new Map();
export async function syncPendingFollows(client,uid,{isActive=()=>true}={}){
 if(!validId(uid)||!isActive()||typeof navigator!=='undefined'&&navigator.onLine===false||syncJobs.has(uid))return;
 const job=(async()=>{
  for(const [target,item] of Object.entries(pendingStore(uid)).slice(0,MAX_PENDING)){
   // One immediate recovery after upgrading from the old metered-only route.
   // Once attempted, the ordinary cooldown resumes; no uncontrolled retries.
   if(!isActive()||(item.next>Date.now()&&item.routeVersion===FOLLOW_ROUTE_VERSION))continue;
   const account=await client.auth.me();
   if(account?.id!==uid||account.disabled||account.is_blocked||!isActive())return;
   if(pendingStore(uid)[target]?.token!==item.token)continue;
   // Space retries out across tabs and reloads. Never hammer the credit limit.
   const list=pendingStore(uid);
   list[target]={...item,next:Date.now()+RETRY,processingUntil:Date.now()+45000,routeVersion:FOLLOW_ROUTE_VERSION};
   if(!writePending(uid,list)||!isActive())return;
   try{
    const result=await setFollowState(client,uid,target,true,{canWrite:()=>isActive()&&pendingStore(uid)[target]?.token===item.token});
    if(!isActive())return;
    const latest=pendingStore(uid);
    if(latest[target]?.token===item.token){delete latest[target];writePending(uid,latest);}
    pendingEvent(uid,target,'confirmed','Follow confirmed.');
    if(typeof window!=='undefined'&&typeof CustomEvent==='function')window.dispatchEvent(new CustomEvent('follows:changed',{detail:{uid,followingId:target,following:result.following}}));
   }catch(error){
    const status=statusOf(error);
    const after=pendingStore(uid);
    if(after[target]?.token===item.token){after[target]={...after[target],processingUntil:0};writePending(uid,after);}
    if(status===402||status===429||!isActive())return;
    if([401,403,404,422].includes(status)){
     const latest=pendingStore(uid);
     if(latest[target]?.token===item.token){delete latest[target];writePending(uid,latest);}
     pendingEvent(uid,target,'rejected',followError(error));
     if(status===401)return;
    }
   }
  }
 })();
 syncJobs.set(uid,job);
 try{await job;}finally{if(syncJobs.get(uid)===job)syncJobs.delete(uid);}
}
