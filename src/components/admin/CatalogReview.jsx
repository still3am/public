import {useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {ContentRows} from '@/components/ContentSkeleton';
import {FileAudio, RefreshCw} from 'lucide-react';
function Review({row,onDone}){
 const [track,setTrack]=useState(null),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[artistId,setArtistId]=useState(row.snapshot?.artist_id||''),[artists,setArtists]=useState([]),[previewing,setPreviewing]=useState(false);const lock=useRef(false),previewLock=useRef(false);
 async function preview(){if(previewLock.current||lock.current)return;previewLock.current=true;setPreviewing(true);setError('');try{const {data}=await base44.functions.invoke('mediaLibrary',{action:'preview',id:row.id});if(data.error)throw Error(data.error);setTrack(data.track);const result=await base44.entities.Artist.filter({name:row.snapshot.artist},'-created_date',30);setArtists(Array.isArray(result)?result:result?.items||[]);}catch(e){setError(e.message);}finally{previewLock.current=false;setPreviewing(false);}}
 async function decide(action){if(lock.current||previewLock.current||!track)return;lock.current=true;setBusy(true);setError('');try{const {data}=await base44.functions.invoke('mediaLibrary',{action,id:row.id,note,artist_id:artistId});if(data.error)throw Error(data.error);onDone();}catch(e){setError(e.response?.data?.error||e.message);}finally{setBusy(false);lock.current=false;}}
 return <article className="border border-border rounded-2xl p-4 space-y-3"><h3 className="font-bold">{row.snapshot.title} · {row.snapshot.artist}</h3><p className="text-sm text-muted-foreground">{row.snapshot.genre} · {row.snapshot.media_type||'audio'} · Submitted {new Date(row.created_date).toLocaleString()}</p><p className="text-sm">{row.snapshot.description}</p><p className="text-xs text-muted-foreground">{[row.snapshot.album_name,row.snapshot.album_artist,row.snapshot.release_year,row.snapshot.explicit?'Explicit':'',row.snapshot.artist_id?'Requested page '+row.snapshot.artist_id:'No page selected'].filter(Boolean).join(' · ')}</p>{!track?<button type="button" className="playlist-action min-h-11" aria-busy={previewing} disabled={previewing} onClick={preview}>{previewing?"Opening media…":"Inspect media & artwork"}</button>:<><img className="w-32 h-32 object-cover rounded-xl" alt="Submitted artwork" src={track.cover_art_url}/>{track.media_type==='video'?<video controls preload="metadata" className="w-full max-w-lg" src={track.music_video_url||track.audio_url}/>:<audio controls preload="metadata" className="max-w-full" src={track.audio_url}/>}{track.media_type!=='video'&&track.music_video_url&&<video className="w-full max-w-lg" controls preload="metadata" src={track.music_video_url}/>}<label className="block text-sm">Artist association<select className="bg-background border border-border p-2 rounded-xl ml-2" value={artistId} onChange={e=>setArtistId(e.target.value)}><option value="">Use submitted name (no matching page)</option>{artists.map(a=><option value={a.id} key={a.id}>{a.name} · {a.id}</option>)}</select></label><p className="text-xs text-muted-foreground">Approval creates a platform-retained catalog version. It grants no artist-profile permissions.</p><textarea className="bg-background border border-border rounded-xl p-3 w-full" aria-label="Review note or rejection reason" placeholder="Reason required when rejecting" value={note} onChange={e=>setNote(e.target.value)}/><div className="flex flex-wrap gap-3"><button className="playlist-action min-h-11" disabled={busy} onClick={()=>decide('approve')}>{busy?'Saving reviewed version…':'Approve publication'}</button><button className="playlist-action min-h-11" disabled={busy||!note.trim()} onClick={()=>decide('reject')}>Reject with reason</button></div></>}{error&&<p role="alert">{error}</p>}</article>;
}
export default function CatalogReview(){
 const [items,setItems]=useState([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const version=useRef(0),busy=useRef(false);
 async function load(){
  if(busy.current)return;
  busy.current=true;const v=++version.current;setLoading(true);setError('');
  try{
   const {data}=await base44.functions.invoke('mediaLibrary',{action:'submissions'});
   if(data?.error)throw Error(data.error);
   if(!Array.isArray(data?.items))throw Error('The review service could not confirm the request list.');
   if(v===version.current)setItems(data.items);
  }catch(e){if(v===version.current)setError(e.message||'The review service is unavailable.');}
  finally{if(v===version.current){busy.current=false;setLoading(false);}}
 }
 useEffect(()=>{load();return()=>{version.current++;busy.current=false;};},[]);
 return <section className="space-y-4 mb-8" aria-labelledby="publication-requests">
  <header className="flex flex-wrap items-center justify-between gap-3">
   <div><h2 id="publication-requests" className="text-xl font-bold">Publication requests</h2><p className="text-sm mt-1 text-muted-foreground">Inspect submitted files before approving them for the shared catalog.</p></div>
   <button type="button" className="playlist-action min-h-11" onClick={load} disabled={loading} aria-label="Refresh publication requests"><RefreshCw size={16} aria-hidden="true"/>Refresh requests</button>
  </header>
  {loading&&<ContentRows count={3} label="Loading publication requests"/>}
  {error&&<div role="alert" className="rounded-2xl border border-border bg-card p-5 space-y-2">
   <h3 className="font-semibold">Publication review is temporarily unavailable</h3>
   <p className="text-sm text-muted-foreground">{error}</p>
   <p className="text-sm text-muted-foreground">The current request list could not be verified. Review actions are paused until it is available.</p>
  </div>}
  {!loading&&!error&&!items.length&&<div className="rounded-2xl border border-border bg-card p-6 space-y-2"><FileAudio size={24} aria-hidden="true" className="text-muted-foreground"/><h3 className="font-semibold">You’re caught up</h3><p className="text-sm text-muted-foreground">No pending publication requests.</p></div>}
  {!loading&&!error&&items.map(row=><Review key={row.id} row={row} onDone={load}/>)}
 </section>;
}
