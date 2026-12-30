import {useState} from 'react';
import OverflowText from "@/components/OverflowText";
import {useLongPressMenu} from '@/hooks/useLongPressMenu';
import { Play, Pause, Music2 } from "lucide-react";
import { Link } from "react-router-dom";
import { usePlayer } from "@/context/PlayerContext";
import { formatTime, timeAgo } from "@/lib/audio-utils";
import ArtistLinks from "@/components/ArtistLinks";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import TrackOptionsMenu from "@/components/track/TrackOptionsMenu";

/** @param {any} props */
export default function TrackRow({
  track,
  index,
  showArt = true,
  compactRelease = false,
  genreShelf = false,
  wrapTitle = false,
  albumArtist,
  albumCover,
  queue,
  queueIndex,
  positionLabel,
  hideCatalogMeta=false,
  playable=true,
}) {
  const p = usePlayer();
  const lp=useLongPressMenu(false,{allowButtons:true,songShortcuts:true});
  const play=()=>{
    if(!playable)return;
    const list=queue?.length?queue:[track];
    const position=Number.isInteger(queueIndex)&&list[queueIndex]?.id===track.id?queueIndex:list.findIndex(row=>row.id===track.id);
    if(position<0)p.playTrackAt([track],0);else p.playTrackAt(list,position);
  };
  const isCurrent = p.currentTrack?.id === track.id;
  const coverUrl = useCoverUrl(track.cover_art_url || albumCover);
  const [failedCover,setFailedCover]=useState(null);
  const displayPosition=positionLabel!==undefined?positionLabel:index!=null?index+1:"";

  return (
    <div
      data-current={isCurrent} aria-current={isCurrent?"true":undefined} data-player-tip="song-menu" ref={lp.ref} {...lp.handlers} onClickCapture={event=>{if(!event.currentTarget.contains(event.target instanceof Node ? event.target : null))return;if(lp.consumeLongPress()){event.preventDefault();event.stopPropagation();}}}
      className={`song-row song-menu-surface group ${genreShelf ? "genre-song-card genre-top-song" : ""} flex items-center gap-3 sm:gap-4 px-2.5 sm:px-3 py-3 rounded-xl hover:bg-foreground/[0.04] transition ${compactRelease ? "release-compact-row" : ""}`}
      onDoubleClick={event=>{if(!playable)return;if(event.target instanceof Element&&event.target.closest("a,button,input,select,textarea"))return;play();}}
    >
      {!genreShelf && showArt && index!=null && <span aria-hidden="true" className="song-row-position hidden md:grid place-items-center w-8 h-11 text-sm font-medium text-muted-foreground shrink-0 tabular-nums">{index+1}</span>}
      {!genreShelf && !showArt && <button type="button"
        className={`grid place-items-center w-11 h-11 text-sm font-medium text-muted-foreground shrink-0`}
        disabled={!playable} aria-keyshortcuts="Shift+F10" aria-label={isCurrent&&p.isPlaying?`Pause ${track.title||"Untitled song"}`:`Play ${track.title||"Untitled song"}`}
        onClick={()=>isCurrent?p.togglePlay():play()} onDoubleClick={e=>e.stopPropagation()}>
        {isCurrent ? (p.isPlaying?<Pause size={15}/>:<Play size={15}/>) :
          <>{displayPosition!==""&&<span className="song-row-position hidden md:block md:group-hover:hidden md:group-focus-within:hidden">{displayPosition}</span>}<Play size={15} className={displayPosition!==""?"song-row-idle-play md:hidden md:group-hover:block md:group-focus-within:block":"song-row-idle-play"}/></>}
      </button>}

      {showArt && (
        <button type="button"
          disabled={!playable} onClick={()=>isCurrent?p.togglePlay():play()} onDoubleClick={e=>e.stopPropagation()}
          aria-keyshortcuts="Shift+F10" aria-label={isCurrent&&p.isPlaying?`Pause ${track.title||"Untitled song"}`:`Play ${track.title||"Untitled song"}`}
          className="pm-track-thumb relative w-12 h-12 rounded-lg overflow-hidden bg-muted shrink-0 grid place-items-center">
          {coverUrl&&failedCover!==coverUrl ? <img src={coverUrl} alt="" loading="lazy" className="w-full h-full object-cover" onError={()=>setFailedCover(coverUrl)}/> : <Music2 size={19} aria-hidden="true" className="text-muted-foreground"/>}
          <span className={genreShelf ? "genre-play-reveal absolute grid size-8 aspect-square place-items-center rounded-full bg-black/75 text-white" : "song-row-art-play absolute bottom-1 right-1 rounded-full bg-black/75 text-white p-1"}>
            {isCurrent&&p.isPlaying?<Pause size={12}/>:<Play size={12} fill="currentColor"/>}
          </span>
        </button>
      )}

      <div className="min-w-0 flex-1">
        <Link
          title={track.title}
          to={`/track/${track.id}`}
          className={`text-sm font-medium ${wrapTitle ? "song-row-title-wrap" : "truncate"} block ${isCurrent ? "text-foreground" : ""}`}
        >
          <span className="song-row-name">{wrapTitle ? track.title||"Untitled song" : <OverflowText text={track.title||"Untitled song"}/>}</span>{compactRelease&&track.explicit&&<span className="release-row-explicit" aria-label="Explicit">E</span>}
        </Link>
        <div className="song-row-credit">{(() => {
          const artist = albumArtist || track.artist;
          if (artist) {
            return (
              <ArtistLinks artist={artist} linkClassName="text-foreground/70 hover:underline" />
            );
          }
          return (
            <Link
              to={`/profile/${track.uploader_id}`}
              className="text-xs text-foreground/70 truncate hover:underline"
            >
              {track.uploader_name || "Unknown"}
            </Link>
          );
        })()}</div>
      </div>

      {track.explicit && !compactRelease && (
        <span aria-label="Explicit" className="text-[9px] font-extrabold rounded bg-foreground/15 text-foreground/70 shrink-0 px-1">
          E
        </span>
      )}

      {!genreShelf && !hideCatalogMeta&&track.genre && (
        <span title={track.genre} className="hidden md:block max-w-[9rem] truncate text-xs text-foreground/65 px-2.5 py-1 rounded-full bg-foreground/[0.05] shrink-0">
          {track.genre}
        </span>
      )}

      {!genreShelf && !hideCatalogMeta&&track.created_date && (
        <div className="hidden lg:block text-[11px] text-foreground/65 w-16 text-right shrink-0">
          {timeAgo(track.created_date)}
        </div>
      )}

      {!genreShelf && <div className="hidden md:block text-xs text-foreground/65 w-12 text-right tabular-nums shrink-0">
        {Number.isFinite(track.duration_seconds)&&track.duration_seconds>0?formatTime(track.duration_seconds):<span aria-label="Duration unavailable" title="Duration unavailable">—</span>}
      </div>}

      <TrackOptionsMenu track={track} className="song-menu-reveal" openSignal={lp.signal} anchorRef={lp.ref}/>
    </div>
  );
}
