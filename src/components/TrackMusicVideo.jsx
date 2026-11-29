import {useEffect,useRef,useState} from "react";
import {Play,Loader2,Video,Plus} from "lucide-react";
import {base44} from "@/api/base44Client";
import {usePlayer} from "@/context/PlayerContext";
import {useCoverUrl} from "@/hooks/useCoverUrl";
import TrackVideoLinksDialog from "@/components/TrackVideoLinksDialog";
import {trackYoutubeIds,youtubeEmbedUrl,youtubeThumbnail,youtubeWatchUrl} from "@/lib/youtubeVideo";

// An attached private file always wins over linked YouTube videos, so legacy
// tracks that carry both keep playing their own upload. Otherwise every link
// the uploader added is available, with the first one playing by default.
export default function TrackMusicVideo({track,canEdit=false,onVideoSaved}){
 const p=usePlayer(),video=useRef(null),alive=useRef(true),lock=useRef(false);
 const hasFile=!!(track.music_video_file_uri||track._has_music_video);
 const ids=hasFile?[]:trackYoutubeIds(track);
 const [activeId,setActiveId]=useState(ids[0]||"");
 const youtubeId=ids.includes(activeId)?activeId:ids[0]||"";
 const hasVideo=hasFile||!!youtubeId;
 const [url,setUrl]=useState(""),[loading,setLoading]=useState(false),[notice,setNotice]=useState(""),[embed,setEmbed]=useState(false),[editing,setEditing]=useState(false);
 const cover=useCoverUrl(track.cover_art_url),poster=cover||(youtubeId?youtubeThumbnail(youtubeId):"");
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;video.current?.pause();};},[]);
 useEffect(()=>{if(p.isPlaying)video.current?.pause();},[p.isPlaying]);
 useEffect(()=>{if(url)video.current?.play().catch(()=>{});},[url]);
 async function watch(){
  if(lock.current)return;
  if(!hasFile&&youtubeId){setEmbed(true);setNotice("");return;}
  lock.current=true;setLoading(true);setNotice("");
  try{
   const result=(await base44.functions.invoke("securityGateway",{entity:"Track",action:"videoPlayback",args:[track.id]})).data?.result;
   if(!result?.url)throw Error();
   if(alive.current)setUrl(result.url);
  }catch{if(alive.current)setNotice("Video couldn't load. Try again.");}
  finally{lock.current=false;if(alive.current)setLoading(false);}
 }
 function select(id){
  if(id===youtubeId)return;
  setActiveId(id);setEmbed(false);setUrl("");setNotice("");
 }
 const editButton=<button type="button" className="music-video-edit" onClick={()=>setEditing(true)}><Video size={15}/>Add video link</button>;
 return <section className="track-page-section music-video-section">
  <div className="music-video-head">
   <h2>Music Videos{ids.length>1&&<span className="music-video-count">{ids.length}</span>}</h2>
   {canEdit&&!hasFile&&editButton}
  </div>
  <div className="music-video-card">
   <div className="music-video-frame">
    {embed&&youtubeId?
     <div className="music-video-embed">
      <iframe src={youtubeEmbedUrl(youtubeId)} title={track.title+" music video"} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen onError={()=>setNotice("This video can't play here. Open it on YouTube instead.")}/>
     </div>
     :url?<video ref={video} src={url} poster={poster||undefined} controls playsInline preload="metadata" controlsList={track.is_downloadable?undefined:"nodownload"} onPlay={()=>{if(p.isPlaying)p.togglePlay();}} onError={()=>{setUrl("");setNotice("Video couldn't play. Try again to refresh its link.");}} aria-label={track.title+" music video"}/>
     :hasVideo?<button type="button" className="music-video-poster" onClick={watch} disabled={loading} aria-label={"Watch "+track.title+" music video"}>{poster&&<img src={poster} alt=""/>}<span>{loading?<Loader2 size={24} className="animate-spin"/>:<Play size={27} fill="currentColor"/>}</span></button>
     :<div className="music-video-empty"><Video size={26}/><p>No music video yet</p>{canEdit&&<button type="button" className="music-video-edit" onClick={()=>setEditing(true)}><Plus size={15}/>Add video link</button>}</div>}
   </div>
   {hasVideo&&<div className="music-video-meta">
    <div className="min-w-0"><h3>{track.title}</h3><p>{track.artist||track.uploader_name}</p></div>
    {embed&&youtubeId&&<a className="music-video-fallback" href={youtubeWatchUrl(youtubeId)} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>}
   </div>}
   {ids.length>1&&<div className="music-video-rail" role="tablist" aria-label="Music videos">
    {ids.map((id,index)=>
     <button key={id} type="button" role="tab" aria-selected={id===youtubeId} className="music-video-thumb" onClick={()=>select(id)}>
      <img src={youtubeThumbnail(id)} alt="" loading="lazy"/>
      <span>{index+1}</span>
     </button>)}
   </div>}
   {notice&&<p role="status" className="music-video-notice">{notice}</p>}
  </div>
  {editing&&<TrackVideoLinksDialog track={track} onClose={()=>setEditing(false)} onSaved={(list)=>{setActiveId(list[0]||"");setEmbed(false);setUrl("");setNotice("");onVideoSaved?.(list);}}/>}
 </section>;
}