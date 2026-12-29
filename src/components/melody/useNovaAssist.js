import {useCallback,useEffect,useRef,useState} from "react";
import {useLocation,useNavigate} from "react-router-dom";
import {adminDatabase as db,base44} from "@/api/base44Client";
import {isNovaAdmin,safeNovaPage,novaList} from "@/lib/novaInbox";
import {activeNovaSession,eligibleNovaActions,novaViewport,sessionDraft,validNovaAction,validAutomaticNovaAction,validNovaMomentAction,explicitMomentRequest,NOVA_ASSIST_DURATION} from "@/lib/novaAssist";
export default function useNovaAssist(user){
 const {pathname}=useLocation(),navigate=useNavigate();
 const [session,setSession]=useState(null),[proposals,setProposals]=useState([]),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const sessionRef=useRef(null),actorRef=useRef(user),pageRef=useRef(pathname),mounted=useRef(false),lock=useRef(false),autoAttempted=useRef(new Set());
 actorRef.current=user;pageRef.current=pathname;
 const end=useCallback(async()=>{
  const previous=sessionRef.current;sessionRef.current=null;autoAttempted.current.clear();setSession(null);setProposals([]);setNotice("");
  if(previous?.id)try{await db.entities.NovaAssistSession.update(previous.id,{status:"ended"});}catch{}
 },[]);
 useEffect(()=>{mounted.current=true;setSession(null);setProposals([]);setNotice("");return()=>{mounted.current=false;const previous=sessionRef.current;sessionRef.current=null;if(previous?.id)db.entities.NovaAssistSession.update(previous.id,{status:"ended"}).catch(()=>{});};},[user?.id,user?.role]);
 const start=useCallback(async()=>{
  if(lock.current||!isNovaAdmin(actorRef.current)||sessionRef.current)return;
  const expected=actorRef.current.id;lock.current=true;setBusy(true);setNotice("");
  try{const actor=await db.auth.me();if(!mounted.current||!isNovaAdmin(actor)||actor.id!==expected||actorRef.current?.id!==expected)return;
   const draft=sessionDraft(actor,pageRef.current,window.innerWidth),row=await db.entities.NovaAssistSession.create(draft);
   if(!mounted.current||actorRef.current?.id!==expected||!activeNovaSession(row,actor)){if(row?.id)await db.entities.NovaAssistSession.update(row.id,{status:"ended"}).catch(()=>{});throw Error("Session not confirmed");}
   sessionRef.current=row;autoAttempted.current.clear();setSession(row);
  }catch{if(mounted.current)setNotice("Could not start guided control. Try again.");}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 },[]);
 useEffect(()=>{if(!session?.id)return;const expires=Math.max(0,Date.parse(session.expires_at)-Date.now());const timer=setTimeout(end,Math.min(expires,NOVA_ASSIST_DURATION));return()=>clearTimeout(timer);},[session?.id,session?.expires_at,end]);
 useEffect(()=>{if(!session?.id)return;let ignore=false;const update=async()=>{const current=sessionRef.current;if(!activeNovaSession(current,actorRef.current)||document.visibilityState!=="visible")return;
   const page_path=safeNovaPage(pageRef.current),viewport=novaViewport(window.innerWidth);
   if(page_path===current.page_path&&viewport===current.viewport)return;
   try{await db.entities.NovaAssistSession.update(current.id,{page_path,viewport});if(!ignore&&sessionRef.current?.id===current.id)sessionRef.current={...sessionRef.current,page_path,viewport};}catch{}
  };
  update();window.addEventListener("resize",update);document.addEventListener("visibilitychange",update);return()=>{ignore=true;window.removeEventListener("resize",update);document.removeEventListener("visibilitychange",update);};
 },[pathname,session?.id]);
 useEffect(()=>{if(!session?.id)return;let disposed=false,running=false;const poll=async()=>{if(running||document.visibilityState!=="visible"||!activeNovaSession(sessionRef.current,actorRef.current))return;running=true;try{const current=sessionRef.current,rows=await db.entities.NovaAssistAction.filter({session_id:current.id,recipient_id:actorRef.current.id,status:"proposed"},"-created_date",10);if(!disposed&&sessionRef.current?.id===current.id)setProposals(eligibleNovaActions(rows,sessionRef.current,actorRef.current));}catch{}finally{running=false;}};
  poll();const timer=setInterval(poll,10000);let unsubscribe;try{unsubscribe=db.entities.NovaAssistAction.subscribe(event=>{if(event?.data?.session_id===session.id&&event?.data?.recipient_id===actorRef.current?.id)poll();});}catch{}window.addEventListener("focus",poll);return()=>{disposed=true;clearInterval(timer);if(typeof unsubscribe==="function")try{unsubscribe();}catch{}window.removeEventListener("focus",poll);};
 },[session?.id]);
 const respond=useCallback(async(action,allow,automatic=false)=>{
  const current=sessionRef.current,validate=automatic?validAutomaticNovaAction:validNovaAction;
  if(lock.current||!validate(action,current,actorRef.current)||automatic&&document.visibilityState!=="visible")return;
  lock.current=true;setBusy(true);setNotice("");let invokedMoment=false;
  try{
   const actor=await db.auth.me(),[freshSessionRows,freshActionRows]=await Promise.all([db.entities.NovaAssistSession.filter({id:current.id,owner_id:actor.id},"-created_date",1),db.entities.NovaAssistAction.filter({id:action.id,session_id:current.id,recipient_id:actor.id},"-created_date",1)]);
   const freshSession=novaList(freshSessionRows)[0],freshAction=novaList(freshActionRows)[0];
   if(!mounted.current||sessionRef.current?.id!==current.id||actorRef.current?.id!==actor.id||!validate(freshAction,freshSession,actor)||freshAction.target_route!==action.target_route||freshAction.kind!==action.kind||automatic&&document.visibilityState!=="visible")throw Error("Action expired.");
   let resultMomentId="";
   if(freshAction.kind==="publish_song_moment"){
    if(!automatic||!allow||!validNovaMomentAction(freshAction,freshSession,actor)||freshAction.track_id!==action.track_id||freshAction.request_id!==action.request_id||freshAction.caption!==action.caption)throw Error("Moment action not confirmed.");
    const requests=await db.entities.NovaAdminRequest.filter({id:freshAction.request_id,requester_id:actor.id},"-created_date",1),request=novaList(requests)[0];
    if(!mounted.current||sessionRef.current?.id!==current.id||!validNovaMomentAction(freshAction,sessionRef.current,actorRef.current)||!explicitMomentRequest(request,freshAction,freshSession,actor)||document.visibilityState!=="visible")throw Error("Explicit post request required.");
    if(typeof base44.actors?.PublicMomentFeed!=="function")throw Error("Native Moment service unavailable.");
    const data={lifetime:"keep",media:[],caption:freshAction.caption,moment_style:"artwork",lyric_excerpt:"",flow_enabled:true,artist_promotion:false,photo_autoplay:"normal",track_id:freshAction.track_id,clip_start:0,clip_duration:30,music_volume:1,original_volume:0,rights_confirmed:true,request_id:freshAction.id};
    invokedMoment=true;
    const result=await base44.actors.PublicMomentFeed(actor.id).publishSongMoment(data);
    if(result?.post?.user_id!==actor.id||result?.post?.track_id!==freshAction.track_id||typeof result?.post?.id!=="string")throw Error("Post not confirmed.");
    resultMomentId=result.post.id;
   }
   await db.entities.NovaAssistAction.update(freshAction.id,{status:allow?"applied":"declined",...(resultMomentId?{result_moment_id:resultMomentId}:{})});
   if(!mounted.current||!activeNovaSession(sessionRef.current,actorRef.current)||sessionRef.current?.id!==current.id||automatic&&(sessionRef.current?.mode!=="takeover"||document.visibilityState!=="visible"))return;
   setProposals(old=>old.filter(x=>x.id!==action.id));if(allow&&freshAction.kind==="navigate")navigate(freshAction.target_route);
   if(resultMomentId){setNotice("Moment posted.");if(pageRef.current!=="/moments")navigate("/moments");}
  }catch{
   if(invokedMoment)try{await db.entities.NovaAssistAction.update(action.id,{status:"review"});}catch{}
   if(mounted.current)setNotice(invokedMoment?"Moment not yet confirmed. NOVA will check the result.":"Couldn’t confirm that action. Please try again.");
  }
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 },[navigate]);
 useEffect(()=>{
  if(busy||session?.mode!=="takeover"||document.visibilityState!=="visible")return;
  const action=proposals.find(item=>!autoAttempted.current.has(item.id)&&validAutomaticNovaAction(item,sessionRef.current,actorRef.current));
  if(!action||lock.current)return;
  autoAttempted.current.add(action.id);respond(action,true,true);
 },[session?.id,session?.mode,proposals,busy,respond]);
 return {session,proposals,notice,busy,start,end,respond,pathname:safeNovaPage(pathname),viewport:novaViewport(typeof window==="undefined"?1024:window.innerWidth)};
}
