import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {crossedSongMomentReactions,SONG_MOMENT_FLOAT_MS,layoutSongMomentPopover,layoutSongMomentDock} from '@/lib/songMomentMotion';
import PlaybackSeekSlider from '@/components/PlaybackSeekSlider';
import SongMomentPopover from '@/components/SongMomentPopover';
import {rememberEmoji} from '@/components/profile/noteEmojiCatalog';
import {formatTime} from '@/lib/audio-utils';
import useSongMomentEligibility from '@/hooks/useSongMomentEligibility';
import './song-moments.css';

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
 if(status===401)return 'Sign in again to use Song Moments.';
 if(status===403)return 'Song Moments couldn’t confirm your profile. Your draft is still here.';
 if(status===404)return 'This song isn’t ready for reactions yet.';
 if(status===409)return 'This action conflicts with activity already saved. Open activity before trying again.';
 if(status===422)return 'Choose a supported emoji or a valid point in the song.';
 if(status===429)return 'Give it a moment, then try again.';
 return 'Could not confirm this action. Your draft is still here.';
};

// The service is provided by the authenticated, server-authorized Song Moments
// adapter. A reaction is never displayed as published until the service confirms
// it. This component is not mounted on the player until the service is available.
export default function SongMomentsPanel({track,userId,position,duration,playing=false,onSeek,service,overlay=true}){
 const eligibility=useSongMomentEligibility(track,userId,duration,service),key=eligibility.key,momentDuration=eligibility.duration;
 const [scope,setScope]=useState(key),[open,setOpen]=useState(false),[anchor,setAnchor]=useState(null),[target,setTarget]=useState(null),[items,setItems]=useState([]),[buckets,setBuckets]=useState([]),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[kind,setKind]=useState('reaction'),[emoji,setEmoji]=useState(''),[body,setBody]=useState(''),[picker,setPicker]=useState(false),[loaded,setLoaded]=useState(false),[reportTarget,setReportTarget]=useState(null),[reason,setReason]=useState('Harassment'),[notice,setNotice]=useState(''),[readError,setReadError]=useState('');
 const [feedOpen,setFeedOpen]=useState(false),[unavailable,setUnavailable]=useState(false),[layout,setLayout]=useState(null),[revoked,setRevoked]=useState(false),[postingVisibility,setPostingVisibility]=useState(null);
 const panelView=feedOpen?'activity':kind==='comment'?'comment':picker?'emoji':'reactions';
 const [floats,setFloats]=useState([]),floatTimers=useRef(new Map()),floatSerial=useRef(0),lastPlayback=useRef(null),postedReaction=useRef(null);
 const version=useRef(0),identity=useRef(key),operation=useRef(null),request=useRef(null),sliderHost=useRef(null),loadingRef=useRef(null),revokedRef=useRef(false),lastReadAt=useRef(0),lastAttemptAt=useRef(0);
 identity.current=key;
 const available=!revoked&&momentDuration>0;
 const eligibleRef=useRef(available);eligibleRef.current=available;
 const current=(v,k)=>eligibleRef.current&&!revokedRef.current&&identity.current===k&&version.current===v;
 function clearFloating(){for(const timer of floatTimers.current.values())clearTimeout(timer);floatTimers.current.clear();}
 function floatEmoji(timestamp,emojiValue){if(!available||revokedRef.current||!Number.isSafeInteger(timestamp)||timestamp<0||timestamp>=durationMs(momentDuration)||typeof emojiValue!=='string'||!emojiValue||document.visibilityState==='hidden')return;const id=++floatSerial.current,k=key;setFloats(previous=>[...previous,{id,timestamp,emoji:emojiValue,drift:(id%2?1:-1)*(5+(id%3)*2)}].slice(-4));const timer=setTimeout(()=>{floatTimers.current.delete(id);if(identity.current===k)setFloats(previous=>previous.filter(item=>item.id!==id));},SONG_MOMENT_FLOAT_MS);floatTimers.current.set(id,timer);}
 function resetDraft(){setEmoji('');setBody('');setPicker(false);setKind('reaction');request.current=null;}
 useEffect(()=>{version.current++;operation.current=null;loadingRef.current=null;clearFloating();postedReaction.current=null;lastPlayback.current=null;setFloats([]);setScope(key);setOpen(false);setAnchor(null);setTarget(null);setItems([]);setBuckets([]);setLoaded(false);setLoading(false);setBusy(false);setError('');setReportTarget(null);setNotice('');setReadError('');setFeedOpen(false);setUnavailable(false);setPostingVisibility(null);lastReadAt.current=0;lastAttemptAt.current=0;revokedRef.current=false;setRevoked(false);resetDraft();return()=>{version.current++;clearFloating();lastPlayback.current=null;};},[key]);
 useEffect(()=>{
  if(available)return;
  version.current++;operation.current=null;loadingRef.current=null;lastReadAt.current=0;lastAttemptAt.current=0;
  clearFloating();postedReaction.current=null;lastPlayback.current=null;
  setFloats([]);setItems([]);setBuckets([]);setLoaded(false);setOpen(false);setFeedOpen(false);setLoading(false);setBusy(false);setUnavailable(false);setReportTarget(null);
 },[available,key]);
 async function load(clear=false){
  if(!available||revokedRef.current||operation.current||loadingRef.current)return;
  const readToken={};loadingRef.current=readToken;lastAttemptAt.current=Date.now();
  const v=++version.current,k=key;setLoading(true);
  if(clear){setItems([]);setBuckets([]);setLoaded(false);}
  try{
   const response=await service.list({track_id:track.id});
   if(!current(v,k))return;
   if(!Array.isArray(response?.items)||!Array.isArray(response?.buckets))throw Error('Song Moments not confirmed');
   setItems(response.items.filter(r=>validRow(r,momentDuration)));
   setBuckets(response.buckets.filter(b=>Number.isInteger(b.bucket_ms)&&b.bucket_ms>=0&&b.bucket_ms<durationMs(momentDuration)&&Number.isInteger(b.listeners)&&b.listeners>=3));setLoaded(true);setUnavailable(false);setPostingVisibility(['private','followed'].includes(response.posting_visibility)?response.posting_visibility:null);setReadError('');lastReadAt.current=Date.now();
  }catch(e){if(current(v,k)){setItems([]);setBuckets([]);setLoaded(false);setPostingVisibility(null);setUnavailable(Number(e?.response?.status??e?.status)===404);setReadError(Number(e?.response?.status??e?.status)===404?'This song isn’t ready for reactions yet.':'Activity couldn’t load. PUBLIC will try again.');}}
  finally{if(loadingRef.current===readToken){loadingRef.current=null;if(current(v,k))setLoading(false);}}
 }
 function seekAt(seconds){clearFloating();setFloats([]);lastPlayback.current=null;onSeek(seconds);}
 function changeOpen(next){
  if(next)return;
  setOpen(false);setFeedOpen(false);setReportTarget(null);setNotice('');
 }
 function openAt(seconds,point){
  if(!available||revokedRef.current||operation.current)return;
  const ms=capture(seconds,momentDuration);if(ms===null)return;
  if(target!==ms)resetDraft();
  setAnchor(point);setTarget(ms);setOpen(true);setFeedOpen(false);setReportTarget(null);setNotice('');if(target!==ms)setError('');
  if(target!==ms||!emoji&&!body.trim()){setKind('reaction');setPicker(false);}
  if(!loadingRef.current&&Date.now()-lastAttemptAt.current>15000&&(!loaded||Date.now()-lastReadAt.current>15000))void load();
 }
 function choose(value){setEmoji(value);setPicker(false);void post(value);}
 async function post(selectedEmoji){
  const reactionEmoji=selectedEmoji??emoji;
  if(!available||revokedRef.current||unavailable||!open||target===null||operation.current||!(kind==='reaction'?reactionEmoji:body.trim()))return;
  loadingRef.current=null;const k=key,v=++version.current,op={};operation.current=op;setBusy(true);setLoading(false);setError('');
  const payload={track_id:track.id,kind,timestamp_ms:target,...(kind==='reaction'?{emoji:reactionEmoji}:{body:body.trim()})};
  const fingerprint=JSON.stringify(payload);
  if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
  try{
   const result=await service.create({...payload,request_id:request.current.id});
   if(!current(v,k)||operation.current!==op)return;
   if(result?.success!==true)throw Error('Song Moment not confirmed');
   if(kind==='reaction'){rememberEmoji(reactionEmoji);postedReaction.current={key,timestamp:target,emoji:reactionEmoji};}resetDraft();operation.current=null;setBusy(false);setOpen(false);setReportTarget(null);await load();
  }catch(e){if(current(v,k)&&operation.current===op){const status=Number(e?.response?.status??e?.status);setError(errorText(e));if(status===404)setUnavailable(true);if(status===409){setFeedOpen(true);setPicker(false);operation.current=null;setBusy(false);void load();}}}
  finally{if(operation.current===op){operation.current=null;if(current(v,k))setBusy(false);}}
 }
 async function remove(row){
  if(!available||revokedRef.current||operation.current||!row.mine||!validRow(row,momentDuration))return;
  loadingRef.current=null;const k=key,v=++version.current,op={};operation.current=op;setBusy(true);setLoading(false);setError('');
  try{const result=await service.remove({track_id:track.id,moment_id:row.id});if(!current(v,k)||operation.current!==op)return;if(result?.success!==true)throw Error('Removal not confirmed');operation.current=null;setBusy(false);await load();}
  catch(e){if(current(v,k)&&operation.current===op)setError(errorText(e));}
  finally{if(operation.current===op){operation.current=null;if(current(v,k))setBusy(false);}}
 }
 async function report(){
  const row=reportTarget;
  if(!available||revokedRef.current||operation.current||!row||row.mine||!validRow(row,momentDuration)||!service.report)return;
  loadingRef.current=null;const k=key,v=++version.current,op={};operation.current=op;setBusy(true);setLoading(false);setError('');setNotice('');
  try{const result=await service.report({track_id:track.id,moment_id:row.id,reason});if(!current(v,k)||operation.current!==op)return;if(result?.success!==true)throw Error('Report was not confirmed');setReportTarget(null);setNotice('Report sent to PUBLIC.');}
  catch(e){if(current(v,k)&&operation.current===op)setError(errorText(e));}
  finally{if(operation.current===op){operation.current=null;if(current(v,k))setBusy(false);}}
 }
 useEffect(()=>{
  if(!available)return;
  const invalidate=()=>{setItems([]);setBuckets([]);clearFloating();setFloats([]);setReportTarget(null);setLoaded(false);lastReadAt.current=0;if(!operation.current){version.current++;loadingRef.current=null;void load(true);}};
  const revoke=()=>{revokedRef.current=true;version.current++;operation.current=null;loadingRef.current=null;lastReadAt.current=0;postedReaction.current=null;lastPlayback.current=null;clearFloating();setFloats([]);setItems([]);setBuckets([]);setOpen(false);setFeedOpen(false);setRevoked(true);setBusy(false);setLoading(false);resetDraft();};
  for(const event of ['follows:changed','blocks:changed'])window.addEventListener(event,invalidate);
  window.addEventListener('account:cleared',revoke);
  const focus=()=>{if(document.visibilityState==='visible'&&!operation.current&&!revokedRef.current&&Date.now()-lastAttemptAt.current>15000&&Date.now()-lastReadAt.current>15000)void load();};
  const visibility=()=>{if(document.visibilityState==='hidden'){clearFloating();setFloats([]);lastPlayback.current=null;}else focus();};
  window.addEventListener('focus',focus);document.addEventListener('visibilitychange',visibility);
  const timer=setInterval(focus,45000);void load(true);
  return()=>{clearInterval(timer);for(const event of ['follows:changed','blocks:changed'])window.removeEventListener(event,invalidate);window.removeEventListener('account:cleared',revoke);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',visibility);};
 },[available,key,momentDuration]);
 useLayoutEffect(()=>{
  if(!open||target===null)return;
  const update=()=>{
   const rect=sliderHost.current?.querySelector('.public-playback-seek-track')?.getBoundingClientRect();
   const point=rect?{x:rect.left+rect.width*target/Math.max(1,durationMs(duration)),y:rect.top+rect.height/2}:anchor;
   const vv=window.visualViewport;
   const viewport={left:vv?.offsetLeft??0,top:vv?.offsetTop??0,width:vv?.width??window.innerWidth,height:vv?.height??window.innerHeight,layoutHeight:window.innerHeight,layoutWidth:window.innerWidth};
   setLayout(panelView==='reactions'||panelView==='emoji'?{style:layoutSongMomentDock(viewport,panelView==='emoji')}:layoutSongMomentPopover({point,view:panelView,viewport}));
  };
  update();const observe=typeof ResizeObserver==='function'?new ResizeObserver(update):null;if(sliderHost.current)observe?.observe(sliderHost.current);
  window.addEventListener('resize',update);window.visualViewport?.addEventListener('resize',update);window.visualViewport?.addEventListener('scroll',update);
  return()=>{observe?.disconnect();window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update);window.visualViewport?.removeEventListener('scroll',update);};
 },[open,target,duration,anchor,panelView]);
 // Start the confirmed-post animation after the sheet has closed, not behind it.
 useEffect(()=>{if(open||busy||postedReaction.current?.key!==key)return;const reaction=postedReaction.current;postedReaction.current=null;floatEmoji(reaction.timestamp,reaction.emoji);},[open,key,busy]);
 useEffect(()=>{
  const previous=lastPlayback.current,next={key,position,playing};lastPlayback.current=next;
  if(!available||scope!==key||revokedRef.current){return;}
  if(previous?.key===key&&Math.abs(position-previous.position)>2.2){clearFloating();setFloats([]);}
  for(const moment of crossedSongMomentReactions(items,previous,next,momentDuration))floatEmoji(moment.timestamp_ms,moment.emoji);
 },[key,position,playing,duration,momentDuration,available,scope,items]);
 const canHold=available&&scope===key;
 const markerMap=new Map();
 // Use real authorized emoji glyphs on the actual player timeline. Group
 // neighboring timestamps for legibility; comments have a speech marker.
 for(const row of items){
  if(!validRow(row,momentDuration))continue;
  const displayBucket=Math.floor(row.timestamp_ms/Math.max(5000,durationMs(duration)/24));
  if(!markerMap.has(displayBucket))markerMap.set(displayBucket,{id:String(displayBucket),seconds:row.timestamp_ms/1000,emoji:row.kind==='reaction'?row.emoji:'💬',label:stamp(row.timestamp_ms)});
  else if(markerMap.get(displayBucket).emoji==='💬'&&row.kind==='reaction')markerMap.set(displayBucket,{id:String(displayBucket),seconds:row.timestamp_ms/1000,emoji:row.emoji,label:stamp(row.timestamp_ms)});
 }
 const markers=canHold?[...markerMap.values()].filter(m=>typeof m.emoji==='string'&&m.emoji).sort((a,b)=>a.seconds-b.seconds).map(m=>({...m,floating:floats.some(f=>f.timestamp===Math.round(m.seconds*1000)&&f.emoji===m.emoji)})):[];
 const nearItems=target===null?[]:items.filter(row=>Math.abs(row.timestamp_ms-target)<=5000).slice(0,12);
 const panelStyle=layout?.style??{left:'50%',bottom:'24px'};
 const showActivity=()=>{setFeedOpen(true);setPicker(false);setReportTarget(null);setNotice('');if(!loaded&&!loadingRef.current&&Date.now()-lastAttemptAt.current>15000)void load();};
 const back=()=>{setFeedOpen(false);setPicker(false);setKind('reaction');setReportTarget(null);setNotice('');};
 return <div ref={sliderHost} className="song-moments-seek-host">
  <PlaybackSeekSlider key={track?.id} position={position} duration={duration} onSeek={seekAt} overlay={overlay} onHold={canHold?openAt:undefined} momentMarkers={markers}/>
  {canHold&&floats.length>0&&<div className="song-moment-floating-layer" aria-hidden="true">{floats.map(item=><span key={item.id} className="song-moment-floating-emoji" style={{left:100*item.timestamp/durationMs(duration)+'%', '--moment-drift':item.drift+'px','--moment-drift-mid':item.drift*.45+'px','--moment-tilt-start':item.id%2?'-9deg':'9deg','--moment-tilt-mid':item.id%2?'6deg':'-6deg'}}>{item.emoji}</span>)}</div>}
  {canHold&&<SongMomentPopover {...{open,changeOpen,sliderHost,panelView,panelStyle,placement:layout?.placement??'above',track,target,postingVisibility,unavailable,busy,nearItems,quickComments,emoji,body,picker,notice,error,readError,reportTarget,reason,loading,loaded,choose,post,setPicker,setKind,setFeedOpen,setBody,setReportTarget,setReason,request,showActivity,back,seekAt,remove,report}}/>}
 </div>;
}
