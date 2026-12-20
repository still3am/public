import { melodySmallTalk, pickReason, offeredPick } from "@/lib/melodyPersonality";
import { artistQuestion, artistAnswer } from "@/lib/melodyArtistAnswers";
import { melodyAppearance } from "@/lib/melodyAppearance";
import { hasPaletteDiscovery } from "@/lib/themePalettes";
import { applyDiscoveredPalette, useTheme } from "@/lib/useTheme";
import { createMelodyVoiceEndpoint, hasMelodyWakePhrase } from "@/lib/melodyVoiceInput";
import LyricInterlude from "@/components/LyricInterlude";
import { listeningQuestion, listeningWindow } from "@/lib/melodyListeningQuestions";
import { readAllPages } from "@/lib/readPages";
import { MELODY_TONE, pickMelodyVoice } from "@/lib/melodyVoice";
import { createMelodyVoiceCapture } from "@/lib/melodyVoiceCapture";
import { transcribeMelodySamples } from "@/lib/melodyTranscribe";
import { clearMelodyFeedback, readMelodyFeedback, saveMelodyFeedback } from "@/lib/melodyFeedback";
import { findSongInfo } from "@/lib/songInfo";
import { analyzeMelodyAudio, melodyRelatedArtists } from "@/lib/melodyMusicInfo";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { AudioLines, Check, Copy, MessageSquareHeart, Disc3, Heart, Ellipsis, Pause, Play, Plus, Send, ThumbsDown, ThumbsUp, Volume2, Square } from "lucide-react";
import MelodyFlow from "./MelodyFlow";
import MelodyMark from "./MelodyMark";
import { copyText } from "@/lib/shareLink";
import SendTrackModal from "@/components/track/SendTrackModal";
import { Image } from "@/components/ui/image";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { base44 } from "@/api/base44Client";
import { getPlaylist } from "@/lib/collaborativePlaylists";
import { loadMyPlaylistList } from "@/lib/myPlaylistList";
import { addPlaylistTracks } from "@/lib/playlistActions";
import { entityRows } from "@/lib/entityRows";
import { melodyProfileCommand, prepareMelodyProfileChange, sameMelodyProfileValue } from "@/lib/melodyProfile";
import { artistTrackRole } from "@/lib/artistTrackRole";
import { favoriteSongIntent, melodyFavorite, melodyChoice, melodyPlayIntent, melodyName, basicMelodyPicks, exactMelodyTracks, melodyPlaylist, melodyTrackFactsRequest } from "@/lib/melodyCatalog";
import { useAuth } from "@/lib/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import { generateMix, mixSongKey, playableTracks } from "@/lib/aiPlaylist";
import { getPublishedTracks, peekPublishedTracks } from "@/lib/catalogCache";
import MelodyOverlay from "./MelodyOverlay";
import { describeMelodySessionEvent, melodyActivityTracks, melodyDestination, melodyPage, publicHelp, readMelodyActivity, readMelodySession, setMelodyActivity } from "@/lib/melodyActivity";
import { findListeningTracks, melodyListeningStats } from "@/lib/melodyHistory";
import { describeMelodyTaste, readMelodyMemory, updateMelodyMemory } from "@/lib/melodyMemory";
import { clearlyOutsidePublic, localPublicGuide, PUBLIC_ONLY_REPLY } from "@/lib/melodyPublicGuide";
import { askMelody, isMelodyCreditError, withMelodyTimeout } from "@/lib/melodyConversation";
import { loadMelodyLyrics, wantsMelodyLyrics } from "@/lib/melodyLyrics";
import { loadMelodyArtist } from "@/lib/melodyArtist";
import { melodyExpression } from "@/lib/melodyExpression";
import { melodyNowPlaying, melodyPreferences } from "@/lib/melodyContext";


const greetedThisSession = new Set();
const COMPOSER_HINT = "Tell me what’s on your mind";

function hasSeenGreeting(key) {
  if (greetedThisSession.has(key)) return true;
  try { return localStorage.getItem(key) === "seen"; }
  catch { return false; }
}

function updateTranscriptFade(log) {
  const remaining = log.scrollHeight - log.clientHeight - log.scrollTop;
  log.toggleAttribute("data-fade-top", log.scrollTop > 3);
  log.toggleAttribute("data-fade-bottom", remaining > 3);
}

function TypedLine({ text }) {
  const words = text.split(/(\s+)/);
  const interval = Math.min(44, 1450 / Math.max(1, Math.ceil(words.length / 2)));
  return <p className="melody-typed-line">
    <span className="sr-only">{text}</span>
    <span aria-hidden="true">
      {words.map((word, index) => /\S/.test(word)
        ? <span key={index} className="melody-typed-word" style={{ "--word-delay": Math.floor(index / 2) * interval + "ms" }}>{word}</span>
        : word)}
    </span>
  </p>;
}

function MelodyTrack({ track, player, disabled, featured = false }) {
  const current = player.currentTrack?.id === track.id;
  const playing = current && player.isPlaying;
  const Icon = playing ? Pause : Play;
  function play() {
    if (current) {
      if (playing) return player.pausePlayback();
      return player.togglePlay();
    }
    const index = player.queue.findIndex((entry) => entry.id === track.id);
    if (index >= 0) return player.playQueueItem(index);
    player.playTrackAt([track], 0);
  }
  return (
    <button type="button" className="melody-track" data-featured={featured} data-current={current}
      disabled={disabled} aria-label={(playing ? "Pause " : "Play ") + track.title}
      onClick={(event) => {
        event.stopPropagation();
        play();
      }}>
      <span className="melody-track-art">
        {track.cover_art_url
          ? <Image src={track.cover_art_url} alt="" className="w-full h-full" fittingType="fill" />
          : <Disc3 size={21} aria-hidden="true" />}
      </span>
      <span className="melody-track-copy">
        <strong>{track.title}</strong>
        <span>{track.artist || track.uploader_name || "Unknown artist"}</span>
      </span>
      <span className="melody-track-control"><Icon size={17} fill="currentColor" aria-hidden="true" /></span>
    </button>
  );
}

export default function MelodyAssistant({ onClose, docked = false }) {
  const { user, checkUserAuth } = useAuth();
  const { theme, palette } = useTheme();
  const greetingKey = "public:melody:greeting:" + (user?.id || "guest");
  const [firstOpen] = useState(() => !hasSeenGreeting(greetingKey));

  useEffect(() => {
    greetedThisSession.add(greetingKey);
    try { localStorage.setItem(greetingKey, "seen"); }
    catch { /* Keep the greeting once per app session if storage is off. */ }
  }, [greetingKey]);
  const location = useLocation();
  const navigate = useNavigate();
  const publicPage = melodyPage(location.pathname, location.search);
  const [artistView, setArtistView] = useState(null);
  const artistRoute = JSON.stringify([location.pathname, location.search, user?.id, user?.show_explicit === true]);
  const viewedArtist = artistView?.route === artistRoute ? artistView.context : null;
  useEffect(() => {
    let current = true;
    setArtistView(null);
    const page = melodyPage(location.pathname, location.search);
    if (page?.name === "Artist page") {
      loadMelodyArtist(page, user?.show_explicit === true).then(context => {
        if (current) setArtistView({ route: artistRoute, context });
      }).catch(() => {});
    }
    return () => { current = false; };
  }, [location.pathname, location.search, user?.id, user?.show_explicit]);
  const library = useLibrary();
  const player = usePlayer();
  const [request, setRequest] = useState("");
  const [copyFeedback, setCopyFeedback] = useState("");
  const [reply, setReply] = useState("");
  const [pendingQuestion, setPendingQuestion] = useState("");
  const [writing, setWriting] = useState(null);
  const [retry, setRetry] = useState(null);
  const [conversation, setConversation] = useState([]);
  const [statsSuggestions, setStatsSuggestions] = useState([]);
  const [feedbackStatus, setFeedbackStatus] = useState(null);
  const feedbackRevision = useRef(0);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [wakePhraseOnly, setWakePhraseOnly] = useState(false);
  const ignoredVoiceTurns = useRef(0);
  const [expression, setExpression] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const speech = useRef(null);
  const [lightShow, setLightShow] = useState(null);
  const [identify, setIdentify] = useState(false);
  const [matches, setMatches] = useState([]);
  const [matchIndex, setMatchIndex] = useState(0);
  const focusedMatch = matches[matchIndex];
  const [showMatches, setShowMatches] = useState(false);
  const [tuneVisible, setTuneVisible] = useState(false);
  const [tuneEngaged, setTuneEngaged] = useState(false);
  const [tuneFeedback, setTuneFeedback] = useState("");
  const [trackFeedback, setTrackFeedback] = useState("");
  const [profileDraft, setProfileDraft] = useState(null);
  const [sendDraft, setSendDraft] = useState(null);
  const [recipientHint, setRecipientHint] = useState("");

  function showTracks(tracks) {
    setMatches(tracks);
    setMatchIndex(0);
    setShowMatches(Boolean(tracks.length));
    setTuneVisible(Boolean(tracks.length));
    setTuneEngaged(false);
    setTuneFeedback("");
    setTrackFeedback("");
  }
  const sheetRef = useRef(null);
  const drag = useRef(null);
  const ignoreHandleClick = useRef(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const songMenu = useRef(null);
  const tunePanel = useRef(null);
  const menuOpen = useRef(false);
  const transcript = useRef(null);
  const followTranscript = useRef(true);
  const recognition = useRef(null);
  const voiceTimer = useRef(null);
  const preferRecorder = useRef(false);
  const voiceCapture = useRef(null);
  const fallbackVoice = useRef(null);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState("");
  const expressionTimer = useRef(null);
  const voiceSession = useRef(false);
  const startTurnRef = useRef(null);
  const playedThisTurn = useRef(false);
  const releaseVoiceAudio = useRef(null);
  const active = useRef(false);
  const running = useRef(false);
  const lastMelodyPick = useRef(null);
  const recentMix = useRef([]);
  const tasteHistory = useRef(null);
  const lastStatsTopic = useRef(null);
  const basicUntil = useRef(0);
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      clearTimeout(voiceTimer.current);
      const listener = recognition.current;
      recognition.current = null;
      listener?.abort();
      fallbackVoice.current?.controller.abort();
      fallbackVoice.current?.capture?.stop();
      voiceCapture.current?.dispose();
      voiceCapture.current = null;
      releaseVoiceAudio.current?.();
      releaseVoiceAudio.current = null;
      clearTimeout(expressionTimer.current);
      if (speech.current) {
        clearTimeout(speech.current.timeout);
        clearTimeout(speech.current.startTimeout);
        speech.current = null;
        window.speechSynthesis?.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!identify && !sendDraft) sheetRef.current?.focus({ preventScroll: true });
  }, [identify, sendDraft]);

  useEffect(() => {
    const panel = sheetRef.current;
    const viewport = window.visualViewport;
    if (!panel || !viewport) return;
    let frame = 0;
    function measure() {
      frame = 0;
      const typing = panel.contains(document.activeElement) && document.activeElement?.matches("input");
      const offset = typing && viewport.scale < 1.05
        ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
        : 0;
      panel.style.setProperty("--melody-keyboard-inset", offset + "px");
      panel.style.setProperty("--melody-visible-height", (offset > 0 ? viewport.height : window.innerHeight) + "px");
      panel.toggleAttribute("data-keyboard-open", offset > 80);
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    viewport.addEventListener("resize", schedule);
    viewport.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    panel.addEventListener("focusin", schedule);
    panel.addEventListener("focusout", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", schedule);
      viewport.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      panel.removeEventListener("focusin", schedule);
      panel.removeEventListener("focusout", schedule);
    };
  }, [identify, sendDraft]);

  useEffect(() => {
    const log = transcript.current;
    if (!log) return;
    if (followTranscript.current) log.scrollTop = log.scrollHeight;
    updateTranscriptFade(log);
  }, [conversation, pendingQuestion, reply, matches, retry, identify, sendDraft]);

  useEffect(() => {
    const log = transcript.current;
    if (!log || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => updateTranscriptFade(log));
    observer.observe(log);
    return () => observer.disconnect();
  }, [identify, sendDraft]);

  useEffect(() => {
    function pauseWhenHidden() {
      if (document.hidden) stopVoice();
    }
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => document.removeEventListener("visibilitychange", pauseWhenHidden);
  }, []);

  useEffect(() => {
    if (!tuneVisible || !showMatches || tuneEngaged || busy) return;
    const timer = setTimeout(() => {
      if (tunePanel.current?.contains(document.activeElement)) songMenu.current?.focus({ preventScroll: true });
      setTuneVisible(false);
    }, 15000);
    return () => clearTimeout(timer);
  }, [matches, matchIndex, showMatches, tuneVisible, tuneEngaged, busy]);

  useEffect(() => {
    if (!tuneFeedback) return;
    const timer = setTimeout(() => setTuneFeedback(""), 2500);
    return () => clearTimeout(timer);
  }, [tuneFeedback]);

  useEffect(() => {
    if (!lightShow) return;
    const timer = setTimeout(() => setLightShow(null), 6500);
    return () => clearTimeout(timer);
  }, [lightShow]);

  function expressReply(text, question) {
    const tone = melodyExpression(text, question);
    clearTimeout(expressionTimer.current);
    setExpression(tone);
    expressionTimer.current = setTimeout(() => setExpression(null), 2400);
  }

  function cancelReplyAudio() {
    if (!speech.current) return;
    clearTimeout(speech.current.timeout);
    clearTimeout(speech.current.startTimeout);
    speech.current = null;
    setSpeaking(false);
    window.speechSynthesis?.cancel();
  }

  function speakReply(text, manual = false) {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance || !text) return;
    cancelReplyAudio();
    setVoiceNotice("");
    const locale = navigator.language || "en-US";
    const preferred = pickMelodyVoice(synth.getVoices(), locale);
    const spoken = text.replace(/^\s*[•*]\s+/gm, "").replace(/\s*\n+\s*/g, " ");
    const playback = { timeout: null, startTimeout: null };
    speech.current = playback;
    setSpeaking(true);

    function attempt(voice) {
      const utterance = new window.SpeechSynthesisUtterance(spoken);
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || locale;
      Object.assign(utterance, MELODY_TONE);
      playback.utterance = utterance;
      const current = () => speech.current === playback && playback.utterance === utterance;
      let started = false;
      function finish(failed = false) {
        if (!current()) return;
        clearTimeout(playback.timeout);
        clearTimeout(playback.startTimeout);
        playback.utterance = null;
        if (failed && !started && voice) {
          synth.cancel();
          attempt(null);
          return;
        }
        speech.current = null;
        if (!active.current) return;
        setSpeaking(false);
        if (failed) setVoiceNotice(manual
          ? "This device couldn’t play the reply."
          : "Tap the speaker under the reply to hear it.");
      }
      function stalled() {
        if (!current()) return;
        if (!voice || started) synth.cancel();
        finish(true);
      }
      utterance.onstart = () => {
        if (!current()) return;
        started = true;
        clearTimeout(playback.startTimeout);
      };
      utterance.onend = () => finish();
      utterance.onerror = () => finish(true);
      playback.startTimeout = setTimeout(stalled, 3500);
      playback.timeout = setTimeout(stalled, Math.max(12000, spoken.length * 110));
      try {
        synth.resume();
        synth.speak(utterance);
      } catch { finish(true); }
    }

    attempt(preferred);
  }

  function stopVoice() {
    cancelReplyAudio();
    const capture = fallbackVoice.current;
    fallbackVoice.current = null;
    capture?.controller.abort();
    capture?.capture?.stop();
    setTranscribing(false);
    voiceSession.current = false;
    clearTimeout(voiceTimer.current);
    const listener = recognition.current;
    recognition.current = null;
    listener?.abort();
    setVoiceOn(false);
    setListening(false);
    setHearing(false);
    releaseVoiceAudio.current?.();
    releaseVoiceAudio.current = null;
  }

  function respond(text, aloud, question) {
    if (!active.current) return;
    setReply(text);
    setCopyFeedback("");
    if (question) {
      const turn = { key: crypto.randomUUID(), user: question, melody: text };
      feedbackRevision.current++;
      setFeedbackStatus(null);
      setConversation((turns) => [...turns, turn]);
    }
    expressReply(text, question);
    if (aloud && voiceSession.current) speakReply(text);
  }

  useEffect(() => {
    if (!listening && !speaking) return;
    const release = player.duckForVoice();
    releaseVoiceAudio.current = release;
    return () => {
      release();
      if (releaseVoiceAudio.current === release) releaseVoiceAudio.current = null;
    };
  }, [listening, speaking, player.duckForVoice]);

  async function songsFromLibrary(owner) {
    const entries = await readAllPages(options =>
      base44.entities.LibraryItem.filter({ user_id: owner }, { sort: "-created_date", ...options }));
    const ids = [...new Set(entries.map(row => row.track_id).filter(Boolean))];
    const byId = new Map();
    for (let index = 0; index < ids.length; index += 200) {
      if (!active.current) return [];
      const batch = ids.slice(index, index + 200);
      const rows = await readAllPages(options => base44.entities.Track.filter({ id: { $in: batch } }, options));
      for (const track of rows) byId.set(track.id, track);
    }
    return playableTracks(ids.map(id => byId.get(id)), {
      allowExplicit: user?.show_explicit === true, allowPrivateAudio: true,
    });
  }

  async function viewedPublicTrack() {
    const id = publicPage?.trackId;
    if (!id) return null;
    if (player.currentTrack?.id === id) return player.currentTrack;
    const cached = peekPublishedTracks().find(song => song.id === id);
    return cached || withMelodyTimeout(base44.entities.Track.get(id), 1800).catch(() => null);
  }

  async function melodyCatalog() {
    let tracks;
    try {
      tracks = await withMelodyTimeout(getPublishedTracks(), 15000);
    } catch (error) {
      tracks = peekPublishedTracks();
      if (!tracks.length) throw error;
    }
    return playableTracks(tracks, { allowExplicit: user?.show_explicit === true, allowPrivateAudio: true });
  }

  async function submit(raw, aloud = false, anchor = null) {
    const text = raw.trim().slice(0, 400).replace(/^(?:(?:hey|hi|okay|ok)[ ,]+)?melody\b[ ,:!?.;–—-]*/i, "");
    if (running.current) return;
    if (!text) {
      if (aloud) respond("I’m listening. What would you like to hear?", true);
      return;
    }
    setRequest("");
    setStatsSuggestions([]);
    setVoiceNotice("");
    setRetry(null);
    setTrackFeedback("");
    setRecipientHint("");
    setProfileDraft(null);
    setWriting(null);
    setTuneVisible(false);
    setTuneEngaged(false);
    setTuneFeedback("");
    let command = text.replace(/^(?:hey )?melody[, ]+/i, "").replace(/[’‘]/g, "'").toLowerCase().replace(/[.!?]+$/, "")
      .replace(/^(?:please\s+|(?:can|could|would) you(?: please)?\s+)/, "")
      .replace(/,? please$/, "")
      .replace(/^put on /, "play ");
    if (offeredPick(command, reply, !firstOpen && !conversation.length && !reply && !player.currentTrack && !viewedArtist?.name)) command = "you choose";
    const lyricsRequest = wantsMelodyLyrics(command, conversation);
    // Capture the recording and its clock together before any asynchronous lookup.
    const requestTrack = anchor || player.currentTrack;
    const requestPosition = requestTrack ? player.getPlaybackPosition?.(requestTrack.id) : null;
    const similarRequest = /^more like (?:this|that|it|this song)(?:[, ]+(?:but )?(?:slower|faster))?$/.test(command);
    if (!similarRequest) setShowMatches(false);
    const answer = (value) => {
      respond(value, aloud, text);
      if (!aloud && active.current) setWriting((stage) => stage ? { ...stage, reply: value } : null);
    };
    const appearance = melodyAppearance(command, {
      discovered: hasPaletteDiscovery(user?.id), mode: theme, palette,
    });
    if (appearance) {
      if (appearance.name && !applyDiscoveredPalette(user?.id, appearance.mode, appearance.name)) {
        return answer("I couldn’t change your appearance right now. Try again in a moment.");
      }
      return answer(appearance.reply);
    }
    const showRequest = /^(?:(?:show me|put on|start|give me|do|let me see) (?:a |the |some )?)?(fireworks(?: show)?|light show)$/.exec(command);
    const fireworksEmoji = /^(?:[🎆🎇]\uFE0F?\s*)+$/u.test(text);
    if (showRequest || fireworksEmoji) {
      const mode = fireworksEmoji || showRequest[1].startsWith("fireworks") ? "fireworks" : "lights";
      setLightShow({ mode, key: crypto.randomUUID() });
      return;
    }
    if (/^(?:that.s all|close|goodbye)$/.test(command)) {
      stopVoice();
      return onClose();
    }
    if (/^(?:identify(?: this song| a song)?|what.s (?:that|this) song|what song is playing(?: over there)?|listen to this)$/.test(command)) {
      stopVoice();
      setIdentify(true);
      return;
    }
    const reference = /^(?:play|save|queue) (?:(?:the )?(first|second|third)(?: one| song)?|(it|that))(?: next)?$/.exec(command);
    const position = ["first", "second", "third"].indexOf(reference?.[1]);
    const pick = reference ? (position >= 0 ? matches[position] : focusedMatch) : null;
    const similarReference = similarRequest ? focusedMatch : null;
    const track = anchor || pick || similarReference || player.currentTrack;
    if (similarRequest && !track) return answer("Pick a song first, then ask me for something similar.");
    playedThisTurn.current = false;
    running.current = true;
    setBusy(true);
    followTranscript.current = true;
    setPendingQuestion(text);
    if (!aloud) {
      const lookup = /\b(?:played|replayed|listened|listening history)\b/.test(command);
      const music = /^(?:play|queue|recommend|make .*mix|more like|try something)\b/.test(command);
      const status = lookup ? "I’ll look through your listening history."
        : music ? "I’m looking through Public for songs that fit."
        : "Give me a moment to work through that.";
      setWriting({ status, reply: "" });
    }
    try {
      const social = melodySmallTalk(command, conversation, melodyNowPlaying(player.currentTrack, player.isPlaying), viewedArtist?.name);
      if (social) return answer(social);
      const previousPick = lastMelodyPick.current;
      if (previousPick && previousPick.owner === user?.id && previousPick.response === reply &&
          /^(?:why|why that one|why this song|why did you (?:pick|choose|play) (?:it|that|this|that song|this song))$/.test(command)) {
        return answer(previousPick.reason);
      }
      const favorite = reply.endsWith("Want me to play it?") && reply.includes(melodyFavorite.title) && /^(?:yes|yeah|sure|go ahead|yes please)$/.test(command)
        ? "play" : favoriteSongIntent(command, reply);
      if (favorite) {
        const { title, artist, reason } = melodyFavorite;
        const label = "“" + title + "” by " + artist;
        if (favorite === "why") return answer(reason);
        const songs = await melodyCatalog().catch(() => []);
        if (!active.current) return;
        const song = songs.find(row => melodyName(row.title) === melodyName(title) && melodyName(row.artist) === melodyName(artist));
        showTracks(song ? [song] : []);
        if (!song) return answer("My favorite is " + label + ". I can’t play it here right now.");
        if (favorite === "queue") {
          player.addNextToQueue(song);
          return answer("My favorite is up next! " + label + ".");
        }
        if (favorite === "play") {
          playedThisTurn.current = true;
          player.playTrackAt([song], 0);
          return answer("Here’s my favorite, " + label + ".");
        }
        return answer("My favorite is " + label + ". Want me to play it?");
      }
      if (/^(?:show (?:me )?(?:the )?)?(?:next match|next suggestion|another match|another suggestion)$/.test(command)) {
        const next = matches[matchIndex + 1];
        if (!next) {
          setShowMatches(Boolean(focusedMatch));
          return answer("I’ve shown the available matches. Try another title, artist, or sound.");
        }
        setMatchIndex(matchIndex + 1);
        setShowMatches(true);
        setTuneVisible(true);
        return answer("Here’s another match from Public.");
      }

      const sendRequest = /^(?:send|share) +(.+?)(?: +(?:to|with) +(.+))?$/i.exec(
        text.replace(/^(?:please\s+|(?:can|could|would) you(?: please)?\s+)/i, "").replace(/[.!?]+$/, "")
      );
      if (sendRequest) {
        if (!user?.id) return answer("Sign in so I can help you send music on Public.");
        const [, songQuery, recipient = ""] = sendRequest;
        const reference = songQuery.toLowerCase();
        const ordinal = /^(?:the )?(first|second|third)(?: one| song)?$/.exec(reference)?.[1];
        let selected;
        if (ordinal) selected = matches[["first", "second", "third"].indexOf(ordinal)];
        else if (/^(?:this|this song|the current song|the song)$/.test(reference)) selected = anchor || player.currentTrack || focusedMatch;
        else if (/^(?:it|that|that song)$/.test(reference)) selected = focusedMatch || player.currentTrack;
        else {
          const catalog = await withMelodyTimeout(getPublishedTracks(), 15000);
          if (!active.current) return;
          const allowed = playableTracks(catalog, { allowExplicit: user.show_explicit === true, allowPrivateAudio: true });
          const songs = exactMelodyTracks(allowed, songQuery);
          if (songs.length > 1) {
            showTracks(songs.slice(0, 3));
            setRecipientHint(recipient);
            return answer("I found several versions. Say “send the second one,” or give me the artist to narrow it down.");
          }
          selected = songs[0];
        }
        if (!selected?.id) return answer("Which song should I send? Tell me its title or pick a song from my results.");
        if (aloud) stopVoice();
        setSendDraft({ track: selected, recipient });
        return answer("I’ve got “" + selected.title + ".” Pick the listener and review it before sending.");
      }
      const activityOn = /^(?:turn on|enable|use) (?:my )?(?:public )?activity(?: learning)?$/.test(command);
      const activityOff = /^(?:turn off|disable|clear|forget) (?:my )?(?:public )?activity(?: learning)?$/.test(command);
      if (activityOn || activityOff) {
        if (!user?.id) return answer("Sign in to manage activity learning.");
        setMelodyActivity(user.id, activityOn);
        return answer(activityOn
          ? "I’ll use the Public pages you visit and songs you save on this device to improve picks. Say “Turn off activity learning” anytime."
          : "Activity learning is off, and I cleared the activity I stored for it on this device.");
      }
      if (/^(?:what activity do you (?:see|use)|is activity learning (?:on|off))$/.test(command)) {
        const activity = readMelodyActivity(user?.id);
        return answer(activity.enabled
          ? "I can see the active Public page, player and recent music actions in this session. Activity learning is on, so page visits and saves can also improve picks for up to 30 days on this device."
          : "I can see the active Public page, player and recent music actions in this session. Say “Turn on activity learning” if you want page visits and saves to improve future picks on this device.");
      }
      const destination = melodyDestination(command);
      if (destination) {
        if (destination.requiresAuth && !user?.id) return answer("Sign in to open that part of Public.");
        if (!docked) onClose();
        navigate(destination.path);
        return;
      }
      const activityRequest = /^what (?:did i just (do|play|pause|save|remove|open)|have i done (?:here|in public)(?: recently)?|was i just doing)$/.exec(command);
      if (activityRequest) {
        const action = { play: "play", pause: "pause", save: "save", remove: "remove", open: "view" }[activityRequest[1]];
        const events = readMelodySession(user?.id);
        const latest = action ? events.findLast(event => event.kind === action) : events.at(-1);
        return answer(latest ? describeMelodySessionEvent(latest) + "." : "I don’t see that activity in this Public session yet.");
      }
      if (/^(?:what.s next|what is next|what.s (?:in |on )?(?:my |the )?queue|what is (?:in |on )?(?:my |the )?queue|show (?:me )?(?:my |the )?queue)$/.test(command)) {
        const upcoming = player.queue.slice(Math.max(0, player.currentIndex + 1), Math.max(0, player.currentIndex + 1) + 3);
        if (!upcoming.length) return answer("There’s nothing queued after the current track.");
        showTracks(upcoming);
        return answer("Up next: " + upcoming.map(song => "“" + song.title + "”").join(", ") + ".");
      }
      if (publicPage?.trackId && /^(?:what am i looking at|what (?:song|track) page am i on|which song is this page for)$/.test(command)) {
        const song = await viewedPublicTrack();
        if (!active.current) return;
        return answer(song?.title ? "You’re on the song page for “" + song.title + "”" +
          (song.artist ? " by " + song.artist : "") + "." : "You’re on a song page in Public.");
      }
      if (publicPage?.name === "Artist page" && /^(?:where am i|what (?:page|screen) am i on|what am i looking at|whose (?:artist )?page (?:is this|am i on)|what artist (?:page )?am i (?:on|viewing)|which artist is this)$/.test(command)) {
        const artist = viewedArtist || await loadMelodyArtist(publicPage, user?.show_explicit === true);
        if (!active.current) return;
        return answer(artist?.name ? "You’re on " + artist.name + "’s artist page in Public."
          : "You’re on an artist page, but I couldn’t load their details right now.");
      }
      const artistIntent = !lyricsRequest && publicPage?.name === "Artist page" && artistQuestion(command);
      if (artistIntent) {
        const context = viewedArtist || await loadMelodyArtist(publicPage, user?.show_explicit === true);
        if (!active.current) return;
        const local = artistAnswer(context, artistIntent);
        if (local) {
          if (local.tracks.length) showTracks(local.tracks);
          return answer(local.text);
        }
      }
      const help = lyricsRequest ? null : publicHelp(command, publicPage);
      if (help) return answer(help);
      if (clearlyOutsidePublic(command)) return answer(PUBLIC_ONLY_REPLY);
      const listeningIntent = listeningQuestion(command);
      const statsIntent = publicPage?.name === "Artist page" && !/\b(?:my|i|me)\b/.test(command) ? null
        : listeningIntent?.followUp ? lastStatsTopic.current : listeningIntent;
      if (statsIntent?.topic) {
        if (!user?.id) return answer("Sign in to see your Public listening stats.");
        const { topic, target } = statsIntent;
        const catalog = await melodyCatalog();
        if (!active.current) return;
        let countedTrack = listeningIntent?.followUp ? statsIntent.track : null;
        if (topic === "count" && !countedTrack) {
          const query = target.replace(/^[“"']|[”"']$/g, "");
          const matches = /^(?:this|this song|that song|it|the current song)$/.test(query)
            ? [requestTrack].filter(Boolean) : exactMelodyTracks(catalog, query);
          if (!matches.length) return answer("Which song do you mean? Try its title and artist, or ask about the current song.");
          if (matches.length > 1) return answer("I found more than one version. Give me the song title and artist.");
          countedTrack = matches[0];
        }
        const now = new Date();
        const stats = await withMelodyTimeout(melodyListeningStats(user.id, command,
          countedTrack ? [...catalog, countedTrack] : catalog, now), 15000);
        if (!active.current) return;
        lastStatsTopic.current = { ...statsIntent, track: countedTrack };
        const { label: period } = listeningWindow(command, now);
        setStatsSuggestions(
          ["today", "this week", "last week", "this month"].filter(option => option !== period).slice(0, 2)
        );
        if (topic === "unique") {
          const count = stats.uniqueTracks;
          return answer("You listened to " + count + (count === 1 ? " different song " : " different songs ") + period + ".");
        }
        if (countedTrack) {
          const count = stats.playCounts.get(countedTrack.id) || 0;
          if (count) showTracks([countedTrack]);
          return answer(count
            ? "I counted " + count + (count === 1 ? " recorded play" : " recorded plays") + " of “" + countedTrack.title + "” " + period + "."
            : "I don’t see a recorded play of “" + countedTrack.title + "” " + period + ".");
        }
        if (!stats.seconds) return answer("I don’t see any recorded listening " + period + ".");
        if (topic === "song" || topic === "songs") {
          const tracks = topic === "song" ? stats.tracks.slice(0, 1) : stats.tracks;
          if (!tracks.length) return answer("I found listening activity " + period + ", but couldn’t match it to songs in Public.");
          showTracks(tracks);
          const top = tracks[0];
          if (topic === "song") return answer("Your most played song " + period + " was “" + top.title + "”" +
            (top.artist ? " by " + top.artist : "") + ".");
          return answer("Your top songs " + period + " were " + tracks.map(song => song.title).join(", ") + ".");
        }
        if (stats.tracks.length && topic !== "artists") showTracks(stats.tracks);
        if (topic === "artists" && stats.artists.length) {
          return answer("Your top artists " + period + " were " + stats.artists.map(([artist]) => artist).join(", ") + ".");
        }
        const minutes = Math.round(stats.seconds / 60);
        const duration = stats.seconds < 60 ? "less than a minute"
          : minutes >= 60 ? Math.floor(minutes / 60) + " hr " + (minutes % 60) + " min" : minutes + " minutes";
        return answer("You listened for " + duration + " across " + stats.sessions + " recorded " + (stats.sessions === 1 ? "session " : "sessions ") + period + ".");
      }

      const tasteQuestion = /^(?:what (?:is my|s my) (?:music |listening )?taste|what (?:music|genres|artists) do i (?:like|listen to)|tell me about my (?:music )?taste)$/.test(command.replace(/[’']/g, " "));
      const savedRequest = /^(?:(?:show(?: me)?|list|play|find|what are) (?:some of )?my (?:saved (?:songs|tracks|music)|(?:library|liked|favorite|favourite) (?:songs|tracks))(?: (?:by|from) (.+))?|what(?: is|'s) in my library|play (?:something|music) from my library)$/.exec(command);
      if (tasteQuestion || savedRequest) {
        if (!user?.id) return answer("Sign in and I can use your Public library and listening history.");
        if (savedRequest) {
          let songs;
          try {
            songs = await withMelodyTimeout(songsFromLibrary(user.id), 12000);
          } catch {
            return answer("I couldn’t load your library right now. Try asking again in a moment.");
          }
          if (!active.current) return;
          const artist = savedRequest[1];
          if (artist) songs = songs.filter(song => [song.artist, song.uploader_name].some(name => name?.toLowerCase().includes(artist)));
          if (!songs.length) return answer("I couldn’t find any playable saved songs that match.");
          showTracks(songs.slice(0, 3));
          if (command.startsWith("play ")) {
            playedThisTurn.current = true;
            player.playTrackAt(songs, 0);
            return answer("Playing “" + songs[0].title + "” from your library.");
          }
          return answer("From your library: " + songs.slice(0, 3).map(song => "“" + song.title + "”").join(", ") + ".");
        }
        const catalog = await melodyCatalog();
        if (!active.current) return;
        const listens = await withMelodyTimeout(findListeningTracks(user.id, "my most replayed songs", catalog), 2500).catch(() => []);
        if (!active.current) return;
        const taste = describeMelodyTaste({ catalog, listens, liked: readMelodyMemory(user.id).liked }, library.ids);
        const notes = [
          taste.genres.length && "You lean toward " + taste.genres.join(", ") + ".",
          taste.artists.length && "Artists that stand out are " + taste.artists.join(", ") + ".",
        ].filter(Boolean);
        return answer(notes.length ? notes.join(" ") : "I’m still getting to know your taste. Save or replay a few songs and I’ll have more to go on.");
      }

      const trackFacts = melodyTrackFactsRequest(command);
      if (trackFacts) {
        const named = command.match(/^(?:when (?:did|was)|what year (?:did|was)|(?:what|which) album (?:is|was)) (.+?) (?:come out|released|on|from)$/)?.[1]
          || command.match(/^release date (?:of|for) (.+)$/)?.[1];
        let song = requestTrack;
        if (named && !/^(?:this|that|it|(?:this|that|the current) (?:song|track))$/.test(named)) {
          const rows = exactMelodyTracks(await melodyCatalog(), named);
          if (!active.current) return;
          if (!rows.length) return answer("I couldn’t find that song in Public. Try its title and artist.");
          if (rows.length > 1) return answer("I found a few versions. Give me the title and artist so I can check the right one.");
          song = rows[0];
        }
        if (!song) return answer("Play a song or give me its title and artist.");
        const title = "“" + song.title + "”";
        if (trackFacts === "duration") {
          const duration = Math.round(Number(song.duration_seconds || (player.currentTrack?.id === song.id ? player.duration : 0)));
          if (!(duration > 0 && Number.isFinite(duration))) return answer("Public doesn’t have a duration for " + title + " yet.");
          const minutes = Math.floor(duration / 60);
          const seconds = duration % 60;
          return answer(title + " runs " + minutes + (minutes === 1 ? " minute" : " minutes") +
            (seconds ? " and " + seconds + (seconds === 1 ? " second" : " seconds") : "") + ".");
        }
        if (trackFacts === "genre" && song.genre && song.genre.toLowerCase() !== "other") return answer("Public lists " + title + " as " + song.genre + ".");
        if (trackFacts === "album" && song.album_name) return answer(title + " is listed on " + song.album_name + " in Public.");
        if (trackFacts === "release" && Number(song.release_year) >= 1900) return answer("Public lists " + title + " as a " + song.release_year + " release.");
        const info = await withMelodyTimeout(findSongInfo(song), 7000).catch(() => null);
        if (!active.current) return;
        if (trackFacts === "album" && info?.album) return answer("MusicBrainz lists " + title + " on " + info.album + ".");
        if (trackFacts === "genre" && info?.genres?.length) return answer("MusicBrainz tags " + title + " as " + info.genres.slice(0, 3).join(", ") + ".");
        if (trackFacts === "release" && info?.releaseDate) return answer("MusicBrainz dates the matched release of " + title + " to " + info.releaseDate + ".");
        return answer("I couldn’t verify the " + (trackFacts === "release" ? "release date" : trackFacts) + " for " + title + ".");
      }

      const creditsRequest = /\b(?:who (?:wrote|produced|composed|mixed|engineered|arranged)|(?:song|track|recording) credits|credits (?:for|on) (?:this|that))\b/.test(command);
      const audioRequest = /^(?:(?:what(?:'s| is)|tell me) (?:the |this song.s )?(?:bpm|tempo|musical key|key)(?: |$)|what key is|how fast is (?:this|that|the current) (?:song|track)|analyze (?:this|the current) (?:song|track))/.test(command);
      if (creditsRequest || audioRequest) {
        if (!requestTrack) return answer("Put a song on first, then ask me about it.");
        if (audioRequest) {
          const knownBpm = Number(requestTrack.bpm);
          const analysis = await analyzeMelodyAudio(requestTrack).catch(() => null);
          const bpm = knownBpm > 0 ? Math.round(knownBpm) : analysis?.bpm;
          const details = [bpm && "about " + bpm + " BPM", analysis?.key && "likely in " + analysis.key].filter(Boolean);
          return answer(details.length ? requestTrack.title + " is " + details.join(", ") + "." : "I couldn’t get a reliable tempo or key estimate for " + requestTrack.title + ".");
        }
        const info = await withMelodyTimeout(findSongInfo(requestTrack), 8000).catch(() => null);
        const requested = /\bproduced\b/.test(command) ? ["Producer", info?.producer]
          : /\bwrote\b/.test(command) ? ["Songwriting", [info?.writer, info?.composer, info?.lyricist].filter(Boolean).join(", ")]
          : /\bcomposed\b/.test(command) ? ["Composer", info?.composer]
          : /\bmixed\b/.test(command) ? ["Mixer", info?.mixer]
          : /\bengineered\b/.test(command) ? ["Engineer", info?.engineer]
          : /\barranged\b/.test(command) ? ["Arranger", info?.arranger] : null;
        const credits = (requested ? [requested] : [["Producer", info?.producer], ["Writer", info?.writer],
          ["Composer", info?.composer], ["Lyricist", info?.lyricist], ["Mixer", info?.mixer],
          ["Engineer", info?.engineer], ["Arranger", info?.arranger]]).filter(([, names]) => names);
        return answer(credits.length ? "MusicBrainz credits for “" + requestTrack.title + ".” " +
          credits.map(([role, names]) => role + " — " + names).join(". ") + "."
          : "I couldn’t verify " + (requested ? requested[0].toLowerCase() + " credits" : "credits") + " for “" + requestTrack.title + "” in MusicBrainz.");
      }
      const guideAnswer = lyricsRequest ? null : localPublicGuide(command);
      if (guideAnswer) return answer(guideAnswer);

      if (/^(?:clear|forget|reset) (?:my |saved |reply )*(?:reply )?feedback$/.test(command)) {
        if (!user?.id) return answer("Sign in to manage saved reply feedback.");
        await clearMelodyFeedback(user.id);
        feedbackRevision.current++;
        setFeedbackStatus(null);
        setConversation(turns => turns.map(turn => ({ ...turn, rating: null })));
        return answer("I cleared your saved reply feedback. Your music preferences are still here.");
      }
      if (/^(?:what (?:have you|did you) learn(?:ed)? from (?:my )?feedback|show (?:me )?my (?:saved |reply )?feedback)$/.test(command)) {
        if (!user?.id) return answer("Sign in so I can remember feedback across chats.");
        try {
          const feedback = await withMelodyTimeout(readMelodyFeedback(user.id), 5000);
          if (!feedback) return answer("I don’t have any saved reply ratings yet. Tap the feedback icon under a reply to show me what worked.");
          const notes = [
            (feedback.tooMuchDetail > 0 || feedback.helpfulShort > feedback.helpfulDetailed) && "I’ll keep answers shorter when I can.",
            feedback.helpfulDetailed > feedback.helpfulShort && !feedback.tooMuchDetail && "I’ll give more detail when it helps.",
            feedback.missedIntent > 0 && "I’ll ask a quick question when I’m unsure what you want.",
            feedback.wrongAnswer > 0 && "I’ll be clearer about what I can verify.",
          ].filter(Boolean);
          const count = feedback.total === 1 ? "one recent rating" : feedback.total + " recent ratings";
          return answer(["I’m using " + count + " from your account.", ...notes, "Say “Clear my feedback” to reset what I’ve learned from ratings."].join(" "));
        } catch {
          return answer("I couldn’t load your saved feedback. Try again in a moment.");
        }
      }
      const remember = /^remember (?:that )?(.+)$/i.exec(text.replace(/^(?:please\s+|(?:can|could|would) you(?: please)?\s+)/i, ""));
      const forget = /^(?:forget|clear|reset) (?:my |your )?(?:saved )?(?:preferences|memory|what you remember about me)$/.test(command);
      const recall = /^(?:what do you remember about me|show (?:me )?my (?:saved )?preferences)$/.test(command);
      const avoid = /^(?:never (?:play|recommend) (?:this|that|it|this song)(?: again)?|don.t (?:play|recommend) (?:this|that|it|this song) again)$/.test(command);
      if (remember || forget || recall || avoid) {
        if (!user?.id) return answer("Sign in so I can keep preferences for your Public account.");
        if (recall) {
          const memory = readMelodyMemory(user.id);
          const notes = [
            ...memory.preferences,
            ...memory.liked.map((song) => "Recommend more like “" + song.title + "”"),
            ...memory.avoided.map((song) => "Skip recommendations for “" + song.title + "”"),
          ];
          return answer(notes.length ? "Here’s what I’ve saved on this device:\n" + notes.map((item) => "• " + item).join("\n")
            : "I don’t have any saved preferences for you on this device. Try “Remember I like live versions.”");
        }
        if (forget) {
          await clearMelodyFeedback(user.id);
          updateMelodyMemory(user.id, { clear: true });
          tasteHistory.current = null;
          return answer("I cleared your saved reply feedback and the preferences stored on this device.");
        }
        if (avoid) {
          const selected = /\bthis\b/.test(command)
            ? player.currentTrack || focusedMatch : focusedMatch || player.currentTrack;
          if (!selected?.id) return answer("Play or find a song first so I know which one to avoid.");
          updateMelodyMemory(user.id, { avoid: selected });
          return answer("I’ll leave “" + selected.title + "” out of future recommendations.");
        }
        updateMelodyMemory(user.id, { preference: remember[1] });
        return answer("I’ll keep that in mind for recommendations on this device.");
      }
      const profileCommand = melodyProfileCommand(command);
      if (profileCommand) {
        if (!user?.id) return answer("Sign in to change your Public profile.");
        const source = profileCommand.reference;
        const ordinal = ["first", "second", "third"].findIndex((word) => source.startsWith("the " + word));
        const selected = ordinal >= 0 ? matches[ordinal]
          : /^(it|that)$/.test(source) ? focusedMatch || player.currentTrack : player.currentTrack;
        if (!selected?.id) return answer("Pick a song first so I know which one belongs on your profile.");
        const account = await base44.auth.me();
        if (!active.current || account?.id !== user.id) return;
        const change = prepareMelodyProfileChange(account, profileCommand, selected);
        if (!change) return answer("My Rotation already has eight songs. Remove one on your profile before adding another.");
        if (sameMelodyProfileValue(change.before, change.after)) return answer(selected.title + " is already there.");
        setProfileDraft({ ...change, field: profileCommand.field, track: selected, owner: account.id });
        if (aloud) stopVoice();
        return answer("Review this change before it appears on your profile.");
      }
      if (reference && !pick && (position >= 0 || !/^save\b/.test(command))) {
        return answer(matches.length ? "That result isn’t in this list." : "Find a song first, then tell me which one you want.");
      }
      if (pick && /^play\b/.test(command) && !/ next$/.test(command)) {
        playedThisTurn.current = true;
        player.playTrackAt([pick], 0);
        return answer("Playing " + pick.title + ".");
      }
      if (pick && (/^queue\b/.test(command) || /^play\b.* next$/.test(command))) {
        player.addNextToQueue(pick);
        return answer("Queued " + pick.title + " to play next.");
      }
      if (/^(?:pause|stop)(?: (?:the )?(?:music|playback))?$/.test(command)) {
        if (player.isPlaying) player.pausePlayback();
        return answer("Playback is paused.");
      }
      if (/^(?:resume|continue playing)$/.test(command) || (track && command === "play music")) {
        if (!track) return answer("Ask me to find something to play.");
        if (!player.isPlaying) player.togglePlay();
        return answer("Playing " + track.title + ".");
      }
      if (/^(?:next(?: song| track)?|skip(?: this(?: song)?| track)?)$/.test(command)) {
        if (!track) return answer("There’s nothing playing yet.");
        await player.next();
        return answer("Skipped.");
      }
      if ((pick && /^save\b/.test(command)) || /^save (?:this|it|this song)(?: to (?:my |the )?library)?$/.test(command)) {
        if (!user?.id) return answer("Sign in to save songs to your library.");
        if (!track) return answer("Play a song first, then ask me to save it.");
        if (library.isInLibrary(track.id)) return answer(track.title + " is already saved.");
        if (library.isPending(track.id)) return answer("That song is already being updated.");
        const saved = await library.toggle(track);
        return answer(saved ? "Saved " + track.title + " to your library." : "I couldn’t save that song.");
      }
      if (/^(?:what.s (?:playing|on now)|what is (?:playing|on now)|what am i listening to|what song am i listening to|what are we listening to|what song are we listening to|what is this song|what song is this)$/.test(command)) {
        const current = player.currentTrack;
        if (!current) return answer("Nothing is playing right now.");
        return answer(melodyNowPlaying(current, player.isPlaying));
      }

      const playlistCommand = /^(?:(?:add|save|put) (this song|this|it|that|the (?:first|second|third)(?: one| song)?) (?:to|in|into) (.+)|play (?:my |the )?playlist (.+))$/i.exec(text.replace(/^(?:please\s+|(?:can|could|would) you(?: please)?\s+)/i, "").replace(/[.!?]+$/, ""));
      if (playlistCommand && !/^(?:my |the )?library$/i.test(playlistCommand[2] || "")) {
        if (!user?.id) return answer("Sign in to use your Public playlists.");
        const name = (playlistCommand[2] || playlistCommand[3]).replace(/^(?:my |the )?playlist\s+/i, "");
        const { rows, partial } = await withMelodyTimeout(loadMyPlaylistList(base44, user.id, getPlaylist), 16000);
        if (!active.current) return;
        const playlists = melodyPlaylist(rows, name);
        if (playlists.length !== 1) return answer(playlists.length
          ? "You have more than one playlist with that name. Open the playlist you want in Public."
          : partial ? "I couldn’t check all of your playlists. Please try again."
            : "I couldn’t find a playlist named “" + name + "” in your account.");
        const playlist = await withMelodyTimeout(getPlaylist(playlists[0].id), 15000);
        if (!active.current) return;
        if (playlistCommand[3]) {
          const catalog = await withMelodyTimeout(getPublishedTracks(), 15000);
          if (!active.current) return;
          const available = playableTracks(catalog, { allowExplicit: user.show_explicit === true, allowPrivateAudio: true });
          const byId = new Map(available.map((song) => [song.id, song]));
          const tracks = (playlist.track_ids || []).map((id) => byId.get(id)).filter(Boolean);
          if (!tracks.length) return answer("There are no playable songs in " + playlist.name + ".");
          playedThisTurn.current = true;
          player.playTrackAt(tracks, 0);
          return answer("Playing your playlist " + playlist.name + ".");
        }
        const source = playlistCommand[1].toLowerCase();
        const ordinal = ["first", "second", "third"].findIndex((word) => source.startsWith("the " + word));
        const target = ordinal >= 0 ? matches[ordinal] : /^(it|that)$/.test(source) ? focusedMatch || player.currentTrack : player.currentTrack;
        if (!target?.id) return answer("Pick a song first, then ask me to add it to " + playlist.name + ".");
        if (playlist.track_ids?.includes(target.id)) return answer(target.title + " is already in " + playlist.name + ".");
        if ((await base44.auth.me())?.id !== user.id || !active.current) return;
        const saved = await addPlaylistTracks(playlist.id, [target.id]);
        return answer(saved.track_ids?.includes(target.id) ? "Added " + target.title + " to " + playlist.name + "."
          : "I couldn’t confirm the change to " + playlist.name + ".");
      }

      const historyRequest = /^(?:what was the last (?:song|track) i (?:played|heard|listened to)|what did i listen to recently)$/.test(command) || /(?:what|find|show|tell me).*(?:i (?:played|heard|listened|replayed|kept playing)|(?:my |listening )history)|^what have i been (?:playing|listening to)/.test(command);
      if (historyRequest) {
        if (!user?.id) return answer("Sign in to look up your listening history.");
        const catalog = await melodyCatalog();
        if (!active.current) return;
        const results = await withMelodyTimeout(findListeningTracks(user.id, command, catalog), 15000);
        if (!active.current) return;
        showTracks(results);
        return answer(results.length
          ? "From your listening history " + listeningWindow(command).label + ": " + results.map(song => "“" + song.title + "”").join(", ") + "."
          : "I didn’t find any playable tracks in that part of your history.");
      }

      const wantsNext = /^(?:queue|add to (?:my |the )?queue)\s/.test(command)
        || /^(?:play|give me|find)\s.+\snext$/.test(command);
      // Speaking makes the intent obvious, so a loose ask like "recommend
      // something" still counts as a music request when it's said out loud.
      const spokenMusicAsk = aloud
        && /\b(?:play|put on|queue|recommend|suggest|find|give me|shuffle|make|more)\b/.test(command)
        && /\b(?:songs?|music|tracks?|tunes?|mix|playlist|beats?|something|anything)\b/.test(command);
      const intent = melodyPlayIntent(command);
      const discovery = intent.choice || spokenMusicAsk
        || /^(?:play|make (?:me )?a mix|more like|try something|something)\b/.test(command)
        || /^(?:find|recommend|give me|suggest)\b.*\b(?:music|songs?|tracks?|playlist|something (?:like|faster|slower|mellow|upbeat))\b/.test(command);
      const findTitle = /^(?:find|search for|look up) (?!out\b|me\b|my\b|the best\b|a way\b).+$/.test(command);
      if (lyricsRequest || (!discovery && !wantsNext && !findTitle)) {
        if (lyricsRequest && !requestTrack) return answer("Put a song on in Public, then ask me about its lyrics or meaning.");
        if (Date.now() >= basicUntil.current) {
          try {
            let listenerTaste;
            let libraryContext;
            if (user?.id && /\b(?:my (?:taste|library|saved songs|music|listening)|for me|i (?:like|listen to|keep playing)|(?:i.ve|have i) (?:saved|listened to|played))\b/.test(command)) {
              const catalog = await withMelodyTimeout(melodyCatalog(), 2500).catch(() => []);
              if (!active.current) return;
              const memory = readMelodyMemory(user.id);
              const recent = await withMelodyTimeout(findListeningTracks(user.id, "recent listening", catalog), 1800).catch(() => null);
              if (!active.current) return;
              listenerTaste = describeMelodyTaste({ catalog, listens: recent || [], liked: memory.liked }, library.ids);
              const saved = catalog.filter(song => library.ids.has(song.id));
              const describe = song => ({ title: song.title, artist: song.artist || song.uploader_name });
              libraryContext = {
                savedExamples: saved.slice(0, 6).map(describe),
                recentListens: recent?.map(describe),
                currentSongSaved: requestTrack ? library.isInLibrary(requestTrack.id) : null,
              };
            }
            const songLyrics = lyricsRequest ? await loadMelodyLyrics(requestTrack, requestPosition, requestPosition == null ? undefined : player.duration) : null;
            if (!active.current) return;
            if (lyricsRequest && songLyrics.status !== "available") return answer(songLyrics.status === "instrumental"
              ? "Public’s lyrics source marks this recording as instrumental."
              : "I couldn’t load matching lyrics for “" + requestTrack.title + "” right now. Try again in a moment, or share the line you mean.");
            const learnedFeedback = await withMelodyTimeout(readMelodyFeedback(user?.id), 1500).catch(() => null);
            if (!active.current) return;
            const viewed = await viewedPublicTrack();
            const artistContext = viewedArtist || await loadMelodyArtist(publicPage, user?.show_explicit === true);
            const activityContext = readMelodySession(user?.id).slice(-6).map(describeMelodySessionEvent);
            const savedPreferences = melodyPreferences(readMelodyMemory(user?.id));
            const terms = command.split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 2);
            const catalogContext = playableTracks(peekPublishedTracks(), { allowExplicit: user?.show_explicit === true, allowPrivateAudio: false })
              .map(song => ({ song, score: terms.filter(word => (song.title + " " + (song.artist || song.uploader_name || "")).toLowerCase().includes(word)).length }))
              .filter(row => row.score > 0).sort((a, b) => b.score - a.score).slice(0, 8)
              .map(({ song }) => ({ title: song.title, artist: song.artist || song.uploader_name, genre: song.genre, album: song.album_name }));
            if (!active.current) return;
            const reply = await askMelody({ aloud, learnedFeedback, message: text, conversation, currentTrack: player.currentTrack, lyricsTrack: requestTrack, savedPreferences, catalogContext, viewedArtist: artistContext, results: matches, page: publicPage, viewedTrack: viewed, activityContext, listenerTaste, libraryContext, isPlaying: player.isPlaying, songLyrics });
            return answer(reply);
          } catch (error) {
            if (isMelodyCreditError(error)) basicUntil.current = Date.now() + 5 * 60000;
          }
        }
        if (lyricsRequest) return answer("I can’t interpret the lyrics right now. You can still open the song’s lyrics in Now Playing when they’re available, and my music controls still work.");
        return answer("I can still help with music right now. Try “Find a song,” “Play something I’d like,” or “Save this song.”");
      }

      const catalog = await melodyCatalog();
      if (!active.current) return;
      const searchOnly = !wantsNext && /^(?:find|search for|look up|recommend|suggest|give me|make (?:me )?a mix|more like)\b/.test(command);
      const namedRequest = text.replace(/^(?:please\s+|(?:can|could|would) you(?: please)?\s+)/i, "")
        .replace(/^(?:play|put on|find|queue|search for|look up)\s+/i, "").replace(/\s+next[.!?]*$/i, "").replace(/[.!?]+$/, "");
      let exact = intent.choice ? [] : exactMelodyTracks(catalog, command.startsWith("play ") ? command.slice(5).replace(/ next$/, "") : namedRequest);
      if (!exact.length && intent.query) exact = exactMelodyTracks(catalog, intent.query);
      if (!exact.length && intent.query?.includes(" by ")) {
        const split = intent.query.lastIndexOf(" by ");
        const title = melodyName(intent.query.slice(0, split));
        const credit = intent.query.slice(split + 4);
        exact = catalog.filter(song => melodyName(song.title) === title && artistTrackRole(song, credit));
      }
      if (exact.length) {
        showTracks(exact.slice(0, 3));
        // Said out loud, "find" and "recommend" mean put it on: she starts the
        // song and steps back rather than leaving a card to tap.
        if (aloud && exact.length === 1 && !wantsNext) {
          playedThisTurn.current = true;
          player.playTrackAt([exact[0]], 0);
          return answer("Here’s “" + exact[0].title + ".” I’ll go quiet so you can listen. Tap the mic when you want me back.");
        }
        if (searchOnly || exact.length > 1) return answer(exact.length === 1
          ? "I found " + exact[0].title + " on Public."
          : aloud
            ? "I’ve got a few versions. Say “play the first one,” or give me the artist."
            : "I found several versions. You can play this one or ask for the next match.");
        if (wantsNext) {
          player.addNextToQueue(exact[0]);
          return answer("Queued " + exact[0].title + " to play next.");
        }
        playedThisTurn.current = true;
        player.playTrackAt([exact[0]], 0);
        return answer("Playing " + exact[0].title + ".");
      }

      let artist = intent.artist;
      if (/^(?:her|him|them|this artist)$/.test(artist || "")) {
        const pageArtist = viewedArtist || await loadMelodyArtist(publicPage, user?.show_explicit === true);
        if (!active.current) return;
        artist = pageArtist?.name || track?.artist;
        if (!artist) return answer("Which artist should I play?");
      }
      if (!artist && intent.query && catalog.some(song => melodyName(song.artist) === melodyName(intent.query))) artist = intent.query;
      const scope = artist ? catalog.filter(song => artistTrackRole(song, artist)) : catalog;
      if (artist && !scope.length) return answer("I couldn’t find a playable song by " + artist + " on Public.");
      if (intent.query && !artist && !/\b(?:something|anything|songs|music|tracks|mix|playlist|mellow|chill|relax|calm|slow|upbeat|fast|workout|dance|energy|like)\b/.test(intent.query)
          && !catalog.some(song => song.genre && melodyName(song.genre) === melodyName(intent.query))) {
        return answer("I couldn’t find that song on Public. Can you give me the title and artist?");
      }

      if (!artist && /^(?:play|find|queue) (?!something\b|songs?\b|tracks?\b|music\b).+ by .+$/.test(command)) {
        return answer("I couldn’t find that title and artist together in Public. Try the title as it appears on the track page.");
      }

      const memory = readMelodyMemory(user?.id);
      const avoided = new Set(memory.avoided.map((song) => song.id));
      const avoidedSongs = new Set(memory.avoided.map(mixSongKey).filter(Boolean));
      const allowed = scope.filter((song) => !avoided.has(song.id) && !avoidedSongs.has(mixSongKey(song)));
      if (!allowed.length) return answer("I couldn’t find an available recommendation that fits your preferences.");
      let listens = [];
      if (user?.id && !similarRequest) {
        if (tasteHistory.current?.owner === user.id && Date.now() < tasteHistory.current.until) {
          listens = tasteHistory.current.tracks;
        } else {
          try {
            listens = await withMelodyTimeout(findListeningTracks(user.id, "my most replayed songs", allowed), 2500);
            if (!active.current) return;
            tasteHistory.current = { owner: user.id, until: Date.now() + 60000, tracks: listens };
          } catch {
            // Saved music and stated preferences still work during history outages.
          }
        }
      }
      if (!active.current) return;
      const taste = describeMelodyTaste({ catalog: allowed, listens: listens.filter((song) => !avoided.has(song.id) && !avoidedSongs.has(mixSongKey(song))), liked: memory.liked, activity: melodyActivityTracks(readMelodyActivity(user?.id), allowed) }, library.ids);
      const context = [
        track && "Reference track: " + track.title + " by " + (track.artist || track.uploader_name || ""),
        taste.genres.length && "Frequently saved or replayed genres: " + taste.genres.join(", "),
        taste.artists.length && "Frequently saved or replayed artists: " + taste.artists.join(", "),
        memory.preferences.length && "Listener's standing music preferences: " + JSON.stringify(memory.preferences),
        "Use these as taste hints. The latest request takes priority over earlier habits. For discovery, favor related songs the listener may not know.",
      ].filter(Boolean);
      const choosing = intent.choice || Boolean(artist);
      const referenceKey = (similarRequest || choosing) && track && mixSongKey(track);
      const alternatives = allowed.filter((song) => song.id !== track?.id && (!referenceKey || mixSongKey(song) !== referenceKey));
      const eligible = alternatives.filter((song) => !recentMix.current.includes(song.id));
      const candidates = eligible.length ? eligible : alternatives.length || !choosing ? alternatives : allowed;
      const byId = new Map(candidates.map((song) => [song.id, song]));
      const localPicks = basicMelodyPicks(candidates, { request: text, reference: track, taste, savedIds: library.ids });
      const relatedArtists = similarRequest && localPicks.length < 4
        ? await withMelodyTimeout(melodyRelatedArtists(track), 5500).catch(() => []) : [];
      if (!active.current) return;
      const basic = (rows) => basicMelodyPicks(rows, { request: text, reference: track, taste, savedIds: library.ids, relatedArtists });
      const basicFirst = choosing || findTitle || /^play something(?: i.{0,4} like| for me)?$/.test(command) || Date.now() < basicUntil.current;
      let results = choosing ? melodyChoice(candidates, taste, library.ids) : basicFirst ? basic(candidates) : [];
      if (similarRequest) results = basic(candidates);
      if (!similarRequest && !basicFirst && !results.length && candidates.length) {
        try {
          const result = await withMelodyTimeout(generateMix({ prompt: text, rows: candidates, user, size: 4, allowPrivateAudio: true, instruction: context.join("\n") }), 18000);
          results = result.trackIds.map((id) => byId.get(id)).filter(Boolean);
        } catch (error) {
          if (isMelodyCreditError(error)) basicUntil.current = Date.now() + 5 * 60000;
        }
      }
      if (!active.current) return;
      if (!results.length) results = basic(alternatives);
      if (!results.length) return answer("I couldn’t find a match in Public. Try another artist or sound.");
      recentMix.current = results.map((song) => song.id);
      showTracks(results.slice(0, 3));
      if (wantsNext) {
        player.addNextToQueue(results[0]);
        return answer("Queued " + results[0].title + " to play next.");
      }
      // A spoken recommendation is a song she puts on, not a list to read out.
      if (similarRequest || (searchOnly && !aloud)) return answer("I found " + Math.min(results.length, 3) + " matches. I’ve shown the best one. Ask for the next match to hear another.");
      playedThisTurn.current = true;
      player.playTrackAt(results, 0);
      if (choosing) {
        const song = results[0];
        const label = "“" + song.title + "”" + (song.artist ? " by " + song.artist : "");
        const response = (lastMelodyPick.current?.response.startsWith("Trust me on this one. ") ? "I’m going with " : "Trust me on this one. ") + label + ".";
        lastMelodyPick.current = { owner: user?.id, response, reason: pickReason(song, taste, library.ids, artist) };
        return answer(response);
      }
      if (aloud) return answer("Here’s " + results[0].title + " by " + (results[0].artist || results[0].uploader_name || "an unknown artist") + ". I’ll go quiet so you can listen. Tap the mic when you want me back.");
      return answer("My pick is “" + results[0].title + "” by " + (results[0].artist || results[0].uploader_name || "an unknown artist") + ".");
    } catch (error) {
      if (!active.current) return;
      const status = error?.response?.status ?? error?.status;
      if (aloud) stopVoice();
      setWriting(null);
      setRetry({ text, anchor });
      setReply(status === 401 ? "Sign in to continue this conversation."
        : status === 429 ? "MELODY is busy. Try your question again in a moment."
        : error?.code === "melody_timeout" ? "That took too long. Your request is ready to retry."
        : "I couldn’t get a reply. Your question is ready to retry.");
    } finally {
      running.current = false;
      if (active.current) {
        setBusy(false);
        setPendingQuestion("");
      }
    }
  }

  function submitVoiceInput(text) {
    if (wakePhraseOnly && !hasMelodyWakePhrase(text)) {
      if (++ignoredVoiceTurns.current >= 3) {
        stopVoice();
        setVoiceNotice("Tap MELODY and start with “Hey Melody” to speak to me.");
      }
      return;
    }
    ignoredVoiceTurns.current = 0;
    void submit(text, true);
  }

  async function recordVoiceTurn() {
    if (fallbackVoice.current || !voiceSession.current) return;
    preferRecorder.current = true;
    const job = { controller: new AbortController(), capture: null };
    fallbackVoice.current = job;
    const current = () => active.current && fallbackVoice.current === job && !job.controller.signal.aborted;
    try {
      const finishAfterPause = createMelodyVoiceEndpoint(() => job.capture?.stop());
      voiceCapture.current ??= createMelodyVoiceCapture();
      job.capture = await voiceCapture.current.record({ ms: 12000, signal: job.controller.signal, onLevel: level => {
        if (!current()) return;
        setHearing(level >= 0.06);
        finishAfterPause(level);
      } });
      if (!current()) { job.capture.stop(); return; }
      setListening(true);
      const samples = await job.capture.done;
      if (!current()) return;
      setListening(false);
      setHearing(false);
      setTranscribing(true);
      if (!samples) {
        stopVoice();
        setVoiceNotice("I didn’t catch that. Tap MELODY to try again.");
        return;
      }
      const text = await transcribeMelodySamples(samples, job.controller.signal);
      if (!current()) return;
      fallbackVoice.current = null;
      setTranscribing(false);
      if (text) submitVoiceInput(text);
      else {
        stopVoice();
        setVoiceNotice("I didn’t catch that. Tap MELODY to try again.");
      }
    } catch (error) {
      if (!current()) return;
      stopVoice();
      setVoiceNotice(error.name === "NotAllowedError"
        ? "Allow microphone access for Public, then tap MELODY again."
        : error?.message || "I couldn’t transcribe the request. Tap MELODY to retry.");
    }
  }

  function startVoiceTurn() {
    if (!voiceSession.current || recognition.current || running.current || document.hidden) return;
    if (!SpeechRecognition || preferRecorder.current) { void recordVoiceTurn(); return; }
    try {
      const listener = new SpeechRecognition();
      recognition.current = listener;
      listener.lang = navigator.language || "en-US";
      setHearing(false);
      listener.onspeechstart = () => {
        if (recognition.current === listener) setHearing(true);
      };
      listener.onspeechend = () => {
        if (recognition.current === listener) setHearing(false);
      };
      setListening(true);
      const noSpeech = () => {
        stopVoice();
        setVoiceNotice("I didn’t catch that. Tap MELODY to try again.");
      };
      voiceTimer.current = setTimeout(noSpeech, 18000);
      listener.onend = () => {
        if (recognition.current !== listener) return;
        noSpeech();
      };
      listener.onerror = ({ error }) => {
        if (recognition.current !== listener) return;
        if (error === "no-speech") return noSpeech();
        if (error === "network" || error === "service-not-allowed" || error === "language-not-supported") {
          clearTimeout(voiceTimer.current);
          recognition.current = null;
          listener.abort();
          setListening(false);
          void recordVoiceTurn();
          return;
        }
        stopVoice();
        if (error === "aborted") return;
        setVoiceNotice(error === "not-allowed"
          ? "Microphone permission is off. Allow access for Public in your browser, or type below."
          : "I couldn’t keep listening. Tap MELODY to try again, or type below.");
      };
      listener.onresult = (event) => {
        if (recognition.current !== listener) return;
        const text = event.results[event.resultIndex || 0]?.[0]?.transcript?.trim();
        if (!text) return;
        clearTimeout(voiceTimer.current);
        recognition.current = null;
        listener.abort();
        releaseVoiceAudio.current?.();
        releaseVoiceAudio.current = null;
        setListening(false);
        setHearing(false);
        submitVoiceInput(text);
      };
      listener.start();
    } catch {
      clearTimeout(voiceTimer.current);
      recognition.current = null;
      setListening(false);
      void recordVoiceTurn();
    }
  }

  useEffect(() => {
    startTurnRef.current = startVoiceTurn;
  });

  useEffect(() => {
    if (!voiceOn || listening || transcribing || speaking || expression || busy || identify || sendDraft || lightShow) return;
    if (playedThisTurn.current) {
      playedThisTurn.current = false;
      stopVoice();
      return;
    }
    const timer = setTimeout(() => startTurnRef.current?.(), 450);
    return () => clearTimeout(timer);
  }, [voiceOn, listening, transcribing, speaking, expression, busy, identify, sendDraft, lightShow]);

  function toggleVoice() {
    if (voiceSession.current) {
      if (listening && fallbackVoice.current?.capture) fallbackVoice.current.capture.stop();
      else stopVoice();
      return;
    }
    setVoiceNotice("");
    ignoredVoiceTurns.current = 0;
    playedThisTurn.current = false;
    voiceSession.current = true;
    setVoiceOn(true);
    window.speechSynthesis?.getVoices();
    window.speechSynthesis?.resume();
    startVoiceTurn();
  }

  async function confirmProfileDraft() {
    const draft = profileDraft;
    if (!draft || running.current || user?.id !== draft.owner) return;
    running.current = true;
    setBusy(true);
    setTrackFeedback("");
    try {
      const current = await base44.auth.me();
      if (!active.current || current?.id !== draft.owner) return;
      const alreadyApplied = sameMelodyProfileValue(current[draft.field], draft.after);
      if (!alreadyApplied && !sameMelodyProfileValue(current[draft.field], draft.before)) {
        setProfileDraft(null);
        respond("Your profile changed since this preview. Ask me again to review the latest version.", false);
        return;
      }
      await base44.auth.updateMe({ [draft.field]: draft.after });
      const [confirmed, publicRows] = await Promise.all([
        base44.auth.me(),
        base44.entities.PublicProfile.filter({ user_id: draft.owner, visible: true }, "-updated_date", 1),
      ]);
      if (!active.current || confirmed?.id !== draft.owner) return;
      const profile = entityRows(publicRows)[0];
      if (!profile || !sameMelodyProfileValue(confirmed[draft.field], draft.after)
          || !sameMelodyProfileValue(profile[draft.field], draft.after)) {
        throw new Error("Profile change was not confirmed.");
      }
      setProfileDraft(null);
      window.dispatchEvent(new Event("profiles:changed"));
      await checkUserAuth({ silent: true }).catch(() => {});
      respond(draft.field === "featured_track_id"
        ? draft.track.title + " is now your profile song."
        : draft.track.title + " is now in My Rotation.", false);
    } catch {
      if (active.current) setTrackFeedback("I couldn’t confirm the public change. You can retry this preview.");
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  }

  function tuneRecommendation(track, preference) {
    if (tunePanel.current?.contains(document.activeElement)) songMenu.current?.focus({ preventScroll: true });
    setTuneVisible(false);
    if (!user?.id) {
      setTuneFeedback("Sign in to save your recommendation preferences.");
      return;
    }
    try {
      const memory = readMelodyMemory(user.id);
      const selected = memory[preference === "like" ? "liked" : "avoided"].some((song) => song.id === track.id);
      if (selected) {
        updateMelodyMemory(user.id, { [preference === "like" ? "unlike" : "unavoid"]: track.id });
        setTuneFeedback("Preference removed.");
      } else {
        updateMelodyMemory(user.id, { [preference]: track });
        setTuneFeedback(preference === "like"
          ? "I’ll use this song as a hint for future picks."
          : "I’ll skip this song in future recommendations.");
      }
    } catch {
      setTuneFeedback("I couldn’t save this preference on this device.");
    }
  }

  async function saveResult(track) {
    if (!user?.id) {
      setTrackFeedback("Sign in to save songs to your library.");
      return;
    }
    if (library.isInLibrary(track.id) || library.isPending(track.id)) return;
    try {
      const saved = await library.toggle(track);
      if (active.current) setTrackFeedback(saved ? "Saved to your library." : "Couldn’t save this song. Try again.");
    } catch {
      if (active.current) setTrackFeedback("Couldn’t save this song. Try again.");
    }
  }

  if (sendDraft) return <SendTrackModal track={sendDraft.track} initialQuery={sendDraft.recipient}
    onClose={() => setSendDraft(null)} onSent={(people) => {
      const names = (Array.isArray(people) ? people : [people]).filter(Boolean).map(person => person.display_name || person.full_name || "your friend");
      const who = names.length === 1 ? names[0] : names.length + " friends";
      respond("Sent “" + sendDraft.track.title + "” to " + who + ".", false);
    }} />;

  if (identify) return <MelodyOverlay onClose={() => setIdentify(false)} onUseResult={(track) => {
    showTracks([track]);
    setReply("Found " + track.title + " on Public.");
    setIdentify(false);
  }} />;

  const empty = !conversation.length && !pendingQuestion && !reply && !voiceOn;
  const latest = conversation.at(-1);
  const canRateReply = latest?.melody === reply;
  const replyRating = canRateReply ? latest.rating : null;
  function rateReply(rating, turn = latest) {
    if (!turn?.key || !canRateReply) return;
    const next = { ...turn, rating: turn.rating === rating ? null : rating };
    setConversation((turns) => turns.map(entry => entry.key === next.key ? next : entry));
    const revision = ++feedbackRevision.current;
    setFeedbackStatus(null);
    if (!user?.id) return;
    const report = (text) => {
      if (active.current && revision === feedbackRevision.current) setFeedbackStatus({ turnKey: next.key, text });
    };
    void saveMelodyFeedback(user.id, next).then(
      () => report(next.rating ? "Saved to your account" : "Rating removed"),
      () => report("I couldn’t save that change to your account."),
    );
  }
  function turnFeedback(turn) {
    if (!feedbackStatus || !turn?.key || feedbackStatus.turnKey !== turn.key) return null;
    return <p className="melody-status" role="status">{feedbackStatus.text}</p>;
  }
  const earlier = conversation.slice(0, -1);
  const feature = showMatches ? focusedMatch : null;
  const memory = feature ? readMelodyMemory(user?.id) : null;
  const featureLiked = memory?.liked.some((song) => song.id === feature.id) ?? false;
  const featureAvoided = memory?.avoided.some((song) => song.id === feature.id) ?? false;
  const featureSaved = feature && library.isInLibrary(feature.id);
  const actionsBusy = busy || voiceOn;
  const flowPhase = listening ? (hearing ? "hearing" : "listening")
    : busy || transcribing ? "thinking"
    : speaking ? expression || "warm"
    : expression || (voiceOn ? "listening" : reply ? "warm" : null);

  return createPortal(
    <div className="melody-root">
      <section ref={sheetRef} tabIndex={-1} className="melody-sheet melody-assistant melody-writing-sheet" role="dialog" aria-label="MELODY"
        data-public-dialog={docked ? undefined : ""} data-melody-docked={docked ? "" : undefined}
        data-dragging={dragging}
        data-voice-phase={flowPhase || undefined}
        data-light-show={lightShow?.mode}
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !menuOpen.current) {
            event.stopPropagation();
            if (voiceOn) stopVoice();
            else onClose();
          }
        }}>
        <MelodyFlow className="melody-inline-flow" phase={flowPhase} show={lightShow} />
        <span className="melody-chat-voice-glow" aria-hidden="true" />
        <button
          type="button"
          className="melody-handle melody-assistant-handle"
          aria-label="Close MELODY"
          onClick={(event) => {
            if (event.detail && ignoreHandleClick.current) return;
            stopVoice();
            onClose();
          }}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            ignoreHandleClick.current = false;
            drag.current = { y: event.clientY, id: event.pointerId, time: event.timeStamp };
            setDragging(true);
            event.currentTarget.setPointerCapture?.(event.pointerId);
          }}
          onPointerMove={(event) => {
            if (drag.current?.id !== event.pointerId) return;
            const distance = event.clientY - drag.current.y;
            if (Math.abs(distance) >= 8) ignoreHandleClick.current = true;
            setDragY(Math.max(0, distance));
          }}
          onPointerUp={(event) => {
            const gesture = drag.current;
            if (gesture?.id !== event.pointerId) return;
            const distance = event.clientY - gesture.y;
            const elapsed = event.timeStamp - gesture.time;
            ignoreHandleClick.current ||= Math.abs(distance) >= 8;
            drag.current = null;
            setDragging(false);
            if (distance >= 58 || (distance >= 26 && distance / Math.max(1, elapsed) >= 0.45)) {
              stopVoice();
              onClose();
            } else setDragY(0);
          }}
          onLostPointerCapture={(event) => {
            if (drag.current?.id !== event.pointerId) return;
            drag.current = null;
            setDragging(false);
            setDragY(0);
          }}
          onPointerCancel={(event) => {
            if (drag.current?.id !== event.pointerId) return;
            drag.current = null;
            setDragging(false);
            setDragY(0);
          }}>
          <span aria-hidden="true" />
        </button>
        <div className="melody-chat-log" ref={transcript} onScroll={(event) => {
          const log = event.currentTarget;
          followTranscript.current = log.scrollHeight - log.scrollTop - log.clientHeight < 48;
          updateTranscriptFade(log);
        }} role="log" aria-label="Conversation">
          {empty && <>
            {firstOpen ? <div className="melody-first-hello">
              <h2 className="melody-greeting">Hey, I’m MELODY.</h2>
              <p>{melodyNowPlaying(player.currentTrack, player.isPlaying) || (viewedArtist?.name ? "We’re exploring " + viewedArtist.name + ". Ask me about their music, career, or story."
                : "I’ll defend Tems all day. Who are you going to bat for?")}</p>
              <button type="button" onClick={() => void submit("What can you do?")}>Show me what you can do</button>
            </div> : <p className="melody-greeting">{melodyNowPlaying(player.currentTrack, player.isPlaying) || (viewedArtist?.name ? "We’re exploring " + viewedArtist.name + "." : "Your pick or mine? I’ve got range.")}</p>}
            {player.currentTrack && <div className="melody-current-context" aria-label={player.isPlaying ? "Now playing" : "Current song"}>
              <MelodyTrack track={player.currentTrack} player={player} disabled={actionsBusy} />
              <DropdownMenu modal={false} onOpenChange={(open) => { menuOpen.current = open; }}>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="melody-current-menu" disabled={actionsBusy} aria-label="Current song options" title="Song options">
                    <Ellipsis size={20} aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" sideOffset={6} className="melody-song-options z-[120]"
                  onEscapeKeyDown={(event) => event.stopPropagation()}>
                  {[
                    ["More like this", "More like this"],
                    ["What’s this song about?", "What is this song about?"],
                    ["Recording credits", "Recording credits"],
                    ["Tempo and key", "Analyze this song"],
                  ].map(([label, prompt]) => <DropdownMenuItem key={prompt}
                    onSelect={() => void submit(prompt, false, player.currentTrack)}>{label}</DropdownMenuItem>)}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>}
          </>}
          {earlier.map(turn => <div className="melody-turn melody-turn-earlier" key={turn.key}>
            <p className="melody-question">{turn.user}</p>
            <div className="melody-reply"><p>{turn.melody}</p></div>
            {turnFeedback(turn)}
          </div>)}
          {latest && <div className="melody-turn" key={latest.key}>
            <p className="melody-question">{latest.user}</p>
            <div className="melody-reply">
              {latest.melody === writing?.reply
                ? <TypedLine key={latest.melody} text={latest.melody} />
                : <p>{latest.melody}</p>}
            </div>
          </div>}
          {(pendingQuestion || retry) && <p className="melody-question">{pendingQuestion || retry.text}</p>}
          {busy && <div className="melody-thinking-dots" role="status">
            <span className="sr-only">{writing?.status || "Thinking…"}</span>
            <span aria-hidden="true"><LyricInterlude active animateWithoutPlayback /></span>
          </div>}
          {!busy && reply && reply !== latest?.melody && <p className="melody-reply">{reply}</p>}
          {!busy && reply && <>
            <div className="melody-reply-actions" role="group" aria-label="Reply actions">
              {window.speechSynthesis && window.SpeechSynthesisUtterance && <button type="button"
                aria-label={speaking ? "Stop reply audio" : "Hear reply"} title={speaking ? "Stop reply audio" : "Hear reply"}
                onClick={() => {
                  if (speaking) return cancelReplyAudio();
                  if (voiceSession.current) stopVoice();
                  speakReply(reply, true);
                }}>
                {speaking ? <Square size={15} fill="currentColor" /> : <Volume2 size={17} />}
              </button>}
              <button type="button" title="Copy reply" aria-label="Copy reply" onClick={async () => {
                try {
                  await copyText(reply);
                  if (active.current) setCopyFeedback("Copied");
                } catch {
                  if (active.current) setCopyFeedback("Couldn’t copy");
                }
              }}>{copyFeedback === "Copied" ? <Check size={17} /> : <Copy size={17} />}</button>
              {canRateReply && <DropdownMenu modal={false} onOpenChange={(open) => { menuOpen.current = open; }}>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="melody-feedback-button"
                    title={replyRating === "good" ? "Helpful reply" : replyRating === "bad" ? "Unhelpful reply" : "Rate reply"}
                    aria-label={replyRating === "good" ? "Rate reply, marked helpful" : replyRating === "bad" ? "Rate reply, marked unhelpful" : "Rate reply"}
                    data-rated={Boolean(replyRating)}>
                    {replyRating === "good" ? <ThumbsUp size={17} aria-hidden="true" />
                      : replyRating === "bad" ? <ThumbsDown size={17} aria-hidden="true" />
                      : <MessageSquareHeart size={17} aria-hidden="true" />}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" side="top" sideOffset={8}
                  onEscapeKeyDown={(event) => event.stopPropagation()} className="melody-song-options melody-feedback-menu z-[120]">
                  <DropdownMenuItem onSelect={() => rateReply("good")}>
                    <ThumbsUp size={16} aria-hidden="true" /> Helpful
                    {replyRating === "good" && <Check className="ml-auto" size={15} aria-label="Selected" />}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => rateReply("bad")}>
                    <ThumbsDown size={16} aria-hidden="true" /> Needs improvement
                    {replyRating === "bad" && <Check className="ml-auto" size={15} aria-label="Selected" />}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>}
              <span className="sr-only" role="status">{copyFeedback}</span>
            </div>
          </>}
          {turnFeedback(latest)}
          {retry && <button className="melody-retry" type="button" onClick={() => void submit(retry.text, false, retry.anchor)}>Try again</button>}
          {profileDraft && <div className="melody-results">
            <MelodyTrack track={profileDraft.track} player={player} disabled={actionsBusy} featured />
            <p className="melody-status">{profileDraft.label}</p>
            <div className="melody-result-actions">
              <button type="button" disabled={busy} onClick={() => void confirmProfileDraft()}>{busy ? "Applying…" : "Apply to profile"}</button>
              <button type="button" disabled={busy} onClick={() => {
                setProfileDraft(null);
                setTrackFeedback("");
                respond("Profile change canceled.", false);
              }}>Cancel</button>
            </div>
            {trackFeedback && <p className="melody-status" role="status">{trackFeedback}</p>}
          </div>}
        </div>
          {feature && <div className="melody-results melody-result-dock">
            <div className="melody-feature-row">
              <MelodyTrack track={feature} player={player} disabled={actionsBusy} featured />
              <DropdownMenu modal={false} onOpenChange={(open) => { menuOpen.current = open; }}>
                <DropdownMenuTrigger asChild>
                  <button ref={songMenu} type="button" className="melody-close melody-song-menu"
                    disabled={actionsBusy} aria-label={"Song options for " + feature.title}>
                    <Ellipsis size={19} aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" sideOffset={8} collisionPadding={12}
                  onEscapeKeyDown={(event) => event.stopPropagation()}
                  className="melody-song-options z-[120]">
                  <DropdownMenuItem disabled={featureSaved || library.isPending(feature.id)}
                    onSelect={() => void saveResult(feature)}>
                    {featureSaved ? <Check size={16} aria-hidden="true" /> : <Heart size={16} aria-hidden="true" />}
                    {featureSaved ? "Saved" : "Save"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void submit("More like this", false, feature)}>More like this</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => {
                    setTuneEngaged(false);
                    setTuneVisible(true);
                  }}>Tune recommendations</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => {
                    if (!user?.id) return setTrackFeedback("Sign in to send this song.");
                    setSendDraft({ track: feature, recipient: recipientHint });
                  }}><Send size={15} aria-hidden="true" /> Send</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            {tuneVisible && <div className="melody-tune-strip" ref={tunePanel} aria-label="Tune recommendations"
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setTuneEngaged(true); }}
              onPointerLeave={() => setTuneEngaged(false)}
              onFocusCapture={() => setTuneEngaged(true)}
              onBlurCapture={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setTuneEngaged(false);
              }}>
              <button type="button" aria-pressed={featureLiked} disabled={actionsBusy}
                onClick={() => tuneRecommendation(feature, "like")}>{featureLiked ? "Undo preference" : "Use this for future picks"}</button>
              <button type="button" aria-pressed={featureAvoided} disabled={actionsBusy}
                onClick={() => tuneRecommendation(feature, "avoid")}>{featureAvoided ? "Allow again" : "Skip in future picks"}</button>
            </div>}
            {tuneFeedback && <p className="melody-status" role="status">{tuneFeedback}</p>}
            {trackFeedback && <p className="melody-status" role="status">{trackFeedback}</p>}
          </div>}
        <div className="melody-composer">
          {!busy && statsSuggestions.length > 0 && <div className="melody-thought-cloud" role="group" aria-label="Suggested follow-ups">
            {statsSuggestions.map(period => <button key={period} type="button" disabled={actionsBusy}
              onClick={() => void submit("What about " + period + "?")}>
              {period[0].toUpperCase() + period.slice(1)}
            </button>)}
          </div>}
          <span className="sr-only" role="status">
            {transcribing ? "Transcribing…" : listening ? "Listening…" : ""}
          </span>
          {voiceNotice && <p className="melody-status" role="status">{voiceNotice}</p>}
          <form className="melody-command" onSubmit={(event) => {
            event.preventDefault();
            if (!request.trim() || busy) return;
            if (voiceOn) stopVoice();
            void submit(request);
          }}>
            <DropdownMenu modal={false} onOpenChange={(open) => { menuOpen.current = open; }}>
              <DropdownMenuTrigger asChild>
                <button type="button" className="melody-close melody-command-menu" disabled={actionsBusy} aria-label="MELODY actions" title="MELODY actions">
                  <Plus size={20} aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" sideOffset={8} collisionPadding={12}
                onEscapeKeyDown={(event) => event.stopPropagation()} className="melody-song-options z-[120]">
                <DropdownMenuItem onSelect={() => void submit("Play something I’d like")}>
                  <Play size={16} aria-hidden="true" /> Play something
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setIdentify(true)}>
                  <AudioLines size={16} aria-hidden="true" /> Identify a song
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => {
                  const enabled = !wakePhraseOnly;
                  setWakePhraseOnly(enabled);
                  setVoiceNotice(enabled ? "Start each voice request with “Hey Melody.”" : "");
                }}>
                  {wakePhraseOnly ? <Check size={16} aria-hidden="true" /> : <AudioLines size={16} aria-hidden="true" />}
                  {wakePhraseOnly ? "Wake phrase on" : "Require “Hey Melody”"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="melody-input-wrap" data-busy={busy}>
              <input value={request} onChange={(event) => setRequest(event.target.value)} maxLength={400} enterKeyHint="send"
                aria-label="Ask MELODY" placeholder={COMPOSER_HINT} />
              <span className="melody-input-hint" aria-hidden="true">{COMPOSER_HINT}</span>
            </div>
            <button className="melody-close" type="button" aria-label={listening && fallbackVoice.current?.capture ? "Finish voice request" : voiceOn ? "Stop listening" : "Talk to MELODY"} aria-pressed={voiceOn} disabled={busy && !voiceOn} onClick={toggleVoice}><MelodyMark /></button>
          </form>
        </div>
      </section>
    </div>, document.body
  );
}