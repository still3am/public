import {ReleaseLoading} from "@/components/ContentSkeleton";
import {BrandMark} from '@/components/Logo';
import ArtistMusicVideos from "@/components/ArtistMusicVideos";
import { useColorPalette } from "@/hooks/useColorPalette";
import ArtistCatalogInfo from '@/components/ArtistCatalogInfo';
import ArtistAliases from "@/components/ArtistAliases";
import ArtistAlbums from "@/components/ArtistAlbums";
import ArtistSimilarCard from "@/components/ArtistSimilarCard";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { shareLink } from "@/lib/shareLink";
import "./artist-editorial.css";
import "./artist-sections.css";
import "./release-polish.css";
import ArtistReleaseFollow from "@/components/ArtistReleaseFollow";
import ScrollShelf from "@/components/ScrollShelf";
import LoadError from '@/components/LoadError';
import { useRef, useCallback } from 'react';
import {createArtistPageSession} from "@/lib/artistPageSession";
import {useUnpublishedSync} from "@/hooks/useUnpublishedSync";
import { useEffect, useState, useMemo } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { getArtists, getPublishedTracks } from "@/lib/catalogCache";
import {rankSimilarArtists} from "@/lib/similarArtists";
import {withReadTimeout} from "@/lib/readTimeout";
import { artistTrackRole } from "@/lib/artistTrackRole";
import { fetchArtistTracks } from "@/lib/artistTracks";
import SafetyControls from '@/components/SafetyControls';
import TrackCard from "@/components/TrackCard";
import PullToRefresh from "@/components/PullToRefresh";
import ArtistNameEditor from "@/components/ArtistNameEditor";
import TrackRow from "@/components/TrackRow";
import LibraryButton from "@/components/LibraryButton";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/lib/AuthContext";
import {useSafety} from "@/context/SafetyContext";
import {playableReleaseTrack} from "@/lib/albumDetailModel";
import { useToast } from "@/components/ui/use-toast";
import {
  ChevronLeft,
  ChevronRight,
  MoreHorizontal, Share2, Shuffle, Info,
  Music,
  Mic2,
  Globe,
  Calendar,
  Users,
  MapPin,
  Disc3,
  Headphones,
  Play, Pause,
  ExternalLink } from
"lucide-react";

function safeUrl(u) {
  if (!u) return undefined;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ?
    parsed.href :
    undefined;
  } catch {
    return undefined;
  }
}

const mkSocial = (url, icon, label) => {
  const href = safeUrl(url);
  return href ? { href, icon, label } : null;
};

function ArtistArtwork({ source, className }) {
  const url = useCoverUrl(source);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return url && !failed ? <img src={url} alt="" className={className} onError={() => setFailed(true)} /> : <div aria-hidden="true" className={className + " artist-art-fallback"}><Mic2 size={36} /></div>;
}

function ArtistHeroBackdrop({ source }) {
  const cover = useCoverUrl(source);
  const palette = useColorPalette(cover);
  return <div className="artist-hero-backdrop" style={{ '--artist-tone': palette[0] }}>
    <ArtistArtwork source={source} className="artist-hero-image" />
    <div className="artist-hero-shade" />
  </div>;
}

/** @param {any} props */
function Pill({ icon: Icon, children }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-foreground/55 bg-foreground/[0.05] rounded-full px-2.5 py-1">
      {Icon && <Icon size={12} />}
      <span className="truncate max-w-[160px]">{children}</span>
    </span>);

}

/** @param {any} props */
function SocialChip({ href, icon: Icon, label }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground/70 hover:text-foreground bg-foreground/[0.05] hover:bg-foreground/[0.09] rounded-full px-3 py-1.5 transition active:scale-95">
      
      <Icon size={13} /> {label}
      <ExternalLink size={10} className="text-foreground/35" />
    </a>);

}

/** @param {any} props */
function SectionTitle({ icon: Icon, children, right }) {
  return (
    <div className="artist-section-heading flex items-center justify-between gap-3 mb-3">
      <h2 className="text-base md:text-lg font-extrabold tracking-tight flex items-center gap-2">
        <Icon size={17} className="text-foreground/60 hidden" />
        {children}
      </h2>
      {right}
    </div>);

}

/** @param {any} props */
export default function PublicRecords({ id: propId, fallbackArtist = null }) {
  const { id: paramId } = useParams();
  const id = propId || paramId;
  const nav = useNavigate();
  const { toast } = useToast();
  const p = usePlayer();
  const {user}=useAuth(),{blocked}=useSafety();
  const scope=JSON.stringify([id??null,fallbackArtist?.name??null,user?.id??null,user?.show_explicit??null,user?.adult_confirmed??null,!!user?.disabled,!!user?.is_blocked,[...blocked].sort()]);
  const scopeRef=useRef(scope);scopeRef.current=scope;
  const pageSession=useRef(null),similarEpoch=useRef(0);
  const [loadedScope,setLoadedScope]=useState(null);
  const [artist, setArtist] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [similarArtists, setSimilarArtists] = useState([]);
  useEffect(() => {
    let active = true;
    const epoch=similarEpoch.current;
    setSimilarArtists([]);
    if(loadedScope!==scope||!artist?.name||!tracks.length)return;
    withReadTimeout(Promise.all([getArtists(),getPublishedTracks()]),30000).then(([artists,catalog])=>{
      if(active&&scopeRef.current===scope&&similarEpoch.current===epoch)setSimilarArtists(rankSimilarArtists({target:artist.name,tracks,artists,catalog,blocked}));
    }).catch(() => {});
    return () => {active = false;};
  }, [scope,loadedScope,artist?.name,tracks,blocked]);
  const [loading, setLoading] = useState(true);
  const [songsExpanded, setSongsExpanded] = useState(false);
  const songPreviewLimit = 6;
  const mainTracks = useMemo(() => tracks.filter((track) => artistTrackRole(track, artist?.name) === "lead"), [tracks, artist?.name]);
  const appearanceTracks = useMemo(() => tracks.filter((track) => artistTrackRole(track, artist?.name) === "appearance"), [tracks, artist?.name]);
  const visibleTracks = useMemo(() => [...mainTracks].sort((a, b) => (Date.parse(b.created_date) || 0) - (Date.parse(a.created_date) || 0)), [mainTracks]);

  const topCover=useMemo(()=>[...tracks].sort((a,b)=>(b.play_count||0)-(a.play_count||0)).find(t=>t.cover_art_url)?.cover_art_url,[tracks]);
  const playableLead=useMemo(()=>mainTracks.filter(playableReleaseTrack),[mainTracks]);
  const playableAppearances=useMemo(()=>appearanceTracks.filter(playableReleaseTrack),[appearanceTracks]);
  const latestTrack=useMemo(()=>[...playableLead].sort((a,b)=>(Date.parse(b.created_date)||0)-(Date.parse(a.created_date)||0))[0],[playableLead]);
  const topQueue=useMemo(()=>[...playableLead].sort((a,b)=>(b.play_count||0)-(a.play_count||0)),[playableLead]);
  const topTracks=useMemo(()=>topQueue.slice(0,5),[topQueue]);
  const playableVisible=useMemo(()=>visibleTracks.filter(playableReleaseTrack),[visibleTracks]);
  const queuePositions=useMemo(()=>new Map(playableVisible.map((track,index)=>[track.id,index])),[playableVisible]);
  const artistQueue=playableLead.length?playableLead:playableAppearances;
  const queuedIds=useMemo(()=>new Set(p.queue?.map(track=>track.id)),[p.queue]);
  const playbackLock=useRef(null),[busyScope,setBusyScope]=useState(null);
  const playbackBusy=busyScope===scope;
  function lockPlayback(){if(playbackLock.current?.scope===scope)return null;const token={scope};playbackLock.current=token;setBusyScope(scope);return token;}
  function unlockPlayback(token){if(playbackLock.current===token){playbackLock.current=null;setBusyScope(null);}}
  const [loadError,setLoadError]=useState(false),[tracksReady,setTracksReady]=useState(false);
  const load=useCallback(()=>pageSession.current?.load(true)??Promise.resolve(false),[]);
  const patchArtist=useCallback(update=>pageSession.current?.patchArtist(update),[]);
  useUnpublishedSync(useCallback(trackId=>{
    similarEpoch.current++;setSimilarArtists([]);
    pageSession.current?.remove(trackId);
  },[]));
  useEffect(()=>{
    setLoadedScope(null);setArtist(null);setTracks([]);setSongsExpanded(false);setSimilarArtists([]);
    const current=()=>scopeRef.current===scope;
    const session=createArtistPageSession({
      isCurrent:current,isAvailable:()=>!document.hidden&&navigator.onLine!==false,
      fetchArtist:()=>fallbackArtist||withReadTimeout(base44.entities.Artist.get(id)),
      fetchTracks:async(name,active)=>(await withReadTimeout(fetchArtistTracks(name,active),20000)).filter(track=>!blocked.has(track.uploader_id)),
      notify:next=>{setArtist(next.artist);setTracks(next.tracks);setLoading(next.loading);setLoadError(next.error);setTracksReady(next.tracksReady);setLoadedScope(scope);}
    });
    pageSession.current=session;void session.load();
    const invalidate=()=>{similarEpoch.current++;setSimilarArtists([]);void session.invalidate();};
    const clear=()=>{similarEpoch.current++;setSimilarArtists([]);session.clear();};
    const recover=()=>{void session.reconnect();};
    window.addEventListener("catalog:invalidate",invalidate);window.addEventListener("account:cleared",clear);
    window.addEventListener("online",recover);document.addEventListener("visibilitychange",recover);
    return()=>{session.dispose();if(pageSession.current===session)pageSession.current=null;
      window.removeEventListener("catalog:invalidate",invalidate);window.removeEventListener("account:cleared",clear);
      window.removeEventListener("online",recover);document.removeEventListener("visibilitychange",recover);};
  },[scope,blocked]);

  if(loadedScope!==scope)return <ReleaseLoading label="Loading artist…" backTo="/records" backLabel="Public Records" portrait/>;
  if (loadError && !artist) return <LoadError onRetry={load} />;
  if (loading && !artist) return <ReleaseLoading label="Loading artist…" backTo="/records" backLabel="Public Records" portrait/>;

  if (!artist) {
    return (
      <div className="max-w-md mx-auto py-24 px-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-foreground/[0.06] grid place-items-center mx-auto mb-4">
          <Mic2 size={28} className="text-foreground/40" />
        </div>
        <h2 className="text-xl font-extrabold tracking-tight mb-1">Artist not found</h2>
        <p className="text-sm text-foreground/50">This <BrandMark/> Record doesn’t exist or was removed.</p>
      </div>);

  }

  const socials = [
  mkSocial(artist.website, Globe, "Website"),
  mkSocial(artist.spotify_url, Disc3, "Spotify"),
  mkSocial(artist.soundcloud_url, Headphones, "SoundCloud"),
  artist.instagram && {
    href: `https://instagram.com/${artist.instagram.replace(/^@/, "")}`,
    icon: Globe,
    label: artist.instagram
  }].
  filter(Boolean);

  const meta = [
  artist.location && { icon: MapPin, label: artist.location },
  artist.formed_year && { icon: Calendar, label: artist.formed_year },
  artist.members && { icon: Users, label: artist.members }].
  filter(Boolean);

  const artistActive=artistQueue.length>0&&p.queue?.length===artistQueue.length&&queuedIds.size===artistQueue.length&&artistQueue.every(track=>queuedIds.has(track.id))&&queuedIds.has(p.currentTrack?.id)&&artistQueue.some(track=>track.id===p.currentTrack?.id);
  const artistPlaying = artistActive && p.isPlaying;
  const playAll = async () => {
    if(!artistQueue.length)return;const token=lockPlayback();if(!token)return;
    try {
      if (artistActive) await p.togglePlay();
      else {p.setShuffle(false);await p.playTrackAt(artistQueue);}
    } catch {toast({ title: "This artist’s music could not start. Please retry.", variant: "destructive" });}
    finally{unlockPlayback(token);}
  };
  async function shuffleArtist() {
    if(artistQueue.length<2)return;const token=lockPlayback();if(!token)return;
    const queue = [...artistQueue];
    for (let i = queue.length - 1; i > 0; i--) {const j = Math.floor(Math.random() * (i + 1));[queue[i], queue[j]] = [queue[j], queue[i]];}
    try {p.setShuffle(false);await p.playTrackAt(queue, 0);} catch {toast({ title: "This artist’s music could not start. Please retry.", variant: "destructive" });}finally{unlockPlayback(token);}
  }
  async function shareArtist() {
    try {const result = await shareLink({ title: artist.name + " on PUBLIC", url: window.location.origin + (id ? "/records/" + encodeURIComponent(id) : "/artist?name=" + encodeURIComponent(artist.name)) });if (result === "copied") toast({ title: "Artist link copied" });}
    catch {toast({ title: "This artist link could not be shared. Please retry.", variant: "destructive" });}
  }
  const hasAbout = !!(artist.bio || meta.length || socials.length || artist.history_text || tracks.some((track) => track.genre) || artist.name);
  const aboutArtist = () => document.getElementById("artist-about")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

  return (
    <PullToRefresh onRefresh={load}>
      <div className="artist-page artist-editorial artist-redesigned artist-sections-v2 mx-auto pb-12">
        {loadError && <LoadError message="This artist page couldn’t refresh." onRetry={load} />}
        <section className="artist-hero">
          <ArtistHeroBackdrop source={artist.cover_art_url || artist.avatar_url || topCover} />
          <button data-navigation-circle="" onClick={() => window.history.state?.idx > 0 ? nav(-1) : nav("/search")} className="artist-back" aria-label="Back"><ChevronLeft size={25} /></button>
          <div className="artist-hero-actions">
            <ArtistReleaseFollow key={(user?.id || "guest") + ":" + artist.name} name={artist.name} variant="pill" />
            <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="artist-more-button" aria-label={"More options for " + artist.name}><MoreHorizontal size={25} /></button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={10} className="rounded-2xl p-2 min-w-[220px]">
                <DropdownMenuItem className="min-h-11 rounded-xl" onSelect={shareArtist}><Share2 />Share artist</DropdownMenuItem>
                <DropdownMenuItem className="min-h-11 rounded-xl" disabled={playbackBusy||artistQueue.length<2} onSelect={shuffleArtist}><Shuffle />Shuffle songs</DropdownMenuItem>
                <DropdownMenuItem className="min-h-11 rounded-xl" disabled={!hasAbout} onSelect={aboutArtist}><Info />About {artist.name}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="artist-hero-bottom">
            <div className="artist-hero-name min-w-0">
              <ArtistNameEditor artist={artist} canEdit={!!user && !!id} onSaved={(name) => patchArtist((prev) => ({ ...prev, name }))} />
              <p className="artist-track-count">{!tracksReady?(loading?"Loading music…":"Music unavailable"):mainTracks.length+" "+(mainTracks.length===1?"song":"songs")+(appearanceTracks.length?" · "+appearanceTracks.length+" appearances":"")}</p>
            </div>
            {artistQueue.length>0&&<div className="artist-playback-actions">
              <button type="button" onClick={playAll} disabled={playbackBusy} aria-busy={playbackBusy} className="artist-play" aria-label={(artistPlaying ? "Pause " : "Play ") + artist.name}>{artistPlaying ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}<span>{artistPlaying ? "Pause" : "Play"}</span></button>
              <button type="button" onClick={shuffleArtist} className="artist-shuffle" disabled={playbackBusy||artistQueue.length<2} aria-label={"Shuffle " + artist.name}><Shuffle size={20} /><span>Shuffle</span></button>
            </div>}
          </div>
        </section>

        <div className="artist-feature-grid">
        {latestTrack && <section className="artist-latest">
          <SectionTitle icon={Disc3}>Featured song</SectionTitle>
          <div className="artist-feature-card">
          <ArtistArtwork source={latestTrack.cover_art_url} className="artist-feature-background" />
          <div className="artist-feature-shade" aria-hidden="true" />
          <button className="artist-latest-cover" onClick={() => {if (p.currentTrack?.id === latestTrack.id) p.togglePlay();else p.playTrackAt(playableLead,playableLead.findIndex(track=>track.id===latestTrack.id));}} aria-label={(p.currentTrack?.id === latestTrack.id && p.isPlaying ? "Pause " : "Play ") + latestTrack.title}><span className="artist-feature-play" aria-hidden="true">{p.currentTrack?.id === latestTrack.id && p.isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</span></button>
          <div className="artist-feature-copy min-w-0 flex-1">
            <Link to={"/track/" + latestTrack.id} className="artist-latest-title">{latestTrack.title}</Link>
            <div className="artist-feature-save"><LibraryButton track={latestTrack} label className="artist-feature-library-button" /></div>
          </div>
          </div>
        </section>}

        {topTracks.length > 0 && <section id="artist-top-songs" className="artist-top-songs">
          <SectionTitle icon={Music} right={<button className="text-xs text-muted-foreground px-2 py-2" onClick={() => {setSongsExpanded(true);requestAnimationFrame(() => document.getElementById("artist-discography")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));}}>All songs <ChevronRight size={14} className="inline" /></button>}>Top Songs</SectionTitle>
          <div className="artist-top-list" aria-label="Artist top songs">{topTracks.map((track, index) => <TrackRow key={track.id} track={track} index={index} wrapTitle queue={topQueue} queueIndex={index} />)}</div>
        </section>}

        </div>
        {tracksReady&&<section className="artist-albums" aria-label="Artist albums"><ArtistAlbums tracks={mainTracks} artistName={artist.name}/></section>}
        <ArtistMusicVideos key={scope} tracks={tracks}/>
        {/* Discography */}
        <section id="artist-discography" className="artist-discography mb-8">
          <SectionTitle icon={Disc3} right={
          <span className="artist-section-count">
              {!tracksReady?"":mainTracks.length+" "+(mainTracks.length===1?"song":"songs")}
            </span>
          }>
            Songs
          </SectionTitle>
          
          {!tracksReady?<p role="status" className="text-sm text-muted-foreground py-8">{loading?"Loading songs…":"Songs couldn’t refresh. Try again when connected."}</p>:mainTracks.length === 0 ?
          <div className="rounded-2xl border border-dashed border-border py-10 text-center px-6">
              <Music size={22} className="text-foreground/35 mx-auto mb-2" />
              <p className="text-sm text-foreground/50">No lead-artist songs are listed yet. Featured songs are shown in Appears On.</p>
            </div> :

          <div>
          <div id="artist-song-grid" className="artist-catalog-list">
              {(songsExpanded ? visibleTracks : visibleTracks.slice(0, songPreviewLimit)).map((track, index) =>
                <TrackRow key={track.id} track={track} index={index} wrapTitle playable={playableReleaseTrack(track)} queue={playableVisible} queueIndex={queuePositions.get(track.id)??-1}/>
              )}
            </div>
          </div>
          }
          {visibleTracks.length > songPreviewLimit && <div className="artist-song-pagination flex items-center justify-between gap-3 mt-5">
            <span className="text-xs text-muted-foreground">{songsExpanded ? visibleTracks.length : songPreviewLimit} of {visibleTracks.length} songs</span>
            <button type="button" aria-expanded={songsExpanded} aria-controls="artist-song-grid" className="playlist-action px-4 py-2.5 text-sm" onClick={() => {
              setSongsExpanded((value) => !value);
              if (songsExpanded) requestAnimationFrame(() => document.getElementById("artist-discography")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
            }}>{songsExpanded ? "Show less" : "Show all songs"}</button>
          </div>}
        </section>
        {playableAppearances.length>0&&<section id="artist-appearances" className="artist-appears-on">
          <SectionTitle icon={Disc3}>Appears On</SectionTitle>
          <ScrollShelf className="home-card-shelf flex gap-3 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory" label="Featured appearances">
            {playableAppearances.map(track=><div className="home-shelf-card snap-start shrink-0" key={track.id}><TrackCard track={track} queue={playableAppearances}/></div>)}
          </ScrollShelf>
        </section>}
        {hasAbout && <section id="artist-about" className="artist-about">
          <SectionTitle icon={Mic2}>About {artist.name}</SectionTitle>
          <div className="artist-about-layout" data-portrait={!!(artist.avatar_url || artist.cover_art_url)}>
          {(artist.avatar_url || artist.cover_art_url) && <div className="artist-about-portrait"><ArtistArtwork source={artist.avatar_url || artist.cover_art_url} className="artist-about-image" /></div>}
          <div className="artist-about-content">
          <ArtistAliases artist={artist} onSaved={(aliases) => patchArtist((previous) => ({ ...previous, aliases }))} />
          <ArtistCatalogInfo key={artist.id || artist.name} artist={{...artist,catalogGenres:[...new Set(tracks.map(t=>t.genre).filter(g=>g&&g!=="Other"))].slice(0,4).join(" · ")}}/>
          {socials.length > 0 && <div className="artist-about-links flex flex-wrap gap-2 mt-4">{socials.map((s, i) => <SocialChip key={i} href={s.href} icon={s.icon} label={s.label} />)}</div>}
          </div>
          </div>
        </section>}
        {similarArtists.length > 0 && <section className="artist-similar">
          <SectionTitle icon={Users}>Similar Artists</SectionTitle>
          {similarArtists.length > 0 && <ScrollShelf className="artist-similar-list" label="Similar artists" dragScroll>
            {similarArtists.map((candidate) => <ArtistSimilarCard key={candidate.id} artist={candidate} />)}
          </ScrollShelf>}
        </section>}
        {id && <SafetyControls type="artist" id={id} label="artist page" />}
      </div>
    </PullToRefresh>);

}