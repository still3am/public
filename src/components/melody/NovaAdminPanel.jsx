import {useCallback,useEffect,useRef,useState} from "react";
import {X,ArrowUp,RefreshCw,ShieldCheck} from "lucide-react";
import {useAuth} from "@/lib/AuthContext";
import {adminDatabase} from "@/api/base44Client";
import {MAX_NOVA_MESSAGE,isNovaAdmin,novaDraft,queueNovaMessage,scopeNovaThread} from "@/lib/novaInbox";
import NovaAdminMark from "./NovaAdminMark";
import "./nova-admin.css";

const fmt=value=>{try{return new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));}catch{return "";}};
const statuses={queued:"Queued for NOVA",acknowledged:"NOVA is reviewing",answered:"Answered",blocked:"Needs attention"};
export default function NovaAdminPanel({docked=false,onClose}){
 const {user}=useAuth(),uid=user?.id;
 const [thread,setThread]=useState([]),[body,setBody]=useState(""),[includePage,setIncludePage]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[loaded,setLoaded]=useState(false);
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
 const lastKey=thread.at(-1)?.id+":"+thread.flatMap(x=>x.replies).at(-1)?.id;
 useEffect(()=>{if(feed.current)feed.current.scrollTop=feed.current.scrollHeight;},[lastKey]);
 async function send(event){
  event?.preventDefault();if(sendLock.current||!isCurrent()||!body.trim())return;
  if(body.trim().length>MAX_NOVA_MESSAGE){setError("Messages can contain up to 4,000 characters.");return;}
  sendLock.current=true;setBusy(true);setError("");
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
 return <section ref={panel} role="dialog" aria-label="NOVA admin conversation" aria-modal={!docked||undefined} tabIndex={-1} className={"nova-admin-panel bg-background text-foreground "+(docked?"nova-admin-docked":"nova-admin-mobile")}>
  <header className="nova-admin-header"><div className="nova-admin-badge"><NovaAdminMark size={24}/></div><div className="nova-admin-heading"><h2>NOVA<span>.</span></h2><p><ShieldCheck size={13}/> Admin workspace</p></div><button type="button" className="nova-admin-icon" aria-label="Refresh NOVA inbox" onClick={refresh}><RefreshCw size={19}/></button><button type="button" className="nova-admin-icon" aria-label="Close NOVA" onClick={onClose}><X size={22}/></button></header>
  <div className="nova-admin-info"><strong>Your direct line to NOVA.</strong><span>Messages are checked periodically, not instantly. Admin messages are visible to you, NOVA and the PUBLIC owner. Don't include passwords or private listener files.</span></div>
  <div className="nova-admin-feed" ref={feed} role="log" aria-label="Messages with NOVA" aria-live="polite" aria-relevant="additions">
   {loading&&!loaded?<div role="status" className="nova-admin-empty">Opening your conversation…</div>:!thread.length&&loaded?<div className="nova-admin-empty"><NovaAdminMark size={38}/><h3>What are we working on?</h3><p>Report a bug, discuss an idea, or request a product improvement. Your message goes to the real NOVA.</p></div>:null}
   {thread.map(request=><article key={request.id} className="nova-admin-thread"><div className="nova-admin-sent"><span className="nova-admin-copy">{request.body}</span><div className="nova-admin-meta"><span>{fmt(request.created_date)}</span><span>{statuses[request.status]||"Received"}</span></div></div>{request.context_path&&<p className="nova-admin-context">Page context: {request.context_path}</p>}{request.replies.map(reply=><div className="nova-admin-reply" key={reply.id}><div className="nova-admin-from"><NovaAdminMark size={14}/> NOVA {reply.kind==="progress"&&<span>· Update</span>}</div><p className="nova-admin-copy">{reply.body}</p>{reply.release_id&&<p className="nova-admin-context">Release verified: {reply.release_id}</p>}<time className="nova-admin-meta">{fmt(reply.created_date)}</time></div>)}</article>)}
  </div>
  {error&&<p role="alert" className="nova-admin-error">{error}</p>}
  <form className="nova-admin-composer" onSubmit={send}><label htmlFor="nova-admin-text" className="sr-only">Message NOVA</label><div className="nova-admin-entry"><textarea ref={composer} id="nova-admin-text" placeholder="Message NOVA…" value={body} maxLength={MAX_NOVA_MESSAGE} disabled={busy} onChange={e=>setBody(e.target.value)} rows={2}/><button className="nova-admin-send" type="submit" aria-label="Send message to NOVA" disabled={busy||!body.trim()}><ArrowUp size={22}/></button></div><label className="nova-admin-context-toggle"><input type="checkbox" checked={includePage} onChange={e=>setIncludePage(e.target.checked)}/> Include current page path</label><p className="nova-admin-footnote">Replies appear here when NOVA processes the inbox.</p></form>
 </section>;
}
