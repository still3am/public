import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Disc3, Play } from "lucide-react";
import TrackRow from "@/components/TrackRow";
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

const addedAt = track => Date.parse(track.published_at || track.created_date || "") || 0;

export default function GenreBrowse({ tracks }) {
  const player = usePlayer();
  const [visibleCount, setVisibleCount] = useState(18);
  const { popular, recent, releases } = useMemo(() => {
    const popular = [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0) || addedAt(b) - addedAt(a));
    const recent = [...tracks].sort((a, b) => addedAt(b) - addedAt(a));
    return { popular, recent, releases: groupAlbums(recent).slice(0, 14) };
  }, [tracks]);
  const featured = popular.filter(track => track.cover_art_url).slice(0, 5);
  if (!featured.length) featured.push(popular[0]);

  return <div className="min-w-0 space-y-8 pb-8">
    <Shelf title="Featured">
      {featured.map((track, index) => <article key={track.id} className="relative w-[87%] max-w-xl shrink-0 snap-start overflow-hidden rounded-[22px] border border-border bg-card sm:w-[65%] lg:w-[48%]">
        <Artwork source={track.cover_art_url} className="aspect-[1.9] w-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black via-black/85 to-transparent px-4 pb-4 pt-12 text-white md:px-5">
          <div className="min-w-0">
            <Link to={`/track/${track.id}`} className="block truncate text-lg font-bold md:text-2xl">{track.title}</Link>
            <p className="truncate text-sm text-white/80">{track.artist}</p>
          </div>
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/30 bg-white/20 backdrop-blur" aria-label={`Play ${track.title}`} onClick={() => player.playTrackAt(featured, index)}><Play size={17} fill="currentColor" /></button>
        </div>
      </article>)}
    </Shelf>

    {releases.length > 0 && <Shelf title="Releases">
      {releases.map(album => <Link key={album.key} to={albumUrl(album)} className="w-[42%] max-w-52 shrink-0 snap-start sm:w-[27%] lg:w-[18%]">
        <Artwork source={album.cover_art_url} className="aspect-square w-full rounded-xl border border-border object-cover" />
        <span className="mt-2 block truncate text-sm font-semibold">{album.title}</span>
        <span className="block truncate text-xs text-muted-foreground">{album.artist}</span>
      </Link>)}
    </Shelf>}

    <section aria-label="Recently added">
      <h2 className="mb-3 text-xl font-bold tracking-tight">Recently added</h2>
      <div className="grid gap-x-5 md:grid-cols-2">
        {recent.slice(0, Math.min(6, recent.length)).map((track, index) =>
          <TrackRow key={track.id} track={track} index={index} queue={recent} queueIndex={index} />)}
      </div>
    </section>

    {recent.length > 6 && <section aria-label="More songs">
      <h2 className="mb-3 text-xl font-bold tracking-tight">More songs</h2>
      <div className="grid gap-x-5 md:grid-cols-2">
        {recent.slice(6, visibleCount).map((track, index) =>
          <TrackRow key={track.id} track={track} index={index + 6} queue={recent} queueIndex={index + 6} />)}
      </div>
      {visibleCount < recent.length && <button type="button" className="playlist-action mt-4" onClick={() => setVisibleCount(count => count + 24)}>Show more songs</button>}
    </section>}
  </div>;
}
