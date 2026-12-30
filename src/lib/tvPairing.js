export const PAIR_TTL=5*60*1000;
export const PAIR_KEY='public:pending-tv-pair';
const production='https://publicmusic.base44.app';
let memory=null,attempts=[];
function pairStorage(){
 try{return globalThis.sessionStorage;}catch{return null;}
}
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
export function saveTVPairing(value,storage=pairStorage()){memory=value;try{storage?.setItem(PAIR_KEY,JSON.stringify(value));}catch{}return value;}
export function pendingTVPairing(storage=pairStorage(),now=Date.now()){
 let value=memory;try{value=JSON.parse(storage?.getItem(PAIR_KEY)||'null')||value;}catch{}
 if(!value||!Number.isFinite(value.expires)||value.expires<=now||!/^\d{6}$/.test(value.code)||!/^[-a-zA-Z0-9]{20,100}$/.test(value.session)){clearTVPairing(storage);return null;}return value;
}
export function clearTVPairing(storage=pairStorage()){memory=null;try{storage?.removeItem(PAIR_KEY);}catch{}}
export function captureTVPairing(value=globalThis.location?.href){const pair=parseTVPairing(value);return pair?saveTVPairing(pair):pendingTVPairing();}
export function pairingAttempt(now=Date.now(),storage=pairStorage()){
 try{const raw=storage?.getItem('public:tv-attempts');if(raw){const stored=JSON.parse(raw);if(Array.isArray(stored))attempts=stored;}}catch{}
 attempts=attempts.filter(at=>Number.isFinite(at)&&now-at<60000);
 if(attempts.length>=5)return Math.max(1,Math.ceil((60000-(now-attempts[0]))/1000));
 attempts.push(now);try{storage?.setItem('public:tv-attempts',JSON.stringify(attempts));}catch{}return 0;
}

export function clearTVPairingURL(){
 try{const url=new URL(location.href);if(!url.searchParams.has('tv'))return;for(const key of ['tv','tv_session','tv_expires'])url.searchParams.delete(key);history.replaceState(history.state,'',url.pathname+url.search+url.hash);}catch{}
}

export function resetPairingAttempts(storage=pairStorage()){attempts=[];try{storage?.removeItem('public:tv-attempts');}catch{}}

// Older TV browsers can provide Web Crypto without randomUUID.
export function tvSessionId(source=globalThis.crypto){
 if(typeof source.randomUUID==='function')return source.randomUUID();
 return Array.from(source.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
}

// Separate time to reach a receiver from time the listener needs to approve it.
export const TV_CONNECT_TIMEOUT=18000;
export const TV_CONFIRM_TIMEOUT=60000;
// Browser Window timer methods require their owning global receiver. Calling
// an unbound native timer as a property of a plain object throws Illegal invocation.
const browserTimers={
 setTimeout:(fn,delay)=>globalThis.setTimeout(fn,delay),
 clearTimeout:token=>globalThis.clearTimeout(token)
};
export function clearTVPairingDeadline(owner,timers=browserTimers){
 if(!owner)return;
 timers.clearTimeout(owner.timeout);
 owner.timeout=null;owner.deadlineAt=null;owner.expirePairing=null;
}
export function armTVPairingDeadline(owner,delay,onTimeout,timers=browserTimers,now=Date.now()){
 clearTVPairingDeadline(owner,timers);
 const expire=()=>{if(owner.expirePairing!==expire)return;clearTVPairingDeadline(owner,timers);onTimeout();};
 owner.expirePairing=expire;
 owner.deadlineAt=now+delay;
 owner.timeout=timers.setTimeout(expire,delay);
}
// Background WebViews may suspend timer callbacks. Never accept a late handshake
// merely because a throttled timeout has not run yet.
export function checkTVPairingDeadline(owner,now=Date.now()){
 if(!owner?.expirePairing||!Number.isFinite(owner.deadlineAt)||now<owner.deadlineAt)return false;
 owner.expirePairing();return true;
}
export function matchingTVPin(sent,received){return typeof sent==="string"&&/^\d{4}$/.test(sent)&&sent===received;}
export function initialTVPairingError(error){
 if(error?.type==='peer-unavailable')return 'TV code unavailable or expired. Check the current code on your TV.';
 return 'Could not reach Public TV. Check both devices are online and try again.';
}

// Local-only coarse link diagnostics. Never inspect SDP, ICE candidates, IDs,
// network addresses, tokens, PINs, metadata or audio. Unknown browsers degrade safely.
const transportStates={
 signaling:['stable','have-local-offer','have-remote-offer','have-local-pranswer','have-remote-pranswer','closed'],
 ice:['new','checking','connected','completed','failed','disconnected','closed'],
 gathering:['new','gathering','complete'],
 connection:['new','connecting','connected','disconnected','failed','closed'],
 channel:['connecting','open','closing','closed']
};
const safeState=(value,field)=>transportStates[field].includes(value)?value:'unknown';
function readState(source,field){try{return source?.[field];}catch{return undefined;}}
export function readTVTransport(link){
 const peer=readState(link,'peerConnection'),channel=readState(link,'dataChannel');
 return {signaling:safeState(readState(peer,'signalingState'),'signaling'),
  ice:safeState(readState(peer,'iceConnectionState'),'ice'),
  gathering:safeState(readState(peer,'iceGatheringState'),'gathering'),
  connection:safeState(readState(peer,'connectionState'),'connection'),
  channel:safeState(readState(channel,'readyState'),'channel')};
}
export function watchTVTransport(link,onChange){
 let active=true;const handlers=[];
 const emit=()=>{if(active)onChange(readTVTransport(link));};
 const add=(source,type)=>{
  if(!source?.addEventListener)return;
  try{source.addEventListener(type,emit);handlers.push([source,type]);}catch{}
 };
 const peer=readState(link,'peerConnection'),channel=readState(link,'dataChannel');
 for(const type of ['signalingstatechange','iceconnectionstatechange','icegatheringstatechange','connectionstatechange'])add(peer,type);
 for(const type of ['open','close','error'])add(channel,type);
 emit();
 return()=>{active=false;for(const [source,type] of handlers)try{source.removeEventListener(type,emit);}catch{}};
}
export function tvTransportFailure(stage,observed,error){
 const state={};for(const field of Object.keys(transportStates))state[field]=safeState(observed?.[field],field);
 let kind,message;
 if(error?.type==='peer-unavailable'){
  kind='tv-code-unavailable';message=initialTVPairingError(error);
 }else if(stage==='signal'){
  kind='signaling-unavailable';message='Could not reach the TV connection service. Check your network.';
 }else if(stage==='hello'){
  kind='tv-hello-timeout';message='TV did not respond. Use the current code on your TV.';
 }else if(state.signaling==='have-local-offer'){
  kind='offer-unanswered';message='The TV did not answer the connection. Keep Public TV open and use its current code.';
 }else if(state.ice==='failed'||state.connection==='failed'||state.ice==='checking'||state.ice==='disconnected'){
  kind='network-path-unavailable';message='The TV could not establish a network path. Keep both devices online, preferably on the same Wi-Fi.';
 }else if(state.ice==='connected'||state.ice==='completed'||state.connection==='connected'){
  kind='data-channel-unavailable';message='The TV network path connected, but playback control did not open. Try pairing again.';
 }else{
  kind='channel-unavailable';message='TV connection did not open in 18 seconds. Check both devices are online.';
 }
 return {kind,message,state};
}
