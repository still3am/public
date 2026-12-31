import {ReleaseLoading} from "@/components/ContentSkeleton";
import ArtworkViewer from "@/components/ArtworkViewer";
import SongCatalogInfo from '@/components/SongCatalogInfo';
import {knownGenre,releaseYear} from "@/lib/trackFacts";
import TrackCatalogLyrics from '@/components/TrackCatalogLyrics';
import {loadTrackPage} from "@/lib/trackPageLoad";
import {withReadTimeout} from "@/lib/readTimeout";
import TrackMusicVideo from "@/components/TrackMusicVideo";
import { isYoutubeVideoId } from "@/lib/youtubeVideo";
import "./track-editorial.css";
import "./release-polish.css";
import { shareTrack } from "@/lib/shareTrack";
import { prepareTrackShare } from "@/lib/trackShareUrl";
import { getPublishedTracks } from "@/lib/catalogCache";
import { splitArtistNames } from "@/lib/artistTracks";
import TrackCard from "@/components/TrackCard";
import ScrollShelf from "@/components/ScrollShelf";
import LoadError from '@/components/LoadError';
import { useRef } from 'react';
import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { base44,readTrackMetadata } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {useSafety} from "@/context/SafetyContext";
import {playableReleaseTrack} from "@/lib/albumDetailModel";
import { usePlayer } from "@/context/PlayerContext";
import LibraryButton from "@/components/LibraryButton";
import CollapsibleText from "@/components/CollapsibleText";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import { formatTime } from "@/lib/audio-utils";
import EmptyState from "@/components/EmptyState";
import EditTrackModal from "@/components/EditTrackModal";
import ArtistLinks from "@/components/ArtistLinks";
import {
  ChevronLeft,
  Share2,
  Shuffle,
  Music,
  Loader2,
  Play,
  Pause,
  Pencil,
  Wand2 } from
"lucide-react";
import TrackOptionsMenu from "@/components/track/TrackOptionsMenu";
import { useToast } from "@/components/ui/use-toast";
import { fetchArtistTracks } from "@/lib/artistTracks";
import { getUsersByIds } from "@/lib/userLookup";

export default function TrackDetail() {
  const { id } = useParams();
  useEffect(() => {prepareTrackShare();}, [id]);
  const nav = useNavigate();
  const {user}=useAuth(),{blocked}=useSafety();
  const scope=JSON.stringify([id,user?.id??null,user?.show_explicit??null,user?.adult_confirmed??null,[...blocked].sort()]);
  const [loadedScope,setLoadedScope]=useState(null);
  const scopeRef=useRef(scope);scopeRef.current=scope;
  const p = usePlayer();
  const [track, setTrack] = useState(null);
  const coverUrl = useCoverUrl(track?.cover_art_url);
  const [coverFailed, setCoverFailed] = useState(false);
  useEffect(() => {setCoverFailed(false);const retry=()=>setCoverFailed(false);window.addEventListener('online',retry);return()=>window.removeEventListener('online',retry);}, [coverUrl]);
  const [loading, setLoading] = useState(true);
  const [uploader, setUploader] = useState(null);
  const [editing, setEditing] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [moreTracks, setMoreTracks] = useState([]);
  const [recommended, setRecommended] = useState([]);
  useEffect(() => {
    let active = true;setRecommended([]);
    if (loadedScope!==scope||!track?.genre || track.genre === "Other") return;
    const names = new Set(splitArtistNames(track.artist));
    getPublishedTracks().then((rows) => {
      const picks = rows.filter((row)=>row.id!==track.id&&row.genre===track.genre&&playableReleaseTrack(row)&&!blocked.has(row.uploader_id)&&!splitArtistNames(row.artist).some(name=>names.has(name)));
      picks.sort((a, b) => (b.play_count || 0) - (a.play_count || 0));
      if (active) setRecommended(picks.slice(0, 10));
    }).catch(() => {});
    return () => {active = false;};
  }, [scope,loadedScope,track?.id,track?.genre,track?.artist,blocked]);
  const { toast } = useToast();

  const loadVersion = useRef(0),detectVersion = useRef(0),detectLock=useRef(null),playLock=useRef(null);
  const [busyScope,setBusyScope]=useState(null);
  const playbackBusy=busyScope===scope;
  async function runPlayback(action){
    if(playLock.current?.scope===scope)return;
    const token={scope};playLock.current=token;setBusyScope(scope);
    try{await action();}catch{if(scopeRef.current===scope)toast({title:"This song couldn’t start right now.",variant:"destructive"});}
    finally{if(playLock.current===token){playLock.current=null;setBusyScope(null);}}
  }
  const [loadError, setLoadError] = useState(false);
  async function load() {
    const request=++loadVersion.current;const isCurrent=()=>request===loadVersion.current&&scopeRef.current===scope;setLoadError(false);
    request === loadVersion.current && setLoading(true);
    try {
      const t=await loadTrackPage(base44,id,isCurrent,readTrackMetadata);
      if(!isCurrent())return;
      // Do not retain metadata (especially private uploads) across account/route changes.
      setLoadedScope(scope);
      if(!t||(blocked.has(t.uploader_id)&&t.uploader_id!==user?.id)){setTrack(null);return;}
      setTrack(t);setLoading(false);
      setUploader(previous=>previous?.id===t.uploader_id?previous:t.uploader_id?{id:t.uploader_id,display_name:t.uploader_name||"PUBLIC member"}:null);
      // Secondary public results settle independently; a delayed credit lookup
      // must not block the artist shelf or the current track.
      if(t.uploader_id)void withReadTimeout(getUsersByIds([t.uploader_id])).then(rows=>{const row=rows.find(item=>item.id===t.uploader_id);if(isCurrent()&&row)setUploader(row);}).catch(()=>{});
      if(t.artist)void withReadTimeout(fetchArtistTracks(t.artist),20000).then(rows=>{if(isCurrent())setMoreTracks(rows.filter(row=>row.id!==t.id&&playableReleaseTrack(row)&&!blocked.has(row.uploader_id)));}).catch(()=>{});
    }catch{if(isCurrent()){setLoadedScope(scope);setLoadError(true);}}
    finally{if(isCurrent())setLoading(false);}

  }

  useEffect(() => {
    detectVersion.current++;setLoadedScope(null);setTrack(null);setUploader(null);setMoreTracks([]);setEditing(false);setDetecting(false);load();
    return () => {loadVersion.current++;detectVersion.current++;};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope,blocked]);


  async function detectGenre() {
    if(!track||detectLock.current?.scope===scope)return;
    const trackId=track.id,request=++detectVersion.current,token={scope};detectLock.current=token;setDetecting(true);
    const isCurrent=()=>request===detectVersion.current&&scopeRef.current===scope;
    try {
      const res = await base44.functions.invoke("detectGenre", { track_id: track.id });
      if(!isCurrent())return;
      const genre = res?.data?.genre;
      if (res?.data?.matched === false) {
        toast({ title: "No confident catalog match. Your existing genre was kept." });
      } else if (genre) {
        setTrack((previous) => previous?.id === trackId ? { ...previous, genre } : previous);
        toast({ title: `Genre set to ${genre}` });
      } else {
        toast({ title: "Couldn't detect genre", variant: "destructive" });
      }
    } catch (e) {
      if(isCurrent())toast({ title: e?.response?.data?.error || "Couldn't detect genre", variant: "destructive" });
    } finally {
      if(detectLock.current===token)detectLock.current=null;
      if(isCurrent())setDetecting(false);
    }
  }

  if(loadedScope!==scope)return <ReleaseLoading label="Loading song…"/>;
  if (loadError && !track) return <LoadError onRetry={load} />;
  if (loading) return <ReleaseLoading label="Loading song…"/>;
  if (!track) return <EmptyState title="Track unavailable" description="Search by song or artist to find another version." action={<Link className="pm-recovery" to="/search">Find music</Link>} />;

  const isCurrent = p.currentTrack?.id === track.id;
  const isOwner = !!user?.id && track.uploader_id === user.id;
  const canEditVideo = isOwner || user?.role === "admin";
  const videoIds = [...(Array.isArray(track.music_video_youtube_ids) ? track.music_video_youtube_ids : []), track.music_video_youtube_id].filter(isYoutubeVideoId);
  const hasMusicVideo = !!(track._has_music_video || track.music_video_file_uri || videoIds.length);
  const isPlaying = isCurrent && p.isPlaying;
  const displayArtist = track.artist || "";
  const canShuffle = moreTracks.length > 0 || (isCurrent && p.queue?.length > 1);
  function shuffleSongs(){return runPlayback(async()=>{
    const enable=!(isCurrent&&p.shuffle);p.setShuffle(enable);
    if(!isCurrent||(enable&&(p.queue?.length||0)<2))await p.playTrackAt([track,...moreTracks],0);
  });}

  const ownerItems = isOwner ?
  [
  {
    icon: Pencil,
    label: "Edit track",
    onClick: () => setEditing(true)
  },
  {
    icon: detecting ? Loader2 : Wand2,
    label: detecting ? "Detecting genre…" : "Match catalog genre",
    onClick: detectGenre
  }] :
  [];

  return (
    <div className="track-page track-editorial track-redesigned track-artist-layout release-page mx-auto">
      <div className="track-detail-content">
      <section className={"release-header release-header-full" + (coverUrl && !coverFailed ? " has-release-art" : "")}>
      <div className="release-toolbar">
        <button data-navigation-circle="" onClick={() => window.history.state?.idx > 0 ? nav(-1) : nav("/search")} className="release-round" aria-label="Back"><ChevronLeft size={26} /></button>
        <div className="release-toolbar-actions">
        <ArtworkViewer title={track.title} artist={displayArtist} cover={coverFailed ? null : coverUrl} />
          <LibraryButton track={track} size={20} className="release-round" />
          <button className="release-round" aria-label="Share song" onClick={async () => {try {const result = await shareTrack(track);if (result === "copied") toast({ title: "Song link copied" });} catch {toast({ title: "Couldn’t share this song. Please try again.", variant: "destructive" });}}}><Share2 size={21} /></button>
          <TrackOptionsMenu track={track} size={22} buttonClassName="release-round" items={ownerItems} />
        </div>
      </div>
        <div className="release-art">{coverUrl && !coverFailed ? <img src={coverUrl} alt={track.title + " cover"} loading="eager" fetchPriority="high" decoding="async" onError={() => setCoverFailed(true)} /> : <Music size={52} />}</div>
        <div className="track-hero-shade" aria-hidden="true" />
        <div className="track-release-info">
        <h1>{track.title}</h1>
        <div className="release-artist">{displayArtist ? <ArtistLinks artist={displayArtist} maxShown={8} linkClassName="hover:underline" /> : uploader && <Link to={"/profile/" + uploader.id}>{uploader.display_name || uploader.full_name || track.uploader_name}</Link>}</div>
        <p className="release-subtitle">{[knownGenre(track.genre), releaseYear(track.release_year), Number.isFinite(Number(track.duration_seconds))&&track.duration_seconds > 0 ? formatTime(track.duration_seconds) : null].filter(Boolean).join(" · ")}{track.explicit && <span className="release-explicit" aria-label="Explicit">E</span>}</p>
        <div className="release-play-controls">
          <button type="button" className="release-play-button" aria-label={(isPlaying ? "Pause " : "Play ") + track.title} disabled={playbackBusy} aria-busy={playbackBusy} onClick={()=>runPlayback(()=>isCurrent?p.togglePlay():p.playTrackAt([track]))}>{isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}{isPlaying ? "Pause" : "Play"}</button>
          <button type="button" className="release-add-button release-shuffle-button" aria-label="Shuffle playback" aria-pressed={isCurrent && !!p.shuffle} disabled={!canShuffle||playbackBusy} title={canShuffle ? "Shuffle songs" : "No other songs available to shuffle"} onClick={shuffleSongs}><Shuffle size={20} /><span>Shuffle</span></button>
        </div>
        </div>
      </section>
      <div className="track-detail-columns">


      <TrackCatalogLyrics key={track.id} track={track} />

      <section className="release-credits" aria-label="About this song">
        <h2 className="track-details-title">About this song</h2>
        <SongCatalogInfo key={scope} track={track} />
        
        
        
        {track.description && <div className="mt-4"><CollapsibleText text={track.description} className="selectable-content leading-relaxed" /></div>}
      </section>
      {(hasMusicVideo || canEditVideo) && <TrackMusicVideo key={track.id + ":" + (track.music_video_file_uri || videoIds.join())} track={track} />}
      </div>

      {moreTracks.length > 0 && <section className="track-page-section">
        <h2>More by {track.artist}</h2>
        <ScrollShelf className="home-card-shelf flex gap-3 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory" label="More songs by this artist">{moreTracks.slice(0, 6).map((row) => <div key={row.id} className="home-shelf-card snap-start shrink-0"><TrackCard track={row} queue={moreTracks} /></div>)}</ScrollShelf>
      </section>}
      {recommended.length > 0 && <section className="track-page-section">
        <h2>You Might Also Like</h2>
        <ScrollShelf className="home-card-shelf flex gap-3 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory" label="Songs in the same genre">{recommended.map((row) => <div key={row.id} className="home-shelf-card snap-start shrink-0"><TrackCard track={row} queue={recommended} /></div>)}</ScrollShelf>
      </section>}

      {editing &&
      <EditTrackModal
        track={track}
        onClose={() => setEditing(false)}
        onSaved={(updated) => setTrack((prev) => ({ ...prev, ...updated, _has_music_video: updated.music_video_file_uri !== undefined ? !!updated.music_video_file_uri : prev?._has_music_video }))}
        onDeleted={() => nav("/profile", { replace: true })} />

      }

      </div>
    </div>);

}