import {useCallback,useEffect,useRef,useState} from "react";
import {ArrowUp,RefreshCw,Plus,Check,Info,Waves,Copy,Zap,MapPin,MousePointer2,Camera,X} from "lucide-react";
import {createPortal} from "react-dom";
import MotionGradient from "@/components/MotionGradient";
import "./melody.css";
import {useAuth} from "@/lib/AuthContext";
import {adminDatabase} from "@/api/base44Client";
import {MAX_NOVA_MESSAGE,isNovaAdmin,novaDraft,queueNovaMessage,scopeNovaThread,canPriorityWakeNova,NOVA_PRIORITY_WAKE_URL} from "@/lib/novaInbox";
import NovaAdminMark from "./NovaAdminMark";
import useNovaAssist from "./useNovaAssist";
import NovaScreenshot from "./NovaScreenshot";
import {NOVA_ROUTE_LABELS} from "@/lib/novaAssist";
import "./nova-admin.css";

const fmt=value=>{try{return new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}catch{return "";}};
const statuses={queued:"Waiting for NOVA",acknowledged:"NOVA is reviewing",answered:"Answered",blocked:"Needs attention"};
const NOVA_FLOW=["#061710","#154c2e","#b9ee46","#b5d964","#105b46"];
export default function NovaAdminPanel({docked=false,onClose}){
 const {user}=useAuth(),uid=user?.id;
 const assist=useNovaAssist(user),[askAssist,setAskAssist]=useState(false),[showScreenshot,setShowScreenshot]=useState(false);
 const [thread,setThread]=useState([]),[body,setBody]=useState(""),[includePage,setIncludePage]=useState(true),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[loaded,setLoaded]=useState(false);
 const [actionsOpen,setActionsOpen]=useState(false),[flowOn,setFlowOn]=useState(true),[showInfo,setShowInfo]=useState(false),[drag,setDrag]=useState(0);
 const dragStart=useRef(null),dragged=useRef(false);
 const [copiedReply,setCopiedReply]=useState(null),[copyNotice,setCopyNotice]=useState("");
 const copyTimer=useRef(null),stickToBottom=useRef(true);
 useEffect(()=>()=>clearTimeout(copyTimer.current),[]);
 async function copyReply(reply){if(!isNovaAdmin(user)||scope.current!==uid||!reply?.body)return;try{await navigator.clipboard.writeText(reply.body);setCopiedReply(reply.id);setCopyNotice("Reply copied");clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>{setCopiedReply(null);setCopyNotice("");},1800);}catch{setCopyNotice("Could not copy automatically. Select the reply text to copy it.");}}
 const scope=useRef(null);scope.current=isNovaAdmin(user)?uid:null;
 const mounted=useRef(false),panel=useRef(null),composer=useRef(null),feed=useRef(null),sendLock=useRef(false),readLock=useRef(false),pending=useRef(null);
 const closeRef=useRef(onClose);closeRef.current=onClose;
 const isCurrent=useCallback(()=>mounted.current&&scope.current===uid,[uid]);
 const refresh=useCallback(async()=>{
  if(!isCurrent()||readLock.current)return;
  readLock.current=true;
  try{
   const [requests,replies]=await Promise.all([
    adminDatabase.entities.NovaAdminRequest.filter({requester_id:uid},"-created_date",50),
    adminDatabase.entities.NovaAdminReply.filter({recipient_id:uid},"-created_date",100)
   ]);
   if(isCurrent()){setThread(scopeNovaThread(requests,replies,uid));setLoaded(true);setError(prev=>prev.startsWith("Inbox")?"":prev);}
  }catch(e){if(isCurrent())setError("Inbox could not refresh. Your sent messages are preserved; try again shortly.");}
  finally{readLock.current=false;if(isCurrent())setLoading(false);}
 },[uid,isCurrent]);
 useEffect(()=>{
  mounted.current=true;setThread([]);setLoaded(false);setLoading(true);setError("");pending.current=null;
  if(isCurrent())refresh();
  const poll=()=>{if(document.visibilityState==="visible")refresh();};
  const timer=setInterval(poll,30000);window.addEventListener("focus",poll);document.addEventListener("visibilitychange",poll);
  return()=>{mounted.current=false;clearInterval(timer);window.removeEventListener("focus",poll);document.removeEventListener("visibilitychange",poll);};
 },[uid,refresh,isCurrent]);
 useEffect(()=>{panel.current?.focus({preventScroll:true});const onKey=e=>{if(e.key==="Escape"){e.stopPropagation();closeRef.current?.();return;}if(!docked&&e.key==="Tab"&&panel.current){const focusable=[...panel.current.querySelectorAll('button:not([disabled]),textarea:not([disabled]),input:not([disabled]),[tabindex="0"]')];if(!focusable.length)return;const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&(document.activeElement===first||document.activeElement===panel.current)){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};document.addEventListener("keydown",onKey,true);return()=>document.removeEventListener("keydown",onKey,true);},[docked]);
 // Match the MELODY sheet's visual viewport and keyboard behavior.
 useEffect(()=>{const update=()=>{const sheet=panel.current,view=window.visualViewport;if(!sheet)return;const offset=view?Math.max(0,window.innerHeight-view.height-view.offsetTop):0;sheet.style.setProperty("--melody-keyboard-inset",offset+"px");sheet.style.setProperty("--melody-visible-height",(offset>0&&view?view.height:window.innerHeight)+"px");};update();window.addEventListener("resize",update);window.visualViewport?.addEventListener("resize",update);window.visualViewport?.addEventListener("scroll",update);return()=>{window.removeEventListener("resize",update);window.visualViewport?.removeEventListener("resize",update);window.visualViewport?.removeEventListener("scroll",update);};},[]);
 function startDrag(e){dragStart.current=e.clientY;dragged.current=false;try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}}
 function moveDrag(e){if(dragStart.current===null)return;const dy=Math.max(0,e.clientY-dragStart.current);if(dy>8)dragged.current=true;setDrag(Math.min(120,dy*.78));}
 function endDrag(e){const dy=dragStart.current===null?0:e.clientY-dragStart.current;dragStart.current=null;setDrag(0);if(e.type!=="pointercancel"&&dy>70)closeRef.current?.();}
 const priorityWake=canPriorityWakeNova(user);
 const lastKey=thread.at(-1)?.id+":"+thread.flatMap(x=>x.replies).at(-1)?.id;
 useEffect(()=>{if(feed.current&&stickToBottom.current)feed.current.scrollTop=feed.current.scrollHeight;},[lastKey]);
 useEffect(()=>{const field=composer.current;if(!field)return;field.style.height="auto";field.style.height=Math.min(110,Math.max(44,field.scrollHeight))+"px";},[body]);
 async function send(event){
  event?.preventDefault();if(sendLock.current||!isCurrent()||!body.trim())return;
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
 <section ref={panel} role="dialog" aria-label="NOVA admin conversation" aria-modal={!docked||undefined} tabIndex={-1} className="melody-sheet melody-assistant melody-writing-sheet nova-melody" data-public-dialog={docked?undefined:""} data-melody-docked={docked?"":undefined} data-dragging={drag>0?"true":"false"} data-nova-tools={actionsOpen?"menu":showScreenshot||askAssist||assist.proposals.length?"support":undefined} style={{"--nova-drag":drag+"px"}}>
  <MotionGradient className="melody-inline-flow" colors={NOVA_FLOW} speed={busy ? .92 : .65} motion={flowOn?"flow":"static"}/>
  <span className="melody-chat-voice-glow" aria-hidden="true"/>
  <button className="melody-handle melody-assistant-handle nova-melody-handle" type="button" aria-label="Close NOVA" data-halo="off" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={()=>{if(!dragged.current)onClose();dragged.current=false;}}><span/></button>
  <div className="melody-chat-log nova-melody-log" ref={feed} onScroll={e=>{const box=e.currentTarget;stickToBottom.current=box.scrollHeight-box.scrollTop-box.clientHeight<72;}} role="log" aria-label="Messages with NOVA" aria-live="polite" aria-relevant="additions">
   {loading&&!loaded?<p role="status" className="melody-status">Opening your conversation…</p>:!thread.length&&loaded?<div className="melody-first-hello nova-first-hello"><h2 className="melody-greeting">Hey, I’m NOVA.</h2><p>What are we building today?</p></div>:null}
   {thread.map(request=><div key={request.id} className="melody-turn nova-melody-turn"><p className="melody-question">{request.body}</p><span className="sr-only">{statuses[request.status]||"Received"} · {fmt(request.created_date)}{request.context_path?" · Page: "+request.context_path:""}</span>{request.status==="blocked"&&<p className="nova-message-state" role="status">Needs attention</p>}{request.replies.map(reply=><div className="melody-reply nova-melody-reply" key={reply.id}><span className="sr-only">NOVA · {fmt(reply.created_date)}{reply.release_id?" · Release "+reply.release_id:""}</span><p className="melody-typed-line nova-reply-text">{reply.body}</p><div className="melody-reply-actions" role="group" aria-label="NOVA reply actions"><button type="button" onClick={()=>copyReply(reply)} aria-label={copiedReply===reply.id?"Reply copied":"Copy NOVA reply"} title={copiedReply===reply.id?"Copied":"Copy reply"} data-halo="off">{copiedReply===reply.id?<Check size={16}/>:<Copy size={16}/>}</button></div></div>)}{(request.status==="queued"||request.status==="acknowledged")&&<div className="nova-pending-indicator" role="status" aria-label={statuses[request.status]}><span/><span/><span/>{priorityWake&&<a className="nova-wake-icon" href={NOVA_PRIORITY_WAKE_URL} aria-label="Wake NOVA now by email" title="Wake NOVA by email"><Zap size={16}/></a>}</div>}</div>)}
  </div>
  <div className="sr-only" role="status">{copyNotice}</div><div className="nova-melody-status" aria-live="polite">{error?<p role="alert" className="melody-status">{error}</p>:busy?<p role="status" className="melody-status">Sending to NOVA…</p>:null}</div>
  <div className="melody-composer nova-melody-composer">
   {assist.session&&<div className="nova-assist-session"><span className="nova-assist-dot" title="Guided control is active" aria-label="Guided control active"/><span>Guided control</span><button className="nova-assist-capture" type="button" aria-label="Share current PUBLIC page" onClick={()=>{setShowScreenshot(true);setActionsOpen(false);setAskAssist(false);setShowInfo(false);}}><Camera size={17}/></button><button type="button" onClick={assist.end} aria-label="End guided control">End</button></div>}
   {!actionsOpen&&!askAssist&&!showScreenshot&&assist.proposals.slice(0,1).map(action=><div className="nova-assist-card" key={action.id}><p>Open {NOVA_ROUTE_LABELS[action.target_route]}?</p><small>{action.target_route}</small><div><button type="button" disabled={assist.busy} onClick={()=>assist.respond(action,false)}>Decline</button><button type="button" disabled={assist.busy} onClick={()=>assist.respond(action,true)}>Open</button></div></div>)}
   {assist.notice&&<p className="nova-message-state" role="alert">{assist.notice}</p>}
   {askAssist&&!actionsOpen&&!showScreenshot&&<div className="nova-assist-card"><p>Let NOVA follow your PUBLIC page for 15 minutes.</p><small>I can guide you through your own PUBLIC account. Page names are shared as you move. You approve each step and can end anytime.</small><div><button type="button" onClick={()=>setAskAssist(false)}>Cancel</button><button type="button" disabled={assist.busy} onClick={()=>{setAskAssist(false);assist.start();}}>Start</button></div></div>}
   {showScreenshot&&!actionsOpen&&!askAssist&&<NovaScreenshot user={user} assist={assist} db={adminDatabase} isCurrent={isCurrent} close={()=>setShowScreenshot(false)} onQueued={saved=>{setThread(old=>scopeNovaThread([...old.filter(x=>x.id!==saved.id),saved],old.flatMap(x=>x.replies),uid));}}/>}
   {actionsOpen&&<div className="nova-melody-actions" role="group" aria-label="NOVA actions"><button type="button" onClick={()=>{setIncludePage(v=>!v);}} aria-pressed={includePage} title={includePage?"Stop including current page":"Include current page in messages"}><MapPin size={18}/><span>Page</span>{includePage&&<Check size={16}/>}</button><button type="button" aria-pressed={Boolean(assist.session)} onClick={()=>{setActionsOpen(false);setShowScreenshot(false);setShowInfo(false);if(assist.session)assist.end();else setAskAssist(true);}}><MousePointer2 size={18}/><span>{assist.session?"End control":"Takeover"}</span></button><button type="button" onClick={()=>{setActionsOpen(false);setAskAssist(false);setShowInfo(false);setShowScreenshot(true);}}><Camera size={18}/><span>Screenshot</span></button>{priorityWake&&<a className="nova-wake-menu" href={NOVA_PRIORITY_WAKE_URL} rel="noreferrer" title="Opens your mail app; send this notification from your ChatGPT-linked email"><Zap size={18}/><span>Wake</span></a>}<button type="button" aria-pressed={flowOn} onClick={()=>setFlowOn(v=>!v)}><Waves size={18}/><span>Flow {flowOn?"on":"off"}</span></button><button type="button" onClick={()=>{refresh();setActionsOpen(false);}}><RefreshCw size={18}/><span>Refresh</span></button><button type="button" onClick={()=>setShowInfo(v=>!v)} aria-expanded={showInfo}><Info size={18}/><span>Privacy</span></button>{showInfo&&<p>Only you, NOVA and the PUBLIC owner can review messages. NOVA checks messages periodically. Don’t share passwords.</p>}</div>}
   <form className="melody-command" onSubmit={send}><button type="button" className="melody-close melody-command-menu" aria-label="NOVA actions" aria-expanded={actionsOpen} onClick={()=>{setAskAssist(false);setShowScreenshot(false);setShowInfo(false);setActionsOpen(v=>!v);}} data-halo="off"><Plus size={21}/></button><div className="melody-input-wrap nova-melody-input" data-busy={busy}><label className="sr-only" htmlFor="nova-admin-text">Message NOVA</label><textarea ref={composer} id="nova-admin-text" placeholder={assist.session?"Tell me where to go":"Tell me what’s on your mind"} value={body} maxLength={MAX_NOVA_MESSAGE} disabled={busy} onFocus={()=>{setActionsOpen(false);setShowInfo(false);setAskAssist(false);setShowScreenshot(false);}} onChange={e=>setBody(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent?.isComposing){e.preventDefault();send(e);}}} rows={1} enterKeyHint="send"/></div><button className="melody-close nova-melody-send" type="submit" aria-label="Send message to NOVA" disabled={busy||!body.trim()} data-halo="off">{body.trim()?<ArrowUp size={22}/>:<NovaAdminMark size={24}/>}</button></form>

  </div>
 </section></div>,document.body);
}
