import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AudioLines, Mic, ScanLine, Send, X } from "lucide-react";
import MelodyFlow from "./MelodyFlow";
import { useAuth } from "@/lib/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import { generateMix, playableTracks } from "@/lib/aiPlaylist";
import { getPublishedTracks } from "@/lib/catalogCache";
import MelodyOverlay from "./MelodyOverlay";
import { findListeningTracks } from "@/lib/melodyHistory";
import { askMelody } from "@/lib/melodyConversation";


export default function MelodyAssistant({ onClose }) {
  const { user } = useAuth();
  const library = useLibrary();
  const player = usePlayer();
  const [request, setRequest] = useState("");
  const [reply, setReply] = useState("");
  const [conversation, setConversation] = useState([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [identify, setIdentify] = useState(false);
  const [matches, setMatches] = useState([]);
  const input = useRef(null);
  const recognition = useRef(null);
  const speech = useRef(null);
  const active = useRef(false);
  const running = useRef(false);
  const recentMix = useRef([]);
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      const listener = recognition.current;
      recognition.current = null;
      listener?.abort();
      if (speech.current) window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    if (!identify) input.current?.focus({ preventScroll: true });
  }, [identify]);

  function respond(text, aloud, question) {
    if (!active.current) return;
    setReply(text);
    if (question) setConversation((turns) => [...turns, { user: question, melody: text }].slice(-6));
    if (!aloud || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    if (speech.current) window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    speech.current = utterance;
    utterance.onend = utterance.onerror = () => {
      if (speech.current === utterance) speech.current = null;
    };
    window.speechSynthesis.speak(utterance);
  }

  async function submit(raw, aloud = false) {
    const text = raw.trim().slice(0, 400).replace(/^(?:hey[ ,]+)?melody\b[ ,:!?.-]*/i, "");
    if (running.current) return;
    if (!text) {
      if (aloud) respond("I’m listening. What would you like to hear?", true);
      return;
    }
    setRequest("");
    const command = text.toLowerCase().replace(/[.!?]+$/, "")
      .replace(/^(?:please\s+|(?:can|could|would) you(?: please)?\s+)/, "")
      .replace(/,? please$/, "");
    const answer = (value) => respond(value, aloud, text);
    if (/^(?:that.s all|close|goodbye)$/.test(command)) return onClose();
    if (/^(?:identify(?: this song| a song)?|what.s (?:that|this) song|what song is playing(?: over there)?|listen to this)$/.test(command)) {
      setIdentify(true);
      return;
    }
    const reference = /^(?:play|save|queue) (?:(?:the )?(first|second|third)(?: one| song)?|(it|that))(?: next)?$/.exec(command);
    const position = ["first", "second", "third"].indexOf(reference?.[1]);
    const pick = reference ? matches[Math.max(0, position)] : null;
    const track = pick || player.currentTrack;
    running.current = true;
    setBusy(true);
    try {
      if (reference && !pick && (position >= 0 || !/^save\b/.test(command))) {
        return answer(matches.length ? "That result isn’t in this list." : "Find a song first, then tell me which one you want.");
      }
      if (pick && /^play\b/.test(command) && !/ next$/.test(command)) {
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
      if (/^(?:resume|continue playing|play music)$/.test(command)) {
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
      if (/^(?:what.s playing|what am i listening to)$/.test(command)) {
        return answer(track ? track.title + " by " + (track.artist || track.uploader_name || "an unknown artist") + "." : "Nothing is playing right now.");
      }

      const historyRequest = /(?:what|find|show|tell me).*(?:i (?:played|heard|listened|replayed|kept playing)|(?:my |listening )history)|^what have i been (?:playing|listening to)/.test(command);
      if (historyRequest) {
        if (!user?.id) return answer("Sign in to look up your listening history.");
        const catalog = playableTracks(await getPublishedTracks(), { allowExplicit: user.show_explicit === true });
        if (!active.current) return;
        const results = await findListeningTracks(user.id, command, catalog);
        if (!active.current) return;
        setMatches(results);
        return answer(results.length
          ? "I found " + results[0].title + " in your listening history."
          : "I didn’t find any playable tracks in that part of your history.");
      }

      const wantsNext = /^(?:queue|add to (?:my |the )?queue)\s/.test(command)
        || /^(?:play|give me|find)\s.+\snext$/.test(command);
      const discovery = /^(?:play|make (?:me )?a mix|more like|try something|something)\b/.test(command)
        || /^(?:find|recommend|give me|suggest)\b.*\b(?:music|songs?|tracks?|playlist|something (?:like|faster|slower|mellow|upbeat))\b/.test(command);
      if (!discovery && !wantsNext) {
        const reply = await askMelody({ message: text, conversation, currentTrack: player.currentTrack, results: matches });
        return answer(reply);
      }

      const catalog = playableTracks(await getPublishedTracks(), { allowExplicit: user?.show_explicit === true });
      if (!active.current) return;
      const favorites = catalog.filter((song) => library.ids.has(song.id)).slice(0, 12);
      const context = [
        track && "Current track: " + track.title + " by " + (track.artist || track.uploader_name || ""),
        favorites.length && "Examples from the listener’s saved music: " + favorites.map((song) => song.title + " by " + (song.artist || song.uploader_name || "")).join(", "),
      ].filter(Boolean);
      const eligible = catalog.filter((song) => song.id !== track?.id && !recentMix.current.includes(song.id));
      const candidates = eligible.length ? eligible : catalog;
      const result = await generateMix({ prompt: text, rows: candidates, user, size: 4, instruction: context.join("\n") });
      if (!active.current) return;
      const byId = new Map(candidates.map((song) => [song.id, song]));
      const results = result.trackIds.map((id) => byId.get(id)).filter(Boolean);
      if (!results.length) return answer("I couldn’t find a match in Public. Try another artist or sound.");
      recentMix.current = results.map((song) => song.id);
      setMatches(results.slice(0, 3));
      if (wantsNext) {
        player.addNextToQueue(results[0]);
        return answer("Queued " + results[0].title + " to play next.");
      }
      player.playTrackAt(results, 0);
      return answer("Try " + results[0].title + " by " + (results[0].artist || results[0].uploader_name || "an unknown artist") + ".");
    } catch {
      answer("I couldn’t finish that. Try again in a moment.");
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  }

  function startVoice() {
    if (!SpeechRecognition) return;
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    if (speech.current) window.speechSynthesis?.cancel();
    const listener = new SpeechRecognition();
    recognition.current = listener;
    listener.lang = navigator.language || "en-US";
    listener.onstart = () => setListening(true);
    listener.onend = () => {
      if (recognition.current !== listener) return;
      recognition.current = null;
      setListening(false);
    };
    listener.onerror = ({ error }) => {
      if (recognition.current !== listener || error === "aborted") return;
      setReply(error === "not-allowed" ? "Allow microphone access or type your request." : "I couldn’t hear you. Try again or type your request.");
    };
    listener.onresult = (event) => {
      if (recognition.current !== listener) return;
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) void submit(transcript, true);
    };
    try {
      listener.start();
    } catch {
      recognition.current = null;
      setReply("The microphone couldn’t start. You can type your request.");
    }
  }

  if (identify) return <MelodyOverlay onClose={() => setIdentify(false)} onUseResult={(track) => {
    setMatches([track]);
    setReply("Found " + track.title + " on Public.");
    setIdentify(false);
  }} />;

  return createPortal(
    <div className="melody-root">
      <section className="melody-sheet melody-assistant" role="dialog" aria-label="MELODY" data-public-dialog
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}>
        <div className="melody-glow" aria-hidden="true"><MelodyFlow className="melody-glow-fill" /></div>
        <div className="melody-top">
          <span className="melody-brand">MELODY</span>
          <button type="button" className="melody-close" aria-label="Close MELODY" onClick={onClose}><X size={17} /></button>
        </div>
        <div className="melody-content">
          <h2 className="melody-headline" aria-live="polite">{listening ? "Listening…" : busy ? "Working on it…" : reply || "What would you like to hear?"}</h2>
          {conversation.length > 1 && (
            <details className="melody-transcript">
              <summary>Conversation</summary>
              {conversation.slice(0, -1).map((turn, index) => (
                <div key={index}><p><strong>You</strong> {turn.user}</p><p><strong>MELODY</strong> {turn.melody}</p></div>
              ))}
            </details>
          )}
          {matches.map((track, index) => (
            <button key={track.id} className="melody-card" type="button" disabled={busy || listening} onClick={() => {
              player.playTrackAt([track], 0);
              respond("Playing " + track.title + ".", false);
            }} aria-label={"Play result " + (index + 1) + ", " + track.title}>
              <span className="melody-card-copy"><strong>{track.title}</strong><span>{track.artist || track.uploader_name}</span></span>
            </button>
          ))}
          <form className="melody-command" onSubmit={(event) => { event.preventDefault(); void submit(request); }}>
            <input ref={input} value={request} onChange={(event) => setRequest(event.target.value)} maxLength={400} aria-label="Ask MELODY" placeholder="Ask MELODY" disabled={busy} />
            {SpeechRecognition && <button className="melody-close" type="button" aria-label={listening ? "Stop listening" : "Talk to MELODY"} aria-pressed={listening} disabled={busy} onClick={startVoice}><Mic size={17} /></button>}
            <button className="melody-close" type="submit" aria-label="Send request" disabled={busy || listening || !request.trim()}><Send size={16} /></button>
          </form>
          <div className="melody-actions">
            <button className="melody-action" type="button" disabled={busy || listening} onClick={() => void submit("Play something I’d like")}><AudioLines size={16} /> Play something</button>
            <button className="melody-action" type="button" disabled={busy || listening} onClick={() => setIdentify(true)}><ScanLine size={16} /> Identify song</button>
          </div>
        </div>
      </section>
    </div>, document.body
  );
}
