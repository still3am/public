import {useEffect,useRef,useState} from "react";
import {Play,Loader2} from "lucide-react";
import {base44} from "@/api/base44Client";
import {usePlayer} from "@/context/PlayerContext";
import {trackYoutubeIds,youtubeEmbedUrl,youtubeThumbnail} from "@/lib/youtubeVideo";

// An attached private file always wins over linked YouTube videos, so legacy
// tracks that carry both keep playing their own upload. Otherwise every link
// the uploader added is available, with the first one playing by default.
export default function TrackMusicVideo({track}){
 const p=usePlayer(),video=useRef(null),alive=useRef(true),lock=useRef(false);
 const hasFile=!!(track.music_video_file_uri||track._has_music_video);
 const ids=hasFile?[]:trackYoutubeIds(track);
 const youtubeId=ids[0]||"";
 const hasVideo=hasFile||!!youtubeId;
 const [url,setUrl]=useState(""),[loading,setLoading]=useState(false),[notice,setNotice]=useState(""),[embed,setEmbed]=useState(false);
 // The video shows its own frame, never the song cover art.
 const poster=youtubeId?youtubeThumbnail(youtubeId):"";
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
 // A song with no music video hides this whole section until one is added.
 if(!hasVideo)return null;
 return <section className="track-page-section music-video-section">
  <div className="music-video-head">
   <h2>Music Videos{ids.length>1&&<span className="music-video-count">{ids.length}</span>}</h2>
  </div>
  <div className="music-video-card">
   <div className="music-video-frame">
    {embed&&youtubeId?
     <div className="music-video-embed">
      <iframe src={youtubeEmbedUrl(youtubeId)} title={track.title+" music video"} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen onError={()=>setNotice("This video can't play here. Open it on YouTube instead.")}/>
     </div>
     :url?<video ref={video} src={url} poster={poster||undefined} controls playsInline preload="metadata" controlsList={track.is_downloadable?undefined:"nodownload"} onPlay={()=>{if(p.isPlaying)p.togglePlay();}} onError={()=>{setUrl("");setNotice("Video couldn't play. Try again to refresh its link.");}} aria-label={track.title+" music video"}/>
     :<button type="button" className="music-video-poster" onClick={watch} disabled={loading} aria-label={"Watch "+track.title+" music video"}>{poster&&<img src={poster} alt=""/>}<span>{loading?<Loader2 size={24} className="animate-spin"/>:<Play size={27} fill="currentColor"/>}</span></button>}
    </div>
    <div className="music-video-meta">
     <div className="min-w-0"><h3>{track.title}</h3><p>{track.artist||track.uploader_name}</p></div>
    </div>
    {notice&&<p role="status" className="music-video-notice">{notice}</p>}
    </div>
    </section>;
}