import {useEffect,useRef,useState} from "react";
import {useLocation} from "react-router-dom";
import {Play} from "lucide-react";
import {base44} from "@/api/base44Client";
import {useAuth} from "@/lib/AuthContext";
import {usePlayer} from "@/context/PlayerContext";
import {trackYoutubeIds,youtubeEmbedUrl,youtubeThumbnail,youtubeWatchUrl} from "@/lib/youtubeVideo";
import {withReadTimeout} from "@/lib/readTimeout";
import {playerPlaybackIdentity,pauseForVideo,validPlaybackVideoURL,videoPlaybackFailure} from "@/lib/videoPlaybackState";

// Existing uploaded video takes precedence. Signed media is only resolved on
// explicit watch; neither browsing a track nor a deep link interrupts music.
export default function TrackMusicVideo({track}){
 const {user}=useAuth();
 return <VideoForTrack key={JSON.stringify([user?.id??null,track.id,track.music_video_file_uri??null,!!track._has_music_video,trackYoutubeIds(track)])} track={track}/>;
}
function VideoForTrack({track}){
 const {hash}=useLocation(),section=useRef(null),opener=useRef(null);
 const p=usePlayer(),video=useRef(null),alive=useRef(false),request=useRef(0),lock=useRef(false);
 const playerRef=useRef(p);playerRef.current=p;
 const identity=playerPlaybackIdentity(p),playerRevision=useRef({identity,revision:0});
 if(playerRevision.current.identity!==identity)playerRevision.current={identity,revision:playerRevision.current.revision+1};
 const autoStart=useRef(null),automaticPlay=useRef(null);
 const hasFile=!!(track.music_video_file_uri||track._has_music_video),ids=hasFile?[]:trackYoutubeIds(track);
 const [selected,setSelected]=useState(""),youtubeId=ids.includes(selected)?selected:ids[0]||"",hasVideo=hasFile||!!youtubeId;
 const [url,setUrl]=useState(""),[loading,setLoading]=useState(false),[notice,setNotice]=useState(""),[embed,setEmbed]=useState(false);
 const [failedPoster,setFailedPoster]=useState("");
 const poster=youtubeId?youtubeThumbnail(youtubeId):"";
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current++;lock.current=false;autoStart.current=null;automaticPlay.current=null;video.current?.pause();};},[]);
 useEffect(()=>{if(p.isPlaying){video.current?.pause();setEmbed(false);}},[p.isPlaying,p.currentTrack?.id,p.currentIndex,p.device?.kind]);
 useEffect(()=>{
   const intent=autoStart.current;autoStart.current=null;
   if(!url||!intent||intent.request!==request.current||!alive.current)return;
   if(intent.revision!==playerRevision.current.revision){setNotice("Video ready. Tap Play when you’re ready.");return;}
   const element=video.current;if(!element)return;
   automaticPlay.current=intent;
   const rejected=()=>{if(automaticPlay.current===intent)automaticPlay.current=null;if(alive.current&&request.current===intent.request)setNotice("Video ready. Tap Play when you’re ready.");};
   try{Promise.resolve(element.play()).catch(rejected);}catch{rejected();}
 },[url]);
 function restoreOpener(){requestAnimationFrame(()=>{if(alive.current)opener.current?.focus();});}
 function closeVideo(){
   request.current++;lock.current=false;autoStart.current=null;video.current?.pause();setUrl("");setEmbed(false);setLoading(false);setNotice("");restoreOpener();
 }
 function openEmbed(id){
   if(!ids.includes(id))return;
   pauseForVideo(playerRef.current);setSelected(id);setEmbed(true);setNotice("");
 }
 async function watch(){
   if(lock.current||!hasVideo)return;
   if(!hasFile&&youtubeId){openEmbed(youtubeId);return;}
   const token=++request.current,revision=playerRevision.current.revision;lock.current=true;setLoading(true);setNotice("");
   try{
     const response=await withReadTimeout(base44.functions.invoke("securityGateway",{entity:"Track",action:"videoPlayback",args:[track.id]}),12000);
     const signedURL=validPlaybackVideoURL(response?.data?.result?.url);
     if(!signedURL)throw Error("No authorized video source");
     if(alive.current&&request.current===token){autoStart.current={request:token,revision};setUrl(signedURL);}
   }catch(error){if(alive.current&&request.current===token)setNotice(videoPlaybackFailure(error));}
   finally{if(request.current===token){lock.current=false;if(alive.current)setLoading(false);}}
 }
 useEffect(()=>{
   if(hash!=="#music-video"||!hasVideo)return;
   const frame=requestAnimationFrame(()=>section.current?.scrollIntoView({block:"center"}));
   return()=>cancelAnimationFrame(frame);
 },[hash,hasVideo,track.id]);
 if(!hasVideo)return null;
 return <section ref={section} id="music-video" className="music-video-section" aria-label={track.title+" music video"}>
   <div className="music-video-frame">
    {embed&&youtubeId?<div className="music-video-embed">
      <iframe key={youtubeId} src={youtubeEmbedUrl(youtubeId)} title={track.title+" music video"} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen onError={()=>setNotice("This video can’t play here. Open it on YouTube instead.")}/>
     </div>:url?<video ref={video} src={url} controls playsInline preload="metadata" controlsList={track.is_downloadable?undefined:"nodownload"} onPlay={event=>{const intent=automaticPlay.current;automaticPlay.current=null;if(intent&&(intent.request!==request.current||intent.revision!==playerRevision.current.revision)){event.currentTarget.pause();setNotice("Video ready. Tap Play when you’re ready.");return;}pauseForVideo(playerRef.current);setNotice("");}} onError={()=>{request.current++;lock.current=false;autoStart.current=null;automaticPlay.current=null;setUrl("");setNotice("Video couldn’t play. Tap Watch to refresh its link.");}} aria-label={track.title+" music video"}/>
     :<button ref={opener} type="button" className="music-video-poster" onClick={watch} disabled={loading} aria-busy={loading} aria-label={(loading?"Preparing ":"Watch ")+track.title+" music video"}>{poster&&failedPoster!==poster&&<img src={poster} alt="" onError={()=>setFailedPoster(poster)}/>}<span><Play size={27} fill="currentColor" className={loading?"opacity-40":undefined}/></span></button>}
   </div>
   {ids.length>1&&<div className="pm-video-options" role="group" aria-label="Choose music video">
     {ids.map((id,index)=><button key={id} type="button" aria-pressed={id===youtubeId} onClick={()=>openEmbed(id)}>Video {index+1}</button>)}
   </div>}
   {loading&&<p role="status" className="music-video-notice">Preparing video…</p>}
   {notice&&<p role="status" className="music-video-notice">{notice}</p>}
   {(loading||embed||url)&&<button type="button" className="mr-4 min-h-11 text-sm font-semibold" onClick={closeVideo}>{loading?"Cancel":"Close video"}</button>}
   {embed&&youtubeId&&<a className="inline-flex items-center min-h-11 py-2 text-sm underline underline-offset-2" href={youtubeWatchUrl(youtubeId)} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>}
 </section>;
}
