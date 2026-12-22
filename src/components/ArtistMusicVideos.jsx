import { Link } from "react-router-dom";
import { Film } from "lucide-react";
import ScrollShelf from "@/components/ScrollShelf";
import { trackYoutubeIds, youtubeThumbnail } from "@/lib/youtubeVideo";

import "./artist-music-videos.css";

export default function ArtistMusicVideos({ tracks }) {
  const videos=tracks.filter(track=>track._has_music_video || track.music_video_file_uri || trackYoutubeIds(track).length);
  if(!videos.length)return null;
  return <section className="artist-music-videos" aria-label="Artist music videos">
    <h2>Music Videos</h2>
    <ScrollShelf className="artist-video-shelf" label="Artist music videos" dragScroll>
      {videos.map(track=>{
        const id=trackYoutubeIds(track)[0];
        return <Link key={track.id} to={'/track/'+encodeURIComponent(track.id)+'#music-video'} className="artist-video-card" aria-label={'Watch '+track.title+' music video'}>
          <div>{id?<img src={youtubeThumbnail(id)} alt="" loading="lazy" decoding="async" draggable={false}/>:track.cover_art_url?<img src={track.cover_art_url} alt="" loading="lazy" draggable={false}/>:<Film size={35}/>}</div>
          <strong>{track.title}</strong>
          <span>{track.artist || track.uploader_name}</span>
        </Link>;
      })}
    </ScrollShelf>
  </section>;
}
