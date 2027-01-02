import AutoRecover from "@/components/AutoRecover";
import "./track-picker-sheet.css";
import {usePagedTrackPicker} from "@/hooks/usePagedTrackPicker";
import {notePreviewErrorMessage} from "@/lib/notePreview";
import {auditionAllowed} from "@/lib/pickerRecovery";
import {useAuth} from "@/lib/AuthContext";
import {useSafety} from "@/context/SafetyContext";
import {useLibrary} from "@/context/LibraryContext";
import {useDeferredValue,useEffect,useRef,useState} from "react";
import {useCoverUrl} from "@/hooks/useCoverUrl";
import {Image} from "@/components/ui/image";
import {ArrowRight,Check,Search,Music2,Pause,Play,X} from "lucide-react";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {useNotePreview} from "@/hooks/useNotePreview";
import {MOMENT_PREVIEW_SECONDS} from "@/lib/momentCreateStudio";
const noTracks=[];
function Cover({url}){
 let cdn=false;try{cdn=["media.base44.com","static.wixstatic.com"].includes(new URL(url).hostname);}catch{}
 const fixed=useCoverUrl(cdn?"":url);
 const source=cdn?url:fixed;
 return source?<Image src={source} fittingType="fill" alt="" className="block w-full h-full" loading="lazy" decoding="async"/>:<Music2 size={18}/>;
}
export default function TrackPickerSheet({title,description="",className="",selectedIds=[],excludedIds=[],max=1,tracks=noTracks,onToggle,onClose,momentMode=false}){
 const {user}=useAuth();
 const {ids:libraryIds}=useLibrary();
 const {blocked}=useSafety();
 const excluded=new Set(excludedIds);
 const [query,setQuery]=useState(""),[scope,setScope]=useState("all"),[limit,setLimit]=useState(50),[selecting,setSelecting]=useState(""),[selectionError,setSelectionError]=useState("");
 const heading=useRef(null),sentinel=useRef(null),scroll=useRef(null),lock=useRef(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);

 const [audition,setAudition]=useState(null),[audioMessage,setAudioMessage]=useState("");const account=useRef(user?.id),auditionRequest=useRef(0);account.current=user?.id;
 const preview=useNotePreview({active:momentMode,accountId:user?.id,scope:"moment-music",resumeOnEnd:true});
 useEffect(()=>{auditionRequest.current++;lock.current=null;setSelecting("");setSelectionError("");setAudition(null);setAudioMessage("");},[user?.id]);

 function hear(song){
  if(picker.denied||!auditionAllowed(song,blocked,user?.show_explicit===false))return;const uid=user?.id,request=++auditionRequest.current;setAudition(song);setAudioMessage("");
  preview.play(song,false,{playback_mode:"clip",clip_start:0,clip_length:MOMENT_PREVIEW_SECONDS}).catch(error=>{if(alive.current&&account.current===uid&&auditionRequest.current===request)setAudioMessage(notePreviewErrorMessage(error,song)+" You can still use the song without previewing.");});
 }
 const deferred=useDeferredValue(query.trim());
 const picker=usePagedTrackPicker({uid:user?.id||'',scope,query:deferred,tracks,libraryIds,blocked,momentMode,hideExplicit:user?.show_explicit===false});
 useEffect(()=>{if(audition&&(picker.denied||!auditionAllowed(audition,blocked,user?.show_explicit===false))){auditionRequest.current++;preview.stop();setAudition(null);setAudioMessage("");}},[audition,blocked,user?.show_explicit,picker.denied]);
 useEffect(()=>{const clear=()=>{auditionRequest.current++;preview.stop();setAudition(null);setAudioMessage("");};window.addEventListener("account:cleared",clear);window.addEventListener("catalog:invalidate",clear);return()=>{window.removeEventListener("account:cleared",clear);window.removeEventListener("catalog:invalidate",clear);};},[]);
 const filtered=picker.rows.filter(row=>!blocked.has(row.uploader_id)),loading=picker.loading,loadError=picker.error;
 const showMore=()=>{if(limit<filtered.length)setLimit(n=>Math.min(n+50,filtered.length));else if(picker.hasMore&&!loading&&!loadError)picker.loadMore();};
 const choices=momentMode?[["all","Discover"],["popular","Popular"],["library","Saved"],["own","My releases"]]:[["all","All"],["library","Library"],["own","Uploads"]];
 useEffect(()=>{setLimit(50);setSelectionError("");scroll.current?.scrollTo({top:0});},[deferred,scope]);
 useEffect(()=>{const target=sentinel.current;if(!target||loading||loadError||limit>=filtered.length&&!picker.hasMore||!window.IntersectionObserver)return;const observer=new IntersectionObserver(entries=>{if(entries[0]?.isIntersecting)showMore();},{root:scroll.current,rootMargin:"180px"});observer.observe(target);return()=>observer.disconnect();},[limit,filtered.length,loading,loadError,picker.hasMore,picker.loadMore]);
 const select=async track=>{
  if(picker.denied||lock.current||!auditionAllowed(track,blocked,user?.show_explicit===false)||excluded.has(track.id))return;
  if(max===1&&selectedIds.includes(track.id)){onClose();return;}
  if(max>1&&!selectedIds.includes(track.id)&&selectedIds.length>=max)return;
  const request={uid:user?.id};lock.current=request;setSelecting(track.id);
  if(momentMode){auditionRequest.current++;preview.stop();setAudioMessage("");}try{setSelectionError("");await onToggle(track.id,track);}
  catch{if(alive.current&&lock.current===request&&account.current===request.uid)setSelectionError("This song could not be selected. Choose another song or try again.");}
  finally{if(lock.current===request){lock.current=null;if(alive.current&&account.current===request.uid)setSelecting("");}}
 };
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent showClose={false} className={`profile-song-picker ${className}${momentMode?" moment-music-sheet":""}`} onOpenAutoFocus={event=>{event.preventDefault();heading.current?.focus({preventScroll:true});}}><DialogHeader className="track-picker-header"><div className="track-picker-heading"><DialogTitle ref={heading} tabIndex={-1}>{title}</DialogTitle><DialogDescription>{description||(max===1?"Pick the sound that represents you.":`Choose up to ${max} songs for your profile.`)}</DialogDescription></div><button type="button" className="track-picker-close" aria-label="Close song picker" onClick={onClose}><X size={20} aria-hidden="true"/></button></DialogHeader>
 <div className="profile-picker-search"><Search size={17}/><input aria-label="Search songs" placeholder="Search songs, artists, or genres" maxLength={120} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"&&query){e.stopPropagation();setQuery("");}}}/>{query&&<button aria-label="Clear song search" onClick={()=>setQuery("")}><X size={16}/></button>}</div>
 <div className="view-switch" role="group" aria-label="Song source">{choices.map(([id,label])=><button key={id} type="button" aria-pressed={scope===id} className={scope===id?"active":""} onClick={()=>setScope(id)}>{label}</button>)}</div>
 <div className="flex items-center justify-between text-xs text-muted-foreground"><span>{loadError&&!filtered.length?"Music unavailable":loading&&!filtered.length?"Finding songs…":!filtered.length&&picker.hasMore?"More music available":`${filtered.length}${picker.hasMore?"+":""} ${filtered.length===1&&!picker.hasMore?"song":"songs"}`}{max>1?` · ${selectedIds.length}/${max} selected`:""}</span>{loading&&filtered.length>0&&<span role="status" className="text-xs">Finding more…</span>}</div>
 {loadError&&<div className="profile-picker-feedback" role="status"><span>{loadError}{filtered.length?" Your loaded songs are still available.":""}</span><AutoRecover scope={"track-picker:"+(user?.id||"")+":"+scope+":"+deferred} run={picker.reload} disabled={loading||!picker.retryable}/></div>}{selectionError&&<p className="profile-picker-feedback" role="alert">{selectionError}</p>}
 <div ref={scroll} className="profile-picker-list" aria-busy={!!selecting||loading}>{!filtered.length?<div className="text-center py-10 text-sm text-muted-foreground">{loading?"Finding your music…":loadError?picker.retryable?"Music will refresh automatically.":"Music is currently unavailable.":picker.hasMore?"More playable songs may be available below.":query?"No matching songs. Try another artist or title.":scope==="library"?"Songs you save to your library will appear here.":scope==="own"?"Your published uploads will appear here.":"No published songs are available yet."}</div>:filtered.slice(0,limit).map(track=>{const selected=selectedIds.includes(track.id),already=excluded.has(track.id),canSelect=!already&&(max===1||selected||selectedIds.length<max);return <button key={track.id} disabled={!!selecting||!canSelect} aria-busy={selecting===track.id} data-excluded={already||undefined} aria-pressed={momentMode?audition?.id===track.id:selected} onClick={()=>momentMode?hear(track):select(track)} className={`profile-picker-row ${selected?"selected":""}`} data-previewing={momentMode&&audition?.id===track.id||undefined}><div className="profile-picker-cover"><Cover url={track.cover_art_url}/></div><div className="min-w-0 flex-1"><p className="text-sm font-semibold truncate">{track.title}</p><p className="text-xs text-muted-foreground truncate mt-0.5">{track.artist||track.uploader_name||"Unknown"}</p>{already&&<small className="profile-picker-excluded">Already in your Top 8</small>}</div>{selecting===track.id?<span className="sr-only" role="status">Selecting song…</span>:selected?<Check size={18}/>:momentMode?(preview.trackId===track.id&&preview.playing?<Pause size={17}/>:<Play size={17}/>):null}</button>;})}<div ref={sentinel} aria-hidden="true" style={{minHeight:1}}/>{(limit<filtered.length||picker.hasMore)&&!loading&&!loadError&&<button type="button" className="playlist-action mx-auto mt-3 flex min-h-11" onClick={showMore}>Show more songs</button>}</div>

 {momentMode&&audition&&!picker.denied&&auditionAllowed(audition,blocked,user?.show_explicit===false)&&<div className="moment-music-transport" aria-label="Soundtrack preview">
  <span className="profile-picker-cover"><Cover url={audition.cover_art_url}/></span>
  <span className="moment-music-transport-title"><strong>{audition.title}</strong><small>{audition.artist||audition.uploader_name||"Unknown"}</small></span>
  <button type="button" onClick={()=>hear(audition)} disabled={preview.loading} aria-busy={preview.loading} aria-label={preview.playing?"Pause preview":"Play preview"}>
   {preview.playing?<Pause size={20}/>:<Play size={20}/>}
  </button>
  <button type="button" className="moment-use-soundtrack" onClick={()=>select(audition)} disabled={!!selecting} aria-label="Use this song"><span>Use song</span><ArrowRight size={18} aria-hidden="true"/></button>
 </div>}
 {momentMode&&audition&&!picker.denied&&auditionAllowed(audition,blocked,user?.show_explicit===false)&&(audioMessage||preview.error)&&<p className="profile-picker-feedback" role="status">{audioMessage||preview.error}</p>}
 </DialogContent></Dialog>;
}