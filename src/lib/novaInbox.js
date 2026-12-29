// Native entity-backed mailbox. No AI provider invocation or simulated replies.
export const MAX_NOVA_MESSAGE=4000;
export const NOVA_ALLOWED_IDS=Object.freeze(["6a820770d8dcb6b31e91d563","6a5676aa61ea8a51237aa4ef","6b32b2c006ef913fe27916c9"]);
export const isNovaAdmin=user=>Boolean(user?.id&&user.role==="admin"&&NOVA_ALLOWED_IDS.includes(user.id));
export function novaList(value){return Array.isArray(value)?value:Array.isArray(value?.items)?value.items:[];}
export function scopeNovaThread(requests,replies,userId){
 if(!userId)return [];
 const own=novaList(requests).filter(x=>x?.id&&x.requester_id===userId);
 const ids=new Set(own.map(x=>x.id));
 const grouped=new Map();
 for(const x of novaList(replies)){if(x?.id&&x.recipient_id===userId&&ids.has(x.request_id)){
  if(!grouped.has(x.request_id))grouped.set(x.request_id,[]);
  grouped.get(x.request_id).push(x);
 }}
 const time=x=>Date.parse(x.created_date||"")||0;
 return own.slice().sort((a,b)=>time(a)-time(b)).map(req=>({...req,replies:(grouped.get(req.id)||[]).sort((a,b)=>time(a)-time(b))}));
}
const NOVA_PAGE_ROUTES=new Set(["/","/home","/search","/discover","/library","/downloads","/profile","/artist","/artists","/album","/albums","/track","/tracks","/playlist","/playlists","/genre","/genres","/moments","/notes","/melody","/flow","/mix","/queue","/lyrics","/connect","/tv","/notifications","/settings","/admin","/support","/music-requests","/suggestions","/recent","/top","/records","/upload","/uploads","/my-uploads","/unfinished-uploads"]);
export function safeNovaPage(path){
 if(typeof path!=="string"||!path.startsWith("/")||path.startsWith("//"))return "";
 const root="/"+path.split(/[?#]/,1)[0].split("/")[1].toLowerCase();
 return NOVA_PAGE_ROUTES.has(root)?root:"";
}
export function novaDraft(body,uid,clientId,path="",options={}){
 const text=String(body||"").trim();
 if(!uid||!clientId||!text||text.length>MAX_NOVA_MESSAGE)throw Error("Enter a message of 1–4,000 characters.");
 // Only the route path is included, never query strings, tokens or page data.
 const safePath=safeNovaPage(path);
 return {requester_id:uid,client_id:clientId,body:text,context_path:safePath,status:"queued",...(options.assistSessionId?{assist_session_id:String(options.assistSessionId).slice(0,80)}:{}),...(options.screenshotExpected?{screenshot_expected:true}:{}),...(options.screenshotURL?{screenshot_url:String(options.screenshotURL).slice(0,4096),screenshot_expires_at:String(options.screenshotExpiresAt).slice(0,40),screenshot_mime:options.screenshotMime}:{}),...(["phone","tablet","desktop"].includes(options.viewport)?{context_viewport:options.viewport}:{})};
}
export async function queueNovaMessage({db,draft,isCurrent}){
 const actor=await db.auth.me();
 if(!isNovaAdmin(actor)||actor.id!==draft.requester_id||!isCurrent())throw Error("Your admin session changed. Reopen NOVA.");
 const scope={requester_id:actor.id,client_id:draft.client_id};
 const existing=novaList(await db.entities.NovaAdminRequest.filter(scope,"-created_date",2));
 if(existing.length){if(existing[0].body!==draft.body)throw Error("Message ID conflict. Refresh your conversation.");return existing[0];}
 if(!isCurrent())throw Error("Your admin session changed. Reopen NOVA.");
 try{return await db.entities.NovaAdminRequest.create(draft);}
 catch(error){
  // A network failure may occur after commit. Reconcile the immutable request
  // identifier once; never blindly create again.
  try{const found=novaList(await db.entities.NovaAdminRequest.filter(scope,"-created_date",2));if(found[0]?.body===draft.body)return found[0];}catch{}
  throw error;
 }
}

// A manual, notification-only priority wake. Never include the draft or message
// text, artist information, or auth credentials in the external mail link.
export const canPriorityWakeNova=user=>isNovaAdmin(user)&&["6a820770d8dcb6b31e91d563","6a5676aa61ea8a51237aa4ef"].includes(user.id);
export const NOVA_PRIORITY_WAKE_URL="mailto:nova.public@dotmail.com?subject=PUBLIC%20NOVA%20WAKE&body=Please%20check%20my%20PUBLIC%20inbox.";
