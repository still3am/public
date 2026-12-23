import AutoRecover from "@/components/AutoRecover";
import {useLongPressMenu} from '@/hooks/useLongPressMenu';
import TrackOptionsMenu from '@/components/track/TrackOptionsMenu';
import { Children, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Disc3, Pause, Play } from "lucide-react";
import { MixArt } from "@/components/home/MadeForYou";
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

export function GenreHeader({ genre, tracks, onBack }) {
  const cover = tracks.find(track => track.cover_art_url)?.cover_art_url;
  const hue = Array.from(genre).reduce((value, char) => (value * 31 + char.codePointAt(0)) % 360, 0);

  return <header className="genre-masthead" style={{ "--genre-hue": hue }}>
    {cover && <div aria-hidden="true" className="genre-masthead-cover"><Artwork source={cover} /></div>}
    <button data-navigation-circle="" type="button" onClick={onBack}
      aria-label="Back to all genres" className="genre-masthead-back">
      <ArrowLeft size={20} />
    </button>
    <h1>{genre}</h1>
  </header>;
}

function Shelf({ id = undefined, title, children }) {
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
    const observer = new ResizeObserver(() => measure());
    const handleScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    const sync = () => {
      observer.disconnect();
      element.removeEventListener("scroll", handleScroll);
      if (desktop.matches) {
        measure();
        observer.observe(element);
        element.addEventListener("scroll", handleScroll, { passive: true });
      }
    };
    sync();
    desktop.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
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
    const target = direction > 0
      ? (positions.find(position => position > left + 2) ?? max)
      : (positions.findLast(position => position < left - 2) ?? 0);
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
    <div ref={rail} data-horizontal-scroll="" className="genre-shelf-rail">
      {children}
    </div>
  </section>;
}

function CoverCard({ track=undefined,to, source, title, artist, onPlay = undefined, playing = false, wide = false }) {
  const PlaybackIcon = playing ? Pause : Play;
  const lp=useLongPressMenu(!track,{allowButtons:true});
  return <div ref={lp.ref} {...lp.handlers} onClickCapture={e=>{if(e.currentTarget.contains(e.target)&&lp.consumeLongPress()){e.preventDefault();e.stopPropagation();}}} className={`song-menu-surface genre-song-card relative shrink-0 snap-start ${wide ? "w-[94%] md:w-[72%] lg:w-[66%]" : "genre-square-card"}`}>
    <Link to={to} className="genre-card-link" aria-label={wide ? `Watch ${title} by ${artist || "the artist"}` : undefined}>
      <div className="relative">
        <Artwork source={source} className={`${wide ? "aspect-video rounded-2xl" : "aspect-square rounded-xl"} w-full object-cover`} />

      </div>
      <span className={`mt-2 block truncate font-semibold ${wide ? "text-base md:text-lg" : "text-sm"}`}>{title}</span>
      <span className="block truncate text-xs text-muted-foreground">{artist}</span>
    </Link>
    {track&&<TrackOptionsMenu track={track} anchorRef={lp.ref} openSignal={lp.signal} className="song-menu-reveal song-cover-options"/>}
    {onPlay && <button type="button" onClick={onPlay} aria-label={`${playing ? "Pause" : "Play"} ${title}`}
      className="genre-play-reveal absolute left-2 top-2 grid size-10 aspect-square shrink-0 place-items-center rounded-full bg-black/65 text-white backdrop-blur hover:bg-black/85">
      <PlaybackIcon size={15} fill="currentColor" />
    </button>}
  </div>;
}

const RECENTLY_ADDED_LIMIT = 6;
const addedAt = track => Date.parse(track.published_at || track.created_date || "") || 0;

export default function GenreBrowse({ genre, tracks, mixes }) {
  const player = usePlayer();
  const { popular, recent, releases, emerging, videos } = useMemo(() => {
    const popular = [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0) || addedAt(b) - addedAt(a));
    const recent = [...tracks].sort((a, b) => addedAt(b) - addedAt(a));
    const recentlyAddedIds = new Set(recent.slice(0, RECENTLY_ADDED_LIMIT).map(track => track.id));
    const medianPlays = popular[Math.floor(popular.length / 2)]?.play_count || 0;
    const emerging = recent
      .filter(track => !recentlyAddedIds.has(track.id) && (track.play_count || 0) <= medianPlays)
      .slice(0, 12);
    const videos = recent.flatMap(track => {
      const youtubeId = trackYoutubeIds(track)[0];
      const uploadedVideo = track._has_music_video || track.music_video_file_uri;
      return uploadedVideo || youtubeId
        ? [{ track, artwork: uploadedVideo ? track.cover_art_url : youtubeThumbnail(youtubeId) }]
        : [];
    });
    return { popular, recent, emerging, videos, releases: groupAlbums(recent).slice(0, 14) };
  }, [tracks]);
  const songCard = (track, queue, index) => {
    const current = player.currentTrack?.id === track.id;
    return <CoverCard key={track.id} track={track} to={`/track/${track.id}`} source={track.cover_art_url}
      title={track.title} artist={track.artist} playing={current && player.isPlaying}
      onPlay={() => current ? player.togglePlay() : player.playTrackAt(queue, index)} />;
  };

  return <div className="genre-detail">
    {mixes.length > 0 && <Shelf id="genre-playlists" title="Genre playlists">
      {mixes.map(mix => <Link key={mix.id} className="personal-mix-card"
        to={{ search: new URLSearchParams({ genre, mix: mix.id }).toString() }} aria-label={`Open ${mix.title}`}>
        <MixArt mix={mix} />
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

    <Shelf title="Recently added">
      {recent.slice(0, RECENTLY_ADDED_LIMIT).map((track, index) => songCard(track, recent, index))}
    </Shelf>

    {emerging.length > 0 && <Shelf title="Emerging songs">
      {emerging.map((track, index) => songCard(track, emerging, index))}
    </Shelf>}

    {videos.length > 0 && <Shelf id="genre-videos" title="Music videos">
      {videos.map(({ track, artwork }) => <CoverCard key={track.id} track={track} to={`/track/${track.id}#music-video`}
        source={artwork} title={track.title} artist={track.artist} wide />)}
    </Shelf>}

    <MusicNews genre={genre} tracks={tracks} />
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
