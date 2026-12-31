import {useEffect,useRef,useState} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {MessageCircle,SmilePlus,X,Trash2,Flag,ArrowUpRight,RefreshCw} from 'lucide-react';
import EmojiGlobe from '@/components/profile/EmojiGlobe';
import {rememberEmoji} from '@/components/profile/noteEmojiCatalog';
import {formatTime} from '@/lib/audio-utils';
import './song-moments.css';

const quick=['❤️','🔥','🥹','😍','🙌','😭'];
const quickComments=Object.freeze(["Love this transition.","On repeat.","This part hits.","The vocals!","That beat!","My favorite part."]);
const durationMs=duration=>Number.isFinite(duration)&&duration>0?Math.floor(duration*1000):0;
const capture=(position,duration)=>{
 const limit=durationMs(duration);
 if(!limit||!Number.isFinite(position)||position<0)return null;
 return Math.min(limit-1,Math.floor(position*1000));
};
const stamp=ms=>formatTime(ms/1000);
const validRow=(row,duration)=>row?.id&&Number.isInteger(row.timestamp_ms)&&row.timestamp_ms>=0&&row.timestamp_ms<durationMs(duration)&&['reaction','comment'].includes(row.kind);
const errorText=error=>{
 const status=Number(error?.response?.status??error?.status);
 if(status===402)return 'This action is temporarily unavailable. Your draft is still here. Try a quick comment instead.';
 if(status===401||status===403)return 'This account cannot use Song Moments.';
 if(status===404)return 'Song Moments are unavailable on this track.';
 if(status===429)return 'Give it a moment, then try again.';
 return 'Could not confirm this action. Your draft is still here.';
};

// The service is provided by the authenticated, server-authorized Song Moments
// adapter. A reaction is never displayed as published until the service confirms
// it. This component is not mounted on the player until the service is available.
export default function SongMomentsPanel({track,userId,position,duration,getPlaybackPosition,onSeek,service}){
 const key=JSON.stringify([userId,track?.id]);
 const [scope,setScope]=useState(key),[open,setOpen]=useState(false),[target,setTarget]=useState(null),[items,setItems]=useState([]),[buckets,setBuckets]=useState([]),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[kind,setKind]=useState('reaction'),[emoji,setEmoji]=useState(''),[body,setBody]=useState(''),[picker,setPicker]=useState(false),[loaded,setLoaded]=useState(false),[reportTarget,setReportTarget]=useState(null),[reason,setReason]=useState('Harassment'),[notice,setNotice]=useState('');
 const version=useRef(0),identity=useRef(key),operation=useRef(null),request=useRef(null);
 identity.current=key;
 const available=!!(track?.id&&track.is_published&&track.approval_status==='approved'&&track.rights_confirmed!==false&&userId&&service&&durationMs(duration));
 const current=(v,k)=>identity.current===k&&version.current===v;
 function resetDraft(){setEmoji('');setBody('');setPicker(false);setKind('reaction');request.current=null;}
 useEffect(()=>{version.current++;operation.current=null;setScope(key);setOpen(false);setTarget(null);setItems([]);setBuckets([]);setLoaded(false);setLoading(false);setBusy(false);setError('');setReportTarget(null);setNotice('');resetDraft();return()=>{version.current++;};},[key]);
 useEffect(()=>{if(!available&&open){version.current++;operation.current=null;setOpen(false);setLoading(false);setBusy(false);}},[available,open]);
 async function load(){
  if(!available||operation.current)return;
  const v=++version.current,k=key;setLoading(true);setError('');setItems([]);setBuckets([]);setLoaded(false);
  try{
   const response=await service.list({track_id:track.id});
   if(!current(v,k))return;
   if(!Array.isArray(response?.items)||!Array.isArray(response?.buckets))throw Error('Song Moments not confirmed');
   setItems(response.items.filter(r=>validRow(r,duration)));
   setBuckets(response.buckets.filter(b=>Number.isInteger(b.bucket_ms)&&b.bucket_ms>=0&&b.bucket_ms<durationMs(duration)&&Number.isInteger(b.listeners)&&b.listeners>=3));setLoaded(true);
  }catch(e){if(current(v,k))setError(errorText(e));}
  finally{if(current(v,k))setLoading(false);}
 }
 function changeOpen(next){
  if(!next){version.current++;operation.current=null;setOpen(false);setLoading(false);setBusy(false);setItems([]);setBuckets([]);setLoaded(false);setError('');setReportTarget(null);setNotice('');return;}
  if(!available)return;
  const exact=typeof getPlaybackPosition==='function'?getPlaybackPosition():position;
  const ms=capture(Number.isFinite(exact)?exact:position,duration);if(ms===null)return;
  // Reopening preserves any unsent draft and its exact original timestamp.
  if(target===null||(!emoji&&!body.trim())){resetDraft();setTarget(ms);}
  setOpen(true);void load();
 }
 function reanchor(){const pos=typeof getPlaybackPosition==='function'?getPlaybackPosition():position;const ms=capture(Number.isFinite(pos)?pos:position,duration);if(ms!==null){setTarget(ms);request.current=null;}}
 function choose(value){setEmoji(value);setPicker(false);request.current=null;}
 async function post(){
  if(!available||!open||target===null||operation.current||!(kind==='reaction'?emoji:body.trim()))return;
  const k=key,v=++version.current,op={};operation.current=op;setBusy(true);setLoading(false);setError('');
  const payload={track_id:track.id,kind,timestamp_ms:target,...(kind==='reaction'?{emoji}:{body:body.trim()})};
  const fingerprint=JSON.stringify(payload);
  if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
  try{
   const result=await service.create({...payload,request_id:request.current.id});
   if(!current(v,k)||operation.current!==op)return;
   if(result?.success!==true)throw Error('Song Moment not confirmed');
   if(kind==='reaction')rememberEmoji(emoji);resetDraft();operation.current=null;setBusy(false);await load();
  }catch(e){if(current(v,k)&&operation.current===op)setError(errorText(e));}
  finally{if(operation.current===op){operation.current=null;if(current(v,k))setBusy(false);}}
 }
 async function remove(row){
  if(!available||operation.current||!row.mine||!validRow(row,duration))return;
  const k=key,v=++version.current,op={};operation.current=op;setBusy(true);setError('');
  try{const result=await service.remove({track_id:track.id,moment_id:row.id});if(!current(v,k)||operation.current!==op)return;if(result?.success!==true)throw Error('Removal not confirmed');operation.current=null;setBusy(false);await load();}
  catch(e){if(current(v,k)&&operation.current===op)setError(errorText(e));}
  finally{if(operation.current===op){operation.current=null;if(current(v,k))setBusy(false);}}
 }
 async function report(){
  const row=reportTarget;
  if(!available||operation.current||!row||row.mine||!validRow(row,duration)||!service.report)return;
  const k=key,v=++version.current,op={};operation.current=op;setBusy(true);setError('');setNotice('');
  try{const result=await service.report({track_id:track.id,moment_id:row.id,reason});if(!current(v,k)||operation.current!==op)return;if(result?.success!==true)throw Error('Report was not confirmed');setReportTarget(null);setNotice('Report sent to PUBLIC.');}
  catch(e){if(current(v,k)&&operation.current===op)setError(errorText(e));}
  finally{if(operation.current===op){operation.current=null;if(current(v,k))setBusy(false);}}
 }
 useEffect(()=>{
  if(!open||!available)return;
  const invalidate=()=>{if(!operation.current){setReportTarget(null);void load();}else{setItems([]);setBuckets([]);setReportTarget(null);}};
  for(const event of ['follows:changed','blocks:changed','account:cleared'])window.addEventListener(event,invalidate);
  const focus=()=>{if(document.visibilityState==='visible'&&!operation.current)void load();};
  window.addEventListener('focus',focus);
  return()=>{for(const event of ['follows:changed','blocks:changed','account:cleared'])window.removeEventListener(event,invalidate);window.removeEventListener('focus',focus);};
 },[open,available,key]);
 if(!available||scope!==key)return null;
 const markers=new Map();
 for(const row of items)if(!markers.has(row.bucket_ms))markers.set(row.bucket_ms,{bucket_ms:row.bucket_ms,timestamp_ms:row.timestamp_ms});
 for(const bucket of buckets)if(markers.has(bucket.bucket_ms))markers.get(bucket.bucket_ms).listeners=bucket.listeners;
 const visibleMarkers=[...markers.values()].filter(m=>Number.isInteger(m.timestamp_ms)&&m.timestamp_ms>=0&&m.timestamp_ms<durationMs(duration)).sort((a,b)=>a.timestamp_ms-b.timestamp_ms).slice(0,18);
 return <Dialog.Root open={open} onOpenChange={changeOpen}>
  <Dialog.Trigger asChild><button type="button" className="song-moments-trigger" aria-label="Song moments" title="Song moments" onPointerDown={e=>e.stopPropagation()}><MessageCircle size={17}/><span>Moments</span></button></Dialog.Trigger>
  <Dialog.Portal>
   <Dialog.Overlay className="song-moments-overlay"/>
   <Dialog.Content className="song-moments-sheet" onInteractOutside={e=>{if(busy)e.preventDefault();}} onEscapeKeyDown={e=>{if(busy)e.preventDefault();}} onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()}>
    <header><div><Dialog.Title>Song Moments</Dialog.Title><Dialog.Description>{track.title} · {track.artist}</Dialog.Description></div><Dialog.Close asChild><button type="button" aria-label="Close song moments" disabled={busy}><X size={22}/></button></Dialog.Close></header>
    <div className="song-moments-timeline" role="group" aria-label="Reaction highlights">
     <div className="song-moments-rail" aria-hidden="true"/>
     {visibleMarkers.map(m=><button key={m.bucket_ms} className="song-moments-marker" style={{left:100*m.timestamp_ms/durationMs(duration)+'%'}} aria-label={m.listeners?`${m.listeners} reactions near ${stamp(m.timestamp_ms)}. Jump to this time`:`Song Moment at ${stamp(m.timestamp_ms)}. Jump to this time`} title={stamp(m.timestamp_ms)} onClick={()=>onSeek(m.timestamp_ms/1000)}><span/></button>)}
    </div>
    <div className="song-moments-composer">
     <div className="song-moments-anchor"><span>At <strong>{target===null?'—':stamp(target)}</strong></span><button type="button" disabled={busy} onClick={reanchor}>Use current time</button></div>
     <div className="song-moments-tabs" role="group" aria-label="Post type"><button type="button" aria-pressed={kind==='reaction'} disabled={busy} onClick={()=>{setKind('reaction');setPicker(false);}}>Reaction</button><button type="button" aria-pressed={kind==='comment'} disabled={busy} onClick={()=>{setKind('comment');setPicker(false);}}>Comment</button></div>
     {kind==='reaction'?<><div className="song-moments-quick" role="group" aria-label="Quick reactions">{quick.map(x=><button key={x} type="button" aria-pressed={emoji===x} aria-label={`React ${x}`} disabled={busy} onClick={()=>choose(x)}>{x}</button>)}<button type="button" aria-label="Open emoji picker" aria-expanded={picker} disabled={busy} onClick={()=>setPicker(v=>!v)}><SmilePlus size={23}/></button></div>{picker&&<EmojiGlobe label="Choose a reaction" selected={emoji} disabled={busy} allowSkinTone onSelect={choose}/>}</>:<><div className="song-moments-comment-chips" role="group" aria-label="Quick comments">{quickComments.map(text=><button key={text} type="button" disabled={busy} aria-pressed={body===text} onClick={()=>{setBody(text);request.current=null;}}>{text}</button>)}</div><textarea rows={3} maxLength={500} aria-label="Comment at this time" placeholder="What does this part make you feel?" value={body} disabled={busy} onChange={e=>{setBody(e.target.value);request.current=null;}}/></>}
     <p className="song-moments-audience">Visible to people you follow. You can remove it anytime.</p>
     <button className="song-moments-submit" type="button" disabled={busy||target===null||!(kind==='reaction'?emoji:body.trim())} onClick={post}>{busy?'Saving…':kind==='reaction'?'Send reaction':'Post comment'}</button>
    </div>
    {notice&&<p role="status" className="song-moments-audience">{notice}</p>}
    {reportTarget&&<div className="song-moments-composer"><strong>Report this {reportTarget.kind}</strong><label className="song-moments-audience" htmlFor="song-moment-reason">Reason</label><select id="song-moment-reason" value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}>{['Harassment','Spam','Privacy concern','Other inappropriate content'].map(value=><option key={value}>{value}</option>)}</select><div className="song-moments-tabs"><button type="button" disabled={busy} onClick={()=>setReportTarget(null)}>Cancel</button><button type="button" disabled={busy} onClick={report}>Send report</button></div></div>}
    {error&&<p role="alert" className="song-moments-error">{error}</p>}
    <div className="song-moments-feed"><div className="song-moments-feed-heading"><h3>Moments on this song</h3><button type="button" aria-label="Refresh moments" disabled={busy||loading} onClick={load}><RefreshCw size={17}/></button></div>
      {loading?<p role="status">Loading moments…</p>:loaded&&items.length===0?<p>Nothing from your circle yet. Leave the first reaction.</p>:items.map(row=><article key={row.id}><button type="button" className="song-moments-time" aria-label={`Jump to ${stamp(row.timestamp_ms)}`} onClick={()=>onSeek(row.timestamp_ms/1000)}>{stamp(row.timestamp_ms)} <ArrowUpRight size={12}/></button><div><strong>{row.mine?'You':row.author?.display_name||'PUBLIC listener'}</strong><div>{row.kind==='reaction'?<span className="song-moments-emoji">{row.emoji}</span>:row.body}</div></div>{row.mine?<button type="button" aria-label={`Remove your ${row.kind} at ${stamp(row.timestamp_ms)}`} disabled={busy} onClick={()=>remove(row)}><Trash2 size={16}/></button>:<button type="button" aria-label={`Report ${row.kind} at ${stamp(row.timestamp_ms)}`} disabled={busy} onClick={()=>{setReportTarget(row);setReason('Harassment');setNotice('');}}><Flag size={15}/></button>}</article>)}
    </div>
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>;
}
