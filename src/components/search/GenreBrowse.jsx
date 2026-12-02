import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Disc3, Pause, Play } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import { albumUrl, groupAlbums } from "@/lib/albumModel";

function Artwork({ source, className = "" }) {
  const url = useCoverUrl(source);
  const [failedUrl, setFailedUrl] = useState("");
  return url && failedUrl !== url
    ? <img src={url} alt="" loading="lazy" className={className} onError={() => setFailedUrl(url)} />
    : <div className={`grid place-items-center bg-muted ${className}`}><Disc3 aria-hidden="true" /></div>;
}

function Shelf({ title, children }) {
  const rail = useRef(null);
  const scroll = direction => rail.current?.scrollBy({
    left: direction * rail.current.clientWidth * .8,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
  });
  return <section aria-label={title} className="min-w-0">
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      <div className="hidden gap-2 md:flex">
        <button type="button" className="rounded-full border border-border p-2 hover:bg-muted" aria-label={`Previous ${title.toLowerCase()}`} onClick={() => scroll(-1)}><ChevronLeft size={17} /></button>
        <button type="button" className="rounded-full border border-border p-2 hover:bg-muted" aria-label={`Next ${title.toLowerCase()}`} onClick={() => scroll(1)}><ChevronRight size={17} /></button>
      </div>
    </div>
    <div ref={rail} data-horizontal-scroll="" className="flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto pb-2 md:gap-4">
      {children}
    </div>
  </section>;
}

function CoverCard({ to, source, title, artist, onPlay, playing }) {
  const PlaybackIcon = playing ? Pause : Play;
  return <div className="relative w-[42%] max-w-52 shrink-0 snap-start sm:w-[27%] lg:w-[18%]">
    <Link to={to} className="block">
      <Artwork source={source} className="aspect-square w-full rounded-xl border border-border object-cover" />
      <span className="mt-2 block truncate text-sm font-semibold">{title}</span>
      <span className="block truncate text-xs text-muted-foreground">{artist}</span>
    </Link>
    {onPlay && <button type="button" onClick={onPlay} aria-label={`${playing ? "Pause" : "Play"} ${title}`}
      className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-black/65 text-white backdrop-blur hover:bg-black/85">
      <PlaybackIcon size={15} fill="currentColor" />
    </button>}
  </div>;
}

const addedAt = track => Date.parse(track.published_at || track.created_date || "") || 0;

export default function GenreBrowse({ tracks }) {
  const player = usePlayer();
  const [visibleCount, setVisibleCount] = useState(18);
  const { popular, recent, releases } = useMemo(() => {
    const popular = [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0) || addedAt(b) - addedAt(a));
    const recent = [...tracks].sort((a, b) => addedAt(b) - addedAt(a));
    return { popular, recent, releases: groupAlbums(recent).slice(0, 14) };
  }, [tracks]);
  const withArtwork = popular.filter(track => track.cover_art_url).slice(0, 5);
  const featured = withArtwork.length ? withArtwork : popular.slice(0, 1);
  const songCard = (track, queue, index) => {
    const current = player.currentTrack?.id === track.id;
    return <CoverCard key={track.id} to={`/track/${track.id}`} source={track.cover_art_url}
      title={track.title} artist={track.artist} playing={current && player.isPlaying}
      onPlay={() => current ? player.togglePlay() : player.playTrackAt(queue, index)} />;
  };

  return <div className="min-w-0 space-y-8 pb-8">
    <Shelf title="Featured">
      {featured.map((track, index) => {
        const current = player.currentTrack?.id === track.id;
        const playing = current && player.isPlaying;
        const PlaybackIcon = playing ? Pause : Play;
        return <article key={track.id} className="relative w-[87%] max-w-xl shrink-0 snap-start overflow-hidden rounded-[22px] border border-border bg-card sm:w-[65%] lg:w-[48%]">
          <Artwork source={track.cover_art_url} className="aspect-[1.9] w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black via-black/85 to-transparent px-4 pb-4 pt-12 text-white md:px-5">
            <div className="min-w-0">
              <Link to={`/track/${track.id}`} className="block truncate text-lg font-bold md:text-2xl">{track.title}</Link>
              <p className="truncate text-sm text-white/80">{track.artist}</p>
            </div>
            <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/30 bg-white/20 backdrop-blur"
              aria-label={`${playing ? "Pause" : "Play"} ${track.title}`}
              onClick={() => current ? player.togglePlay() : player.playTrackAt(featured, index)}>
              <PlaybackIcon size={17} fill="currentColor" />
            </button>
          </div>
        </article>;
      })}
    </Shelf>

    {releases.length > 0 && <Shelf title="Releases">
      {releases.map(album => <CoverCard key={album.key} to={albumUrl(album)}
        source={album.cover_art_url} title={album.title} artist={album.artist} />)}
    </Shelf>}

    <Shelf title="Recently added">
      {recent.slice(0, 6).map((track, index) => songCard(track, recent, index))}
    </Shelf>

    {recent.length > 6 && <div>
      <Shelf title="More songs">
        {recent.slice(6, visibleCount).map((track, index) => songCard(track, recent, index + 6))}
      </Shelf>
      {visibleCount < recent.length && <button type="button" className="playlist-action mt-4" onClick={() => setVisibleCount(count => count + 24)}>Show more songs</button>}
    </div>}
  </div>;
}
