import AutoRecover from '@/components/AutoRecover';
import {BrandMark} from '@/components/Logo';
import {withReadTimeout} from '@/lib/readTimeout';
import {useEffect,useState,useRef} from 'react';
import {useAuth} from '@/lib/AuthContext';
import {Button} from '@/components/ui/button';
import {Link,useSearchParams} from 'react-router-dom';
import {ownSupportAction} from '@/lib/memberServices';
import {readMemberDraft,saveMemberDraft,clearMemberDraft} from '@/lib/memberDraft';
import {createSupportScope,appendSupportPage,readTicketView} from '@/lib/supportPresentation';
import {ChevronRight,LifeBuoy,FileUp,Plus,CheckCircle2} from 'lucide-react';
const empty={subject:'',message:'',email:''};
const statusLabel={open:'Waiting for reply',answered:'Replied',closed:'Closed'};
const inputClass="mt-2 block w-full rounded-2xl border border-border bg-background px-4 py-3 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
function validReceipt(value){
 return typeof value?.id==='string'&&value.id.trim().length>0&&value.id.length<=200&&typeof value.token==='string'&&value.token.trim().length>0&&value.token.length<=512;
}
function localReceipt(key){
 try{const saved=JSON.parse(localStorage.getItem(key)||'null');return validReceipt(saved)?saved:null;}catch{return null;}
}
function saveReceipt(key,value){try{if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key);}catch{}}
export default function Support(){
 const {user}=useAuth();
 return <SupportWorkspace key={user?.id||'guest'} uid={user?.id||''}/>;
}
function SupportWorkspace({uid}){
 const storageKey='public:support-receipt'+(uid?':'+uid:'');
 const [params,setParams]=useSearchParams(),linked=params.get('ticket');
 const [form,setForm]=useState(()=>({...empty,...readMemberDraft('support',uid)}));
 const [receipt,setReceipt]=useState(()=>linked&&uid?(localReceipt(storageKey)?.id===linked?localReceipt(storageKey):{id:linked,owned:true}):readMemberDraft('support',uid)?.message?null:localReceipt(storageKey));
 const [ticketView,setTicketView]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[checking,setChecking]=useState(false),[importing,setImporting]=useState(false);
 const selected=useRef(receipt),scope=useRef(null);if(!scope.current)scope.current=createSupportScope();
 const view=readTicketView(ticketView,receipt,linked,uid),ticket=view.ticket,ticketError=view.error;
 const shownReceipt=linked&&uid&&receipt?.id!==linked?{id:linked,owned:true}:receipt;
 const [requests,setRequests]=useState({rows:[],cursor:null,more:false,ready:false}),[listError,setListError]=useState(''),[listing,setListing]=useState(false);
 const alive=useRef(true),sending=useRef(false),checkingRef=useRef(null),listingRef=useRef(false),listVersion=useRef(0),importingRef=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;scope.current.advance();listVersion.current++;listingRef.current=false;checkingRef.current=null;};},[]);
 function selectReceipt(next){scope.current.advance();selected.current=next;checkingRef.current=null;setChecking(false);setTicketView(null);setReceipt(next);}
 useEffect(()=>{if(linked&&uid&&selected.current?.id!==linked){const stored=localReceipt(storageKey);selectReceipt(stored?.id===linked?stored:{id:linked,owned:true});}},[linked,uid,storageKey]);
 function changeForm(name,value){
  const next={...form,[name]:value,token:''};setForm(next);saveMemberDraft('support',uid,next);setError('');
 }
 function discardDraft(){setForm(empty);clearMemberDraft('support',uid);setError('');}
 async function loadRequests(more=false,refreshAfterWrite=false){
  if(!uid||!alive.current||listingRef.current&&!refreshAfterWrite)return;
  listingRef.current=true;const version=++listVersion.current;setListing(true);setListError('');
  try{
   const data=await withReadTimeout(ownSupportAction(uid,'myTickets',more&&requests.cursor?{cursor:requests.cursor}:{}));
   if(!Array.isArray(data?.tickets)||data.has_more&&!data.next_cursor)throw Error();
   if(alive.current&&version===listVersion.current)setRequests(old=>({rows:appendSupportPage(more?old.rows:[],data.tickets),cursor:data.next_cursor,more:!!data.has_more,ready:true}));
  }catch{if(alive.current&&version===listVersion.current)setListError('Your saved requests are temporarily unavailable.');}
  finally{if(alive.current&&version===listVersion.current){listingRef.current=false;setListing(false);}}
 }
 useEffect(()=>{loadRequests();},[uid]);
 async function refresh(){
  if(!receipt?.id||selected.current!==receipt||checkingRef.current||!alive.current||document.hidden||!navigator.onLine)return;
  const version=scope.current.capture(),attempt={};checkingRef.current=attempt;setChecking(true);
  const current=()=>alive.current&&scope.current.isCurrent(version)&&selected.current===receipt&&checkingRef.current===attempt;
  try{
   const data=await withReadTimeout(ownSupportAction(uid,'ticket',{id:receipt.id,...(receipt.token?{token:receipt.token}:{}),owned:receipt.owned===true}));
   if(data?.ticket?.id!==receipt.id)throw Error();
   if(current())setTicketView({receipt,ticket:data.ticket,error:''});
  }catch(error){if(current()){const denied=[401,403,404].includes(Number(error?.response?.status??error?.status));setTicketView(old=>({receipt,ticket:!denied&&old?.receipt===receipt?old.ticket:null,error:denied?'This request is not available for this account or receipt.':'The current status is temporarily unavailable.',retryable:!denied}));}}
  finally{if(current()){checkingRef.current=null;setChecking(false);}}
 }
 useEffect(()=>{
  // Invalidate reads on effect cleanup, including React Strict Mode replay.
  if(!receipt?.id||selected.current!==receipt)return;
  refresh();
  const update=()=>{if(!document.hidden)refresh();};
  const timer=setInterval(update,60000);
  window.addEventListener('focus',update);window.addEventListener('online',update);document.addEventListener('visibilitychange',update);
  return()=>{if(selected.current===receipt){scope.current.advance();checkingRef.current=null;}clearInterval(timer);window.removeEventListener('focus',update);window.removeEventListener('online',update);document.removeEventListener('visibilitychange',update);};
 },[receipt,uid]);
 async function submit(event){
  event.preventDefault();if(sending.current||busy||importingRef.current||form.subject.trim().length<3||form.message.trim().length<10)return;
  const version=scope.current.capture();sending.current=true;setBusy(true);setError('');
  const values={subject:form.subject.trim(),message:form.message.trim(),email:form.email.trim()};
  // A signed-in retry reuses the exact request receipt. An uncertain network
  // response cannot turn a single submission into multiple requests.
  const token=uid?(form.token||crypto.randomUUID()+crypto.randomUUID()):'';
  if(uid){const pending={...form,token};setForm(pending);saveMemberDraft('support',uid,pending);}
  try{
   const data=await ownSupportAction(uid,'contact',{...values,...(token?{token}:{})});
   if(!validReceipt(data))throw Error('Save not confirmed');
   if(!alive.current)return;
   const saved={id:data.id,token:data.token,owned:!!uid&&data.owned===true};saveReceipt(storageKey,saved);discardDraft();if(scope.current.isCurrent(version)){selectReceipt(saved);setParams({});}loadRequests(false,true);
  }catch(error){if(alive.current)setError(Number(error?.response?.status??error?.status)===402?'Sending requests is temporarily unavailable. Your draft is still here.':Number(error?.response?.status??error?.status)===429?'Please wait a few minutes before sending again. Your draft is still here.':'Could not send your message. Your draft is still here.');}
  finally{sending.current=false;if(alive.current)setBusy(false);}
 }
 function openRequest(row){
  if(sending.current||importingRef.current)return;
  const saved=localReceipt(storageKey);setError('');selectReceipt(saved?.id===row.id?saved:{id:row.id,owned:true});setParams({ticket:row.id});
 }
 function newRequest(){if(sending.current)return;selectReceipt(null);setParams({});setError('');}
 async function importReceipt(event){
  const file=event.target.files?.[0];event.target.value='';if(!file||sending.current||importingRef.current)return;
  const version=scope.current.capture();importingRef.current=true;setImporting(true);
  const current=()=>alive.current&&scope.current.isCurrent(version);
  try{if(file.size>65536)throw Error();const value=JSON.parse(await file.text());if(!current())return;if(!validReceipt(value))throw Error();const saved={id:value.id,token:value.token};selectReceipt(saved);setParams({});setError('');saveReceipt(storageKey,saved);}
  catch{if(current())setError('That receipt is not valid.');}
  finally{importingRef.current=false;if(alive.current)setImporting(false);}
 }
 function downloadReceipt(){
  if(selected.current!==receipt||!validReceipt(receipt))return;
  const url=URL.createObjectURL(new Blob([JSON.stringify({id:receipt.id,token:receipt.token})],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='PUBLIC-support-receipt.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const hasDraft=!!(form.email||form.subject||form.message);
 return <div className="collection-page pb-12">
  <header className="page-intro"><h1><BrandMark/> Support</h1><p>Get help with playback, your account, safety or copyright.</p></header>
  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,1fr)] gap-5 lg:gap-8 items-start">
   <section className="min-w-0 space-y-3" aria-label="Support request">
    {error&&<div role="alert" className="rounded-2xl border border-destructive/25 bg-destructive/5 text-sm text-destructive p-4">{String(error)}</div>}
    {shownReceipt?<section className="rounded-3xl border border-border bg-card p-5 sm:p-7 space-y-5" aria-busy={checking}>
     <div className="flex items-center justify-between gap-3"><span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Your request</span><span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-foreground/5">{ticket?statusLabel[ticket.status]||ticket.status:checking?'Checking…':'Status unavailable'}</span></div>
     <h2 className="text-xl font-semibold break-words">{ticket?.subject||'Support request'}</h2>
     <div className="rounded-2xl bg-foreground/[.035] p-4"><div className="flex gap-2 items-center font-semibold mb-2"><LifeBuoy size={16}/> PUBLIC Support</div><p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-muted-foreground">{ticket?.reply||(ticket?.status==='closed'?'This request is closed.':checking?'Checking your request…':ticket?'Waiting for a reply. This page checks automatically while open.':'The request status has not been confirmed.')}</p></div>
     {ticketError&&<p role="status" className="text-sm text-muted-foreground">{ticketError} {ticket?'Showing the last confirmed reply.':''}<AutoRecover scope="support-receipt-status" disabled={!view.retryable} run={refresh}/></p>}
     {ticket?.message&&<details className="rounded-2xl border p-4 text-sm"><summary className="cursor-pointer font-semibold">Your original message</summary><p className="mt-3 whitespace-pre-wrap break-words">{ticket.message}</p></details>}
     <p className="text-xs text-muted-foreground break-all">Reference: {shownReceipt.id}</p>
     {shownReceipt.token&&<div className="text-xs text-muted-foreground leading-relaxed"><p>Keep this receipt private. Anyone with it can view this request.</p><Button className="mt-3 rounded-full min-h-11" variant="outline" onClick={downloadReceipt}>Save private receipt</Button></div>}
     <div className="flex flex-wrap gap-2"><Button className="rounded-full min-h-11" onClick={newRequest}><Plus size={16}/> New request</Button></div>
    </section>:<form className="rounded-3xl border border-border bg-card p-5 sm:p-7 space-y-5" onSubmit={submit} aria-busy={busy}>
      <div><h2 className="text-xl font-semibold">Send a request</h2><p className="text-sm text-muted-foreground mt-1">{uid?'Replies appear in your Activity and in Your requests.':'Keep a private receipt to check for a reply.'}</p></div>
      <div><label htmlFor="support-subject" className="block text-sm font-medium">Subject</label><input id="support-subject" required minLength={3} maxLength={160} disabled={busy} placeholder="What do you need help with?" value={form.subject} onChange={e=>changeForm('subject',e.target.value)} className={inputClass}/></div>
      <div><label htmlFor="support-message" className="block text-sm font-medium">Message</label><textarea id="support-message" aria-describedby="support-message-hint" required minLength={10} maxLength={5000} disabled={busy} rows={6} placeholder="Tell us what happened…" value={form.message} onChange={e=>changeForm('message',e.target.value)} className={inputClass+" min-h-36 resize-y"}/><div id="support-message-hint" className="flex justify-between gap-2 text-xs mt-2 text-muted-foreground"><span>{form.message.trim().length<10?"Enter at least 10 characters.":"Describe what happened and how to reproduce it."}</span><span className="shrink-0 tabular-nums">{form.message.length}/5000</span></div></div>
      {form.email&&<label className="block text-sm font-medium">Email from your previous draft<input autoComplete="email" inputMode="email" autoCapitalize="none" type="email" maxLength={254} disabled={busy} value={form.email} onChange={e=>changeForm('email',e.target.value)} className={inputClass}/><span className="block text-xs mt-2 text-muted-foreground font-normal">Replies stay in PUBLIC. You can remove this email.</span></label>}
      <div className="flex flex-wrap items-center gap-3 justify-between border-t border-border pt-4"><div className="flex gap-3 items-center">{hasDraft&&<><span className="text-xs text-muted-foreground">Draft saved in this tab</span><button type="button" disabled={busy} onClick={discardDraft} className="min-h-11 px-2 text-xs font-semibold underline">Discard</button></>}</div><Button className="rounded-full min-h-11 px-6" type="submit" disabled={busy||importing||form.subject.trim().length<3||form.message.trim().length<10}>{busy?'Sending…':'Send request'}</Button></div>
    </form>}
   </section>
   <aside className="min-w-0 space-y-5" aria-label="Support history">
    {uid&&<section className="rounded-3xl border border-border bg-card p-5 sm:p-6 space-y-4" aria-busy={listing}>
     <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Your requests</h2>{requests.ready&&<span className="text-xs text-muted-foreground">{requests.rows.length}{requests.more?'+':''}</span>}</div>
     <p className="text-sm text-muted-foreground">Access your previous requests from any signed-in device.</p>
     {requests.rows.map(row=><button key={row.id} onClick={()=>openRequest(row)} disabled={busy||importing} className="w-full min-h-11 disabled:opacity-50 flex items-center gap-3 text-left rounded-2xl bg-foreground/[.035] hover:bg-foreground/[.07] transition p-4"><span className="min-w-0 flex-1"><strong className="block text-sm break-words">{row.subject}</strong><span className="text-xs text-muted-foreground">{statusLabel[row.status]||row.status}</span></span><ChevronRight size={16} className="shrink-0 text-muted-foreground"/></button>)}
     {listing&&<p role="status" className="text-sm text-muted-foreground">Loading requests…</p>}
     {listError&&<p role="alert" className="text-sm text-muted-foreground">{listError} <AutoRecover scope="support-member-history" run={()=>loadRequests()}/></p>}
     {requests.ready&&!requests.rows.length&&!listing&&!listError&&<div className="rounded-2xl bg-foreground/[.035] p-5 text-sm text-muted-foreground"><CheckCircle2 size={20} className="mb-2"/><p>No requests yet.</p></div>}
     {requests.more&&<Button variant="outline" className="rounded-full min-h-11" disabled={listing} onClick={()=>loadRequests(true)}>Older requests</Button>}
    </section>}
    <section className="rounded-3xl border border-border bg-card p-5 sm:p-6 space-y-3">
     <h2 className="text-base font-semibold">Private receipt</h2><p className="text-sm text-muted-foreground">If you saved a receipt from an earlier request, open the file here to check its status.</p>
     <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-4 py-3 text-sm font-semibold hover:bg-foreground/5 focus-within:outline focus-within:outline-2"><FileUp size={17}/> Open a saved receipt<input className="sr-only" type="file" accept="application/json" disabled={busy||importing} onChange={importReceipt}/></label>
    </section>
    <div className="flex flex-wrap gap-4 text-sm text-muted-foreground px-1"><Link to="/privacy" className="inline-flex min-h-11 items-center hover:underline">Privacy</Link><Link to="/terms" className="inline-flex min-h-11 items-center hover:underline">Community & terms</Link></div>
   </aside>
  </div>
 </div>;
}
