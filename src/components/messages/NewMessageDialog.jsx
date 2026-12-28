import {useEffect,useRef,useState} from 'react';
import {Search,UserRound,Users,Check,X,ChevronRight,Bookmark} from 'lucide-react';
import Avatar from '@/components/Avatar';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {messagesApi,messageError} from '@/lib/messagesApi';

export default function NewMessageDialog({uid,open,onClose,onChoose,onGroup,groupInvite=false}){
 const [query,setQuery]=useState(''),[people,setPeople]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loading,setLoading]=useState(true),[mode,setMode]=useState('direct'),[chosen,setChosen]=useState([]),[name,setName]=useState(''),[offset,setOffset]=useState(null);
 const request=useRef(0),groupRequest=useRef(null);
 useEffect(()=>{
  if(!open)return;
  setQuery('');setPeople([]);setMode(groupInvite?'invite':'direct');setChosen([]);setName('');setError('');setOffset(null);groupRequest.current=null;
 },[open,groupInvite]);
 useEffect(()=>{
  if(!open)return;
  const version=++request.current;let alive=true;
  setLoading(true);setError('');
  const timer=setTimeout(async()=>{
   try{const term=query.trim();const result=await messagesApi(term.length>=2?'search_people':'contacts',term.length>=2?{query:term}:{offset:0},uid);
    if(alive&&version===request.current){setPeople(result.people||[]);setOffset(term.length<2?result.nextOffset??null:null);}}
   catch(e){if(alive&&version===request.current){setPeople([]);setError(messageError(e));}}
   finally{if(alive&&version===request.current)setLoading(false);}
  },query.trim().length>=2?300:0);
  return()=>{alive=false;clearTimeout(timer);};
 },[open,query,uid]);
 const pick=async(p)=>{
  if(busy)return;
  if(mode==='group'){setChosen(old=>old.some(x=>x.id===p.id)?old.filter(x=>x.id!==p.id):old.length<19?[...old,p]:old);return;}
  setBusy(true);setError('');
  try{
   if(mode==='invite'){await onChoose(p.id);onClose();return;}
   const c=await messagesApi('start',{recipientId:p.id},uid);if(!c.id)throw Error('Conversation was not confirmed.');
   onChoose(c.id);onClose();
  }catch(e){setError(messageError(e));}finally{setBusy(false);}
 };
 const saved=async()=>{if(busy)return;setBusy(true);setError('');try{const r=await messagesApi('start_self',{},uid);if(!r.id)throw Error('Saved chat could not open.');onChoose(r.id);onClose();}catch(e){setError(messageError(e));}finally{setBusy(false);}};
 const create=async()=>{
  if(busy||chosen.length<2||!name.trim())return;
  setBusy(true);setError('');
  const signature=JSON.stringify([name.trim(),chosen.map(p=>p.id).sort()]);
  if(groupRequest.current?.signature!==signature)groupRequest.current={signature,id:crypto.randomUUID()};
  try{const r=await messagesApi('create_group',{name:name.trim(),memberIds:chosen.map(p=>p.id),requestId:groupRequest.current.id},uid);if(!r.id)throw Error('Group creation was not confirmed.');onGroup(r.id);onClose();}
  catch(e){setError(messageError(e));}finally{setBusy(false);}
 };
 const more=async()=>{
  if(busy||offset==null)return;setBusy(true);try{const r=await messagesApi('contacts',{offset},uid);setPeople(old=>[...new Map([...old,...r.people].map(p=>[p.id,p])).values()]);setOffset(r.nextOffset??null);}catch(e){setError(messageError(e));}finally{setBusy(false);}
 };
 return <Dialog open={open} onOpenChange={v=>{if(!v&&!busy)onClose();}}><DialogContent className="public-message-dialog public-message-new-dialog">
  <DialogHeader><DialogTitle>{groupInvite?'Invite to group':'New message'}</DialogTitle><DialogDescription>{groupInvite?'Find a listener to invite.':'Start with someone you know, or discover a new listener.'}</DialogDescription></DialogHeader>
  {!groupInvite&&<div className="pm-message-segment" role="group" aria-label="Conversation type"><button type="button" data-active={mode==='direct'} onClick={()=>setMode('direct')}><UserRound size={17}/>Direct</button><button type="button" data-active={mode==='group'} onClick={()=>setMode('group')}><Users size={17}/>Group</button></div>}
  {mode==='direct'&&!groupInvite&&!query&&<button type="button" className="pm-person-row pm-saved-message-row" onClick={saved} disabled={busy}><span className="pm-saved-message-icon"><Bookmark size={22}/></span><span><strong>Saved for later</strong><small>Send songs and notes to yourself</small></span><ChevronRight size={19}/></button>}
  {mode==='group'&&<div className="pm-group-create"><label>Group name<input maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="After hours, listening club…" /></label>
   {chosen.length>0&&<div className="pm-person-chips">{chosen.map(p=><button key={p.id} onClick={()=>setChosen(x=>x.filter(item=>item.id!==p.id))}><Avatar user={p} size={22}/>{p.display_name}<X size={13}/></button>)}</div>}
  </div>}
  <label className="pm-message-search"><Search size={18}/><input aria-label="Search people" placeholder="Name or @username" value={query} onChange={e=>setQuery(e.target.value)} autoComplete="off" autoCapitalize="none"/>{query&&<button className="pm-message-icon small" onClick={()=>setQuery('')} aria-label="Clear search"><X size={16}/></button>}</label>
  <div className="pm-dialog-list" aria-busy={loading}>
   {loading?<p className="pm-message-empty-inline">Finding listeners…</p>:!people.length?<p className="pm-message-empty-inline">{query.trim()?'No matching listeners.':'Find someone by name or username.'}</p>:people.map(p=><button key={p.id} type="button" className="pm-person-row" onClick={()=>pick(p)} disabled={busy} aria-pressed={mode==='group'?chosen.some(x=>x.id===p.id):undefined}><Avatar user={p} size={44}/><span><strong>{p.display_name}</strong><small>{p.username?'@'+p.username:'PUBLIC listener'}</small></span>{mode==='group'?<span className="pm-select-dot" data-selected={chosen.some(x=>x.id===p.id)}>{chosen.some(x=>x.id===p.id)&&<Check size={16}/>}</span>:<ChevronRight size={19}/>}</button>)}
   {offset!=null&&!query&&<button onClick={more} disabled={busy} className="pm-message-text-button">More listeners</button>}
  </div>{error&&<p role="alert" className="pm-message-error">{error}</p>}
  {mode==='group'&&<button className="pm-message-primary" disabled={busy||chosen.length<2||!name.trim()} onClick={create}>{busy?'Creating…':'Create group · '+chosen.length+' selected'}</button>}
 </DialogContent></Dialog>;
}
