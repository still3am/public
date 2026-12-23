import {useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {Globe,Loader2} from 'lucide-react';
import {publicSubmitBlockers} from '@/lib/publicSubmit';
export default function PublicSubmitButton({track,onSubmitted}){
 const [row,setRow]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState(false),[artists,setArtists]=useState([]),[artistId,setArtistId]=useState(''),[rights,setRights]=useState(false);const lock=useRef(false),version=useRef(0);
 const root=useRef(null);
 const [near,setNear]=useState(false),[retry,setRetry]=useState(0),[checking,setChecking]=useState(true);
 const [artistAttempt,setArtistAttempt]=useState(0),[artistError,setArtistError]=useState(false),[looking,setLooking]=useState(false);
 useEffect(()=>{
   if(track.is_published||near)return;
   if(typeof IntersectionObserver==="undefined"){setNear(true);return;}
   const observer=new IntersectionObserver(entries=>{
     if(entries.some(entry=>entry.isIntersecting)){setNear(true);observer.disconnect();}
   },{rootMargin:"240px 0px"});
   if(root.current)observer.observe(root.current);
   return()=>observer.disconnect();
 },[near,track.is_published]);
 useEffect(()=>{
   if(track.is_published||!near)return;
   const v=++version.current;
   setChecking(true);setRow(null);setError('');setOpen(false);setRights(false);setArtistId('');
   void base44.functions.invoke('mediaLibrary',{action:'submissions',id:track.id}).then(({data})=>{
     if(v!==version.current)return;
     if(data.error||!Array.isArray(data.items))throw Error();
     setRow(data.items[0]||null);
     setChecking(false);
   }).catch(()=>{if(v===version.current)setError('Publication status unavailable.');});
   return()=>{version.current++;};
 },[near,track.id,track.is_published,retry]);
 useEffect(()=>{if(!open)return;let cancelled=false;setLooking(true);setArtists([]);setArtistError(false);setArtistId("");const pattern=String(track.artist||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');void base44.entities.Artist.filter({name:{$regex:pattern,$options:'i'}},'-updated_date',30).then(result=>{if(!cancelled)setArtists(Array.isArray(result)?result:result?.items||[]);}).catch(()=>{if(!cancelled)setArtistError(true);}).finally(()=>{if(!cancelled)setLooking(false);});return()=>{cancelled=true;};},[open,track.artist,artistAttempt]);
 if(track.is_published)return <p className="text-xs text-muted-foreground mt-2">Shared catalog release · removal is managed by Admin.</p>;
 if(checking)return <section ref={root} className="mt-2 text-xs text-muted-foreground">
   {error?<><p>{error}</p><button type="button" className="playlist-action min-h-11" onClick={()=>setRetry(n=>n+1)}>Retry status</button></>:<p>Private listening{near?" · Checking status…":""}</p>}
 </section>;
 const missing=publicSubmitBlockers(track);
 async function act(action){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{const {data}=await base44.functions.invoke('mediaLibrary',{action,id:action==='submit'?track.id:row.id,artist_id:artistId,rights_confirmed:rights});if(data.error)throw Error(data.error);setRow(data.submission);setOpen(false);setRights(false);onSubmitted?.([track.id]);}catch(e){setError(e.response?.data?.error||e.message||'Request failed. Your private file is unchanged.');}finally{lock.current=false;setBusy(false);}}
 return <section className="mt-2 text-xs space-y-2 break-words [&_button]:min-h-11 [&_button]:max-w-full [&_button]:whitespace-normal"><p className="text-muted-foreground">Private listening{row?` · Publication ${row.status}`:''}</p>{row?.review_note&&<p>{row.review_note}</p>}{row?.status==='approved'&&<p>Approved version is live. Private edits stay here until reviewed again.</p>}{error&&<p role="alert">{error}</p>}{row?.status==='pending'?<><p>Admin is reviewing a snapshot. You can keep listening and editing privately.</p><button className="playlist-action text-xs" disabled={busy} onClick={()=>act('withdraw')}>Withdraw request</button></>:<button className="playlist-action text-xs" disabled={busy} aria-expanded={open} onClick={()=>{setError("");setRights(false);setLooking(!open);setOpen(!open);}}><Globe size={14}/>{open?'Cancel':row?'Submit revised version':'Request publication'}</button>}{open&&<div className="rounded-2xl border border-border p-3 space-y-3"><p>Admin approval is required before anyone else can discover or play this file. Uploading does not grant artist-page access.</p>{missing.length>0&&<p>Add {missing.join(', ')} using Edit details first.</p>}{artistError&&<div role="alert">Couldn’t check artist pages. <button type="button" className="playlist-action min-h-11" onClick={()=>setArtistAttempt(n=>n+1)}>Retry artist search</button></div>}<label className="block">Intended artist page<select disabled={busy||looking||artistError} className="block w-full bg-background border border-border rounded-xl p-2 mt-1" value={artistId} onChange={e=>setArtistId(e.target.value)}><option value="">No existing page · review artist name</option>{artists.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label className="flex gap-2"><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/>I have the rights to publish this media and artwork to Public.</label><button className="playlist-action text-xs" disabled={busy||looking||artistError||!rights||missing.length>0} onClick={()=>act('submit')}>{busy?<Loader2 size={14} className="animate-spin"/>:null}Send for review</button></div>}</section>;
}
