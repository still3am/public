import AutoRecover from "@/components/AutoRecover";
import "./track-picker-sheet.css";
import {displaySearch} from "@/lib/displaySearch";
import {notePreviewErrorMessage} from "@/lib/notePreview";
import {useAuth} from "@/lib/AuthContext";
import {useSafety} from "@/context/SafetyContext";
import {useLibrary} from "@/context/LibraryContext";
import {useDeferredValue,useEffect,useMemo,useRef,useState} from "react";
import {getPublishedTracks,peekPublishedTracks,subscribePublishedTracks} from "@/lib/catalogCache";
import {useCoverUrl} from "@/hooks/useCoverUrl";
import {Image} from "@/components/ui/image";
import {ArrowRight,Check,Search,Loader2,Music2,Pause,Play,X} from "lucide-react";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {useNotePreview} from "@/hooks/useNotePreview";
import {isMomentSoundtrack,MOMENT_PREVIEW_SECONDS} from "@/lib/momentCreateStudio";
const noTracks=[];
function Cover({url}){
 let cdn=false;try{cdn=["media.base44.com","static.wixstatic.com"].includes(new URL(url).hostname);}catch{}
 const fixed=useCoverUrl(cdn?"":url);
 const source=cdn?url:fixed;
 return source?<Image src={source} fittingType="fill" alt="" className="block w-full h-full" decoding="async"/>:<Music2 size={18}/>;
}
export default function TrackPickerSheet({title,description="",className="",selectedIds=[],max=1,tracks=noTracks,onToggle,onClose,momentMode=false,publicProfileOnly=false}){
 const {user}=useAuth();
 const {ids:libraryIds}=useLibrary();
 const {blocked}=useSafety();
 const [query,setQuery]=useState(""),[scope,setScope]=useState("all"),[published,setPublished]=useState(peekPublishedTracks),[loading,setLoading]=useState(true),[limit,setLimit]=useState(50),[selecting,setSelecting]=useState(""),[loadError,setLoadError]=useState(""),[selectionError,setSelectionError]=useState(""),[retry,setRetry]=useState(0);
 const heading=useRef(null),sentinel=useRef(null),scroll=useRef(null),lock=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);

 const [audition,setAudition]=useState(null),[audioMessage,setAudioMessage]=useState("");
 const preview=useNotePreview({active:momentMode,accountId:user?.id,scope:"moment-music",resumeOnEnd:true});
 function hear(song){
  setAudition(song);setAudioMessage("");
  preview.play(song,false,{playback_mode:"clip",clip_start:0,clip_length:MOMENT_PREVIEW_SECONDS}).catch(error=>{if(alive.current)setAudioMessage(notePreviewErrorMessage(error,song)+" You can still use the song without previewing.");});
 }
 const deferred=useDeferredValue(query);
 useEffect(()=>{let active=true;setLoading(true);setLoadError("");const unsubscribe=subscribePublishedTracks(rows=>{if(active)setPublished(rows);});getPublishedTracks(retry>0).then(rows=>{if(active)setPublished(rows);}).catch(()=>{if(active)setLoadError("Music could not finish loading.");}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;unsubscribe();};},[retry]);
 useEffect(()=>{const refresh=()=>setRetry(n=>n+1);window.addEventListener("catalog:invalidate",refresh);window.addEventListener("account:cleared",refresh);return()=>{window.removeEventListener("catalog:invalidate",refresh);window.removeEventListener("account:cleared",refresh);};},[]);
 const indexed=useMemo(()=>{
  const merged=new Map();
  for(const track of [...tracks,...published]){if(!track?.id||blocked.has(track.uploader_id)||(publicProfileOnly&&!(track.is_published===true&&track.approval_status==="approved"))||(momentMode&&!isMomentSoundtrack(track)))continue;const previous=merged.get(track.id);merged.set(track.id,{...previous,...track,cover_art_url:track.cover_art_url||previous?.cover_art_url||""});}
  return [...merged.values()].map(t=>({track:t,search:displaySearch([t.title,t.artist,t.uploader_name,t.genre].filter(Boolean).join(" "))}));
 },[tracks,published,blocked,momentMode,publicProfileOnly]);
 const ownIds=useMemo(()=>new Set([...tracks.map(t=>t.id),...published.filter(t=>user?.id&&t.uploader_id===user.id).map(t=>t.id)]),[tracks,published,user?.id]);
 const filtered=useMemo(()=>{const words=displaySearch(deferred).split(" ").filter(Boolean);const songs=indexed.filter(row=>(scope!=="own"||ownIds.has(row.track.id))&&(scope!=="library"||libraryIds.has(row.track.id))&&words.every(word=>row.search.includes(word))).map(row=>row.track);return scope==="popular"?songs.sort((a,b)=>(Number(b.play_count)||0)-(Number(a.play_count)||0)):songs;},[indexed,deferred,scope,ownIds,libraryIds]);
 const choices=momentMode?[["all","Discover"],["popular","Popular"],["library","Saved"],["own","My releases"]]:[["all","All"],["library","Library"],["own","Uploads"]];
 useEffect(()=>{setLimit(50);scroll.current?.scrollTo({top:0});},[deferred,scope]);
 useEffect(()=>{const target=sentinel.current;if(!target||limit>=filtered.length||!window.IntersectionObserver)return;const observer=new IntersectionObserver(entries=>{if(entries[0]?.isIntersecting)setLimit(n=>Math.min(n+50,filtered.length));},{root:scroll.current,rootMargin:"250px"});observer.observe(target);return()=>observer.disconnect();},[limit,filtered.length]);
 const select=async track=>{if(lock.current)return;if(max===1&&selectedIds.includes(track.id)){onClose();return;}lock.current=true;setSelecting(track.id);if(momentMode)preview.stop();try{setSelectionError("");await onToggle(track.id,track);}catch{if(alive.current)setSelectionError("This song could not be selected. Try again or choose another song.");}finally{lock.current=false;if(alive.current)setSelecting("");}};
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent showClose={false} className={`profile-song-picker ${className}${momentMode?" moment-music-sheet":""}`} onOpenAutoFocus={event=>{event.preventDefault();heading.current?.focus({preventScroll:true});}}}><DialogHeader className="track-picker-header"><div className="track-picker-heading"><DialogTitle ref={heading} tabIndex={-1}>{title}</DialogTitle><DialogDescription>{description||(max===1?"Pick the sound that represents you.":`Choose up to ${max} songs for your profile.`)}</DialogDescription></div><button type="button" className="track-picker-close" aria-label="Close song picker" onClick={onClose}><X size={20} aria-hidden="true"/></button></DialogHeader>
 <div className="profile-picker-search"><Search size={17}/><input aria-label="Search songs" placeholder="Search songs, artists, or genres" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"&&query){e.stopPropagation();setQuery("");}}}/>{query&&<button aria-label="Clear song search" onClick={()=>setQuery("")}><X size={16}/></button>}</div>
 <div className="view-switch" role="group" aria-label="Song source">{choices.map(([id,label])=><button key={id} type="button" aria-pressed={scope===id} className={scope===id?"active":""} onClick={()=>setScope(id)}>{label}</button>)}</div>
 <div className="flex items-center justify-between text-xs text-muted-foreground"><span>{loadError&&!filtered.length?"Music unavailable":loading&&!filtered.length?"Loading songs…":`${filtered.length}${loading?"+":""} ${filtered.length===1&&!loading?"song":"songs"}`}{max>1?` · ${selectedIds.length}/${max} selected`:""}</span>{loading&&<span className="flex items-center gap-1.5"><Loader2 size={12} className="animate-spin"/>Loading more</span>}</div>
 {loadError&&<div className="profile-picker-feedback" role="status"><span>{loadError}{filtered.length?" Your loaded songs are still available.":""}</span><AutoRecover scope="TrackPickerSheet.jsx6937" run={()=>setRetry(n=>n+1)} disabled={loading}/></div>}{selectionError&&<p className="profile-picker-feedback" role="alert">{selectionError}</p>}
 <div ref={scroll} className="profile-picker-list" aria-busy={!!selecting}>{!filtered.length?<div className="text-center py-10 text-sm text-muted-foreground">{loading?"Finding your music…":loadError?"Retry to load PUBLIC music.":query?"No matching songs. Try another artist or title.":scope==="library"?"Songs you save to your library will appear here.":scope==="own"?"Your published uploads will appear here.":"No published songs are available yet."}</div>:filtered.slice(0,limit).map(track=>{const selected=selectedIds.includes(track.id),canSelect=max===1||selected||selectedIds.length<max;return <button key={track.id} disabled={!!selecting||!canSelect} aria-pressed={momentMode?audition?.id===track.id:selected} onClick={()=>momentMode?hear(track):select(track)} className={`profile-picker-row ${selected?"selected":""}`} data-previewing={momentMode&&audition?.id===track.id||undefined}><div className="profile-picker-cover"><Cover url={track.cover_art_url}/></div><div className="min-w-0 flex-1"><p className="text-sm font-semibold truncate">{track.title}</p><p className="text-xs text-muted-foreground truncate mt-0.5">{track.artist||track.uploader_name||"Unknown"}</p></div>{selecting===track.id?<Loader2 size={18} className="animate-spin"/>:selected?<Check size={18}/>:momentMode?(preview.trackId===track.id&&preview.playing?<Pause size={17}/>:<Play size={17}/>):null}</button>;})}<div ref={sentinel}/>{limit<filtered.length&&<button className="playlist-action mx-auto mt-3 flex" onClick={()=>setLimit(n=>n+50)}>Show more songs</button>}</div>

 {momentMode&&audition&&<div className="moment-music-transport" aria-label="Soundtrack preview">
  <span className="profile-picker-cover"><Cover url={audition.cover_art_url}/></span>
  <span className="moment-music-transport-title"><strong>{audition.title}</strong><small>{audition.artist||audition.uploader_name||"Unknown"}</small></span>
  <button type="button" onClick={()=>hear(audition)} disabled={preview.loading} aria-label={preview.playing?"Pause preview":"Play preview"}>
   {preview.loading?<Loader2 size={20} className="animate-spin"/>:preview.playing?<Pause size={20}/>:<Play size={20}/>}
  </button>
  <button type="button" className="moment-use-soundtrack" onClick={()=>select(audition)} disabled={!!selecting} aria-label="Use this song"><ArrowRight size={22}/></button>
 </div>}
 {momentMode&&(audioMessage||preview.error)&&<p className="profile-picker-feedback" role="status">{audioMessage||preview.error}</p>}
 </DialogContent></Dialog>;
}