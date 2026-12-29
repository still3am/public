import {useCallback,useEffect,useRef,useState} from "react";
import {ArrowUp,RefreshCw,Plus,Check,Waves,Copy,MapPin,MousePointer2} from "lucide-react";
import {createPortal} from "react-dom";
import {useNavigate} from "react-router-dom";
import MotionGradient from "@/components/MotionGradient";
import "./melody.css";
import {useAuth} from "@/lib/AuthContext";
import {adminDatabase} from "@/api/base44Client";
import {MAX_NOVA_MESSAGE,isNovaAdmin,novaDraft,queueNovaMessage,scopeNovaThread} from "@/lib/novaInbox";
import NovaAdminMark from "./NovaAdminMark";
import useNovaAssist from "./useNovaAssist";
import {NOVA_ROUTE_LABELS} from "@/lib/novaAssist";
import {parseNovaLocal,localPageLabel,readNovaLocalHistory,persistNovaLocalHistory,clearNovaLocalHistory,combineNovaTurns,createNovaLocalTurn} from "@/lib/novaLocal";
import "./nova-admin.css";

const fmt=value=>{try{return new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}catch{return "";}};
const statuses={queued:"Waiting for NOVA",acknowledged:"NOVA is reviewing",answered:"Answered",blocked:"Needs attention"};
const NOVA_FLOW=["#061710","#154c2e","#b9ee46","#b5d964","#105b46"];
export default function NovaAdminPanel({docked=false,onClose}){
 const {user}=useAuth(),uid=user?.id;
 const navigate=useNavigate(),[local,setLocal]=useState(()=>readNovaLocalHistory(uid));
 useEffect(()=>{const clear=()=>{clearNovaLocalHistory(uid);setLocal([]);};window.addEventListener("account:cleared",clear);return()=>window.removeEventListener("account:cleared",clear);},[uid]);
 const assist=useNovaAssist(user),[askAssist,setAskAssist]=useState(false);
 const [thread,setThread]=useState([]),[body,setBody]=useState(""),[includePage,setIncludePage]=useState(true),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[loaded,setLoaded]=useState(false);
 const [actionsOpen,setActionsOpen]=useState(false),[flowOn,setFlowOn]=useState(true),[drag,setDrag]=useState(0);
 const dragStart=useRef(null),dragged=useRef(false);
 const [copiedReply,setCopiedReply]=useState(null),[copyNotice,setCopyNotice]=useState("");
 const copyTimer=useRef(null),stickToBottom=useRef(true);
 useEffect(()=>()=>clearTimeout(copyTimer.current),[]);
 async function copyReply(reply){if(!isNovaAdmin(user)||scope.current!==uid||!reply?.body)return;try{await navigator.clipboard.writeText(reply.body);setCopiedReply(reply.id);setCopyNotice("Reply copied");clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>{setCopiedReply(null);setCopyNotice("");},1800);}catch{setCopyNotice("Could not copy automatically. Select the reply text to copy it.");}}
 const scope=useRef(null);scope.current=isNovaAdmin(user)?uid:null;
 const mounted=useRef(false),panel=useRef(null),composer=useRef(null),feed=useRef(null),sendLock=useRef(false),readLock=useRef(false),refreshAgain=useRef(false),pending=useRef(null);
 const closeRef=useRef(onClose);closeRef.current=onClose;
 const isCurrent=useCallback(()=>mounted.current&&scope.current===uid,[uid]);
 const refresh=useCallback(async()=>{
  if(!isCurrent())return;if(readLock.current){refreshAgain.current=true;return;}
  readLock.current=true;
  try{
   const [requests,replies]=await Promise.all([
    adminDatabase.entities.NovaAdminRequest.filter({requester_id:uid},"-created_date",50),
    adminDatabase.entities.NovaAdminReply.filter({recipient_id:uid},"-created_date",100)
   ]);
   if(isCurrent()){setThread(scopeNovaThread(requests,replies,uid));setLoaded(true);setError(prev=>prev.startsWith("Inbox")?"":prev);}
  }catch(e){if(isCurrent())setError("Inbox could not refresh. Your sent messages are preserved; try again shortly.");}
  finally{readLock.current=false;if(isCurrent()){setLoading(false);if(refreshAgain.current){refreshAgain.current=false;queueMicrotask(()=>{if(isCurrent())refresh();});}}}
 },[uid,isCurrent]);
 useEffect(()=>{
  mounted.current=true;setThread([]);setLoaded(false);setLoading(true);setError("");pending.current=null;
  if(isCurrent())refresh();
  const poll=()=>{if(document.visibilityState==="visible")refresh();};
  const timer=setInterval(poll,30000);window.addEventListener("focus",poll);document.addEventListener("visibilitychange",poll);
  let realtimeTimer=null;const unsubs=[];const schedule=()=>{clearTimeout(realtimeTimer);realtimeTimer=setTimeout(()=>{if(isCurrent())refresh();},220);};
  if(isCurrent()){try{const unsub=adminDatabase.entities.NovaAdminRequest.subscribe(event=>{if(event?.data?.requester_id===uid)schedule();});if(typeof unsub==="function")unsubs.push(unsub);}catch{}try{const unsub=adminDatabase.entities.NovaAdminReply.subscribe(event=>{if(event?.data?.recipient_id===uid)schedule();});if(typeof unsub==="function")unsubs.push(unsub);}catch{}}
  return()=>{mounted.current=false;clearInterval(timer);clearTimeout(realtimeTimer);unsubs.forEach(fn=>{try{fn();}catch{}});window.removeEventListener("focus",poll);document.removeEventListener("visibilitychange",poll);};
 },[uid,refresh,isCurrent]);
 useEffect(()=>{panel.current?.focus({preventScroll:true});const onKey=e=>{if(e.key==="Escape"&&panel.current?.contains(document.activeElement)){e.stopPropagation();closeRef.current?.();}};document.addEventListener("keydown",onKey,true);return()=>document.removeEventListener("keydown",onKey,true);},[]);
 // Match the MELODY sheet's visual viewport and keyboard behavior.
 useEffect(()=>{const update=()=>{const sheet=panel.current,view=window.visualViewport;if(!sheet)return;const offset=view?Math.max(0,window.innerHeight-view.height-view.offsetTop):0;sheet.style.setProperty("--melody-keyboard-inset",offset+"px");sheet.style.setProperty("--melody-visible-height",(offset>0&&view?view.height:window.innerHeight)+"px");};update();window.addEventListener("resize",update);window.visualViewport?.addEventListener("resize",update);window.visualViewport?.addEventListener("scroll",update);return()=>{window.removeEventListener("resize",update);window.visualViewport?.removeEventListener("resize",update);window.visualViewport?.removeEventListener("scroll",update);};},[]);
 function startDrag(e){dragStart.current=e.clientY;dragged.current=false;try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}}
 function moveDrag(e){if(dragStart.current===null)return;const dy=Math.max(0,e.clientY-dragStart.current);if(dy>8)dragged.current=true;setDrag(Math.min(120,dy*.78));}
 function endDrag(e){const dy=dragStart.current===null?0:e.clientY-dragStart.current;dragStart.current=null;setDrag(0);if(e.type!=="pointercancel"&&dy>70)closeRef.current?.();}
 const reviewing=thread.some(x=>x.status==="acknowledged");
 const pendingKey=thread.filter(x=>x.status==="queued"||x.status==="acknowledged").map(x=>x.id).join(",");
 // A visible, active conversation checks recent pending messages sooner.
 // This is inbox read-only reconciliation, not a wake or model invocation.
 useEffect(()=>{
  if(!pendingKey)return;let timer=null,disposed=false;const started=Date.now();
  const tick=()=>{if(disposed)return;if(document.visibilityState==="visible")refresh();const elapsed=Date.now()-started;const delay=document.visibilityState!=="visible"?30000:elapsed<60000?4000:elapsed<180000?8000:15000;timer=setTimeout(tick,delay);};
  timer=setTimeout(tick,4000);return()=>{disposed=true;clearTimeout(timer);};
 },[pendingKey,refresh]);
 const lastKey=thread.at(-1)?.id+":"+thread.flatMap(x=>x.replies).at(-1)?.id+":"+local.at(-1)?.id;
 useEffect(()=>{if(feed.current&&stickToBottom.current)feed.current.scrollTop=feed.current.scrollHeight;},[lastKey]);
 useEffect(()=>{const field=composer.current;if(!field)return;field.style.height="auto";field.style.height=Math.min(110,Math.max(44,field.scrollHeight))+"px";},[body]);
 function runLocal(text,command){
  if(!command||!isCurrent()||pending.current)return false;
  if(command.kind==="start"&&assist.session&&/^take ?over[.!?]*$/i.test(text.trim()))return false;
  let reply="";
  switch(command.kind){
   case "navigate": if(!Object.hasOwn(NOVA_ROUTE_LABELS,command.route))return false;navigate(command.route);reply="Opened "+NOVA_ROUTE_LABELS[command.route]+".";break;
   case "context": reply="You’re on "+localPageLabel(assist.pathname)+". I can use the page name when you send a message, not see your exact screen.";break;
   case "helpLocal": reply="I can instantly navigate PUBLIC, tell you what page you’re on, control Flow, explain the tools and start or end Takeover. For development, troubleshooting and conversations, your message goes to the real NOVA.";break;
   case "helpUpload": reply="Open Upload and choose your media. Your upload stays in your personal library; submitting it for the shared catalog is a separate choice.";break;
   case "helpTakeover": reply="Takeover lets me navigate allowed PUBLIC pages for 15 minutes after you tap Start. End stops it immediately.";break;
   case "helpMenu": reply="Page includes your current page in messages. Takeover lets me move around PUBLIC. Flow changes my background. Refresh checks for new replies.";break;
   case "flow": setFlowOn(command.on);reply="Flow is "+(command.on?"on.":"off.");break;
   case "start": if(assist.session)reply="Takeover is already active.";else{setAskAssist(true);reply="Tap Start to let me navigate PUBLIC for 15 minutes.";}break;
   case "end": if(assist.session){assist.end();reply="Takeover ended.";}else reply="Takeover is already off.";break;
   case "refresh": refresh();reply="Checking for new replies.";break;
   default:return false;
  }
  const item=createNovaLocalTurn(text,reply);stickToBottom.current=true;setLocal(old=>{const next=[...old,item].slice(-24);persistNovaLocalHistory(uid,next);return next;});setBody("");setActionsOpen(false);setError("");return true;
 }
 async function send(event){
  event?.preventDefault();if(sendLock.current||!isCurrent()||!body.trim())return;
  if(runLocal(body.trim(),parseNovaLocal(body)))return;
  if(body.trim().length>MAX_NOVA_MESSAGE){setError("Messages can contain up to 4,000 characters.");return;}
  sendLock.current=true;stickToBottom.current=true;setBusy(true);setError("");
  try{
   const text=body.trim(),context=includePage?location.pathname:"";
   const draft=pending.current?.body===text?pending.current:novaDraft(text,uid,crypto.randomUUID(),assist.session?assist.pathname:context,{assistSessionId:assist.session?.id,viewport:includePage||assist.session?assist.viewport:""});
   pending.current=draft;
   const saved=await queueNovaMessage({db:adminDatabase,draft,isCurrent});
   if(!isCurrent())return;
   if(!saved?.id)throw Error("Send not confirmed.");
   setThread(old=>scopeNovaThread([...old.filter(x=>x.id!==saved.id),saved],old.flatMap(x=>x.replies),uid));
   pending.current=null;setBody("");setActionsOpen(false);await refresh();
  }catch(e){if(isCurrent())setError("Send not confirmed. Your draft is kept. Retry will check for the original message before sending.");}
  finally{sendLock.current=false;if(isCurrent())setBusy(false);}
 }
 if(!isNovaAdmin(user))return null;
 return createPortal(<div className="melody-root nova-melody-root">
 <section ref={panel} role="dialog" aria-label="NOVA admin conversation" aria-modal="false" tabIndex={-1} className="melody-sheet melody-assistant melody-writing-sheet nova-melody" data-melody-docked={docked?"":undefined} data-dragging={drag>0?"true":"false"} data-nova-tools={actionsOpen?"menu":askAssist||assist.proposals.length?"support":undefined} style={{"--nova-drag":drag+"px"}}>
  <MotionGradient className="melody-inline-flow" colors={NOVA_FLOW} speed={busy||reviewing ? .92 : .65} motion={flowOn?"flow":"static"}/>
  <span className="melody-chat-voice-glow" aria-hidden="true"/>
  <button className="melody-handle melody-assistant-handle nova-melody-handle" type="button" aria-label="Close NOVA" data-halo="off" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={()=>{if(!dragged.current)onClose();dragged.current=false;}}><span/></button>
  <div className="melody-chat-log nova-melody-log" ref={feed} onScroll={e=>{const box=e.currentTarget;stickToBottom.current=box.scrollHeight-box.scrollTop-box.clientHeight<72;}} role="log" aria-label="Messages with NOVA" aria-live="polite" aria-relevant="additions">
   {loading&&!loaded?<p role="status" className="melody-status">Opening your conversation…</p>:!thread.length&&!local.length&&loaded?<div className="melody-first-hello nova-first-hello"><h2 className="melody-greeting">Hey, I’m NOVA.</h2><p>What are we building today?</p></div>:null}
   {combineNovaTurns(thread,local).map(request=>request.local?<div key={request.id} className="melody-turn nova-melody-turn"><p className="melody-question">{request.body}</p><div className="melody-reply nova-melody-reply" data-fresh={Date.now()-Date.parse(request.created_date)<15000?"true":undefined}><span className="nova-local-label" aria-label="Instant local NOVA tool response">NOVA Local</span><p className="melody-typed-line nova-reply-text">{request.replyBody}</p><div className="melody-reply-actions" role="group" aria-label="Local reply actions"><button type="button" onClick={()=>copyReply({id:request.id,body:request.replyBody})} aria-label="Copy local reply" data-halo="off">{copiedReply===request.id?<Check size={16}/>:<Copy size={16}/>}</button></div></div></div>:<div key={request.id} className="melody-turn nova-melody-turn"><p className="melody-question">{request.body}</p><span className="sr-only">{statuses[request.status]||"Received"} · {fmt(request.created_date)}{request.context_path?" · Page: "+request.context_path:""}</span>{request.status==="blocked"&&<p className="nova-message-state" role="status">Needs attention</p>}{request.replies.map(reply=><div className="melody-reply nova-melody-reply" key={reply.id} data-fresh={Date.now()-(Date.parse(reply.created_date)||0)<20000?"true":undefined}><span className="sr-only">NOVA · {fmt(reply.created_date)}{reply.release_id?" · Release "+reply.release_id:""}</span><p className="melody-typed-line nova-reply-text">{reply.body}</p><div className="melody-reply-actions" role="group" aria-label="NOVA reply actions"><button type="button" onClick={()=>copyReply(reply)} aria-label={copiedReply===reply.id?"Reply copied":"Copy NOVA reply"} title={copiedReply===reply.id?"Copied":"Copy reply"} data-halo="off">{copiedReply===reply.id?<Check size={16}/>:<Copy size={16}/>}</button></div></div>)}{(request.status==="queued"||request.status==="acknowledged")&&<div className="nova-pending-indicator" data-state={request.status} role="status" aria-label={statuses[request.status]}><span/><span/><span/></div>}</div>)}
  </div>
  <div className="sr-only" role="status">{copyNotice}</div><div className="nova-melody-status" aria-live="polite">{error?<p role="alert" className="melody-status">{error}</p>:busy?<p role="status" className="melody-status">Sending to NOVA…</p>:null}</div>
  <div className="melody-composer nova-melody-composer">
   {assist.session&&<div className="nova-assist-session"><span className="nova-assist-dot" title="NOVA takeover is active" aria-label="Takeover active"/><span>{assist.session.mode==="takeover"?"Takeover active":"Restart takeover to navigate automatically"}</span><button type="button" onClick={assist.end} aria-label="End takeover">End</button></div>}
   {!actionsOpen&&!askAssist&&assist.session?.mode!=="takeover"&&assist.proposals.slice(0,1).map(action=><div className="nova-assist-card" key={action.id}><p>Open {NOVA_ROUTE_LABELS[action.target_route]}?</p><small>{action.target_route}</small><div><button type="button" disabled={assist.busy} onClick={()=>assist.respond(action,false)}>Decline</button><button type="button" disabled={assist.busy} onClick={()=>assist.respond(action,true)}>Open</button></div></div>)}
   {assist.notice&&<p className="nova-message-state" role="alert">{assist.notice}</p>}
   {askAssist&&!actionsOpen&&<div className="nova-assist-card"><p>Let NOVA take over PUBLIC?</p><small>For 15 minutes I can navigate allowed PUBLIC pages automatically and follow your page changes. I can’t control your device or change account details without your specific request. End anytime.</small><div><button type="button" onClick={()=>setAskAssist(false)}>Cancel</button><button type="button" disabled={assist.busy} onClick={()=>{setAskAssist(false);assist.start();}}>Start</button></div></div>}
   {actionsOpen&&<div className="nova-melody-actions" role="group" aria-label="NOVA actions"><button type="button" onClick={()=>{setIncludePage(v=>!v);}} aria-pressed={includePage} title={includePage?"Stop including current page":"Include current page in messages"}><MapPin size={18}/><span>Page</span>{includePage&&<Check size={16}/>}</button><button type="button" aria-pressed={Boolean(assist.session)} onClick={()=>{setActionsOpen(false);if(assist.session)assist.end();else setAskAssist(true);}}><MousePointer2 size={18}/><span>{assist.session?"End takeover":"Takeover"}</span></button><button type="button" aria-pressed={flowOn} onClick={()=>setFlowOn(v=>!v)}><Waves size={18}/><span>Flow {flowOn?"on":"off"}</span></button><button type="button" onClick={()=>{refresh();setActionsOpen(false);}}><RefreshCw size={18}/><span>Refresh</span></button></div>}
   <form className="melody-command" onSubmit={send}><button type="button" className="melody-close melody-command-menu" aria-label="NOVA actions" aria-expanded={actionsOpen} onClick={()=>{setAskAssist(false);setActionsOpen(v=>!v);}} data-halo="off"><Plus size={21}/></button><div className="melody-input-wrap nova-melody-input" data-busy={busy}><label className="sr-only" htmlFor="nova-admin-text">Message NOVA</label><textarea ref={composer} id="nova-admin-text" placeholder={assist.session?"What should I do?":"Tell me what’s on your mind"} value={body} maxLength={MAX_NOVA_MESSAGE} disabled={busy} onFocus={()=>{setActionsOpen(false);setAskAssist(false);}} onChange={e=>setBody(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent?.isComposing){e.preventDefault();send(e);}}} rows={1} enterKeyHint="send"/></div><button className="melody-close nova-melody-send" type="submit" aria-label="Send message to NOVA" disabled={busy||!body.trim()} data-halo="off">{body.trim()?<ArrowUp size={22}/>:<NovaAdminMark size={24}/>}</button></form>

  </div>
 </section></div>,document.body);
}
