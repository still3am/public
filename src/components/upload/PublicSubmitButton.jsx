import AutoRecover from "@/components/AutoRecover";
import {useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {Globe} from 'lucide-react';
import {publicSubmitBlockers} from '@/lib/publicSubmit';
import {publicationStatusRow} from '@/lib/publicationStatus';
import {withReadTimeout} from '@/lib/readTimeout';

export default function PublicSubmitButton({track,owner,row,statusReady,statusError,onSubmitted,onReconcile}){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[open,setOpen]=useState(false),[artists,setArtists]=useState([]),[artistId,setArtistId]=useState(''),[rights,setRights]=useState(false);
 const lock=useRef(false),alive=useRef(true);
 const [artistAttempt,setArtistAttempt]=useState(0),[artistError,setArtistError]=useState(false),[looking,setLooking]=useState(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  if(!open)return;let cancelled=false;setLooking(true);setArtists([]);setArtistError(false);setArtistId("");
  const pattern=String(track.artist||'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  void withReadTimeout(base44.entities.Artist.filter({name:{$regex:pattern,$options:'i'}},'-updated_date',30),12000).then(result=>{
   if(cancelled)return;const items=Array.isArray(result)?result:result?.items;
   if(!Array.isArray(items))throw Error('Unavailable artist pages');setArtists(items);
  }).catch(()=>{if(!cancelled)setArtistError(true);}).finally(()=>{if(!cancelled)setLooking(false);});
  return()=>{cancelled=true;};
 },[open,track.artist,artistAttempt]);
 if(track.is_published)return <p className="text-xs text-muted-foreground mt-2">Shared catalog release · removal is managed by Admin.</p>;
 const missing=publicSubmitBlockers(track);
 // The existing server still validates all publication writes, including media and rights.
 async function act(action){
  if(lock.current||!statusReady||!owner||track.uploader_id!==owner||(action==='submit'&&(!rights||missing.length||looking||artistError))||(action==='withdraw'&&row?.status!=='pending'))return;
  lock.current=true;setBusy(true);setError('');
  try{
   const me=await withReadTimeout(base44.auth.me(),12000);
   if(!alive.current||me?.id!==owner||me.disabled||me.is_blocked)throw Error('Your account changed.');
   const {data}=await base44.functions.invoke('mediaLibrary',{action,id:action==='submit'?track.id:row.id,artist_id:artistId,rights_confirmed:rights});
   if(data?.error)throw Error(data.error);
   if(!publicationStatusRow(data?.submission,owner,track.id))throw Error('Publication change could not be confirmed.');
   if(!alive.current)return;
   if(!onSubmitted?.(data.submission,track.id))throw Error('Publication status could not be confirmed.');
   setOpen(false);setRights(false);
  }catch(e){
   if(alive.current){
    setError(e.response?.data?.error||e.message||'Could not confirm the change. Your private file is unchanged.');
    // Reconcile uncertain writes by reading status only. Never automatically replay them.
    void onReconcile?.();
   }
  }finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 const approvalLabel=row?.status==='pending'?'In review':row?.status==='approved'?'Approved':row?.status==='rejected'?'Not approved':row?.status==='withdrawn'?'Withdrawn':'Not submitted';
 return <section className="mt-2 text-xs space-y-2 break-words [&_button]:min-h-11 [&_button]:max-w-full [&_button]:whitespace-normal">
  <p className="text-muted-foreground">Private listening · {statusReady?approvalLabel:statusError?'Review status unavailable':'Checking review status…'}</p>
  {row?.review_note&&<p>{row.review_note}</p>}
  {row?.status==='approved'&&<p>Approved version is live. Private edits stay here until reviewed again.</p>}
  {error&&<p role="alert">{error}</p>}
  {row?.status==='pending'?<><p>Admin is reviewing a snapshot. You can keep listening and editing privately.</p><button type="button" className="playlist-action text-xs" disabled={busy||!statusReady} onClick={()=>act('withdraw')}>{busy?'Withdrawing…':'Withdraw request'}</button></>:<button type="button" className="playlist-action text-xs" disabled={busy||!statusReady} aria-expanded={open} onClick={()=>{setError("");setRights(false);setLooking(!open);setOpen(!open);}}><Globe size={14}/>{open?'Cancel':row?'Submit revised version':'Request publication'}</button>}
  {open&&<div className="rounded-2xl border border-border p-3 space-y-3">
   <p>Admin approval is required before anyone else can discover or play this file. Uploading does not grant artist-page access.</p>
   {missing.length>0&&<p>Add {missing.join(', ')} using Edit details first.</p>}
   {artistError&&<div role="alert">Couldn’t check artist pages.<AutoRecover scope={'publication-artist-'+track.id} run={()=>setArtistAttempt(n=>n+1)}/></div>}
   <label className="block">Intended artist page<select disabled={busy||looking||artistError} className="block w-full min-h-11 bg-background border border-border rounded-xl p-2 mt-1" value={artistId} onChange={e=>setArtistId(e.target.value)}><option value="">No existing page · review artist name</option>{artists.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
   {looking&&<p role="status">Checking artist pages…</p>}
   <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={rights} disabled={busy} onChange={e=>setRights(e.target.checked)}/>I have the rights to publish this media and artwork to Public.</label>
   <button type="button" className="playlist-action text-xs" disabled={busy||!statusReady||looking||artistError||!rights||missing.length>0} onClick={()=>act('submit')}>{busy?'Sending for review…':'Send for review'}</button>
  </div>}
 </section>;
}
