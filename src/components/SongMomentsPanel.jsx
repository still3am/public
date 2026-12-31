import {useEffect,useRef,useState} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {SmilePlus,X,Trash2,Flag,ArrowUpRight,RefreshCw} from 'lucide-react';
import {crossedSongMomentReactions,SONG_MOMENT_FLOAT_MS} from '@/lib/songMomentMotion';
import PlaybackSeekSlider from '@/components/PlaybackSeekSlider';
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
export default function SongMomentsPanel({track,userId,position,duration,playing=false,onSeek,service,overlay=true}){
 const key=JSON.stringify([userId,track?.id]);
 const [scope,setScope]=useState(key),[open,setOpen]=useState(false),[anchor,setAnchor]=useState(null),[target,setTarget]=useState(null),[items,setItems]=useState([]),[buckets,setBuckets]=useState([]),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[kind,setKind]=useState('reaction'),[emoji,setEmoji]=useState(''),[body,setBody]=useState(''),[picker,setPicker]=useState(false),[loaded,setLoaded]=useState(false),[reportTarget,setReportTarget]=useState(null),[reason,setReason]=useState('Harassment'),[notice,setNotice]=useState('');
 const [floats,setFloats]=useState([]),floatTimers=useRef(new Map()),floatSerial=useRef(0),lastPlayback=useRef(null),postedReaction=useRef(null);
 const version=useRef(0),identity=useRef(key),operation=useRef(null),request=useRef(null),sliderHost=useRef(null),loadingRef=useRef(null);
 identity.current=key;
 const available=!!(track?.id&&track.is_published&&track.approval_status==='approved'&&track.rights_confirmed!==false&&userId&&service&&durationMs(duration));
 const current=(v,k)=>identity.current===k&&version.current===v;
 function clearFloating(){for(const timer of floatTimers.current.values())clearTimeout(timer);floatTimers.current.clear();}
 function floatEmoji(timestamp,emojiValue){if(!available||!Number.isSafeInteger(timestamp)||timestamp<0||timestamp>=durationMs(duration)||typeof emojiValue!=='string'||!emojiValue||document.visibilityState==='hidden')return;const id=++floatSerial.current,k=key;setFloats(previous=>[...previous,{id,timestamp,emoji:emojiValue,drift:(id%3-1)*11}].slice(-4));const timer=setTimeout(()=>{floatTimers.current.delete(id);if(identity.current===k)setFloats(previous=>previous.filter(item=>item.id!==id));},SONG_MOMENT_FLOAT_MS);floatTimers.current.set(id,timer);}
 function resetDraft(){setEmoji('');setBody('');setPicker(false);setKind('reaction');request.current=null;}
 useEffect(()=>{version.current++;operation.current=null;loadingRef.current=null;clearFloating();postedReaction.current=null;lastPlayback.current=null;setFloats([]);setScope(key);setOpen(false);setAnchor(null);setTarget(null);setItems([]);setBuckets([]);setLoaded(false);setLoading(false);setBusy(false);setError('');setReportTarget(null);setNotice('');resetDraft();return()=>{version.current++;clearFloating();lastPlayback.current=null;};},[key]);
 useEffect(()=>{if(!available&&open){version.current++;operation.current=null;setOpen(false);setLoading(false);setBusy(false);}},[available,open]);
 async function load(clear=false){
  if(!available||operation.current||loadingRef.current)return;
  const readToken={};loadingRef.current=readToken;
  const v=++version.current,k=key;setLoading(true);setError('');
  if(clear){setItems([]);setBuckets([]);setLoaded(false);}
  try{
   const response=await service.list({track_id:track.id});
   if(!current(v,k))return;
   if(!Array.isArray(response?.items)||!Array.isArray(response?.buckets))throw Error('Song Moments not confirmed');
   setItems(response.items.filter(r=>validRow(r,duration)));
   setBuckets(response.buckets.filter(b=>Number.isInteger(b.bucket_ms)&&b.bucket_ms>=0&&b.bucket_ms<durationMs(duration)&&Number.isInteger(b.listeners)&&b.listeners>=3));setLoaded(true);
  }catch(e){if(current(v,k)){setItems([]);setBuckets([]);setLoaded(false);setError(errorText(e));}}
  finally{if(loadingRef.current===readToken){loadingRef.current=null;if(current(v,k))setLoading(false);}}
 }
 function seekAt(seconds){clearFloating();setFloats([]);lastPlayback.current=null;onSeek(seconds);}
 function changeOpen(next){
  if(next)return;
  if(operation.current)return;
  setOpen(false);setReportTarget(null);setNotice('');setError('');
 }
 function openAt(seconds,point){
  if(!available||operation.current)return;
  const ms=capture(seconds,duration);if(ms===null)return;
  if(target!==ms)request.current=null;
  setAnchor(point);setTarget(ms);setOpen(true);setReportTarget(null);setNotice('');setError('');
  if(!emoji&&!body.trim()){setKind('reaction');setPicker(false);}
  if(!loadingRef.current)void load();
 }
 function choose(value){setEmoji(value);setPicker(false);void post(value);}
 async function post(selectedEmoji){
  const reactionEmoji=selectedEmoji??emoji;
  if(!available||!open||target===null||operation.current||!(kind==='reaction'?reactionEmoji:body.trim()))return;
  loadingRef.current=null;const k=key,v=++version.current,op={};operation.current=op;setBusy(true);setLoading(false);setError('');
  const payload={track_id:track.id,kind,timestamp_ms:target,...(kind==='reaction'?{emoji:reactionEmoji}:{body:body.trim()})};
  const fingerprint=JSON.stringify(payload);
  if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
  try{
   const result=await service.create({...payload,request_id:request.current.id});
   if(!current(v,k)||operation.current!==op)return;
   if(result?.success!==true)throw Error('Song Moment not confirmed');
   if(kind==='reaction'){rememberEmoji(reactionEmoji);postedReaction.current={key,timestamp:target,emoji:reactionEmoji};}resetDraft();operation.current=null;setBusy(false);setOpen(false);setReportTarget(null);await load();
  }catch(e){if(current(v,k)&&operation.current===op)setError(errorText(e));}
  finally{if(operation.current===op){operation.current=null;if(current(v,k))setBusy(false);}}
 }
 async function remove(row){
  if(!available||operation.current||!row.mine||!validRow(row,duration))return;
  loadingRef.current=null;const k=key,v=++version.current,op={};operation.current=op;setBusy(true);setLoading(false);setError('');
  try{const result=await service.remove({track_id:track.id,moment_id:row.id});if(!current(v,k)||operation.current!==op)return;if(result?.success!==true)throw Error('Removal not confirmed');operation.current=null;setBusy(false);await load();}
  catch(e){if(current(v,k)&&operation.current===op)setError(errorText(e));}
  finally{if(operation.current===op){operation.current=null;if(current(v,k))setBusy(false);}}
 }
 async function report(){
  const row=reportTarget;
  if(!available||operation.current||!row||row.mine||!validRow(row,duration)||!service.report)return;
  loadingRef.current=null;const k=key,v=++version.current,op={};operation.current=op;setBusy(true);setLoading(false);setError('');setNotice('');
  try{const result=await service.report({track_id:track.id,moment_id:row.id,reason});if(!current(v,k)||operation.current!==op)return;if(result?.success!==true)throw Error('Report was not confirmed');setReportTarget(null);setNotice('Report sent to PUBLIC.');}
  catch(e){if(current(v,k)&&operation.current===op)setError(errorText(e));}
  finally{if(operation.current===op){operation.current=null;if(current(v,k))setBusy(false);}}
 }
 useEffect(()=>{
  if(!available)return;
  const invalidate=()=>{setItems([]);setBuckets([]);setReportTarget(null);if(!operation.current){version.current++;loadingRef.current=null;void load(true);}};
  for(const event of ['follows:changed','blocks:changed','account:cleared'])window.addEventListener(event,invalidate);
  const focus=()=>{if(document.visibilityState==='visible'&&!operation.current)void load();};
  window.addEventListener('focus',focus);const timer=setInterval(()=>{if(document.visibilityState==='visible'&&!operation.current)void load();},45000);
  void load(true);
  return()=>{clearInterval(timer);for(const event of ['follows:changed','blocks:changed','account:cleared'])window.removeEventListener(event,invalidate);window.removeEventListener('focus',focus);};
 },[available,key]);
 // Start the confirmed-post animation after the sheet has closed, not behind it.
 useEffect(()=>{if(open||postedReaction.current?.key!==key)return;const reaction=postedReaction.current;postedReaction.current=null;floatEmoji(reaction.timestamp,reaction.emoji);},[open,key]);
 useEffect(()=>{
  const previous=lastPlayback.current,next={key,position,playing};lastPlayback.current=next;
  if(!available||scope!==key){return;}
  if(previous?.key===key&&Math.abs(position-previous.position)>2.2){clearFloating();setFloats([]);}
  for(const moment of crossedSongMomentReactions(items,previous,next,duration))floatEmoji(moment.timestamp_ms,moment.emoji);
 },[key,position,playing,duration,available,scope,items]);
 const canHold=available&&scope===key;
 const markerMap=new Map();
 // Use real authorized emoji glyphs on the actual player timeline. Group
 // neighboring timestamps for legibility; comments have a speech marker.
 for(const row of items){
  if(!validRow(row,duration))continue;
  const displayBucket=Math.floor(row.timestamp_ms/Math.max(5000,durationMs(duration)/24));
  if(!markerMap.has(displayBucket))markerMap.set(displayBucket,{id:String(displayBucket),seconds:row.timestamp_ms/1000,emoji:row.kind==='reaction'?row.emoji:'💬',label:stamp(row.timestamp_ms)});
  else if(markerMap.get(displayBucket).emoji==='💬'&&row.kind==='reaction')markerMap.set(displayBucket,{id:String(displayBucket),seconds:row.timestamp_ms/1000,emoji:row.emoji,label:stamp(row.timestamp_ms)});
 }
 const markers=canHold?[...markerMap.values()].filter(m=>typeof m.emoji==='string'&&m.emoji).sort((a,b)=>a.seconds-b.seconds):[];
 const nearItems=target===null?[]:items.filter(row=>Math.abs(row.timestamp_ms-target)<=5000).slice(0,12);
 const viewportWidth=typeof window==='undefined'?480:window.innerWidth,viewportHeight=typeof window==='undefined'?800:window.innerHeight;
 const half=Math.min(215,(viewportWidth-24)/2);
 const x=anchor?Math.max(half+12,Math.min(viewportWidth-half-12,anchor.x)):viewportWidth/2;
 const bottom=anchor?Math.min(Math.max(12,viewportHeight-anchor.y+22),Math.max(12,viewportHeight-260)):24;
 return <div ref={sliderHost} className="song-moments-seek-host">
  <PlaybackSeekSlider key={track?.id} position={position} duration={duration} onSeek={seekAt} overlay={overlay} onHold={canHold?openAt:undefined} momentMarkers={markers}/>
  {canHold&&floats.length>0&&<div className="song-moment-floating-layer" aria-hidden="true">{floats.map(item=><span key={item.id} className="song-moment-floating-emoji" style={{left:100*item.timestamp/durationMs(duration)+'%', '--moment-drift':item.drift+'px','--moment-drift-early':item.drift*.15+'px','--moment-drift-mid':item.drift*.35+'px','--moment-drift-late':item.drift*.7+'px','--moment-tilt-start':item.id%2?'-19deg':'19deg','--moment-tilt-mid':item.id%2?'9deg':'-9deg','--moment-tilt-end':item.id%2?'14deg':'-14deg'}}>{item.emoji}</span>)}</div>}
  {canHold&&<Dialog.Root open={open} onOpenChange={changeOpen}>
  <Dialog.Portal>
   <Dialog.Overlay className="song-moments-overlay song-moments-hold-overlay"/>
   <Dialog.Content className="song-moments-sheet song-moments-hold-sheet" style={{left:x,bottom}} onCloseAutoFocus={e=>{e.preventDefault();sliderHost.current?.querySelector('input')?.focus({preventScroll:true});}} onInteractOutside={e=>{if(busy)e.preventDefault();}} onEscapeKeyDown={e=>{if(busy)e.preventDefault();}} onPointerDown={e=>e.stopPropagation()} onTouchStart={e=>e.stopPropagation()}>
    <header><div><Dialog.Title>At {target===null?'—':stamp(target)}</Dialog.Title><Dialog.Description>{track.title} · {track.artist}</Dialog.Description></div><Dialog.Close asChild><button type="button" aria-label="Close song moments" disabled={busy}><X size={20}/></button></Dialog.Close></header>
    <div className="song-moments-composer">
     <div className="song-moments-tabs" role="group" aria-label="Post type"><button type="button" aria-pressed={kind==='reaction'} disabled={busy} onClick={()=>{setKind('reaction');setPicker(false);}}>Reaction</button><button type="button" aria-pressed={kind==='comment'} disabled={busy} onClick={()=>{setKind('comment');setPicker(false);}}>Comment</button></div>
     {kind==='reaction'?<><div className="song-moments-quick" role="group" aria-label="Quick reactions">{quick.map(x=><button key={x} type="button" aria-pressed={emoji===x} aria-label={`React ${x}`} disabled={busy} onClick={()=>choose(x)}>{x}</button>)}<button type="button" aria-label="Open emoji picker" aria-expanded={picker} disabled={busy} onClick={()=>setPicker(v=>!v)}><SmilePlus size={23}/></button></div>{picker&&<EmojiGlobe label="Choose a reaction" selected={emoji} disabled={busy} allowSkinTone onSelect={choose}/>}</>:<><div className="song-moments-comment-chips" role="group" aria-label="Quick comments">{quickComments.map(text=><button key={text} type="button" disabled={busy} aria-pressed={body===text} onClick={()=>{setBody(text);request.current=null;}}>{text}</button>)}</div><textarea rows={3} maxLength={500} aria-label="Comment at this time" placeholder="What does this part make you feel?" value={body} disabled={busy} onChange={e=>{setBody(e.target.value);request.current=null;}}/></>}
     <p className="song-moments-audience">Visible to people you follow. You can remove it anytime.</p>
     {kind==='comment'&&<button className="song-moments-submit" type="button" disabled={busy||target===null||!body.trim()} onClick={()=>post()}>{busy?'Saving…':'Post comment'}</button>}{kind==='reaction'&&busy&&<p role="status" className="song-moments-audience">Saving…</p>}
    </div>
    {notice&&<p role="status" className="song-moments-audience">{notice}</p>}
    {reportTarget&&<div className="song-moments-composer"><strong>Report this {reportTarget.kind}</strong><label className="song-moments-audience" htmlFor="song-moment-reason">Reason</label><select id="song-moment-reason" value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}>{['Harassment','Spam','Privacy concern','Other inappropriate content'].map(value=><option key={value}>{value}</option>)}</select><div className="song-moments-tabs"><button type="button" disabled={busy} onClick={()=>setReportTarget(null)}>Cancel</button><button type="button" disabled={busy} onClick={report}>Send report</button></div></div>}
    {error&&<p role="alert" className="song-moments-error">{error}</p>}
    <div className="song-moments-feed"><div className="song-moments-feed-heading"><h3>Reactions around this time</h3><button type="button" aria-label="Refresh moments" disabled={busy||loading} onClick={()=>load()}><RefreshCw size={17}/></button></div>
      {loading?<p role="status">Loading moments…</p>:loaded&&nearItems.length===0?<p>No reactions here yet.</p>:nearItems.map(row=><article key={row.id}><button type="button" className="song-moments-time" aria-label={`Jump to ${stamp(row.timestamp_ms)}`} onClick={()=>seekAt(row.timestamp_ms/1000)}>{stamp(row.timestamp_ms)} <ArrowUpRight size={12}/></button><div><strong>{row.mine?'You':row.author?.display_name||'PUBLIC listener'}</strong><div>{row.kind==='reaction'?<span className="song-moments-emoji">{row.emoji}</span>:row.body}</div></div>{row.mine?<button type="button" aria-label={`Remove your ${row.kind} at ${stamp(row.timestamp_ms)}`} disabled={busy} onClick={()=>remove(row)}><Trash2 size={16}/></button>:<button type="button" aria-label={`Report ${row.kind} at ${stamp(row.timestamp_ms)}`} disabled={busy} onClick={()=>{setReportTarget(row);setReason('Harassment');setNotice('');}}><Flag size={15}/></button>}</article>)}
    </div>
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>}
 </div>;
}
