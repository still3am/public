import {isNovaAdmin,safeNovaPage,novaList} from "./novaInbox.js";
export const NOVA_ASSIST_DURATION=15*60*1000;
export const NOVA_OPERATOR_IDS=Object.freeze(["6a5676aa61ea8a51237aa4ef","6b32b2c006ef913fe27916c9"]);
export const NOVA_ROUTE_LABELS=Object.freeze({"/":"Home","/search":"Search","/moments":"Moments","/library":"Library","/downloads":"Downloads","/profile":"Your profile","/recent":"New music","/top":"Popular music","/records":"Records","/music-requests":"Music requests","/suggestions":"Suggestions","/settings/transitions":"Transitions","/support":"Support","/my-uploads":"Your uploads","/unfinished-uploads":"Unfinished uploads","/notifications":"Notifications","/admin":"Admin dashboard","/upload":"Upload"});
export function novaViewport(width){return width<600?"phone":width<1024?"tablet":"desktop";}
export function activeNovaSession(session,user,now=Date.now()){
 return Boolean(session?.id&&isNovaAdmin(user)&&session.owner_id===user.id&&session.created_by_id===user.id&&session.status==="active"&&Date.parse(session.expires_at)>now&&Date.parse(session.expires_at)<=now+NOVA_ASSIST_DURATION+5000);
}
export function validNovaAction(action,session,user,now=Date.now()){
 return Boolean(activeNovaSession(session,user,now)&&action?.id&&action.session_id===session.id&&action.recipient_id===user.id&&NOVA_OPERATOR_IDS.includes(action.created_by_id)&&action.kind==="navigate"&&action.status==="proposed"&&Object.hasOwn(NOVA_ROUTE_LABELS,action.target_route)&&Date.parse(action.expires_at)>now&&Date.parse(action.expires_at)<=Date.parse(session.expires_at));
}
export function sessionDraft(user,path,width,now=Date.now(),key=crypto.randomUUID()){
 if(!isNovaAdmin(user))throw Error("Admin required.");
 return {owner_id:user.id,session_key:key,page_path:safeNovaPage(path),viewport:novaViewport(width),status:"active",mode:"takeover",expires_at:new Date(now+NOVA_ASSIST_DURATION).toISOString()};
}
export function eligibleNovaActions(rows,session,user,now=Date.now()){return novaList(rows).filter(x=>validNovaAction(x,session,user,now)||validNovaMomentAction(x,session,user,now));}

const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{8,100}$/.test(id);
export function validNovaMomentAction(action,session,user,now=Date.now()){
 return Boolean(activeNovaSession(session,user,now)&&session.mode==="takeover"&&validId(action?.id)&&action.session_id===session.id&&action.recipient_id===user.id&&NOVA_OPERATOR_IDS.includes(action.created_by_id)&&action.kind==="publish_song_moment"&&action.status==="proposed"&&action.target_route==="/moments"&&validId(action.track_id)&&validId(action.request_id)&&["","On repeat","Current mood","Tonight’s soundtrack","A favorite"].includes(action.caption)&&Date.parse(action.expires_at)>now&&Date.parse(action.expires_at)<=Date.parse(session.expires_at));
}
export function explicitMomentRequest(request,action,session,user){
 return Boolean(request?.id===action.request_id&&request.requester_id===user.id&&request.created_by_id===user.id&&request.assist_session_id===session.id&&["queued","acknowledged"].includes(request.status)&&/^(?:please\s+)?(?:post|share|publish)\s+(?:something|a song|a moment|a song moment)\s+(?:on|to|in)\s+(?:moments|momets)(?:\s+please)?[.!]?$/i.test(String(request.body||"").trim()));
}
export function validAutomaticNovaAction(action,session,user,now=Date.now()){return session?.mode==="takeover"&&(validNovaAction(action,session,user,now)||validNovaMomentAction(action,session,user,now));}
