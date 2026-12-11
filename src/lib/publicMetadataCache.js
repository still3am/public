// Public provider responses only. Never store accounts, private catalog rows,
// signed audio URLs, tokens or user activity in this cross-account cache.
const PREFIX = 'public:metadata:v1:';
const MAX_ITEMS = 80, MAX_BYTES = 160000;
const pending = new Map();
export function readPublicMetadata(key, now = Date.now()) {
  try {
    const value = JSON.parse(localStorage.getItem(PREFIX + key));
    if (value?.expires > now) return value.data;
    if (value) localStorage.removeItem(PREFIX + key);
  } catch {}
  return undefined;
}
export function writePublicMetadata(key, data, ttl, now = Date.now()) {
  try {
    const value = JSON.stringify({ data, expires: now + Math.min(Math.max(1000,ttl),7*86400000), at:now });
    if (value.length > MAX_BYTES || data == null) return;
    const keys = [];
    for (let i=0;i<localStorage.length;i++) { const k=localStorage.key(i); if(k?.startsWith(PREFIX))keys.push(k); }
    const sorted=keys.map(k=>{try{const raw=localStorage.getItem(k)||'';return {key:k,bytes:raw.length,...JSON.parse(raw)};}catch{return {key:k,bytes:0,at:0,expires:0};}}).sort((a,b)=>a.at-b.at);
    let used=sorted.reduce((sum,entry)=>sum+entry.bytes,0);
    while(sorted.length&&(sorted.length>=MAX_ITEMS||used+value.length>1500000)){const removed=sorted.shift();used-=removed.bytes;localStorage.removeItem(removed.key);}
    for(const entry of sorted)if(entry.expires<=now)localStorage.removeItem(entry.key);
    localStorage.setItem(PREFIX+key,value);
  } catch {} // Storage denial/quota never prevents a live provider lookup.
}
export function cachedPublicMetadata(key, load, ttl = 86400000) {
  const cached = readPublicMetadata(key);
  if (cached !== undefined) return Promise.resolve(cached);
  if (pending.has(key)) return pending.get(key);
  const task=Promise.resolve().then(load).then(data=>{writePublicMetadata(key,data,ttl);return data;}).finally(()=>{if(pending.get(key)===task)pending.delete(key);});
  pending.set(key,task);return task;
}
