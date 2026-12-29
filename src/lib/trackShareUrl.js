const PUBLIC_ORIGIN='https://publicmusic.base44.app';
const HEALTH_KEY='public:share-preview-health';
const COOLDOWN_KEY='public:service-cooldown:6a5676aa61ea8a51237aa4ee';
const HEALTH_TTL=15*60*1000;
let health=null,inflight=null;
const sharedHealth=()=>{
 try{
  const value=JSON.parse(localStorage.getItem(HEALTH_KEY)||'null');
  if(typeof value?.ready==='boolean'&&Number.isFinite(value.expires)&&value.expires>Date.now()&&value.expires<=Date.now()+HEALTH_TTL
     &&(!health||value.expires>=health.expires))health=value;
 }catch{}
 return health?.expires>Date.now()?health:null;
};
const servicePaused=()=>{try{return Number(localStorage.getItem(COOLDOWN_KEY)||0)>Date.now();}catch{return false;}};
export function prepareTrackShare(){
 // Canonical links work without the optional preview service. Never spend
 // a request on preview health while the workspace is known to be limited.
 if(servicePaused())return Promise.resolve(false);
 const cached=sharedHealth();
 if(cached)return Promise.resolve(cached.ready);
 if(inflight)return inflight;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
 inflight=Promise.resolve().then(()=>fetch(PUBLIC_ORIGIN+'/functions/share-track?health=1',{credentials:'omit',cache:'no-store',signal:controller.signal})).then(async response=>{
  if(!response.ok)return false;
  const body=await response.json();return body?.service==='public-track-share'&&body.version===1;
 }).catch(()=>false).then(ready=>{
  health={ready,expires:Date.now()+HEALTH_TTL};
  try{localStorage.setItem(HEALTH_KEY,JSON.stringify(health));}catch{}
  return ready&&!servicePaused();
 }).finally(()=>{clearTimeout(timer);inflight=null;});
 return inflight;
}
export function getTrackShareUrl(track){
 if(!track?.id)throw Error('Song unavailable');
 const id=encodeURIComponent(track.id);
 if(!servicePaused()&&sharedHealth()?.ready&&track.is_published===true)return PUBLIC_ORIGIN+'/functions/share-track?id='+id;
 return PUBLIC_ORIGIN+'/track/'+id;
}
