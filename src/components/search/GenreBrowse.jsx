import AutoRecover from "@/components/AutoRecover";
import {useLongPressMenu} from '@/hooks/useLongPressMenu';
import TrackOptionsMenu from '@/components/track/TrackOptionsMenu';
import { Children, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Disc3, Pause, Play } from "lucide-react";
import Logo from "@/components/Logo";
import { reportActionError } from "@/lib/actionError";
import { summarizeGenre,genreRanking,isGenrePlayable,newestGenreDate as addedAt,genrePlayCount,pickGenreArtwork,genreShelfTarget,genreVideoPage,GENRE_VIDEO_PAGE_SIZE } from "@/lib/genreCatalogue";
import { appearsInReleaseFeeds } from "@/lib/releaseFeedVisibility";
import ReleaseList from "@/components/ReleaseList";
import { usePlayer } from "@/context/PlayerContext";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import { albumUrl, groupAlbums } from "@/lib/albumModel";
import { trackYoutubeIds, youtubeThumbnail } from "@/lib/youtubeVideo";

import { getMusicNews, selectGenreNews } from "@/lib/musicNews";
import "./genrePlayback.css";
import "./genreBrowse.css";

function Artwork({ source, className = "" }) {
  const url = useCoverUrl(source);
  const [failedUrl, setFailedUrl] = useState("");
  return url && failedUrl !== url
    ? <img src={url} alt="" loading="lazy" className={className} onError={() => setFailedUrl(url)} />
    : <div className={`grid place-items-center bg-muted ${className}`}><Disc3 aria-hidden="true" /></div>;
}

export function GenreHeader({ genre, tracks, partial=false, incompleteError=false, onBack }) {
  const player=usePlayer();
  const {count,playable,covers}=useMemo(()=>summarizeGenre(tracks),[tracks]);
  const [busy,setBusy]=useState(false),lock=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const current=playable.some(t=>t.id===player.currentTrack?.id);
  const playing=current&&player.isPlaying;
  const hue=Array.from(genre).reduce((value,char)=>(value*31+char.codePointAt(0))%360,0);
  async function playGenre(){
    if(lock.current||!playable.length)return;
    lock.current=true;setBusy(true);
    try{if(current)player.togglePlay();else{player.setShuffle(false);await player.playTrackAt(playable,0);}}
    catch(error){reportActionError(error,"This genre could not start. Please try again.");}
    finally{lock.current=false;if(alive.current)setBusy(false);}
  }
  return <header className="genre-masthead" style={{"--genre-hue":hue}}>
    <button data-navigation-circle="" type="button" onClick={onBack}
      aria-label="Back to all genres" className="genre-masthead-back"><ArrowLeft size={20}/></button>
    {covers.length>0&&<div aria-hidden="true" className={`genre-masthead-art ${covers.length===1?"is-single":""}`}>
      {covers.map((cover,index)=><Artwork key={cover} source={cover} className={`genre-hero-cover cover-${index}`}/>)}
    </div>}
    <div className="genre-masthead-copy">
      <span className="genre-masthead-kicker"><Logo width="60px" className="genre-brand-logo"/><span>Genres</span></span>
      <h1>{genre}</h1>
      {partial?<p role="status">{incompleteError?"Showing available music":"More music is loading…"}</p>:count>0?<p>{count.toLocaleString()} {count===1?"song":"songs"}</p>:<p>Explore this corner of PUBLIC.</p>}
      <button type="button" className="genre-masthead-play" aria-label={(playing?"Pause ":"Play ")+genre} disabled={busy||!playable.length} onClick={playGenre}>
        {playing?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}<span>{busy?"Starting…":playing?"Pause":"Play"}</span>
      </button>
    </div>
  </header>;
}
function GenreMixTile({mix}){
  // A still editorial composition is easier to scan and avoids running a
  // separate animated gradient in every genre playlist card.
  const covers=pickGenreArtwork(mix.tracks,2);
  return <div className="genre-mix-art" style={{"--mix-a":mix.palette[0],"--mix-b":mix.palette[1],"--mix-c":mix.palette[2]}}>
    <div className="genre-mix-cover-stack" aria-hidden="true">{covers.map((source,index)=><Artwork key={source} source={source} className={`genre-mix-cover stack-${index}`}/>)}</div>
    <Logo width="70px" className="genre-mix-logo"/>
    <div className="genre-mix-copy"><strong>{mix.artTitle||mix.title}</strong><span>{mix.tracks.length} {mix.tracks.length===1?"song":"songs"} · {mix.subtitle}</span></div>
  </div>;
}

function Shelf({ id = undefined, title, children,footer=null }) {
  const rail = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const childCount = Children.count(children);
  useEffect(() => {
    const element = rail.current;
    if (!element) return;
    let frame = 0;
    const measure = () => {
      const remaining = element.scrollWidth - element.clientWidth - element.scrollLeft;
      const start = element.scrollLeft <= 1;
      const end = remaining <= 1;
      setEdges(previous => previous.start === start && previous.end === end ? previous : { start, end });

    };
    const desktop = window.matchMedia("(min-width: 768px)");
    const observer = typeof ResizeObserver==="function"?new ResizeObserver(()=>measure()):null;
    const handleScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    const sync = () => {
      observer?.disconnect();
      element.removeEventListener("scroll", handleScroll);
      measure();
      if (desktop.matches) {
        observer?.observe(element);
        element.addEventListener("scroll", handleScroll, { passive: true });
      }
    };
    sync();
    desktop.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      desktop.removeEventListener("change", sync);
      element.removeEventListener("scroll", handleScroll);
    };
  }, [childCount]);
  const scroll = direction => {
    const element = rail.current;
    if (!element) return;
    const left = element.scrollLeft;
    const origin = element.getBoundingClientRect().left + element.clientLeft;
    const positions = Array.from(element.children, card => left + card.getBoundingClientRect().left - origin);
    const max = element.scrollWidth - element.clientWidth;
    const padding=parseFloat(getComputedStyle(element).scrollPaddingInlineStart)||0;
    const target=genreShelfTarget(positions,left,max,direction,padding);
    element.scrollTo({
      left: Math.max(0, Math.min(max, target)),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  return <section id={id} aria-label={title} className="genre-shelf min-w-0">
    <div className="genre-shelf-heading">
      <h2 className="genre-shelf-title">{title}</h2>
      {!(edges.start && edges.end) && <div className="hidden gap-2 md:flex">
        <button data-navigation-circle="" type="button" disabled={edges.start} className="genre-shelf-arrow" aria-label={`Previous ${title.toLowerCase()}`} onClick={() => scroll(-1)}><ChevronLeft size={17} /></button>
        <button data-navigation-circle="" type="button" disabled={edges.end} className="genre-shelf-arrow" aria-label={`Next ${title.toLowerCase()}`} onClick={() => scroll(1)}><ChevronRight size={17} /></button>
      </div>}
    </div>
    <div ref={rail} id={id?id+"-rail":undefined} data-horizontal-scroll="" className="genre-shelf-rail">
      {children}
    </div>
    {footer}
  </section>;
}

function CoverCard({ track=undefined,to, source, title, artist, onPlay = undefined, playing = false, wide = false }) {
  const PlaybackIcon = playing ? Pause : Play;
  const lp=useLongPressMenu(!track,{allowButtons:true});
  return <div ref={lp.ref} {...lp.handlers} onClickCapture={e=>{if(e.currentTarget.contains(e.target)&&lp.consumeLongPress()){e.preventDefault();e.stopPropagation();}}} className={`song-menu-surface genre-song-card relative shrink-0 snap-start ${wide ? "genre-video-card" : "genre-square-card"}`}>
    <Link to={to} className="genre-card-link" aria-label={wide ? `Watch ${title} by ${artist || "the artist"}` : undefined}>
      <div className="relative">
        <Artwork source={source} className={`${wide ? "aspect-video rounded-2xl" : "aspect-square rounded-xl"} w-full object-cover`} />

      </div>
      <span className={`mt-2 block truncate font-semibold ${wide ? "text-base md:text-lg" : "text-sm"}`}>{title}</span>
      <span className="block truncate text-xs text-muted-foreground">{artist}</span>
    </Link>
    {track&&<TrackOptionsMenu track={track} anchorRef={lp.ref} openSignal={lp.signal} className="song-menu-reveal song-cover-options"/>}
    {onPlay && <button type="button" onClick={onPlay} aria-label={`${playing ? "Pause" : "Play"} ${title}`}
      className="genre-play-reveal absolute left-2 top-2 grid size-11 aspect-square shrink-0 place-items-center rounded-full bg-black/65 text-white backdrop-blur hover:bg-black/85">
      <PlaybackIcon size={15} fill="currentColor" />
    </button>}
  </div>;
}

const RECENTLY_ADDED_LIMIT = 6;


export default function GenreBrowse({ genre, tracks, mixes, partial=false }) {
  const player = usePlayer();
  const [videoLimit,setVideoLimit]=useState(GENRE_VIDEO_PAGE_SIZE);
  const { popular, recent, releases, emerging, videos } = useMemo(() => {
    const popular=genreRanking(tracks).filter(isGenrePlayable);
    const recent=tracks.filter(appearsInReleaseFeeds).sort((a,b)=>addedAt(b)-addedAt(a)||String(a.id).localeCompare(String(b.id)));
    const recentlyAddedIds = new Set(recent.slice(0, RECENTLY_ADDED_LIMIT).map(track => track.id));
    const medianPlays=genrePlayCount(popular[Math.floor(popular.length/2)]);
    const emerging = recent
      .filter(track => !recentlyAddedIds.has(track.id) && genrePlayCount(track) <= medianPlays)
      .slice(0, 12);
    const videos = recent.flatMap(track => {
      const youtubeId = trackYoutubeIds(track)[0];
      const uploadedVideo = track._has_music_video || track.music_video_file_uri;
      return uploadedVideo || youtubeId
        ? [{ track, artwork: uploadedVideo ? track.cover_art_url : youtubeThumbnail(youtubeId) }]
        : [];
    });
    const releases=groupAlbums(recent).sort((a,b)=>Math.max(...b.tracks.map(addedAt))-Math.max(...a.tracks.map(addedAt))||a.title.localeCompare(b.title)).slice(0,14);
    return {popular,recent,emerging,videos,releases};
  }, [tracks]);
  const recentQueue=useMemo(()=>recent.filter(isGenrePlayable),[recent]);
  const emergingQueue=useMemo(()=>emerging.filter(isGenrePlayable),[emerging]);
  const songCard=(track,playable)=>{
    const current=player.currentTrack?.id===track.id;
    const index=playable.findIndex(item=>item.id===track.id);
    return <CoverCard key={track.id} track={track} to={`/track/${track.id}`} source={track.cover_art_url}
      title={track.title} artist={track.artist} playing={current&&player.isPlaying}
      onPlay={index>=0?()=>current?player.togglePlay():player.playTrackAt(playable,index):undefined}/>;
  };

  return <div className="genre-detail">
    {mixes.length > 0 && <Shelf id="genre-playlists" title="Genre playlists">
      {mixes.map(mix => <Link key={mix.id} className="genre-mix-card"
        to={{ search: new URLSearchParams({ genre, mix: mix.id }).toString() }} state={{genreMixEntry:true}} aria-label={`Open ${mix.title}`}>
        <GenreMixTile mix={mix}/>
      </Link>)}
    </Shelf>}
    {popular.length > 0 && <section aria-labelledby="genre-top-songs-heading" className="genre-shelf min-w-0">
      <div className="genre-shelf-heading">
        <h2 id="genre-top-songs-heading" className="text-[22px] font-bold tracking-tight md:text-2xl">Top Songs</h2>
      </div>
      <ReleaseList tracks={popular.slice(0, 16)} queue={popular} label="Top songs" />
    </section>}

    {releases.length > 0 && <Shelf title="Releases">
      {releases.map(album => <CoverCard key={album.key} to={albumUrl(album)}
        source={album.cover_art_url} title={album.title} artist={album.artist} />)}
    </Shelf>}

    {recent.length>0&&<Shelf title="Recently added">
      {recent.slice(0, RECENTLY_ADDED_LIMIT).map(track=>songCard(track,recentQueue))}
    </Shelf>}

    {emerging.length > 0 && <Shelf title="Emerging songs">
      {emerging.map(track=>songCard(track,emergingQueue))}
    </Shelf>}

    {videos.length>0&&<Shelf id="genre-videos" title="Music videos" footer={videos.length>GENRE_VIDEO_PAGE_SIZE?<div className="genre-video-more"><span role="status">{Math.min(videoLimit,videos.length)} of {videos.length} videos</span>{videoLimit<videos.length&&<button type="button" aria-controls="genre-videos-rail" onClick={()=>setVideoLimit(value=>value+GENRE_VIDEO_PAGE_SIZE)}>Show more</button>}</div>:null}>
      {genreVideoPage(videos,videoLimit).map(({ track, artwork }) => <CoverCard key={track.id} track={track} to={`/track/${track.id}#music-video`}
        source={artwork} title={track.title} artist={track.artist} wide />)}
    </Shelf>}

    {!partial&&<MusicNews genre={genre} tracks={tracks}/>}
  </div>;
}

function MusicNews({ genre, tracks }) {
  const [articles, setArticles] = useState([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    getMusicNews().then(items => {
      if (active) setArticles(items);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [attempt]);
  const stories = useMemo(() => selectGenreNews(articles, genre, tracks), [articles, genre, tracks]);

  if (failed) return <section aria-label="Music news">
    <h2 className="mb-2 text-xl font-bold tracking-tight">Music news</h2>
    <p className="text-sm text-muted-foreground">News couldn’t load.{" "}
      <AutoRecover scope="GenreBrowse.jsx10377" run={() => {
        setFailed(false);
        setAttempt(value => value + 1);
      }}/>
    </p>
  </section>;
  if (!stories.length) return null;
  return <Shelf title="Music news">
    {stories.map((story, index) => <NewsStory key={story.url} story={story} lead={index === 0} />)}
  </Shelf>;
}

function NewsStory({ story, lead = false }) {
  return <a href={story.url} target="_blank" rel="noopener noreferrer"
    className={lead
      ? "flex min-h-40 w-[88%] max-w-xl shrink-0 snap-start flex-col gap-4 rounded-2xl sm:w-[65%] lg:w-[46%] border border-border bg-gradient-to-br from-foreground/10 to-card p-5 transition-colors hover:from-foreground/15 md:p-6"
      : "flex min-h-40 w-[78%] max-w-md shrink-0 snap-start flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:bg-foreground/5 sm:w-[55%] lg:w-[36%]"}>
    <div className="min-w-0">
      <p className="break-words text-2xl font-bold leading-tight tracking-tight md:text-3xl">{story.title}</p>
      <p className="mt-3 text-sm text-muted-foreground">
        Pitchfork <span aria-hidden="true">·</span>{" "}
        <time dateTime={story.publishedAt}>
          {new Date(story.publishedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
        </time>
      </p>
    </div>
  </a>;
}
