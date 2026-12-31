import './full-player-controls.css';
import PlayerTools from '@/components/PlayerTools';
import ConnectMenu from "./ConnectMenu";
import { usePlayerCollapse } from "@/hooks/usePlayerCollapse";
import { useMelodyPanel } from "@/components/melody/MelodyPanelProvider";
import { findLyricsCatalog } from '@/lib/lyricsCatalog';
import PureBadge from "@/components/PureBadge";
import TrackFavoriteButton from "@/components/track/TrackFavoriteButton";
import OverflowText from "@/components/OverflowText";
import { copyText } from '@/lib/shareLink';
import { createPortal } from "react-dom";
import { useState, useRef, useEffect, useLayoutEffect, useMemo } from "react";
import { usePlayer } from "@/context/PlayerContext";
import { useColorPalette } from "@/hooks/useColorPalette";
import { useAuth } from "@/lib/AuthContext";
import SongMomentsPanel from "@/components/SongMomentsPanel";
import {makeSongMomentsService} from "@/lib/songMomentsApi";
import PlaybackSeekSlider from "@/components/PlaybackSeekSlider";
import { shareTrack } from "@/lib/shareTrack";
import { getTrackShareUrl, prepareTrackShare } from "@/lib/trackShareUrl";
import SyncedLyrics from "@/components/SyncedLyrics";
import TrackOptionsMenu from "@/components/track/TrackOptionsMenu";
import { ListMusic, UsersRound } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  SkipBack,
  SkipForward,
  MessageSquareText,
  Volume2,
  VolumeX,
  Volume1,
  Disc3,
  } from
"lucide-react";
import MotionGradient from "@/components/MotionGradient";
import PlayPauseButton from "@/components/PlayPauseButton";
import QueuePanel from "@/components/QueuePanel";
import MelodyAssistant from "@/components/melody/MelodyAssistant";
import MelodyMark from "@/components/melody/MelodyMark";
import NovaAdminMark from "@/components/melody/NovaAdminMark";
import {isNovaAdmin} from "@/lib/novaInbox";
import { useLoungeHost } from "@/hooks/useLoungeHost";
import { useLibrary } from "@/context/LibraryContext";
import { useOfflineCoverUrl } from "@/hooks/useOfflineCoverUrl";
import { useCoverUrl } from "@/hooks/useCoverUrl";
import { useToast } from "@/components/ui/use-toast";

const clampVol = (v) => Math.max(0, Math.min(1, v));

/** @param {any} props */
export default function FullScreenPlayer({ onClose }) {
  const navigate = useNavigate();
  const p = usePlayer();
  const { user } = useAuth();
  const songMomentsService=useMemo(()=>makeSongMomentsService(user?.id),[user?.id]);
  const novaAdmin=isNovaAdmin(user);
  const { isInLibrary, toggle: toggleLibrary } = useLibrary();
  const offlineCover = useOfflineCoverUrl(p.currentTrack?.id, p.currentTrack?.cover_art_url);
  const coverUrl = useCoverUrl(offlineCover);
  const playerPalette = useColorPalette(coverUrl, true, 5);
  const [localLyricsMode, setLocalLyricsMode] = useState(false);
  const lyricsMode=p.tv?p.tv.lyrics:localLyricsMode;
  const setLyricsMode=value=>p.tv?p.tv.setLyrics(typeof value==='function'?value(p.tv.lyrics):value):setLocalLyricsMode(value);
  const [showVolHint, setShowVolHint] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [selectedTool,setSelectedTool]=useState('lyrics');
  const [showConnect, setShowConnect] = useState(false);
  const melodyPanel = useMelodyPanel();
  const [mobileMelody, setShowMelody] = useState(false);
  const showMelody = novaAdmin||melodyPanel?.docked ? Boolean(melodyPanel?.expanded) : mobileMelody;
  const lounge = useLoungeHost();
  const [localLyricsPanel, setLocalLyricsPanel] = useState(false);
  const showLyricsPanel=p.tv?p.tv.lyrics:localLyricsPanel;
  const setShowLyricsPanel=value=>p.tv?p.tv.setLyrics(typeof value==='function'?value(p.tv.lyrics):value):setLocalLyricsPanel(value);
  const t = p.currentTrack;
  useEffect(() => {if (t?.id) prepareTrackShare();}, [t?.id]);
  const { toast } = useToast();
  const volDrag = useRef({ startY: 0, start: 0, active: false });
  const hintTimer = useRef(null);
  const collapse = usePlayerCollapse(onClose);
  const artwork = useRef(null);
  const entrance = useRef(null);
  useLayoutEffect(() => {
    const target=artwork.current;
    const source=document.querySelector(".player-dock-art");
    if(!source || !target?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const a=source.getBoundingClientRect(), b=target.getBoundingClientRect();
    if(!a.width || !b.width)return;
    // Start partway along the path so the artwork never obscures the transport.
    const dx=(a.left+a.width/2-b.left-b.width/2)*.12;
    const dy=(a.top+a.height/2-b.top-b.height/2)*.12;
    const animation=target.animate([
      {translate:dx+"px "+dy+"px",scale:.83},
      {translate:"0px 0px",scale:1.012,offset:.72},
      {translate:"0px 0px",scale:1}
    ],{duration:390,easing:"cubic-bezier(.2,.8,.28,1)"});
    entrance.current=animation;
    return ()=>animation.cancel();
  },[]);
  // Include the account and publication state, not just the track ID, when
  // deciding whether a previous lyric response is still safe to display.
  const lyricsScope=useMemo(()=>({}),[user?.id,t?.id,t?.title,t?.artist,t?.album_name,t?.duration_seconds,t?.is_published,t?.approval_status,t?.lyrics_text,p.duration]);
  const [storedLyrics,setStoredLyrics]=useState(null);
  const lyricsAvailability=useMemo(()=>storedLyrics?.scope===lyricsScope?storedLyrics.value:{trackId:t?.id,available:false,loading:true},[storedLyrics,lyricsScope,t?.id]);
  const [lyricsRevision, setLyricsRevision] = useState(0);
  useEffect(() => {const changed = (event) => {if (event.detail?.trackId === t?.id) setLyricsRevision((value) => value + 1);};window.addEventListener('lyrics:changed', changed);return () => window.removeEventListener('lyrics:changed', changed);}, [t?.id]);
  const lyricsRetries = useRef(0);
  useEffect(() => {lyricsRetries.current=0;},[lyricsScope]);
  useEffect(() => {
    if(!lyricsAvailability.error || lyricsAvailability.trackId!==t?.id || lyricsRetries.current>=3)return;
    const retry=()=>{if(document.visibilityState!=='hidden'){lyricsRetries.current++;setLyricsRevision(v=>v+1);}};
    const timer=setTimeout(retry,60000);
    window.addEventListener('online',retry);
    return()=>{clearTimeout(timer);window.removeEventListener('online',retry);};
  },[lyricsAvailability.error,lyricsAvailability.trackId,t?.id,lyricsRevision,lyricsScope]);
  const hasLyrics = lyricsAvailability.trackId === t?.id && lyricsAvailability.available;
  const showingLyrics = lyricsMode && !showQueue;
  const [coverFailed, setCoverFailed] = useState(false);

  // Reset the broken-cover flag whenever the track (and thus its cover URL) changes.
  useEffect(() => {setCoverFailed(false);const retry=()=>setCoverFailed(false);window.addEventListener('online',retry);return()=>window.removeEventListener('online',retry);}, [coverUrl]);


  // The shared resolver confines provider requests to approved public songs.
  useEffect(() => {
    let alive = true;const controller = new AbortController();
    const setLyricsAvailability=value=>setStoredLyrics({scope:lyricsScope,value});
    setLyricsAvailability({ trackId: t?.id, available: false, loading: true });
    if (!t?.id) return () => controller.abort();
    findLyricsCatalog({ ...t, duration_seconds: p.duration || t.duration_seconds }, { signal: controller.signal }).then((result) => {
      if (alive) setLyricsAvailability({ trackId: t.id, available: false, loading: false, ...result });
    }).catch((error) => {if (alive) setLyricsAvailability({ trackId: t.id, available: false, loading: false, error: error.message || 'Lyrics could not load.' });});
    return () => {alive = false;controller.abort();};
  }, [lyricsScope, lyricsRevision]);

  useEffect(()=>{
    if(p.tv&&lyricsAvailability.trackId===t?.id&&!lyricsAvailability.loading){
      p.tv.syncLyrics(lyricsAvailability);
    }
  },[t?.id,lyricsAvailability,p.device?.kind]);

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || e.target?.closest?.("button,a,input,textarea,select,[contenteditable=true],[role=menu],[data-public-menu]")) return;
      if (e.repeat && e.code === "Space") return;
      if (showQueue || showConnect || showMelody) return;
      switch (e.code) {
        case "Space":
          e.preventDefault();
          p.togglePlay();
          break;
        case "ArrowRight":
          e.preventDefault();
          if (e.shiftKey) p.next();else
          p.seek(Math.min((p.position || 0) + 5, p.duration || 0));
          break;
        case "ArrowLeft":
          e.preventDefault();
          if (e.shiftKey) p.prev();else
          p.seek(Math.max((p.position || 0) - 5, 0));
          break;
        case "ArrowUp":
          e.preventDefault();
          p.setVolume(clampVol((p.muted ? 0 : p.volume) + 0.05));
          break;
        case "ArrowDown":
          e.preventDefault();
          p.setVolume(clampVol((p.muted ? 0 : p.volume) - 0.05));
          break;
        case "KeyM":
          p.setMuted(!p.muted);
          break;
        case "KeyL":
          setLyricsMode((v) => !v);
          break;
        case "Escape":
          onClose();
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [p, onClose, hasLyrics, showQueue, showConnect, showMelody]);

  // Lock the background page while the full-screen player is open so the drag-
  // to-dismiss gesture can't scroll / overscroll the Home feed behind it.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  function flashHint() {
    setShowVolHint(true);
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setShowVolHint(false), 1000);
  }

  const cancelVolume = event => {
    const drag=volDrag.current;
    if(!drag.active || (event?.pointerId != null && event.pointerId!==drag.pointerId))return;
    drag.active=false;
    if(drag.changed){
      p.setVolume(drag.original);
      p.setMuted(drag.muted);
    }
  };
  useEffect(()=>{
    const reset=()=>cancelVolume();
    window.addEventListener("blur",reset);
    document.addEventListener("visibilitychange",reset);
    return ()=>{
      window.removeEventListener("blur",reset);
      document.removeEventListener("visibilitychange",reset);
      clearTimeout(hintTimer.current);
      reset();
    };
  },[t?.id,p.setVolume,p.setMuted]);
  const onVolPointerDown = (event) => {
    if (event.isPrimary === false || event.pointerType === 'mouse' && event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    entrance.current?.cancel();
    volDrag.current = { original:p.volume, muted:p.muted, distance:Math.max(160,Math.min(320,event.currentTarget.clientHeight)), pointerId: event.pointerId, startY: event.clientY, start: p.muted ? 0 : p.volume, active: true };
    p.prepareVolumeControl?.();
    flashHint();
  };
  const onVolPointerMove = (event) => {
    const drag = volDrag.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    if (event.cancelable) event.preventDefault();
    const distance = drag.distance;
    drag.changed=true;
    window.dispatchEvent(new CustomEvent("public:player-tip-used",{detail:"volume"}));
    p.setVolume(clampVol(drag.start + (drag.startY - event.clientY) / distance));
    flashHint();
  };
  const onVolPointerEnd = (event) => {
    if (volDrag.current.pointerId !== event.pointerId) return;
    volDrag.current.active = false;
    p.prepareVolumeControl?.();
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    flashHint();
  };

  async function shareNow(copyOnly = false) {
    if (!t) return;
    try {
      const result = copyOnly ? (await copyText(getTrackShareUrl(t)), 'copied') : await shareTrack(t);
      if (result === 'copied') {setCopied(true);setTimeout(() => setCopied(false), 1500);}
    } catch {toast({ title: "Couldn’t share this song. Please try again.", variant: "destructive" });}
  }

  const toggleQueue=()=>setShowQueue(value=>!value);
  const toolActions=[
    {id:'lyrics',label:'Lyrics',icon:MessageSquareText,active:showingLyrics||showLyricsPanel,onClick:()=>{setShowQueue(false);if(window.matchMedia('(min-width:1280px)').matches)setShowLyricsPanel(value=>!value);else setLyricsMode(value=>!value);}},
    {id:'queue',label:'Queue',icon:ListMusic,active:showQueue,onClick:toggleQueue},
    {id:'connect',label:'Connect',icon:UsersRound,active:!!p.tv,onClick:()=>{setShowQueue(false);setShowConnect(true);}},
    {id:'melody',label:novaAdmin?'NOVA':'MELODY',icon:novaAdmin?NovaAdminMark:MelodyMark,active:showMelody,onClick:event=>{setShowQueue(false);setLyricsMode(false);setShowLyricsPanel(false);if(novaAdmin||melodyPanel?.docked)melodyPanel?.toggle(event.currentTarget);else setShowMelody(true);}}
  ];
  if (!t) return null;

  const volPct = (p.muted ? 0 : p.volume) * 100;
  const isMutedLow = p.muted || p.volume === 0;
  const VolIcon = isMutedLow ? VolumeX : p.volume < 0.5 ? Volume1 : Volume2;

  return (
    <div role="dialog" aria-modal="true" aria-label="Now playing" data-public-dialog tabIndex={-1} onKeyDown={(e) => {if (e.key === "Escape") {e.stopPropagation();
      if (showQueue) setShowQueue(false);
      else if (lyricsMode || showLyricsPanel) {setLyricsMode(false);setShowLyricsPanel(false);}
      else onClose?.();}}}
    data-hidden-palette={p.flow?.enabled===false && p.appearance?.hiddenPalette||undefined} className="full-player-screen fixed inset-0 z-50 text-white animate-[fadeIn_.25s_ease-out] flex flex-col overflow-hidden"
    ref={collapse.screen} style={{background:"#101116",transformOrigin:"top center",isolation:"isolate"}}>

      {p.flow?.enabled!==false&&<MotionGradient colors={p.flow?.colors || playerPalette} speed={.65} active className="absolute inset-0 z-0" />}



      {/* top bar */}
      <div
        {...collapse.handlers}
        data-player-tip="collapse" className="relative flex items-center justify-between px-5 md:px-10 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-3 shrink-0 touch-none">
        <button type="button" aria-label="Minimize player" title="Minimize player" className="full-player-minimize-mobile md:hidden" onClick={onClose}><span aria-hidden="true"/></button>
        <button type="button" aria-label="Minimize player" title="Minimize player" className="full-player-minimize-desktop hidden md:grid" onClick={onClose}><ChevronDown size={23} aria-hidden="true"/></button>
        <div className="flex-1 min-w-0 px-3">
          {(showingLyrics || showQueue) && <button type="button" onClick={() => { setLyricsMode(false); setShowQueue(false); }} aria-label="Return to artwork and playback controls" title="Show artwork" className="xl:hidden flex items-center gap-3 min-w-0 w-full text-left bg-transparent rounded-lg">
            {coverUrl && !coverFailed && <img src={coverUrl} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold truncate"><OverflowText text={t.title} /></p>
              <p className="text-xs text-white/60 truncate mt-0.5"><OverflowText text={t.artist || t.uploader_name || "Unknown"} /></p>
            </div>

          </button>}
        </div>
        {(showingLyrics || showQueue)&&<div className="xl:hidden flex items-center gap-1 mr-2"><PlayerTools actions={toolActions} selected={selectedTool} onSelect={setSelectedTool}/><TrackFavoriteButton trackId={t.id}/></div>}
        <TrackOptionsMenu
          track={t}
          variant="icon"
          size={18}
          appearance="glass" />

      </div>

      {/* body */}
      <div className="full-player-layout relative flex-1 flex flex-col xl:flex-row min-h-0 gap-4 xl:gap-16 xl:px-16 2xl:px-24 xl:pb-8">
        {/* LEFT: artwork + controls */}
        <div className="full-player-main flex-1 flex flex-col px-6 md:px-10 xl:px-10 xl:max-w-[580px] xl:mx-auto xl:justify-center min-h-0 pb-[env(safe-area-inset-bottom)]">
          {/* artwork / mobile lyrics */}
          <div {...(!showQueue && !showingLyrics ? {...collapse.handlers,style:{touchAction:"pan-x"}} : {})} className="full-player-visual relative flex-1 xl:flex-none flex items-center justify-center min-h-0 py-4">
            {showQueue && <div className="xl:hidden w-full h-full min-h-0 overflow-hidden"><QueuePanel open={showQueue} onClose={() => setShowQueue(false)} onNavigate={onClose} embedded /></div>}
            {showingLyrics &&
            <div className="xl:hidden w-full h-full overflow-hidden flex flex-col min-h-0">
                <SyncedLyrics largeLyrics key={t.id} trackId={t.id} position={p.position} getPlaybackPosition={p.getPlaybackPosition} resolvedLyrics={lyricsAvailability} onSeek={p.seek} onRetry={() => setLyricsRevision((v) => v + 1)} />
              </div>
            }
              <div
              data-player-tip="volume" ref={artwork} onPointerDown={onVolPointerDown}
              onPointerMove={onVolPointerMove}
              onPointerUp={onVolPointerEnd}
              onPointerCancel={cancelVolume}
              onLostPointerCapture={cancelVolume}
              className={`full-player-art relative aspect-square w-full max-w-[min(38vh,80vw)] xl:max-w-[440px] 2xl:max-w-[480px] xl:max-h-[46vh] 2xl:max-h-[52vh] rounded-3xl overflow-hidden shadow-none bg-white/10 shrink-0 touch-none transition-transform duration-500 ${
              p.isPlaying ? "scale-100" : "scale-[0.97]"} ${
              showingLyrics || showQueue ? "hidden xl:flex" : "flex"}`}>

                {coverUrl && !coverFailed ?
              <img key={t.id} src={coverUrl} alt="" draggable={false} onError={() => setCoverFailed(true)} className="w-full h-full object-cover pointer-events-none select-none" /> :

              <div className="w-full h-full grid place-items-center opacity-40">
                    <Disc3 size={64} />
                  </div>
              }
                {/* volume hint */}
                <div
                className={`absolute inset-0 grid place-items-center bg-black/30 backdrop-blur-sm transition-opacity duration-200 ${
                showVolHint ? "opacity-100" : "opacity-0 pointer-events-none"}`
                }>

                  <div className="flex flex-col items-center gap-2">
                    <VolIcon size={40} />
                    <span className="text-4xl font-extrabold tabular-nums">{Math.round(volPct)}%</span>
                    <span className="text-[10px] uppercase tracking-widest opacity-70">Swipe to adjust</span>
                  </div>
                </div>
              </div>
          </div>

          {/* metadata */}
          <div {...collapse.handlers} className={`${showingLyrics || showQueue ? "hidden xl:flex" : "flex"} items-start justify-between gap-3 mt-1 mb-4 shrink-0`}>
            <div className="min-w-0">
              <h2 className="touch-pan-x text-xl md:text-2xl xl:text-4xl font-extrabold tracking-tight truncate"><OverflowText text={t.title} /></h2>
              <Link
                to={`/track/${t.id}`}
                onClick={onClose}
                className="text-sm md:text-base opacity-70 hover:opacity-100 truncate block mt-1">

                <OverflowText text={t.artist || t.uploader_name || "Unknown"} />
              </Link>
              <PureBadge className="mt-2" />
            </div>
            <div className="flex items-center gap-1 shrink-0"><PlayerTools actions={toolActions} selected={selectedTool} onSelect={setSelectedTool}/><TrackFavoriteButton trackId={t.id}/></div>
          </div>

          {p.tv?<PlaybackSeekSlider key={t.id} position={p.position} duration={p.duration} onSeek={p.seek} overlay />:<SongMomentsPanel key={JSON.stringify([user?.id,t.id])} userId={user?.id} track={t} position={p.position} duration={p.duration} playing={p.isPlaying} onSeek={p.seek} service={songMomentsService} overlay/>}

          {/* controls */}
          <div className="full-player-transport flex items-center justify-center gap-12 my-4 shrink-0">
            <button onClick={() => p.prev()} className="p-2 rounded-full active:scale-90 transition disabled:opacity-25 disabled:cursor-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" aria-label="Previous">
              <SkipBack size={30} fill="white" strokeWidth={1.5} />
            </button>
            <PlayPauseButton isPlaying={p.isPlaying} onClick={() => p.togglePlay()} />
            <button onClick={() => p.next()} className="p-2 rounded-full active:scale-90 transition disabled:opacity-25 disabled:cursor-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" aria-label="Next">
              <SkipForward size={30} fill="white" strokeWidth={1.5} />
            </button>
          </div>


        </div>

        {/* RIGHT (desktop): switchable queue or lyrics pane */}
        <div className={`${showLyricsPanel || showQueue ? "hidden xl:flex" : "hidden"} full-player-lyrics flex-col min-h-0 w-[440px] 2xl:w-[480px] shrink-0 bg-white/[0.06] ring-1 ring-white/10 rounded-[2rem] overflow-hidden`}>
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {showQueue && <QueuePanel open={showQueue} onClose={() => setShowQueue(false)} onNavigate={onClose} embedded />}
            {!showQueue && showLyricsPanel && <SyncedLyrics largeLyrics key={t.id} trackId={t.id} position={p.position} getPlaybackPosition={p.getPlaybackPosition} resolvedLyrics={lyricsAvailability} onSeek={p.seek} onRetry={() => setLyricsRevision((v) => v + 1)} />}
          </div>
        </div>
      </div>

      {showConnect && createPortal(<ConnectMenu lounge={lounge} onClose={() => setShowConnect(false)} />, document.body)}

      {!novaAdmin&&!melodyPanel?.docked&&mobileMelody&&<MelodyAssistant key={user?.id || "guest"} onClose={()=>setShowMelody(false)}/>}



      {/* copied toast */}
      {copied &&
      <div className="absolute bottom-24 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-overlay-foreground text-overlay text-xs font-semibold shadow-xl">
          Link copied
        </div>
      }

      {/* mobile bottom toggle bar */}























    </div>);

}
