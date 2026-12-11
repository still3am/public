// Only successful policy decisions are reusable. Text is hashed, not retained.
const approved=new Map(),pending=new Map();
const TTL=10*60*1000,MAX=256;
export function clearModerationCache(){approved.clear();pending.clear();}
export async function cachedModeration(policy,text,review,now=Date.now()){
  if(!globalThis.crypto?.subtle)return review();
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(policy+'\0'+text));
  const key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if((approved.get(key)||0)>now)return true;
  if(pending.has(key))return pending.get(key);
  const task=Promise.resolve().then(review).then(result=>{
    if(result===true){
      for(const [k,expires]of approved)if(expires<=now)approved.delete(k);
      while(approved.size>=MAX)approved.delete(approved.keys().next().value);
      approved.set(key,now+TTL);
    }
    return result;
  }).finally(()=>{if(pending.get(key)===task)pending.delete(key);});
  pending.set(key,task);return task;
}
