import { Link } from "react-router-dom";
import {useState} from "react";
import {useCoverUrl} from "@/hooks/useCoverUrl";
import { Film, Play } from "lucide-react";
import ScrollShelf from "@/components/ScrollShelf";
import { trackYoutubeIds, youtubeThumbnail } from "@/lib/youtubeVideo";

import "./artist-music-videos.css";

function VideoFrame({track,id}) {
  const [failed,setFailed]=useState([]);
  const poster=id ? youtubeThumbnail(id) : "";
  const artwork=useCoverUrl(!poster||failed.includes(poster)?track.cover_art_url:null);
  const src=[poster,artwork].find(url=>url&&!failed.includes(url));
  return <div aria-hidden="true">
    {src ? <img key={src} src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={()=>setFailed(old=>[...old,src])}/> : <Film size={35}/>}
    <span className="artist-watch"><Play size={15} fill="currentColor"/></span>
  </div>;
}

export default function ArtistMusicVideos({ tracks }) {
  const [limit,setLimit]=useState(12);
  const videos=tracks.filter(track=>track._has_music_video || track.music_video_file_uri || trackYoutubeIds(track).length);
  if(!videos.length)return null;
  return <section className="artist-music-videos">
    <h2>Music Videos</h2>
    <ScrollShelf className="artist-video-shelf" label="Artist music videos" dragScroll>
      {videos.slice(0,limit).map(track=>{
        const id=track._has_music_video||track.music_video_file_uri?"":trackYoutubeIds(track)[0];
        return <Link key={track.id} to={'/track/'+encodeURIComponent(track.id)+'#music-video'} className="artist-video-card" aria-label={'Watch '+(track.title||'Untitled')+' music video by '+(track.artist||track.uploader_name||'Unknown artist')}>
          <VideoFrame track={track} id={id}/>
          <strong>{track.title||"Untitled"}</strong>
          <span>{track.artist || track.uploader_name}</span>
        </Link>;
      })}
    </ScrollShelf>
    {limit<videos.length&&<div className="flex justify-end mt-2"><button type="button" className="min-h-11 px-4 rounded-full bg-foreground/[0.06] text-sm font-semibold hover:bg-foreground/[0.1]" onClick={()=>setLimit(n=>n+12)}>Show more</button></div>}
  </section>;
}
