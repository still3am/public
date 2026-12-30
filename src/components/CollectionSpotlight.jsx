import {useRef,useState} from 'react';
import {collectionQueueActive,collectionPlaybackQueue} from '@/lib/collectionPlayback';
import {playableReleaseTrack} from '@/lib/albumDetailModel';
import {reportActionError} from '@/lib/actionError';
import {useLongPressMenu} from '@/hooks/useLongPressMenu';
import TrackOptionsMenu from '@/components/track/TrackOptionsMenu';
import {BrandCopy} from '@/components/Logo';
import { Play, Pause, Shuffle, Music2 } from "lucide-react";
import { Link } from "react-router-dom";
import { usePlayer } from "@/context/PlayerContext";
import { useCoverUrl } from "@/hooks/useCoverUrl";
export default function CollectionSpotlight({title,description,tracks,eyebrow = ""}) {
 const player=usePlayer(),track=tracks[0],cover=useCoverUrl(track?.cover_art_url);
 const lp=useLongPressMenu(!track,{allowButtons:true});
 const [busy,setBusy]=useState(false),lock=useRef(false);
 const playable=tracks.filter(playableReleaseTrack);
 const active=collectionQueueActive(playable,player.queue,player.currentTrack),playing=active&&player.isPlaying;
 async function play(shuffle){
  if(lock.current||!playable.length||(shuffle&&playable.length<2))return;
  lock.current=true;setBusy(true);
  try{
   if(!shuffle&&active){await player.togglePlay();return;}
   const queue=collectionPlaybackQueue(playable,shuffle);
   player.setShuffle(false);await player.playTrackAt(queue,0);
  }catch(e){reportActionError(e,'This collection could not start. Please try again.');}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="collection-spotlight">
  <div className="collection-spotlight-copy">{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1><p className="collection-spotlight-description"><BrandCopy>{description}</BrandCopy></p>
   <div className="collection-spotlight-actions"><button type="button" className="chrome-button" disabled={busy||!playable.length} aria-label={(playing?"Pause ":active?"Resume ":"Play ")+title} onClick={()=>play(false)}>{playing?<Pause size={17} fill="currentColor" aria-hidden="true"/>:<Play size={17} fill="currentColor" aria-hidden="true"/>}{playing?"Pause":active?"Resume":"Play"}</button><button type="button" className="playlist-action" disabled={busy||playable.length<2} aria-label={"Shuffle "+title} onClick={()=>play(true)}><Shuffle size={17} aria-hidden="true"/>Shuffle</button></div>
  </div>
  {track&&<article ref={lp.ref} {...lp.handlers} className="song-menu-surface collection-song-options" onClickCapture={e=>{if(e.currentTarget.contains(e.target)&&lp.consumeLongPress()){e.preventDefault();e.stopPropagation();}}}><Link className="collection-spotlight-release" to={`/track/${track.id}`} aria-label={`View ${track.title} by ${track.artist}`}><div className="collection-spotlight-art">{cover?<img src={cover} alt="" loading="eager"/>:<Music2 size={48}/>}</div><p>{track.title}</p><span>{track.artist}</span></Link><TrackOptionsMenu track={track} anchorRef={lp.ref} openSignal={lp.signal} className="song-menu-reveal song-cover-options"/></article>}
 </section>;
}