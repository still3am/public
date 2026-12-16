export const PAIR_TTL=5*60*1000;
export const PAIR_KEY='public:pending-tv-pair';
const production='https://publicmusic.base44.app';
let memory=null,attempts=[];
export function pairingOrigin(origin){
 try{const u=new URL(origin);if(u.protocol==='https:'&&u.hostname!=='app.base44.com')return u.origin;}catch{}
 return production;
}
export function pairingURL(origin,{code,session,expires}){
 if(!/^\d{6}$/.test(code)||!session||!Number.isFinite(expires))return '';
 const u=new URL('/',pairingOrigin(origin));u.searchParams.set('tv',code);u.searchParams.set('tv_session',session);u.searchParams.set('tv_expires',String(expires));return u.href;
}
export function parseTVPairing(value,now=Date.now()){
 let u;try{u=new URL(value,production);}catch{return null;}
 if(!['https:','http:'].includes(u.protocol)||!['/','/tv/connect'].includes(u.pathname))return null;
 const code=u.searchParams.get('tv');if(code===null)return null;
 if(!/^\d{6}$/.test(code))throw Error('This TV code is invalid. Enter the current six-digit code shown on your TV.');
 const session=u.searchParams.get('tv_session')||'',expires=Number(u.searchParams.get('tv_expires'));
 if(!/^[a-zA-Z0-9-]{20,100}$/.test(session)||!Number.isFinite(expires)||expires<=now||expires>now+PAIR_TTL+30000)throw Error('This TV code has expired. Use the new code on your TV.');
 return {code,session,expires};
}
export function saveTVPairing(value,storage=globalThis.sessionStorage){memory=value;try{storage?.setItem(PAIR_KEY,JSON.stringify(value));}catch{}return value;}
export function pendingTVPairing(storage=globalThis.sessionStorage,now=Date.now()){
 let value=memory;try{value=JSON.parse(storage?.getItem(PAIR_KEY)||'null')||value;}catch{}
 if(!value||value.expires<=now){clearTVPairing(storage);return null;}return value;
}
export function clearTVPairing(storage=globalThis.sessionStorage){memory=null;try{storage?.removeItem(PAIR_KEY);}catch{}}
export function captureTVPairing(value=globalThis.location?.href){const pair=parseTVPairing(value);return pair?saveTVPairing(pair):pendingTVPairing();}
export function pairingAttempt(now=Date.now(),storage=globalThis.sessionStorage){
 try{attempts=JSON.parse(storage?.getItem('public:tv-attempts')||'[]');}catch{}
 attempts=attempts.filter(at=>Number.isFinite(at)&&now-at<60000);
 if(attempts.length>=5)return Math.max(1,Math.ceil((60000-(now-attempts[0]))/1000));
 attempts.push(now);try{storage?.setItem('public:tv-attempts',JSON.stringify(attempts));}catch{}return 0;
}

export function clearTVPairingURL(){
 try{const url=new URL(location.href);if(!url.searchParams.has('tv'))return;for(const key of ['tv','tv_session','tv_expires'])url.searchParams.delete(key);history.replaceState(history.state,'',url.pathname+url.search+url.hash);}catch{}
}

export function resetPairingAttempts(storage=globalThis.sessionStorage){attempts=[];try{storage?.removeItem('public:tv-attempts');}catch{}}
