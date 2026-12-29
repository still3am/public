import {useCallback,useEffect,useRef,useState} from "react";
import {ArrowUp,RefreshCw,Plus,Check,Info,Waves,Copy,Zap} from "lucide-react";
import {createPortal} from "react-dom";
import MotionGradient from "@/components/MotionGradient";
import "./melody.css";
import {useAuth} from "@/lib/AuthContext";
import {adminDatabase} from "@/api/base44Client";
import {MAX_NOVA_MESSAGE,isNovaAdmin,novaDraft,queueNovaMessage,scopeNovaThread,canPriorityWakeNova,NOVA_PRIORITY_WAKE_URL} from "@/lib/novaInbox";
import NovaAdminMark from "./NovaAdminMark";
import "./nova-admin.css";

const fmt=value=>{try{return new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}catch{return "";}};
const statuses={queued:"Queued · waiting for NOVA",acknowledged:"NOVA is reviewing",answered:"Answered",blocked:"Needs attention"};
const NOVA_FLOW=["#061710","#154c2e","#b9ee46","#b5d964","#105b46"];
export default function NovaAdminPanel({docked=false,onClose}){
 const {user}=useAuth(),uid=user?.id;
 const [thread,setThread]=useState([]),[body,setBody]=useState(""),[includePage,setIncludePage]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[loaded,setLoaded]=useState(false);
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
 const hasPending=thread.some(x=>x.status==="queued"||x.status==="acknowledged");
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
   const draft=pending.current?.body===text?pending.current:novaDraft(text,uid,crypto.randomUUID(),context);
   pending.current=draft;
   const saved=await queueNovaMessage({db:adminDatabase,draft,isCurrent});
   if(!isCurrent())return;
   if(!saved?.id)throw Error("Send not confirmed.");
   setThread(old=>scopeNovaThread([...old.filter(x=>x.id!==saved.id),saved],old.flatMap(x=>x.replies),uid));
   pending.current=null;setBody("");setIncludePage(false);await refresh();
  }catch(e){if(isCurrent())setError("Send not confirmed. Your draft is kept. Retry will check for the original message before sending.");}
  finally{sendLock.current=false;if(isCurrent())setBusy(false);}
 }
 if(!isNovaAdmin(user))return null;
 return createPortal(<div className="melody-root nova-melody-root">
 <section ref={panel} role="dialog" aria-label="NOVA admin conversation" aria-modal={!docked||undefined} tabIndex={-1} className="melody-sheet melody-assistant melody-writing-sheet nova-melody" data-public-dialog={docked?undefined:""} data-melody-docked={docked?"":undefined} data-dragging={drag>0?"true":"false"} style={{"--nova-drag":drag+"px"}}>
  <MotionGradient className="melody-inline-flow" colors={NOVA_FLOW} speed={busy ? .92 : .65} motion={flowOn?"flow":"static"}/>
  <span className="melody-chat-voice-glow" aria-hidden="true"/>
  <button className="melody-handle melody-assistant-handle nova-melody-handle" type="button" aria-label="Close NOVA" data-halo="off" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={()=>{if(!dragged.current)onClose();dragged.current=false;}}><span/></button>
  <div className="melody-chat-log nova-melody-log" ref={feed} onScroll={e=>{const box=e.currentTarget;stickToBottom.current=box.scrollHeight-box.scrollTop-box.clientHeight<72;}} role="log" aria-label="Messages with NOVA" aria-live="polite" aria-relevant="additions">
   {loading&&!loaded?<p role="status" className="melody-status">Opening your conversation…</p>:!thread.length&&loaded?<div className="melody-first-hello nova-first-hello"><h2 className="melody-greeting">Hey, I’m NOVA.</h2><p>Tell me what you want to improve. We're building PUBLIC together.</p><button type="button" onClick={()=>{setBody("What can you help me with on PUBLIC?");composer.current?.focus();}}>Show me what you can do</button></div>:null}
   {thread.map(request=><div key={request.id} className="melody-turn nova-melody-turn"><p className="melody-question">{request.body}</p><div className="nova-melody-question-meta"><span>{statuses[request.status]||"Received"}</span><time>{fmt(request.created_date)}</time></div>{request.context_path&&<p className="nova-melody-context">Page: {request.context_path}</p>}{request.replies.map(reply=><div className="melody-reply nova-melody-reply" key={reply.id}><div className="nova-melody-from"><NovaAdminMark size={16}/> NOVA {reply.kind==="progress"&&<span>· Update</span>}</div><p className="melody-typed-line nova-reply-text">{reply.body}</p>{reply.release_id&&<p className="nova-melody-context">Published release: {reply.release_id}</p>}<time className="nova-melody-context">{fmt(reply.created_date)}</time><div className="melody-reply-actions" role="group" aria-label="NOVA reply actions"><button type="button" onClick={()=>copyReply(reply)} aria-label={copiedReply===reply.id?"Reply copied":"Copy NOVA reply"} title={copiedReply===reply.id?"Copied":"Copy reply"} data-halo="off">{copiedReply===reply.id?<Check size={16}/>:<Copy size={16}/>}</button></div></div>)}</div>)}
  </div>
  <div className="sr-only" role="status">{copyNotice}</div><div className="nova-melody-status" aria-live="polite">{error?<p role="alert" className="melody-status">{error}</p>:busy?<p role="status" className="melody-status">Sending to NOVA…</p>:null}</div>
  <div className="melody-composer nova-melody-composer">
   {actionsOpen&&<div className="nova-melody-actions" role="group" aria-label="NOVA actions"><button type="button" onClick={()=>{setIncludePage(v=>!v);}} aria-pressed={includePage}><Info size={18}/><span>{includePage?"Page context included":"Include page context"}</span>{includePage&&<Check size={16}/>}</button>{priorityWake&&<a className="nova-wake-menu" href={NOVA_PRIORITY_WAKE_URL} rel="noreferrer" title="Opens your mail app; send this notification from your ChatGPT-linked email"><Zap size={18}/><span>Priority wake by email</span></a>}<button type="button" aria-pressed={flowOn} onClick={()=>setFlowOn(v=>!v)}><Waves size={18}/><span>Flow {flowOn?"on":"off"}</span></button><button type="button" onClick={()=>{refresh();setActionsOpen(false);}}><RefreshCw size={18}/><span>Refresh messages</span></button><button type="button" onClick={()=>setShowInfo(v=>!v)} aria-expanded={showInfo}><Info size={18}/><span>Privacy & delivery</span></button>{showInfo&&<p>Actual NOVA checks messages periodically, not instantly. Only you, NOVA and PUBLIC's owner can review your admin messages. Don't include passwords or private listener files.</p>}</div>}
   <form className="melody-command" onSubmit={send}><button type="button" className="melody-close melody-command-menu" aria-label="NOVA actions" aria-expanded={actionsOpen} onClick={()=>setActionsOpen(v=>!v)} data-halo="off"><Plus size={21}/></button><div className="melody-input-wrap nova-melody-input" data-busy={busy}><label className="sr-only" htmlFor="nova-admin-text">Message NOVA</label><textarea ref={composer} id="nova-admin-text" placeholder="Tell me what’s on your mind" value={body} maxLength={MAX_NOVA_MESSAGE} disabled={busy} onChange={e=>setBody(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent?.isComposing){e.preventDefault();send(e);}}} rows={1} enterKeyHint="send"/></div><button className="melody-close nova-melody-send" type="submit" aria-label="Send message to NOVA" disabled={busy||!body.trim()} data-halo="off">{body.trim()?<ArrowUp size={22}/>:<NovaAdminMark size={24}/>}</button></form>
   <p className="nova-melody-footnote">Admin workspace · owner & NOVA can view · periodic replies{includePage?" · page included":""}</p>{priorityWake&&hasPending&&<a className="nova-wake-chip" href={NOVA_PRIORITY_WAKE_URL} rel="noreferrer" title="Opens your mail app. Send the prefilled notification from the email linked to ChatGPT. No message content is included."><Zap size={13}/> Wake NOVA now by email</a>}
  </div>
 </section></div>,document.body);
}
