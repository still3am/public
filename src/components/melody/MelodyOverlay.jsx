import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Disc3, Heart, ListPlus, Loader2, Mic, Play, Search, X } from "lucide-react";
import MelodyFlow from "./MelodyFlow";
import { Image } from "@/components/ui/image";
import { useAuth } from "@/lib/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import { playableTracks } from "@/lib/aiPlaylist";
import { getPublishedTracks } from "@/lib/catalogCache";
import { findPublicMatch } from "@/lib/melodyMatch";
import { identifyClip, recordClip } from "@/lib/melodyRecorder";
import {melodyCreditsExhausted,melodyStatus} from "@/lib/melodyRequestPolicy";
import "./melody.css";

const LISTEN_MS = 8000;

const HEADLINES = {
  listening: "Listening…",
  analyzing: "Finding the song…",
  found: "Found it on Public.",
  elsewhere: "Found it.",
  none: "Couldn’t catch that.",
  blocked: "Microphone is off.",
  unconfigured: "MELODY isn’t connected yet.",
  limited:"Recognition is temporarily unavailable.",
  error: "Something went wrong.",
};

const NOTICES = {
  none: "We couldn’t match that to a song. Try holding your phone closer to the music.",
  blocked: "Allow microphone access for Public in your browser settings, then try again.",
  unconfigured: "Song recognition isn’t set up yet. Please try again later.",
  limited:"Search PUBLIC by song title or artist. Your player and library are still available.",
  error: "Please try again in a moment.",
};

// MELODY listens to whatever is playing nearby and finds it on Public.
export default function MelodyOverlay({ onClose, onUseResult }) {
  const { user } = useAuth();
  const { isInLibrary, isPending, toggle } = useLibrary();
  const player = usePlayer();
  const navigate = useNavigate();
  const [phase, setPhase] = useState("listening");
  const [level, setLevel] = useState(0);
  const [song, setSong] = useState(null);
  const [match, setMatch] = useState(null);
  const [notice, setNotice] = useState("");
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const alive = useRef(true);
  const session = useRef(null);
  const drag = useRef(null);
  const generation = useRef(0);
  const playback=useRef(null),actionLock=useRef(false);
  const [actionBusy,setActionBusy]=useState(false);
  const saved = match ? isInLibrary(match.id) : false;

  const listen = useCallback(async () => {
    const attempt = ++generation.current;
    const isCurrent = () => alive.current && generation.current === attempt;
    session.current?.stop();
    session.current = null;
    playback.current?.release();
    let lease;
    try{lease=player.acquireNotePreview(()=>{if(isCurrent())session.current?.stop();});}
    catch{if(isCurrent()){setPhase("error");setNotice("Couldn’t prepare listening. Your music was left unchanged.");}return;}
    playback.current=lease;
    const releasePlayback = () => {
      if (playback.current === lease) playback.current = null;
      lease.release();
    };
    setPhase("listening");
    setLevel(0);
    setSong(null);
    setMatch(null);
    setNotice("");
    let active;
    try {
      active = await recordClip({ ms: LISTEN_MS, onLevel: (value) => { if (isCurrent()) setLevel(value); } });
    } catch (error) {
      releasePlayback();
      if (!isCurrent()) return;
      const blocked = error?.name === "NotAllowedError" || error?.name === "SecurityError";
      setPhase(blocked ? "blocked" : "error");
      setNotice(blocked ? NOTICES.blocked : error?.message || NOTICES.error);
      return;
    }
    if (!isCurrent()) {
      active.stop();
      releasePlayback();
      return;
    }
    session.current=active;
    let blob;
    try{blob=await active.done;}catch{if(isCurrent()){setPhase("error");setNotice("Listening was interrupted. Please try again.");}return;}
    finally{releasePlayback();}
    if(!isCurrent())return;
    session.current = null;
    if (!blob?.size) {
      setPhase("none");
      setNotice(NOTICES.none);
      return;
    }
    setPhase("analyzing");
    try {
      const result = await identifyClip(blob);
      if (!isCurrent()) return;
      if (result.status === "match" && result.song?.title) {
        let catalog;
        try {
          catalog = await getPublishedTracks();
        } catch {
          catalog = null;
        }
        if (!isCurrent()) return;
        if (!catalog) {
          setPhase("error");
          setNotice(`We heard ${result.song.title}, but Public’s catalog couldn’t load. Try again.`);
          return;
        }
        const available = playableTracks(catalog, { allowExplicit: user?.show_explicit === true, allowPrivateAudio: true });
        const found = findPublicMatch(available, result.song);
        setSong(result.song);
        if (found) {
          setMatch(found);
          setPhase("found");
        } else {
          setPhase("elsewhere");
        }
        return;
      }
      if (result.status === "none") {
        setPhase("none");
        setNotice(NOTICES.none);
        return;
      }
      if (result.status === "unconfigured") {
        setPhase("unconfigured");
        setNotice(NOTICES.unconfigured);
        return;
      }
      if(melodyCreditsExhausted(result)||melodyStatus(result)===429){setPhase("limited");setNotice(NOTICES.limited);return;}
      setPhase("error");setNotice(NOTICES.error);
    } catch (error) {
      if (!isCurrent()) return;
      const status=melodyStatus(error);
      if(melodyCreditsExhausted(error)||status===429){setPhase("limited");setNotice(NOTICES.limited);return;}
      setPhase("error");
      setNotice(status === 401 ? "Sign in to identify songs in Public."
        : error?.code === "melody_timeout" ? "Song recognition took too long. Try listening again."
        : NOTICES.error);
    }
  },[player.acquireNotePreview,user?.id,user?.show_explicit]);

  useEffect(() => {
    alive.current = true;
    listen();
    return () => {
      alive.current = false;
      generation.current++;
      playback.current?.release();
      playback.current = null;
      session.current?.stop();
      session.current = null;
    };
  }, [listen]);

  async function playMatch(){
    if(!match||actionLock.current)return;
    actionLock.current=true;setActionBusy(true);
    try{await player.playTrackAt([match],0);if(alive.current)onClose();}
    catch{if(alive.current)setNotice("This song couldn’t start. Please try again.");}
    finally{actionLock.current=false;if(alive.current)setActionBusy(false);}
  }
  async function queueMatch(){
    if(!match||actionLock.current)return;
    actionLock.current=true;setActionBusy(true);
    try{await player.addToQueue(match);if(alive.current)setNotice("Added to your queue.");}
    catch{if(alive.current)setNotice("Couldn’t add this song to your queue.");}
    finally{actionLock.current=false;if(alive.current)setActionBusy(false);}
  }

  async function saveMatch() {
    if (!match) return;
    if (!user?.id) {
      onClose();
      navigate("/login");
      return;
    }
    if (isPending(match.id)) return;
    try {
      const nowSaved = await toggle(match);
      setNotice(nowSaved ? "Saved to your library." : "Removed from your library.");
    } catch {
      setNotice("Couldn’t save that. Try again.");
    }
  }

  function searchPublic() {
    const query = [song?.title, song?.artist].filter(Boolean).join(" ");
    onClose();
    navigate(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  }

  const listening = phase === "listening";
  const analyzing = phase === "analyzing";
  const settled=["none","blocked","unconfigured","limited","error"].includes(phase);

  return createPortal(
    <div
      className="melody-root"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}>
      <section
        role="dialog"
        aria-modal="false"
        aria-label="MELODY"
        aria-live="polite"
        data-public-dialog
        tabIndex={-1}
        className="melody-sheet melody-recognition"
        data-phase={phase}
        data-dragging={dragging}
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined }}>
        <div className="melody-glow" aria-hidden="true">
          <MelodyFlow speed={0.55} className="melody-glow-fill" />
        </div>

        <div
          className="melody-handle"
          aria-hidden="true"
          onPointerDown={(event) => {
            drag.current = { y: event.clientY, id: event.pointerId };
            setDragging(true);
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (!drag.current || drag.current.id !== event.pointerId) return;
            setDragY(Math.max(0, event.clientY - drag.current.y));
          }}
          onPointerUp={() => {
            if (!drag.current) return;
            drag.current = null;
            setDragging(false);
            if (dragY > 72) onClose();
            else setDragY(0);
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
            setDragY(0);
          }}>
          <span />
        </div>

        <div className="melody-top">
          <span className="melody-brand">Identify a song</span>
          <button type="button" className="melody-close" onClick={onClose} aria-label="Close MELODY">
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        <div className="melody-content">
          <h2 className="melody-headline">{HEADLINES[phase]}</h2>

          {listening &&
          <>
              <div className="melody-listen" data-active="true">
                <div className="melody-live-meter" style={{ "--level": level }} aria-hidden="true">
                  <MelodyFlow speed={0.75} className="melody-live-flow" />
                </div>
                <button type="button" className="melody-mic" onClick={() => session.current?.stop()} aria-label="Stop listening">
                  <Mic size={24} aria-hidden="true" />
                </button>
              </div>
              <p className="melody-hint">Move your device closer to the music.</p>
            </>
          }

          {analyzing &&
          <div className="melody-listen" data-active="false">
              <span className="melody-mic melody-mic-idle">
                <Loader2 size={22} className="melody-spin" aria-hidden="true" />
              </span>
            </div>
          }

          {phase === "found" && match &&
          <>
              <button type="button" className="melody-card" disabled={actionBusy} onClick={playMatch}>
                <span className="melody-card-art">
                  {match.cover_art_url ?
                <Image src={match.cover_art_url} alt="" className="w-full h-full" fittingType="fill" /> :
                <Disc3 size={20} aria-hidden="true" />}
                </span>
                <span className="melody-card-copy">
                  <strong>{match.title}</strong>
                  <span>{match.artist || match.uploader_name || "Unknown artist"}</span>
                </span>
                <span className="melody-card-play" aria-hidden="true">
                  <Play size={16} fill="currentColor" />
                </span>
              </button>
              <div className="melody-actions">
                <button type="button" className="melody-action" disabled={actionBusy} onClick={playMatch}>
                  <Play size={15} fill="currentColor" aria-hidden="true" /> Play
                </button>
                <button type="button" className="melody-action" onClick={saveMatch} aria-pressed={saved}>
                  {saved ? <Check size={15} aria-hidden="true" /> : <Heart size={15} aria-hidden="true" />}
                  {saved ? "Saved" : "Save"}
                </button>
                <button type="button" className="melody-action" disabled={actionBusy} onClick={queueMatch}>
                  <ListPlus size={15} aria-hidden="true" /> Queue
                </button>
              </div>
              {onUseResult && <button type="button" className="melody-retry" onClick={() => onUseResult(match)}>Ask MELODY about this song</button>}
              {notice ? <p className="melody-notice">{notice}</p> : null}
            </>
          }

          {phase === "elsewhere" && song &&
          <>
              <button type="button" className="melody-card" onClick={searchPublic}>
                <span className="melody-card-art">
                  {song.artwork ?
                <Image src={song.artwork} alt="" className="w-full h-full" fittingType="fill" /> :
                <Disc3 size={20} aria-hidden="true" />}
                </span>
                <span className="melody-card-copy">
                  <strong>{song.title}</strong>
                  <span>{song.artist || "Unknown artist"}</span>
                </span>
                <span className="melody-card-play" aria-hidden="true">
                  <Search size={16} />
                </span>
              </button>
              <p className="melody-notice">This one isn’t on Public yet. Search the catalog to see what we have.</p>
              <button type="button" className="melody-retry" onClick={searchPublic}>
                <Search size={15} aria-hidden="true" /> Search Public
              </button>
            </>
          }

          {settled &&
          <>
              <p className="melody-notice">{notice || NOTICES[phase]}</p>
              {phase==="limited"?<button type="button" className="melody-retry" onClick={searchPublic}><Search size={15} aria-hidden="true"/> Search PUBLIC</button>:phase !== "unconfigured" &&
            <button type="button" className="melody-retry" onClick={listen}>
                  <Mic size={15} aria-hidden="true" /> Listen again
                </button>
            }
            </>
          }
        </div>
      </section>
    </div>,
    document.body
  );
}