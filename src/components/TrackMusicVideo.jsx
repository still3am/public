import {useCallback,useEffect,useRef,useState} from "react";
import {useLocation} from "react-router-dom";
import {Play,Loader2} from "lucide-react";
import {base44} from "@/api/base44Client";
import {usePlayer} from "@/context/PlayerContext";
import {trackYoutubeIds,youtubeEmbedUrl,youtubeThumbnail,youtubeWatchUrl} from "@/lib/youtubeVideo";

// An attached private file always wins over linked YouTube videos, so legacy
// tracks that carry both keep playing their own upload. Otherwise every link
// the uploader added is available, with the first one playing by default.
export default function TrackMusicVideo({track}){
 return <VideoForTrack key={track.id} track={track}/>;
}
function VideoForTrack({track}){
 const { hash } = useLocation();
 const section = useRef(null);
 const p=usePlayer(),video=useRef(null),alive=useRef(true),lock=useRef(false);
 const hasFile=!!(track.music_video_file_uri||track._has_music_video);
 const ids=hasFile?[]:trackYoutubeIds(track);
 const [selected,setSelected]=useState("");
 const youtubeId=ids.includes(selected)?selected:ids[0]||"";
 const hasVideo=hasFile||!!youtubeId;
 const [url,setUrl]=useState(""),[loading,setLoading]=useState(false),[notice,setNotice]=useState(""),[embed,setEmbed]=useState(false);
 // The video shows its own frame, never the song cover art.
 const poster=youtubeId?youtubeThumbnail(youtubeId):"";
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;video.current?.pause();};},[]);
 useEffect(()=>{if(p.isPlaying){video.current?.pause();setEmbed(false);}},[p.isPlaying]);
 useEffect(()=>{if(url)video.current?.play().catch(()=>{});},[url]);
 const playerRef=useRef(p);
 playerRef.current=p;
 function openEmbed(){
  const current=playerRef.current;
  if(current.isPlaying)current.togglePlay();
  setEmbed(true);setNotice("");
 }
 const watch = useCallback(async () => {
  if(lock.current)return;
  if(!hasFile&&youtubeId){openEmbed();return;}
  lock.current=true;setLoading(true);setNotice("");
  try{
   const result=(await base44.functions.invoke("securityGateway",{entity:"Track",action:"videoPlayback",args:[track.id]})).data?.result;
   if(!result?.url)throw Error();
   if(alive.current)setUrl(result.url);
  }catch{if(alive.current)setNotice("Video couldn't load. Try again.");}
  finally{lock.current=false;if(alive.current)setLoading(false);}
 }, [hasFile, youtubeId, track.id]);
 useEffect(() => {
   if (hash !== "#music-video" || !hasVideo) return;
   void watch();
   const frame = requestAnimationFrame(() => section.current?.scrollIntoView({ block: "center" }));
   return () => cancelAnimationFrame(frame);
 }, [hash, hasVideo, watch]);
 // A song with no music video hides this whole section until one is added.
 if(!hasVideo)return null;
 // The player is the whole section: no heading or card chrome around it.
 return <section ref={section} id="music-video" className="music-video-section" aria-label={track.title+" music video"}>
   <div className="music-video-frame">
    {embed&&youtubeId?
     <div className="music-video-embed">
      <iframe key={youtubeId} src={youtubeEmbedUrl(youtubeId)} title={track.title+" music video"} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen onError={()=>setNotice("This video can't play here. Open it on YouTube instead.")}/>
     </div>
     :url?<video ref={video} src={url} poster={poster||undefined} controls playsInline preload="metadata" controlsList={track.is_downloadable?undefined:"nodownload"} onPlay={()=>{if(p.isPlaying)p.togglePlay();}} onError={()=>{setUrl("");setNotice("Video couldn't play. Try again to refresh its link.");}} aria-label={track.title+" music video"}/>
     :<button type="button" className="music-video-poster" onClick={watch} disabled={loading} aria-label={"Watch "+track.title+" music video"}>{poster&&<img src={poster} alt=""/>}<span>{loading?<Loader2 size={24} className="animate-spin"/>:<Play size={27} fill="currentColor"/>}</span></button>}
    </div>
    {ids.length>1 && <div className="pm-video-options" role="group" aria-label="Choose music video">
      {ids.map((id,index)=><button key={id} type="button" aria-pressed={id===youtubeId}
        onClick={()=>{setSelected(id);openEmbed();}}>
        Video {index+1}
      </button>)}
    </div>}
    {notice&&<p role="status" className="music-video-notice">{notice}</p>}
    {embed && youtubeId && <button type="button" className="mr-4 min-h-11 text-sm font-semibold" onClick={()=>setEmbed(false)}>Close video</button>}
    {embed && youtubeId && <a className="inline-flex items-center min-h-11 py-2 text-sm underline underline-offset-2"
      href={youtubeWatchUrl(youtubeId)} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>}
    </section>;
}