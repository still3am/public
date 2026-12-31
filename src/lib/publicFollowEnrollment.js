const actions=[
 ['public_follow_initialized','initializePublicFollow'],
 ['public_follower_initialized','initializePublicFollower']
];
const serviceLimited=error=>{
 const status=Number(error?.response?.status??error?.status);
 const detail=[error?.code,error?.message,error?.response?.data?.code,error?.response?.data?.error].filter(Boolean).join(' ');
 return status===402||(![401,403].includes(status)&&/integration[ _-]credits?.*(limit|exhaust|reach|remain)|integration_credits_limit_reached/i.test(detail));
};

// Enrollment remains an authenticated, server-managed one-time operation.
// Only an explicit server confirmation (or authenticated user marker) counts.
export function createPublicFollowEnrollment({uid,readUser,invoke,isActive,canRun=()=>true,onChanged=()=>{},now=Date.now}){
 const confirmed=new Set();
 let stopped=false,busy=false,retryAt=0,failures=0;
 const active=()=>!stopped&&isActive()&&readUser()?.id===uid;
 const pending=()=>actions.filter(([flag])=>!confirmed.has(flag)&&readUser()?.[flag]!==true);
 const stop=()=>{stopped=true;};
 async function run(){
  if(!active())return {done:true,delay:null};
  if(!pending().length)return {done:true,delay:null};
  if(busy||!canRun())return {done:false,delay:null};
  if(now()<retryAt)return {done:false,delay:retryAt-now()};
  busy=true;
  try{
   for(const [flag,action] of pending()){
    if(!active())return {done:true,delay:null};
    if(!canRun())return {done:false,delay:null};
    if(confirmed.has(flag)||readUser()?.[flag]===true)continue;
    const response=await invoke(action);
    if(!active())return {done:true,delay:null};
    if(response?.data?.result?.initialized!==true)throw Object.assign(Error('Follow enrollment was not confirmed'),{response});
    confirmed.add(flag);
    failures=0;retryAt=0;
    if(response.data.result.changed===true)onChanged();
   }
   return {done:pending().length===0,delay:null};
  }catch(error){
   if(!active())return {done:true,delay:null};
   const status=Number(error?.response?.status??error?.status);
   if([401,403].includes(status)){stop();return {done:true,delay:null};}
   const delay=serviceLimited(error)?30*60*1000:Math.min(300000,5000*2**Math.min(failures++,6));
   retryAt=now()+delay;
   return {done:false,delay};
  }finally{busy=false;}
 }
 return {run,stop};
}
