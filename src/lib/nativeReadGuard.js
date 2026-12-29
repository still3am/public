// Native reads still go through Base44's original entity client and RLS.
// Reduce duplicate large list reads, smooth bursts, and reserve room for small
// confirmation reads. No result is cached after completion and writes never
// wait behind the read queue.
const READ_METHODS=new Set(['filter','list','get','count','aggregate']);
const WRITE_METHODS=new Set(['create','update','delete','deleteMany','bulkUpdate','bulkCreate','updateMany','upsert','import']);
function plain(value){
 if(value===null||['string','boolean','undefined'].includes(typeof value))return true;
 if(typeof value==='number')return Number.isFinite(value);
 if(Array.isArray(value))return value.every(plain);
 return !!value&&Object.getPrototypeOf(value)===Object.prototype&&Object.values(value).every(plain);
}
function optionsFor(method,args){
 const value=method==='filter'?args[1]:args[0];
 return value&&typeof value==='object'&&!Array.isArray(value)?value:null;
}
function criticalRead(method,args){
 const options=optionsFor(method,args);
 const limit=options?.limit??(method==='filter'?args[2]:args[1]);
 return Number.isFinite(limit)&&limit>0&&limit<=10;
}
function coalesceKey(name,method,args){
 // Identical record reads share only an in-flight response. Writes invalidate
 // the matching entity before and after mutation, so confirmation reads never
 // attach to an older request. Results are not retained after completion.
 if(method==='get'){try{return typeof args[0]==='string'&&plain(args)?JSON.stringify([name,method,args]):null;}catch{return null;}}
 // Only large explicitly paginated reads are shared. Never coalesce small
 // verification reads used after follow/profile/playlist changes.
 const options=optionsFor(method,args);
 if(!options||options.limit<20||!Number.isFinite(options.limit))return null;
 try{return plain(args)?JSON.stringify([name,method,args]):null;}catch{return null;}
}
const limited=()=>Object.assign(Error('PUBLIC is catching up with requests. Your loaded data is still here.'),{status:429,code:'PUBLIC_READ_BUDGET'});
const changed=()=>Object.assign(Error('Your account changed while loading.'),{status:401,code:'PUBLIC_ACCOUNT_CHANGED'});
const status=e=>Number(e?.response?.status??e?.status??0);
function retryMs(error,now){
 const headers=error?.response?.headers??error?.headers;
 const header=typeof headers?.get==='function'?headers.get('Retry-After'):headers?.['retry-after']??headers?.['Retry-After'];
 if(header===undefined||header===null||header==='')return 10000;
 const seconds=Number(header);
 const delay=Number.isFinite(seconds)?seconds*1000:Date.parse(String(header))-now;
 return Math.min(60000,Math.max(2000,Number.isFinite(delay)?delay:10000));
}
export function createNativeReadGuard(entities,{
 now=Date.now,windowMs=60000,softLimit=112,hardLimit=132,getLimit=260,concurrency=6,maxWaitMs=6000,
 setTimer=setTimeout,clearTimer=clearTimeout
}={}){
 let generation=0,starts=[],getStarts=[],active=0,timer=null,cooldown=0,getCooldown=0;
 const queue=[],inflight=new Map(),handlers=new Map();
 function trim(){const edge=now()-windowMs;starts=starts.filter(t=>t>edge);getStarts=getStarts.filter(t=>t>edge);}
 function rejectQueued(error,kind){for(let i=queue.length-1;i>=0;i--){if(!kind||queue[i].kind===kind){const [job]=queue.splice(i,1);job.reject(error);}}}
 function invalidate(name){
  if(!name){inflight.clear();return;}
  for(const [key,value] of inflight)if(value.name===name)inflight.delete(key);
 }
 function reset(){
  generation++;invalidate();rejectQueued(changed());starts=[];getStarts=[];cooldown=0;getCooldown=0;
  if(timer!==null){clearTimer(timer);timer=null;}
 }
 function pump(){
  if(timer!==null){clearTimer(timer);timer=null;}
  const n=now();trim();
  for(let i=queue.length-1;i>=0;i--){
   if(queue[i].version!==generation||queue[i].deadline<=n){
    const [job]=queue.splice(i,1);job.reject(job.version!==generation?changed():limited());
   }
  }
  if(cooldown>n)rejectQueued(limited(),'list');
  if(getCooldown>n)rejectQueued(limited(),'get');
  while(active<concurrency&&queue.length){
   // Small confirmation reads get the remaining reserved slots; normal list
   // reads cannot exhaust the whole provider budget.
   let index=queue.findIndex(job=>job.kind==='list'&&job.critical&&starts.length<hardLimit);
   if(index<0)index=queue.findIndex(job=>job.kind==='get'?getStarts.length<getLimit:starts.length<softLimit);
   if(index<0)break;
   const [job]=queue.splice(index,1);
   if(job.version!==generation){job.reject(changed());continue;}
   active++;(job.kind==='get'?getStarts:starts).push(now());
   Promise.resolve().then(job.run).then(value=>{
    if(job.version!==generation)job.reject(changed());
    else job.resolve(value);
   },error=>{
    if(job.version!==generation){job.reject(changed());return;}
    if(status(error)===429){const until=now()+retryMs(error,now());if(job.kind==='get')getCooldown=Math.max(getCooldown,until);else cooldown=Math.max(cooldown,until);rejectQueued(limited(),job.kind);}
    job.reject(error);
   }).finally(()=>{active--;pump();});
  }
  if(queue.length){
   const due=Math.min(...queue.map(job=>job.deadline));
   const listBudget=starts.length>=softLimit&&starts[0]!==undefined?starts[0]+windowMs:Infinity;
   const getBudget=getStarts.length>=getLimit&&getStarts[0]!==undefined?getStarts[0]+windowMs:Infinity;
   const at=Math.min(due,listBudget,getBudget);
   timer=setTimer(pump,Math.max(1,at-now()));
  }
 }
 function guarded(name,method,handler,call,args){
  const n=now(),version=generation,kind=method==='get'?'get':'list';
  if(n<(kind==='get'?getCooldown:cooldown))return Promise.reject(limited());
  const key=coalesceKey(name,method,args);
  if(key&&inflight.has(key))return inflight.get(key).promise;
  if(queue.length>=100)return Promise.reject(limited());
  let promise;
  promise=new Promise((resolve,reject)=>{
   queue.push({run:()=>{if(version!==generation)throw changed();return call.apply(handler,args);},resolve,reject,kind,critical:kind==='list'&&criticalRead(method,args),deadline:n+maxWaitMs,version});
   pump();
  });
  if(key){inflight.set(key,{name,promise});const cleanup=()=>{if(inflight.get(key)?.promise===promise)inflight.delete(key);};promise.then(cleanup,cleanup);}
  return promise;
 }
 const wrapped=new Proxy(entities,{get(target,name){
  const handler=Reflect.get(target,name,target);
  if(typeof name!=='string'||!handler||typeof handler!=='object')return handler;
  if(!handlers.has(name))handlers.set(name,new Proxy(handler,{get(h,method){
   const call=Reflect.get(h,method,h);
   if(typeof call!=='function')return call;
   if(READ_METHODS.has(method))return (...args)=>guarded(name,method,h,call,args);
   if(WRITE_METHODS.has(method))return (...args)=>{invalidate(name);let result;try{result=call.apply(h,args);}catch(error){invalidate(name);throw error;}return Promise.resolve(result).finally(()=>invalidate(name));};
   return call.bind(h);
  }}));
  return handlers.get(name);
 }});
 return {entities:wrapped,reset,invalidate,snapshot:()=>({active,queued:queue.length,starts:starts.length,getStarts:getStarts.length,cooldown,getCooldown})};
}
