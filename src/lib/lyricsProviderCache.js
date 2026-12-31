// Only public LRCLIB results. Account clearing removes query history as well.
const LEGACY='public:lrclib:v1:',PREFIX='public:lrclib:v2:',TTL=86400000,MAX=35;
// Older cached query keys could contain unpublished upload names. Drop only
// this disposable provider cache, leaving library data and settings intact.
function clearLegacyCache(){try{const keys=[];for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith(LEGACY))keys.push(key);}keys.forEach(key=>localStorage.removeItem(key));}catch{}}
clearLegacyCache();
export function readLyricsSearch(key,now=Date.now()){
 try{const entry=JSON.parse(localStorage.getItem(PREFIX+key));if(entry?.expires>now&&Array.isArray(entry.rows))return entry.rows;if(entry)localStorage.removeItem(PREFIX+key);}catch{}
 return null;
}
export function saveLyricsSearch(key,rows,now=Date.now()){
 if(!rows.length)return;
 try{
  const value=JSON.stringify({expires:now+TTL,rows});if(value.length>160000)return;
  const keys=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(PREFIX))keys.push(k);}
  if(keys.length>=MAX)for(const k of keys.slice(0,keys.length-MAX+1))localStorage.removeItem(k);
  localStorage.setItem(PREFIX+key,value);
 }catch{}
}
export function clearLyricsSearchCache(){clearLegacyCache();try{const keys=[];for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith(PREFIX))keys.push(key);}keys.forEach(key=>localStorage.removeItem(key));}catch{}}
