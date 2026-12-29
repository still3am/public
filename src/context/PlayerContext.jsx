import {createMusicGuard} from '@/lib/musicIntegrity';
import {makeRecentTracker} from '@/lib/recentPlays';
import {startSoundAnalysis} from '@/lib/soundAnalysis';
import {DEFAULT_SOUND,normalizeSound,readSound,soundActive,createSoundGraph} from '@/lib/playerSound';
import {recoverPlaybackSource,playbackErrorMessage} from '@/lib/playbackRecovery';
import {withReadTimeout} from '@/lib/readTimeout';
import {momentNoteStream} from '@/lib/noteAudioSource';
import {sampleListening} from "@/lib/listeningHistory";
import {createPlayQualifier} from "@/lib/playQualifier";
import {queueQualifiedPlay,newPlayKey} from "@/lib/trackEngagementClient";
import {protectPlaybackRate,installPlaybackRateGuard,commitAudioHandoff,transitionDuration,equalPowerTransitionCurve} from "@/lib/audioHandoff";
import {DEFAULT_PURE,readPure,createPureGraph} from "@/lib/pureAudio";
import {readAppSetting} from "@/lib/appSettings";
import {useAudioOutput} from "@/hooks/useAudioOutput";
import {useSafety} from '@/context/SafetyContext';
import {
  createContext,
  useContext,
  useRef,
  useState,
  useEffect,
  useCallback,
} from "react";
import { base44 } from "@/api/base44Client";
import { getRecord, listRecords } from "@/lib/offlineCache";
import { buildAutoQueue } from "@/lib/autoQueue";
import useAutoplayPreference from "@/hooks/useAutoplayPreference";
import {getUserMusicPreferences} from "@/lib/userGenres";
import {rememberSkip} from "@/lib/userGenres";

import { useWakeLock } from "@/hooks/useWakeLock";
import {
  getTransitionSettings,
  isTransitionActive,
  isGapless,
  shouldUseGapless,
} from "@/lib/transitions";
import { useAuth } from "@/lib/AuthContext";

const isIOSDevice=()=>typeof navigator!=="undefined"&&(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1));
// Declare music playback so supported WebKit versions keep the audio session
// eligible for background output, including MediaElementSource audio.
function configurePlaybackSession(){
 try{const session=Reflect.get(navigator,"audioSession");if(session&&session.type!=="playback")session.type="playback";}catch{}
}
export const PlayerContext = createContext(null);
export const usePlayer = () => useContext(PlayerContext);

export function PlayerProvider({ children }) {
  const externalPlaybackRef = useRef(null);
  const { user } = useAuth();
  const nativeAudio=useRef(false);nativeAudio.current=user?.audio_playback_mode==="native";
  const offlineAccountRef=useRef(user?.id);offlineAccountRef.current=user?.id;
  const {blocked}=useSafety();const blockedRef=useRef(blocked);blockedRef.current=blocked;
  // Two audio elements enable a REAL overlapping crossfade: while one track
  // fades out on the inactive element, the next track fades in on the other.
  const audioRefs = [useRef(null), useRef(null)];
  if (typeof Audio !== "undefined") {
    audioRefs.forEach((r) => {
      if (!r.current) {
        const a = new Audio();
        try {
          a.crossOrigin = "anonymous";
        } catch {}
        a.preload = "auto";
        // Explicitly preserve pitch so playback never sounds altered (sped up,
        // slowed, or chipmunked) even if playbackRate changes or a browser
        // defaults preservesPitch to false.
        try { a.preservesPitch = true; } catch {}
        try { Object.assign(a,{mozPreservesPitch:true}); } catch {}
        try { Object.assign(a,{webkitPreservesPitch:true}); } catch {}
        r.current = a;
      }
    });
  }
  const els = () => [audioRefs[0].current, audioRefs[1].current];

  // Shared Web Audio graph: each element -> its own gain -> analyser -> PURE -> volume -> out
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const volumeGainRef=useRef(null);
  const gainRefs = [useRef(null), useRef(null)];
  const sourceRefs = [useRef(null), useRef(null)];

  const activeIdxRef = useRef(0);
  const audioOutput=useAudioOutput(audioRefs,activeIdxRef,audioCtxRef);
  const [pure, setPureState] = useState(readPure);
  const [pureError, setPureError] = useState("");
  const pureRef = useRef(pure), pureGraphRef = useRef(null), pureRequestRef = useRef(0);
  const pureTuningRef = useRef(null);
  const [sound,setSoundState]=useState(readSound),[soundError,setSoundError]=useState('');
  const soundRef=useRef(sound),soundGraphRef=useRef(null),soundRequest=useRef(0);
  useEffect(()=>{try{localStorage.setItem('public:player_sound',JSON.stringify(sound));}catch{}},[sound]);
  const pureRemote = audioOutput.state.remoteState === "connected";
  const pureRemoteRef = useRef(pureRemote);
  pureRemoteRef.current = pureRemote;

  useEffect(() => {
    pureGraphRef.current?.apply(pureRemote ? DEFAULT_PURE : pureRef.current);
    soundGraphRef.current?.apply(pureRemote ? DEFAULT_SOUND : soundRef.current);
  }, [pureRemote]);

  useEffect(() => {
    try { localStorage.setItem("public:player_pure", JSON.stringify(pure)); } catch {}
  }, [pure]);

  useEffect(() => {
    if (!pure.enabled) return;
    let active = true;
    let lastSetting;
    function applySetting(setting) {
      if (!active || setting === lastSetting) return;
      lastSetting = setting;
      pureTuningRef.current = setting?.pure_audio_tuning;
      pureGraphRef.current?.setTuning(pureTuningRef.current);
    }
    const changed = (event) => applySetting(event.detail);
    const reload = () => readAppSetting().then(applySetting).catch(() => {});
    window.addEventListener("appsettings:changed", changed);
    window.addEventListener("online", reload);
    reload();
    return () => {
      active = false;
      window.removeEventListener("appsettings:changed", changed);
      window.removeEventListener("online", reload);
    };
  }, [pure.enabled]);
  const blobUrlRefs = [useRef(null), useRef(null)];
  const sideLoadedIdRef = [useRef(null), useRef(null)];
  const sideReadyRef = [useRef(false), useRef(false)];
  const readyListenerRef = [useRef(null), useRef(null)];

  const crossfadingRef = useRef(false);
  const pendingHandoffRef = useRef(null);
  const pendingSeekRef = useRef(null);
  const autoPlayOnLoadRef = useRef(true);
  const crossfadeTimerRef = useRef(null);
  const preloadedTargetRef = useRef(null);
  const preloadingRef = useRef(null);
  const loadTokenRef = useRef(0);
  const notePreviewRef = useRef(null);
  const cancelNotePreviewRef = useRef(() => false);
  cancelNotePreviewRef.current = () => { const lease=notePreviewRef.current;if(!lease)return false;notePreviewRef.current=null;lease.cancel();return lease.wasPlaying; };
  const handleTimeRef = useRef((/** @type {HTMLAudioElement} */ _audio) => {});
  const handleEndedRef = useRef(() => {});

  useEffect(()=>{try{localStorage.removeItem("public:player_mixer");}catch{/* Removed equalizer preference. */}},[]);

  const activeEl = () => els()[activeIdxRef.current];
  const inactiveIdx = () => (activeIdxRef.current === 0 ? 1 : 0);
  const inactiveEl = () => els()[inactiveIdx()];

  const retryRef=useRef(new Map());
  const preloadVersionRef=useRef(0),transitionVersionRef=useRef(0);
  const countedRef = useRef(new Set());
  const playAttemptRef=useRef(new Map()),playPassRef=useRef(0),playQualifierRef=useRef(null);
  if(!playQualifierRef.current)playQualifierRef.current=createPlayQualifier();
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(() => {
    try {
      const v = parseFloat(localStorage.getItem("public:player_volume"));
      return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 1;
    } catch {
      return 1;
    }
  });
  const volumeRef=useRef(volume);volumeRef.current=volume;
  const swipeLevel = useRef(1);
  const voiceDucks = useRef(new Set());
  const applyVolume=useCallback(value=>{
    value *= swipeLevel.current * (voiceDucks.current.size ? 0.2 : 1);
    const gain=volumeGainRef.current,ctx=audioCtxRef.current;
    els().forEach(audio=>{if(audio)audio.volume=gain?1:value;});
    if(gain&&ctx){gain.gain.cancelScheduledValues(ctx.currentTime);if(value===0)gain.gain.setValueAtTime(0,ctx.currentTime);else gain.gain.setTargetAtTime(value,ctx.currentTime,.015);}
  },[]);
  const [muted, setMutedState] = useState(() => {
    try {
      return localStorage.getItem("public:player_muted") === "true";
    } catch {
      return false;
    }
  });
  const [repeat, setRepeat] = useState("off"); // off | all | one
  const [shuffle, setShuffle] = useState(false);
  const [savedAutoplay,setSavedAutoplay,autoplaySaving]=useAutoplayPreference(user?.id);
  const [recommendationContext,setRecommendationContext]=useState(null);
  const recommendationRef=useRef(null);recommendationRef.current=recommendationContext;
  const autoPlayNext=recommendationContext?.autoplay_enabled??savedAutoplay;
  const autoEnabled=useRef(autoPlayNext);autoEnabled.current=autoPlayNext;
  const setAutoPlayNext=useCallback(value=>{
    if(recommendationRef.current)setRecommendationContext(old=>({...old,autoplay_enabled:!!value}));
    else return setSavedAutoplay(value);
  },[setSavedAutoplay]);
  const [autoplayLoading,setAutoplayLoading]=useState(false);
  const shuffleRef=useRef(false);
  useEffect(()=>{shuffleRef.current=shuffle;preloadedTargetRef.current=null;},[shuffle]);
  // True when the user explicitly dismissed the player (clearQueue / drag-down).
  // Prevents ResumePlaybackBanner from auto-resuming a remote track right after
  // the user cleared the queue — "I don't want to listen" ≠ "I'm idle".
  const [dismissed, setDismissed] = useState(false);
  const requestedRate=useRef(1);
  const playbackRate=1;
  const sleepTimerRef = useRef(null);
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState(null);

  const queueRef = useRef([]);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);
  const currentIndexRef = useRef(currentIndex);
  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);
  const isPlayingRef = useRef(isPlaying);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  const repeatRef = useRef(repeat);
  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);
  const autoQueueLoadingRef = useRef(false);

  const currentTrack =
    currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  // --- Web Audio graph (created once, on first play) ---
  const ensureGraph = useCallback(() => {
    configurePlaybackSession();
    if(nativeAudio.current)return null;
    if (audioCtxRef.current) return audioCtxRef.current;
    const failPure=()=>{if(pureRef.current.enabled){const off={...pureRef.current,enabled:false};pureRef.current=off;setPureState(off);setPureError("PURE could not start in this browser. Tap the switch to try again.");}};
    try {
      const AC = window.AudioContext || Reflect.get(window,"webkitAudioContext");
      if (!AC){failPure();return null;}
      const ctx = new AC();
      let pureGraph,soundGraph;
      try{
        pureGraph=createPureGraph(ctx,pureTuningRef.current);
        soundGraph=createSoundGraph(ctx);
      }catch(error){ctx.close().catch(()=>{});throw error;}
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;
      const volumeGain=ctx.createGain();volumeGain.gain.value=volumeRef.current*swipeLevel.current*(voiceDucks.current.size?0.2:1);
      els().forEach((a, i) => {
        if (!a) return;
        const src = ctx.createMediaElementSource(a);
        const g = ctx.createGain();
        g.gain.value = i === activeIdxRef.current ? 1 : 0;
        src.connect(g);
        g.connect(analyser);
        sourceRefs[i].current = src;
        gainRefs[i].current = g;
      });
      pureGraphRef.current=pureGraph;
      pureGraph.apply(pureRemoteRef.current?{...pureRef.current,enabled:false}:pureRef.current,true);
      soundGraphRef.current=soundGraph;
      soundGraph.apply(pureRemoteRef.current?DEFAULT_SOUND:soundRef.current,true);
      analyser.connect(pureGraph.input);pureGraph.output.connect(soundGraph.input);soundGraph.output.connect(volumeGain);volumeGain.connect(ctx.destination);
      audioCtxRef.current = ctx;
      audioOutput.controller.attachGraph(ctx);
      analyserRef.current = analyser;
      volumeGainRef.current=volumeGain;
      els().forEach(audio=>{if(audio)audio.volume=1;});
      return ctx;
    } catch {
      failPure();return null;
    }
  }, []);

  // Web Audio is only needed for transitions (crossfade/
  // gapless) or the Color Pulse visualizer. When it's NOT needed we leave the
  // <audio> elements un-routed and play them natively — this is the workaround
  // for iOS backgrounding: a routed (MediaElementSource) element goes silent a
  // few seconds after the app is backgrounded because iOS suspends the
  // AudioContext, while a plain media element keeps playing on an installed
  // (Home-Screen) PWA. Transitions/visualizer opt back in via ensureGraph().
  const graphNeeded = useCallback(() => {
    if(nativeAudio.current)return false;
    const s = getTransitionSettings();
    if((pureRef.current.enabled||soundActive(soundRef.current))&&!pureRemoteRef.current)return true;
    if (isTransitionActive(s)||(isIOSDevice()&&volumeRef.current<1)) return true;
    return false;
  }, []);

  const getAnalyser = useCallback(() => analyserRef.current, []);

  const enableAnalyser = useCallback(() => {
    const ctx = ensureGraph();
    if (ctx && (ctx.state === "suspended" || ctx.state === "interrupted")) ctx.resume().catch(() => {});
    return !!analyserRef.current;
  }, [ensureGraph]);

  useEffect(() => {
    if (!isPlaying || !pure.enabled || pureRemote) return;
    const graph = pureGraphRef.current;
    const analysis = audioCtxRef.current && graph ? startSoundAnalysis(audioCtxRef.current, graph.input, features => graph.analyze(features)) : null;
    const timer = setInterval(() => { if (!analysis?.ready) graph?.measure(); }, 200);
    return () => { clearInterval(timer); analysis?.stop(); };
  }, [isPlaying, pure.enabled, pureRemote]);

  useEffect(()=>{pureGraphRef.current?.resetSignal?.();},[currentTrack?.id]);

  const setSound=useCallback(async value=>{
    const request=++soundRequest.current;
    const next=normalizeSound(value);
    if(nativeAudio.current&&soundActive(next)){setSoundError("Sound effects are paused for reliable playback.");return;}
    setSoundError('');
    if(pureRemoteRef.current&&soundActive(next)){setSoundError('Switch playback to this device to adjust sound.');return;}
    if(soundActive(next)){
      const ctx=ensureGraph();
      if(!ctx||!soundGraphRef.current){setSoundError('Sound controls are unavailable in this browser.');return;}
      try{if(ctx.state!=='running')await ctx.resume();}
      catch{if(request===soundRequest.current)setSoundError('Sound controls could not start. Try again.');return;}
    }
    if(request!==soundRequest.current)return;
    soundRef.current=next;soundGraphRef.current?.apply(next);setSoundState(next);
  },[ensureGraph]);
  useEffect(()=>{
    const reset=()=>{soundRequest.current++;soundRef.current=normalizeSound(null);soundGraphRef.current?.apply(DEFAULT_SOUND);setSoundState(normalizeSound(null));setSoundError('');};
    window.addEventListener('account:cleared',reset);
    return()=>window.removeEventListener('account:cleared',reset);
  },[]);
  const setPureEnabled = useCallback(async enabled => {
    const next = { enabled: enabled === true };
    const request = ++pureRequestRef.current;
    setPureError("");
    if(next.enabled&&nativeAudio.current){setPureError("Sound effects are paused for reliable playback.");return false;}
    if(next.enabled&&pureRemoteRef.current){setPureError("Switch playback to this device to use PURE.");return false;}
    // Saving a preference while idle must not depend on autoplay permission.
    // Both play/resume paths already initialize graphNeeded() from pureRef.
    if(!next.enabled||!isPlayingRef.current){
      pureRef.current=next;
      if(audioCtxRef.current?.state!=="closed")pureGraphRef.current?.apply(next);
      setPureState(next);return true;
    }
    const ctx=ensureGraph();
    if(next.enabled&&(!ctx||ctx.state==="closed"||!pureGraphRef.current)){setPureError("Audio processing could not start. Try again.");return false;}
    pureRef.current=next;pureGraphRef.current?.apply(next);setPureState(next);
    if(next.enabled&&(ctx.state==="suspended"||ctx.state==="interrupted")){
      try{await ctx.resume();if(ctx.state!=="running")throw Error("Audio engine not running");}
      catch{if(request===pureRequestRef.current){const off={...next,enabled:false};pureRef.current=off;pureGraphRef.current?.apply(off);setPureState(off);setPureError("Audio processing paused. Tap PURE to try again.");}return false;}
    }
    return true;
  },[ensureGraph]);
  useEffect(()=>{
    const reset=()=>{pureRequestRef.current++;const off={...DEFAULT_PURE};pureRef.current=off;pureGraphRef.current?.apply(off);setPureState(off);setPureError("");};
    window.addEventListener("account:cleared",reset);return()=>window.removeEventListener("account:cleared",reset);
  },[]);
  // --- gain helpers ---
  const setGainImmediate = useCallback((side, v) => {
    const ctx = audioCtxRef.current;
    const g = gainRefs[side].current;
    if (!ctx || !g) return;
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(v, t);
  }, []);

  const rampGain = useCallback((side, to, dur) => {
    const ctx = audioCtxRef.current;
    const g = gainRefs[side].current;
    if (!ctx || !g) return;
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
    if (dur <= 0) g.gain.setValueAtTime(Math.max(0.0001, to), t);
    else g.gain.linearRampToValueAtTime(Math.max(0.0001, to), t + dur);
  }, []);

  // Equal-power crossfade curve: avoids the perceived loudness dip that a
  // linear 1->0 / 0->1 ramp produces in the middle of a blend.
  const rampGainEqualPower = useCallback((side, fadeIn, dur) => {
    const ctx = audioCtxRef.current;
    const g = gainRefs[side].current;
    if (!ctx || !g || dur <= 0) return;
    const curve=equalPowerTransitionCurve(fadeIn,dur);
    const t = ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueCurveAtTime(curve, t, dur);
  }, []);

  // --- offline-blob-aware url resolution for a given side ---
  // While online we stream from the remote URL; while offline we fall back to
  // the locally cached blob — so the player source automatically follows the
  // connection.
  const resolveUrl = useCallback(async (track, side, valid=/** @type {()=>boolean} */ (()=>true)) => {
    let tvValidated=false;
    if(typeof track._tv_resolve==='function'){const fresh=await withReadTimeout(track._tv_resolve(),12000);if(!valid())throw Error('Playback request was replaced');track=fresh;tvValidated=true;}
    else if(track._tv_requires_approval){
      const fresh=await withReadTimeout(base44.entities.Track.get(track.id),12000);
      if(!valid()||!fresh?.is_published||fresh.approval_status!=='approved')throw Error('This song is unavailable on Public TV.');
      track=fresh;tvValidated=true;
    }
    if(blockedRef.current.has(track.uploader_id))throw Error('This uploader is blocked.');
    let url=track.audio_url,blobUrl=null;
    try{const rec=await withReadTimeout(getRecord(track.id,offlineAccountRef.current||null),2500);if(rec?._blob?.size>0)blobUrl=URL.createObjectURL(rec._blob);}catch{}
    if(!blobUrl && !tvValidated && navigator.onLine && (track._private_audio || !url)){
      const fresh=await withReadTimeout(base44.entities.Track.get(track.id),12000);url=fresh.audio_url;
    }
    if(!valid()||blockedRef.current.has(track.uploader_id)){if(blobUrl)URL.revokeObjectURL(blobUrl);throw Error("Playback request was replaced");}
    if(!blobUrl && (!url || typeof url!=="string"))throw Error("No playable audio source is available.");
    sideLoadedIdRef[side].current=track.id;
    if (blobUrlRefs[side].current && blobUrlRefs[side].current !== blobUrl) {
      URL.revokeObjectURL(blobUrlRefs[side].current);
    }
    blobUrlRefs[side].current = blobUrl || null;
    return blobUrl || url;
  }, []);

  const mirrorPlayback = useCallback(
    (el) => {
      if (!el) return;
      el.volume = volumeGainRef.current?1:volumeRef.current*swipeLevel.current*(voiceDucks.current.size?0.2:1);
      el.muted = muted;
      protectPlaybackRate(el,requestedRate.current);
    },
    [volume, muted, playbackRate]
  );

  // Abort any crossfade in progress: silence the tail element, restore active.
  const cancelCrossfade = useCallback(() => {
    pendingHandoffRef.current = null;
    preloadVersionRef.current++;transitionVersionRef.current++;
    crossfadingRef.current = false;
    soundGraphRef.current?.setTransitionActive?.(false);
    preloadedTargetRef.current = null;
    if (crossfadeTimerRef.current) {
      clearTimeout(crossfadeTimerRef.current);
      crossfadeTimerRef.current = null;
    }
    const is = inactiveIdx();
    const ie = els()[is];
    if (ie) {
      try {
        ie.pause();
      } catch {}
      if (readyListenerRef[is].current) {
        ie.removeEventListener("canplay", readyListenerRef[is].current);
        readyListenerRef[is].current = null;
      }
    }
    sideReadyRef[is].current = false;
    setGainImmediate(is, 0);
    setGainImmediate(activeIdxRef.current, 1);
  }, [setGainImmediate]);

  // Manual load on the active element (used for playTrackAt / next / prev).
  const loadOnActive = useCallback(
    async (track) => {
      if (externalPlaybackRef.current) return;
      cancelNotePreviewRef.current();
      const side = activeIdxRef.current;
      const el = els()[side];
      if (!el) return;
      cancelCrossfade();
      const token = ++loadTokenRef.current;
      let url;try{url = await resolveUrl(track, side,()=>token===loadTokenRef.current&&side===activeIdxRef.current);}catch(error){if(token!==loadTokenRef.current||side!==activeIdxRef.current)return;setIsPlaying(false);window.dispatchEvent(new CustomEvent("player:error",{detail:playbackErrorMessage(error)}));return;}
      if (token !== loadTokenRef.current) return; // a newer load superseded us
      mirrorPlayback(el);
      el.src = url;
      el.load();
      setPosition(0);
      setDuration(0);
      if (graphNeeded()) ensureGraph();
      const ctx = audioCtxRef.current;
      if (ctx && (ctx.state === "suspended" || ctx.state === "interrupted")) ctx.resume().catch(() => {});
      setGainImmediate(side, 1);
      const shouldPlay = autoPlayOnLoadRef.current;
      autoPlayOnLoadRef.current = true;
      if (shouldPlay) {
        configurePlaybackSession();
        if(ctx&&(ctx.state==="suspended"||ctx.state==="interrupted")){
          try{await ctx.resume();}catch{}
          if(token!==loadTokenRef.current)return;
        }
        withReadTimeout(el.play(),15000,'This song took too long to start. Tap Play to retry.')
          .then(() => {if(token===loadTokenRef.current&&side===activeIdxRef.current)setIsPlaying(true);})
          .catch(error => {if(token===loadTokenRef.current&&side===activeIdxRef.current){setIsPlaying(false);if(error?.code==='READ_TIMEOUT')el.pause();if(error?.name==='NotAllowedError'||error?.code==='READ_TIMEOUT')window.dispatchEvent(new CustomEvent("player:error",{detail:error?.code==='READ_TIMEOUT'?error.message:playbackErrorMessage(error)}));}});
      } else {
        setIsPlaying(false);
      }
    },
    [resolveUrl, mirrorPlayback, ensureGraph, setGainImmediate, cancelCrossfade, graphNeeded]
  );

  // Preload the next track onto the inactive element (no playback yet).
  const preloadSide = useCallback(async targetIndex=>{
    const side=inactiveIdx(),el=els()[side],track=queueRef.current[targetIndex];
    if(!el||!track||crossfadingRef.current)return;
    const pending=preloadingRef.current;
    if(pending?.id===track.id&&pending.side===side&&pending.token===preloadVersionRef.current&&Date.now()-pending.started<10000)return;
    const token=++preloadVersionRef.current;
    preloadingRef.current={id:track.id,side,token,started:Date.now()};
    sideReadyRef[side].current=false;
    if(readyListenerRef[side].current){el.removeEventListener('canplay',readyListenerRef[side].current);readyListenerRef[side].current=null;}
    try{
      const url=await resolveUrl(track,side,()=>token===preloadVersionRef.current&&side===inactiveIdx());
      if(token!==preloadVersionRef.current||side!==inactiveIdx()||queueRef.current[targetIndex]?.id!==track.id)return;
      mirrorPlayback(el);el.src=url;sideLoadedIdRef[side].current=track.id;
      const ready=()=>{if(token===preloadVersionRef.current&&sideLoadedIdRef[side].current===track.id){sideReadyRef[side].current=true;readyListenerRef[side].current=null;}};
      readyListenerRef[side].current=ready;el.addEventListener('canplay',ready,{once:true});el.load();
      if(el.readyState>=3){el.removeEventListener('canplay',ready);ready();}
    }catch{if(token===preloadVersionRef.current){sideReadyRef[side].current=false;sideLoadedIdRef[side].current=null;preloadedTargetRef.current=null;}}
  },[resolveUrl,mirrorPlayback]);

  // Compute the upcoming track index and pre-buffer it on the inactive element
  // (unless it's already loaded+ready). Used right after a track loads AND after
  // a crossfade completes, so the next transition always has a ready source.
  const preloadNextTrack = useCallback(() => {
    const ci = currentIndexRef.current;
    const q = queueRef.current;
    if (ci < 0 || !q.length) return;
    let n = -1;
    if(shuffleRef.current && q.length>1){const held=preloadedTargetRef.current;if(Number.isInteger(held)&&held>=0&&held<q.length&&held!==ci)n=held;else do{n=Math.floor(Math.random()*q.length);}while(n===ci);}
    else if (ci + 1 < q.length) n = ci + 1;
    else if (repeatRef.current === "all" && q.length) n = 0;
    if (n === -1 || !q[n]) return;
    const side = inactiveIdx();
    preloadedTargetRef.current = n;
    if (
      sideLoadedIdRef[side].current === q[n].id &&
      sideReadyRef[side].current
    )
      return;
    preloadedTargetRef.current = n;
    preloadSide(n);
  }, [preloadSide]);

  // Real crossfade: start the next track on the inactive element and ramp the
  // two gains across one another, then promote the inactive element to active.
  const beginCrossfade = useCallback(async(targetIndex,cf,remaining)=>{
    if(nativeAudio.current||crossfadingRef.current||pureRemoteRef.current)return false;
    const oldSide=activeIdxRef.current,side=inactiveIdx(),el=els()[side],track=queueRef.current[targetIndex];
    if(!el||!track)return false;
    if(sideLoadedIdRef[side].current!==track.id||!sideReadyRef[side].current){if(preloadedTargetRef.current!==targetIndex){preloadedTargetRef.current=targetIndex;preloadSide(targetIndex);}return false;}
    const token=++transitionVersionRef.current,valid=()=>token===transitionVersionRef.current&&activeIdxRef.current===oldSide&&queueRef.current[targetIndex]?.id===track.id;
    const ctx=ensureGraph();if(!ctx)return false;
    crossfadingRef.current=true;
    pendingHandoffRef.current = { index: targetIndex, id: track.id };
    try{if(ctx.state==='suspended'||ctx.state==='interrupted')await ctx.resume();}catch{if(valid()){pendingHandoffRef.current=null;crossfadingRef.current=false;}return false;}
    if(!valid())return false;
    const outgoing=els()[oldSide];
    protectPlaybackRate(outgoing,requestedRate.current);
    let fd=transitionDuration(cf,remaining,el.duration,outgoing?.playbackRate||1);
    if(!fd){pendingHandoffRef.current=null;crossfadingRef.current=false;return false;}
    setGainImmediate(side,0);mirrorPlayback(el);
    const ok=await commitAudioHandoff(el,valid,()=>{
      pendingHandoffRef.current=null;
      // Recheck after play() resolves: slow decoding must not extend a fade past the outgoing song.
      const left=Number.isFinite(outgoing?.duration)?Math.max(0,outgoing.duration-outgoing.currentTime):remaining;
      fd=transitionDuration(cf,left,el.duration,outgoing?.playbackRate||1);
      if(!fd){outgoing?.pause();setGainImmediate(oldSide,0);setGainImmediate(side,1);}
      else {
      soundGraphRef.current?.setTransitionActive?.(true);
      rampGainEqualPower(side,true,fd);rampGainEqualPower(oldSide,false,fd);
      }
      activeIdxRef.current=side;sideReadyRef[side].current=false;preloadedTargetRef.current=null;
      setCurrentIndex(targetIndex);setPosition(el.currentTime||0);setDuration(el.duration||0);setIsPlaying(true);
      if(crossfadeTimerRef.current)clearTimeout(crossfadeTimerRef.current);
      crossfadeTimerRef.current=setTimeout(()=>{
        if(token!==transitionVersionRef.current)return;
        els()[oldSide]?.pause();setGainImmediate(oldSide,0);setGainImmediate(side,1);
        soundGraphRef.current?.setTransitionActive?.(false);
        crossfadingRef.current=false;preloadNextTrack();
      },fd*1000);
    });
    if(!ok&&valid()){pendingHandoffRef.current=null;el.pause();crossfadingRef.current=false;setGainImmediate(side,0);setGainImmediate(oldSide,1);sideReadyRef[side].current=false;if(els()[oldSide]?.ended)handleEndedRef.current();}
    return ok;
  },[ensureGraph,preloadSide,mirrorPlayback,setGainImmediate,rampGainEqualPower,preloadNextTrack]);

  const beginGapless = useCallback(async targetIndex=>{
    if(crossfadingRef.current)return false;
    const oldSide=activeIdxRef.current,side=inactiveIdx(),el=els()[side],track=queueRef.current[targetIndex];
    if(!el||!track||sideLoadedIdRef[side].current!==track.id||!sideReadyRef[side].current)return false;
    const token=++transitionVersionRef.current,valid=()=>token===transitionVersionRef.current&&activeIdxRef.current===oldSide&&queueRef.current[targetIndex]?.id===track.id;
    crossfadingRef.current=true;
    pendingHandoffRef.current = { index: targetIndex, id: track.id };
    try{el.currentTime=0;const ctx=audioCtxRef.current;if(ctx?.state==='suspended'||ctx?.state==='interrupted')await ctx.resume();}catch{if(valid()){pendingHandoffRef.current=null;crossfadingRef.current=false;}return false;}
    if(!valid())return false;
    mirrorPlayback(el);setGainImmediate(side,1);
    const ok=await commitAudioHandoff(el,valid,()=>{
      pendingHandoffRef.current=null;
      els()[oldSide]?.pause();setGainImmediate(oldSide,0);activeIdxRef.current=side;
      sideReadyRef[side].current=false;preloadedTargetRef.current=null;setCurrentIndex(targetIndex);
      setPosition(el.currentTime||0);setDuration(el.duration||0);setIsPlaying(true);
      crossfadeTimerRef.current=setTimeout(()=>{if(token!==transitionVersionRef.current)return;crossfadingRef.current=false;preloadNextTrack();},100);
    });
    if(!ok&&valid()){pendingHandoffRef.current=null;el.pause();crossfadingRef.current=false;setGainImmediate(side,0);setGainImmediate(oldSide,1);}
    return ok;
  },[mirrorPlayback,setGainImmediate,preloadNextTrack]);

  useEffect(()=>{
    const change=()=>{cancelCrossfade();if(graphNeeded()){const ctx=ensureGraph();if(ctx?.state==='suspended')ctx.resume().catch(()=>{});}preloadNextTrack();};
    window.addEventListener('transitions:change',change);
    return()=>window.removeEventListener('transitions:change',change);
  },[cancelCrossfade,ensureGraph,graphNeeded,preloadNextTrack]);

  // --- per-track load: crossfade engine handles natural advances, manual
  // changes load on the active element. ---
  useEffect(() => {
    const track = currentTrack;
    if (!track) {
      loadTokenRef.current++;
      cancelCrossfade();
      const a = activeEl();
      if (a) {
        a.pause();
        a.removeAttribute("src");
        a.load();
      }
      setGainImmediate(activeIdxRef.current, 0);
      sideLoadedIdRef[activeIdxRef.current].current = null;
      setPosition(0);
      setDuration(0);
      setIsPlaying(false);
      return;
    }
    // Crossfade already started this track on the active element — leave it.
    if (
      sideLoadedIdRef[activeIdxRef.current].current === track.id &&
      crossfadingRef.current
    ) {
      return;
    }
    loadOnActive(track);
  }, [currentTrack?.id,currentIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  // Preload the upcoming track on the inactive element as soon as the current
  // track starts, so a crossfade has a buffered source ready WELL before the
  // transition point (instead of only cf+3s before the end, which often misses).
  // While a crossfade is in flight the inactive element is still playing the
  // outgoing tail — don't overwrite its src (that would cut the fade short).
  // The crossfade timer calls preloadNextTrack() once the blend completes.
  useEffect(() => {
    if (crossfadingRef.current) return;
    preloadNextTrack();
  }, [currentTrack?.id,shuffle,queue]); // eslint-disable-line react-hooks/exhaustive-deps

  // Report playback position/duration to the OS Media Session. iOS uses this
  // (together with the now-playing metadata + action handlers) to recognize a
  // "controllable" media session — which is what lets a standalone (Home-Screen)
  // PWA keep Web-Audio-routed audio alive in the background / on the lock screen.
  const syncPositionState = useCallback((a) => {
    if (!a || !("mediaSession" in navigator)) return;
    try{navigator.mediaSession.playbackState=a.paused?"paused":"playing";}catch{}
    const d = a.duration;
    if (!d || !isFinite(d)) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: d,
        position: Math.min(Math.max(0, a.currentTime || 0), d),
        playbackRate: a.playbackRate || 1,
      });
    } catch {}
  }, []);

  const musicGuard=useRef(null);
  if(!musicGuard.current)musicGuard.current=createMusicGuard({
    elements:els,active:activeEl,overlap:()=>crossfadingRef.current,
    remote:()=>!!externalPlaybackRef.current,preview:()=>!!notePreviewRef.current,
    context:()=>audioCtxRef.current
  });
  useEffect(()=>musicGuard.current.install(),[]);

  // --- listeners (attached once to both elements) ---
  useEffect(() => {
    const cleanups = els().map((a) => {
      if (!a) return () => {};
      const onTime = () => {
        if (a === activeEl()) handleTimeRef.current(a);
      };
      const onDur = () => {
        if (a !== activeEl()) return;
        setDuration(a.duration || 0);
        syncPositionState(a);
        // Resuming from another device: jump to the saved position as soon as
        // the media is seekable.
        const ps = pendingSeekRef.current;
        if (ps && sideLoadedIdRef[activeIdxRef.current].current === ps.id) {
          try {
            a.currentTime = ps.at;
            setPosition(ps.at);
          } catch {}
          pendingSeekRef.current = null;
        }
      };
      const onPlay = () => {
        if (a === activeEl() && !a.paused && !externalPlaybackRef.current && !notePreviewRef.current) {
          configurePlaybackSession();
          setIsPlaying(true);
          syncPositionState(a);
        }
      };
      const onPause = () => {
        if (a === activeEl()) {
          setIsPlaying(false);
          syncPositionState(a);
        }
      };
      const onEnded = () => {
        if (a === activeEl()) {playPassRef.current++;countedRef.current.delete(queueRef.current[currentIndexRef.current]?.id);handleEndedRef.current();}
      };
      const onError=async()=>{
        if(a!==activeEl())return;
        const track=queueRef.current[currentIndexRef.current],side=activeIdxRef.current,token=loadTokenRef.current;
        if(track && Date.now()-(retryRef.current.get(track.id)||0)>60000){
          retryRef.current.set(track.id,Date.now());
          const at=Number.isFinite(a.currentTime)?a.currentTime:0;
          const valid=()=>token===loadTokenRef.current&&side===activeIdxRef.current&&queueRef.current[currentIndexRef.current]?.id===track.id&&!blockedRef.current.has(track.uploader_id);
          const recovered=await recoverPlaybackSource({track,failedUrl:a.currentSrc||a.src,online:navigator.onLine,
            getCached:()=>getRecord(track.id,offlineAccountRef.current||null),getFresh:()=>base44.entities.Track.get(track.id),isCurrent:valid,createObjectURL:blob=>URL.createObjectURL(blob)});
          const url=recovered?.url,retryBlob=recovered?.blobUrl||null;
          if(!valid()){if(retryBlob)URL.revokeObjectURL(retryBlob);return;}
          if(url){
            const previous=blobUrlRefs[side].current;
            if(previous&&previous!==retryBlob)URL.revokeObjectURL(previous);
            blobUrlRefs[side].current=retryBlob;
            pendingSeekRef.current={id:track.id,at};a.src=url;a.load();
            a.play().catch(()=>{if(valid())setIsPlaying(false);});return;
          }
        }
        if(token!==loadTokenRef.current||side!==activeIdxRef.current)return;
        setIsPlaying(false);window.dispatchEvent(new CustomEvent('player:error',{detail:'This track could not load. Check your connection or choose another song.'}));
      };
      const stopRateGuard=installPlaybackRateGuard(a,()=>requestedRate.current);
      a.addEventListener('error',onError);
        a.addEventListener("timeupdate", onTime);
      a.addEventListener("durationchange", onDur);
      a.addEventListener("loadedmetadata", onDur);
      a.addEventListener("play", onPlay);
      a.addEventListener("pause", onPause);
      a.addEventListener("ended", onEnded);
      return () => {
        stopRateGuard();
        a.removeEventListener('error',onError);
        a.removeEventListener("timeupdate", onTime);
        a.removeEventListener("durationchange", onDur);
        a.removeEventListener("loadedmetadata", onDur);
        a.removeEventListener("play", onPlay);
        a.removeEventListener("pause", onPause);
        a.removeEventListener("ended", onEnded);
      };
    });
    return () => cleanups.forEach((c) => c());
  }, []);

  useEffect(()=>{const t=queueRef.current[currentIndexRef.current];if(t&&blocked.has(t.uploader_id)){loadTokenRef.current++;cancelCrossfade();els().forEach(a=>a?.pause());setIsPlaying(false);window.dispatchEvent(new CustomEvent('player:error',{detail:'Playback stopped because this uploader is blocked.'}));}},[blocked,cancelCrossfade]);

  const recentTracker=useRef(null);
  if(!recentTracker.current)recentTracker.current=makeRecentTracker();
  // timeupdate logic (reads latest via ref)
  useEffect(() => {
    handleTimeRef.current = (a) => {
      const cur = a.currentTime || 0;
      const track=queueRef.current[currentIndexRef.current];
      if(track?.id===sideLoadedIdRef[activeIdxRef.current].current && !externalPlaybackRef.current && !notePreviewRef.current){
        const playing=!a.paused&&!a.seeking&&!a.ended;
        recentTracker.current(track,cur,playing,offlineAccountRef.current);
        sampleListening(offlineAccountRef.current,track,cur,playing);
      }
      setPosition(cur);
      syncPositionState(a);
      const s = getTransitionSettings();
      const gapless = isGapless(s);
      if(a.paused || a.ended || (!isTransitionActive(s) && !gapless) || crossfadingRef.current) return;
      const d = a.duration;
      if (!d || !isFinite(d)) return;
      const remaining = d - cur;
      if (remaining <= 0) return;
      const qi = queueRef.current;
      const ci = currentIndexRef.current;
      let n = -1;
      if (repeatRef.current !== "one") {
        if(shuffleRef.current && qi.length>1) n=preloadedTargetRef.current;
        else if (ci + 1 < qi.length) n = ci + 1;
        else if (repeatRef.current === "all" && qi.length) n = 0;
      }
      if (n == null || !qi[n]) return; // queue ends here — let the ended handler auto-radio
      if (nativeAudio.current||gapless||shouldUseGapless(s)) {
        const side = inactiveIdx();
        if (remaining <= 6 && sideLoadedIdRef[side].current !== qi[n].id) {
          preloadedTargetRef.current = n;
          preloadSide(n);
        }
        // Hand off on ended, preserving the complete outgoing tail.
        return;
      }
      const cf = s.crossfadeSeconds;
      // Preload a little early so the crossfade can start on time.
      if (remaining <= cf + 8 && remaining > cf && preloadedTargetRef.current !== n) {
        preloadedTargetRef.current = n;
        preloadSide(n);
      }
      if (remaining/(a.playbackRate||1) <= cf && remaining > 0) beginCrossfade(n, cf, remaining);
    };
  }, [preloadSide, beginCrossfade, beginGapless]);

  // A short foreground tick avoids waiting for coarse timeupdate events at a fade boundary.
  useEffect(()=>{if(!isPlaying)return;const timer=setInterval(()=>{const a=activeEl();if(a&&!a.paused&&document.visibilityState!=="hidden"&&isTransitionActive(getTransitionSettings()))handleTimeRef.current(a);},100);return()=>clearInterval(timer);},[isPlaying]);

  // Only actual listening qualifies; a seek to 30 seconds, preload, note
  // preview, or outgoing crossfade tail does not register a song play.
  const countPlay = useCallback((track) => {
    const uid=offlineAccountRef.current;
    if(!uid||!track?.id)return;
    const key=uid+':'+track.id,now=Date.now();
    if(now-(playAttemptRef.current.get(key)||0)<60000)return;
    playAttemptRef.current.set(key,now);
    if(playAttemptRef.current.size>250)playAttemptRef.current.delete(playAttemptRef.current.keys().next().value);
    countedRef.current.add(track.id);
    // Durable, account-scoped receipt retries on reconnect. Never trigger a
    // meter call on each timeupdate or discard a legitimately heard play.
    void queueQualifiedPlay(base44,uid,track.id,newPlayKey()).catch(()=>{});
  }, []);

  useEffect(() => {
    const a=activeEl(),remote=!!externalPlaybackRef.current,validLocal=a&&sideLoadedIdRef[activeIdxRef.current].current===currentTrack?.id&&!a.paused&&!a.seeking&&!a.ended;
    const qualified=playQualifierRef.current({uid:offlineAccountRef.current,id:currentTrack?.id,session:loadTokenRef.current+':'+playPassRef.current,position,duration,playing:!!(isPlaying&&!notePreviewRef.current&&(remote||validLocal))});
    if(qualified)countPlay(currentTrack);
  }, [isPlaying,currentTrack?.id,position,duration,countPlay]);

  const nextIndex = useCallback(() => {
    if (!queue.length) return -1;
    if (shuffle && queue.length > 1) {
      const prepared=preloadedTargetRef.current;if(Number.isInteger(prepared)&&prepared!==currentIndex&&prepared>=0&&prepared<queue.length)return prepared;
      let n;
      do {
        n = Math.floor(Math.random() * queue.length);
      } while (n === currentIndex);
      return n;
    }
    if (currentIndex + 1 < queue.length) return currentIndex + 1;
    return repeat === "all" ? 0 : -1;
  }, [queue, currentIndex, shuffle, repeat]);

  const preparedRadio=useRef(null);
  const [tasteRevision,setTasteRevision]=useState(0);
  useEffect(()=>{
    let alive=true;
    const changed=()=>{
      preparedRadio.current=null;setTasteRevision(v=>v+1);
      if(!offlineAccountRef.current||externalPlaybackRef.current)return;
      const uid=offlineAccountRef.current;
      getUserMusicPreferences(uid).then(p=>{
        if(!alive||uid!==offlineAccountRef.current)return;const hidden=new Set([...p.disliked_track_ids,...p.recent_skip_ids]);
        setQueue(old=>old.filter((t,i)=>i<=currentIndexRef.current||!(t._publicSimilar||t._publicAutoplay)||!hidden.has(t.id)));
      }).catch(()=>{});
    };
    window.addEventListener('preferences:changed',changed);window.addEventListener('likes:changed',changed);
    return()=>{alive=false;window.removeEventListener('preferences:changed',changed);window.removeEventListener('likes:changed',changed);};
  },[]);
  useEffect(()=>{
    if(!autoPlayNext||!currentTrack||externalPlaybackRef.current||currentIndex!==queue.length-1){preparedRadio.current=null;return;}
    const key=currentTrack.id+'|'+queue.map(t=>t.id).join(',');
    const promise=buildAutoQueue(currentTrack,queue.map(t=>t.id),15,[],{preferences:recommendationContext||undefined,context:queue.slice(Math.max(0,currentIndex-4),currentIndex+1)}).catch(()=>null);
    preparedRadio.current={key,promise};return()=>{if(preparedRadio.current?.promise===promise)preparedRadio.current=null;};
  },[currentTrack?.id,currentIndex,queue,autoPlayNext,recommendationContext,tasteRevision]);

  const extendWithGenreRadio = useCallback(async (track) => {
    if (!track?.id || autoQueueLoadingRef.current) return false;
    autoQueueLoadingRef.current = true;setAutoplayLoading(true);
    const token=loadTokenRef.current,owner=offlineAccountRef.current;
    const valid=()=>token===loadTokenRef.current&&owner===offlineAccountRef.current;
    const advanceQueued = () => {
      const index = currentIndexRef.current;
      const queue = queueRef.current;
      if (queue[index]?.id !== track.id || !queue[index + 1]) return false;
      setCurrentIndex(index + 1);
      return true;
    };
    try {
      const userGenres = [];
      await Promise.resolve();
      if(!valid())return false;
      if (advanceQueued()) return true;
      const key=track.id+'|'+queueRef.current.map(t=>t.id).join(',');
      let picks = await (preparedRadio.current?.key===key?preparedRadio.current.promise:buildAutoQueue(
        track,
        queueRef.current.map((t) => t.id),
        15,
        userGenres,{preferences:recommendationRef.current||undefined,context:queueRef.current.slice(Math.max(0,currentIndexRef.current-4),currentIndexRef.current+1)}
      ).catch(() => null));
      if (!valid()||!autoEnabled.current) return false;
      if (advanceQueued()) return true;
      if (!picks) {
        window.dispatchEvent(new CustomEvent("player:error", {detail:"Couldn’t load more music. Try Next again."}));
        return false;
      }
      if (!picks.length) return false;
      const taste=recommendationRef.current||(owner?await getUserMusicPreferences(owner):{});
      if(!valid()||!autoEnabled.current)return false;
      if(advanceQueued())return true;
      const excluded=new Set([...queueRef.current.map(t=>t.id),...(taste.disliked_track_ids||[]),...(taste.recent_skip_ids||[])]);
      picks=picks.filter(t=>!excluded.has(t.id));
      if(!picks.length)return false;
      const start = queueRef.current.length;
      const autoplayPicks = picks.map((pick) => ({ ...pick, _publicAutoplay: true }));
      setQueue((prev) => [...prev, ...autoplayPicks]);
      setCurrentIndex(start);
      return true;
    } finally {
      autoQueueLoadingRef.current = false;setAutoplayLoading(false);
    }
  }, []);

  // Build a playable queue entirely from the offline cache — used when the
  // device drops its connection so the next track is always something the
  // user can actually hear instead of a remote URL that would fail to load.
  const getOfflineQueue = useCallback(async () => {
    try {
      const recs = await listRecords(offlineAccountRef.current||null);
      if (!recs.length) return null;
      recs.sort((a, b) => (b._savedAt || 0) - (a._savedAt || 0));
      return recs.map((r) => ({
        id: r.id,
        title: r.title,
        artist: r.artist,
        uploader_name: r.uploader_name,
        uploader_id: r.uploader_id,
        cover_art_url: r.cover_art_url,
        audio_url: r.audio_url,
        _private_audio:!!r._private_audio,
        duration_seconds: r.duration_seconds,
        genre: r.genre,
        explicit: r.explicit,
        is_published: true,
      }));
    } catch {
      return null;
    }
  }, []);

  const advanceOffline = useCallback(async () => {
    const token=loadTokenRef.current,owner=offlineAccountRef.current;
    const tracks = await getOfflineQueue();
    if(token!==loadTokenRef.current||owner!==offlineAccountRef.current)return;
    if (!tracks || !tracks.length) {
      setIsPlaying(false);
      return;
    }
    const curId = currentTrack?.id;
    const idx = tracks.findIndex((t) => t.id === curId);
    const nextIdx = idx >= 0 && idx + 1 < tracks.length ? idx + 1 : 0;
    countedRef.current = new Set();
    setQueue(tracks);
    setCurrentIndex(nextIdx);
    if(tracks[nextIdx]?.id===curId)loadOnActive(tracks[nextIdx]);
  }, [getOfflineQueue, currentTrack,loadOnActive]);

  // ended handler (only the active element, only when not crossfading)
  useEffect(() => {
    handleEndedRef.current = async () => {
      if (externalPlaybackRef.current || crossfadingRef.current) return;
      const token=loadTokenRef.current;
      if (repeat === "one") {
        const a = activeEl();
        if (a) {
          a.currentTime = 0;
          a.play().catch(() => {});
        }
        return;
      }
      // Lost connection? Fall back to offline tracks so listening never stops.
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        advanceOffline();
        return;
      }
      const n = nextIndex();
      if (n !== -1) {
        if (nativeAudio.current||shouldUseGapless(getTransitionSettings())) {
          const target = queueRef.current[n];
          const switched = await beginGapless(n);
          if (token !== loadTokenRef.current || switched || queueRef.current[n]?.id !== target?.id) return;
        }
        autoPlayOnLoadRef.current=true;setCurrentIndex(n);
        return;
      }
      if (repeat === "off" && currentTrack && autoPlayNext) {
        const ok = await extendWithGenreRadio(currentTrack);
        if (token!==loadTokenRef.current||ok) return;
      }
      setIsPlaying(false);
    };
  }, [repeat, nextIndex, currentTrack, extendWithGenreRadio, advanceOffline,beginGapless,autoPlayNext]);

  // A pending play or AudioContext.resume can outlive the queued destination.
  // Once committed, the outgoing tail belongs to the fade timer instead.
  useEffect(() => {
    const pending = pendingHandoffRef.current;
    if (!pending || queue[pending.index]?.id === pending.id) return;
    cancelCrossfade();
    if (activeEl()?.ended) handleEndedRef.current();
    else preloadNextTrack();
  }, [queue, cancelCrossfade, preloadNextTrack]);

  // volume / mute / rate apply to both elements
  useEffect(() => {
    applyVolume(volume);
  }, [volume,applyVolume]);
  useEffect(() => {
    els().forEach((a) => a && (a.muted = muted));
  }, [muted]);
  useEffect(() => {
    els().forEach(a=>protectPlaybackRate(a,requestedRate.current));
  }, [playbackRate]);

  const playTrackAt = useCallback((tracks, index = 0) => {
    if (!tracks || !tracks.length) return;
    cancelNotePreviewRef.current();
    loadTokenRef.current++;
    countedRef.current = new Set();
    setDismissed(false);
    setQueue(tracks);
    const target=Math.max(0,Math.min(tracks.length-1,index));
    setCurrentIndex(target);
    if(currentTrack?.id===tracks[target]?.id)loadOnActive(tracks[target]);
  }, [currentTrack?.id,loadOnActive]);

  // Hand off playback from another device: load the track and seek to where
  // that device left off, as soon as the media reports it's seekable.
  const resumeTrack = useCallback((track, atSeconds = 0, autoplay = true) => {
    if (!track) return;
    cancelNotePreviewRef.current();
    loadTokenRef.current++;
    pendingSeekRef.current = { id: track.id, at: Math.max(0, atSeconds) };
    autoPlayOnLoadRef.current = autoplay;
    countedRef.current = new Set();
    setDismissed(false);
    setQueue([track]);
    setCurrentIndex(0);
    if (currentTrack?.id === track.id) loadOnActive(track);
  }, [currentTrack?.id, loadOnActive]);

  // Play the active element, resuming a suspended AudioContext FIRST. WebKit
  // auto-suspends the AudioContext while audio is paused; if we call play()
  // before the context resumes, the element advances but the routed graph is
  // silent — the "volume disappears after pause" bug. await resume, then play.
  const resumeAndPlay = useCallback(
    (a) => {
      const token=loadTokenRef.current,side=activeIdxRef.current;
      const valid=()=>!externalPlaybackRef.current&&token===loadTokenRef.current&&side===activeIdxRef.current&&a===activeEl();
      const failed=error=>{if(valid()){setIsPlaying(false);if(error?.code==='READ_TIMEOUT')a.pause();window.dispatchEvent(new CustomEvent('player:error',{detail:error?.code==='READ_TIMEOUT'?error.message:playbackErrorMessage(error)}));}};
      configurePlaybackSession();
      const ctx = audioCtxRef.current;
      const run = () => {
        if(!valid())return;
        protectPlaybackRate(a,requestedRate.current);
        if (!crossfadingRef.current) setGainImmediate(activeIdxRef.current, 1);
        return withReadTimeout(a.play(),15000,'This song took too long to start. Tap Play to retry.')
          .then(() => {
            if(!valid())return;
            protectPlaybackRate(a,requestedRate.current);
            setIsPlaying(true);
            syncPositionState(a);
            // iOS WebKit leaves a MediaElementSource-routed element SILENT
            // after a pause/resume even though it reports "playing" — the
            // classic "volume disappears when I press play again" bug. A tiny
            // seek nudge forces WebKit to re-arm the graph's audio output.
            // Only on iOS (the bug is WebKit-specific); on other browsers the
            // nudge is an audible backward skip that sounds like a stutter.
            const isIOS =
              typeof navigator !== "undefined" &&
              (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
                (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
            if (isIOS && audioCtxRef.current && isFinite(a.currentTime)) {
              try {
                a.currentTime = Math.max(0, a.currentTime - 0.05);
              } catch {}
            }
          })
          .catch(failed);
      };
      if (ctx && (ctx.state === "suspended" || ctx.state === "interrupted")) {
        return ctx.resume().then(run).catch(failed);
      }
      return run();
    },
    [setGainImmediate, syncPositionState]
  );

  const acquireNotePreview = useCallback(cancel => {
    const inheritedPlaying=cancelNotePreviewRef.current();
    const a=activeEl(),side=activeIdxRef.current,track=queueRef.current[currentIndexRef.current],uid=offlineAccountRef.current;
    const wasPlaying=inheritedPlaying||(!!a&&!a.paused);
    cancelCrossfade();const token=++loadTokenRef.current;
    els().forEach(el=>el?.pause());isPlayingRef.current=false;setIsPlaying(false);
    const lease={cancel,wasPlaying};notePreviewRef.current=lease;
    const valid=()=>notePreviewRef.current===lease&&offlineAccountRef.current===uid&&loadTokenRef.current===token&&activeIdxRef.current===side&&queueRef.current[currentIndexRef.current]?.id===track?.id;
    return {
      isCurrent:valid,
      resolveImmediately(song,options){
        if(!valid()||blockedRef.current.has(song.uploader_id))return null;
        const url=momentNoteStream(song,options);
        return url?{url,dispose:()=>{}}:null;
      },
      async resolve(song,options={}){
        const assertCurrent=()=>{
          if(!valid()||blockedRef.current.has(song.uploader_id))throw Error("Preview cancelled");
        };
        assertCurrent();
        let blob=null,url=options.forceFresh?'':song.audio_url;
        // A blocked or busy IndexedDB connection must not hold up a playable Note.
        if(!options.forceFresh||!navigator.onLine){
          try{
            const record=await withReadTimeout(getRecord(song.id,uid||null),options.reelSource?450:2200);
            if(record?._blob?.size)blob=record._blob;
          }catch{}
        }
        assertCurrent();
        if(!blob&&navigator.onLine){
          const fresh=await withReadTimeout(base44.entities.Track.get(song.id),options.reelSource?6500:10000,'Couldn’t load this song. Try Play again.');
          if(blockedRef.current.has(fresh?.uploader_id)||(options.reelSource&&(fresh?.is_published!==true||fresh?.approval_status!=='approved')))throw Error("Song unavailable");
          url=fresh?.audio_url;
        }
        assertCurrent();
        if(blob){const value=URL.createObjectURL(blob);return {url:value,dispose:()=>URL.revokeObjectURL(value)};}
        if(!url)throw Error("Song unavailable");return {url,dispose:()=>{}};
      },
      release(){
        if(notePreviewRef.current!==lease)return;
        const canResume=valid();notePreviewRef.current=null;
        if(!canResume)return;
        if(!wasPlaying||!track)return;
        if(sideLoadedIdRef[side].current!==track.id||!a?.src){autoPlayOnLoadRef.current=true;loadOnActive(track);return;}
        isPlayingRef.current=true;resumeAndPlay(a);
      }
    };
  },[cancelCrossfade,loadOnActive,resumeAndPlay]);

  const duckForVoice = useCallback(() => {
    // Native iOS media volume can ignore element.volume. Keep native playback
    // and take the existing temporary pause lease when there is no audio graph.
    if (isIOSDevice() && !volumeGainRef.current) {
      const lease = acquireNotePreview(() => {});
      return lease.release;
    }
    const lease = {};
    voiceDucks.current.add(lease);
    applyVolume(volumeRef.current);
    return () => {
      if (voiceDucks.current.delete(lease)) applyVolume(volumeRef.current);
    };
  }, [acquireNotePreview, applyVolume]);

  const togglePlay = useCallback(() => {
    cancelNotePreviewRef.current();
    const a = activeEl();
    if (!a || !currentTrack) return;
    if (a.paused) {
      if(a.error||!a.src){retryRef.current.delete(currentTrack.id);autoPlayOnLoadRef.current=true;loadOnActive(currentTrack);return;}
      if (graphNeeded()) ensureGraph();
      resumeAndPlay(a);
    } else {
      cancelCrossfade();els().forEach(el=>el?.pause());
      setIsPlaying(false);
    }
  }, [currentTrack, ensureGraph, graphNeeded, resumeAndPlay,cancelCrossfade,loadOnActive]);

  const seek=useCallback(value=>{
    const time=Number(value);if(!Number.isFinite(time))return;
    cancelNotePreviewRef.current();cancelCrossfade();
    const a=activeEl();if(!a)return;
    const track=queueRef.current[currentIndexRef.current];
    const known=Number.isFinite(a.duration)&&a.duration>0?a.duration:Number(track?.duration_seconds)||0;
    const target=Math.max(0,known>0?Math.min(time,known):time);
    try{a.currentTime=target;}catch{
      if(track?.id)pendingSeekRef.current={id:track.id,at:target};
      return;
    }
    setPosition(target);syncPositionState(a);
  },[cancelCrossfade,syncPositionState]);

  const setMuted = useCallback((m) => {
    setMutedState(m);
    try {
      localStorage.setItem("public:player_muted", String(m));
    } catch {}
  }, [cancelCrossfade]);

  const prepareVolumeControl=useCallback(()=>{
    if(!isIOSDevice())return;
    // A tap at full volume should leave native background playback available.
    if(!audioCtxRef.current&&volumeRef.current>=1)return;
    const ctx=ensureGraph();
    if(ctx&&ctx.state!=="running")ctx.resume().catch(()=>{});
  },[ensureGraph]);
  // Transient output only. Never change the saved volume or the mute state.
  const setSwipeLevel = useCallback(level => {
    if(!Number.isFinite(level))return;
    level=Math.max(0,Math.min(1,level));
    if (level === swipeLevel.current) return;
    if (isIOSDevice() && swipeLevel.current === 1 && !volumeGainRef.current) {
      // Native iOS media elements ignore volume writes.
      const ctx = ensureGraph();
      if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
    }
    swipeLevel.current = level;
    applyVolume(volumeRef.current);
  }, [ensureGraph, applyVolume]);
  const setVolume = useCallback((input) => {
    const value=Number(input);if(!Number.isFinite(value))return;
    const v=Math.max(0,Math.min(1,value));
    volumeRef.current=v;
    prepareVolumeControl();
    applyVolume(v);
    setVolumeState(v);
    try {localStorage.setItem("public:player_volume",String(v));} catch {}
    if(v>0)setMuted(false);
  },[setMuted,prepareVolumeControl,applyVolume]);

  // Crossfade-aware skip: if transitions are on AND the upcoming track is
  // already preloaded+ready on the inactive element, blend into it; otherwise
  // fall back to a hard cut via setCurrentIndex -> loadOnActive.
  const transitionTo = useCallback(
    (targetIndex) => {
      if (targetIndex < 0 || targetIndex >= queueRef.current.length) return;
      const previewWasPlaying=cancelNotePreviewRef.current();
      const s = getTransitionSettings();
      const side = inactiveIdx();
      const target = queueRef.current[targetIndex];
      const ready =
        !crossfadingRef.current &&
        target &&
        sideLoadedIdRef[side].current === target.id &&
        sideReadyRef[side].current;
      if (!nativeAudio.current && isTransitionActive(s) && ready && !activeEl()?.paused) {
        const a = activeEl();
        const remaining =
          a && a.duration && isFinite(a.duration)
            ? a.duration - (a.currentTime || 0)
            : s.crossfadeSeconds;
        const expected=currentIndexRef.current;
        const handoff = beginCrossfade(targetIndex,s.crossfadeSeconds,remaining);
        const version = transitionVersionRef.current;
        handoff.then(ok => {
          if (!ok && version === transitionVersionRef.current && currentIndexRef.current === expected &&
              queueRef.current[targetIndex]?.id === target.id && !crossfadingRef.current) setCurrentIndex(targetIndex);
        });
      } else {
        autoPlayOnLoadRef.current=previewWasPlaying||(!!activeEl()&&!activeEl().paused);
        if(currentIndexRef.current===targetIndex)loadOnActive(target);else setCurrentIndex(targetIndex);
      }
    },
    [beginCrossfade,loadOnActive]
  );

  const next = useCallback(() => {
    if(currentTrack&&position<Math.min(30,(duration||180)*.3))rememberSkip(offlineAccountRef.current,currentTrack.id).catch(()=>{});
    // No connection? Skip ahead using the offline cache instead of a remote URL.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      advanceOffline();
      return;
    }
    const n = nextIndex();
    if (n !== -1) {
      transitionTo(n);
      return;
    }
    // Nothing queued after this one — keep the music going with a similar track.
    if (currentTrack&&autoPlayNext) extendWithGenreRadio(currentTrack);
  }, [nextIndex, transitionTo, currentTrack, extendWithGenreRadio, advanceOffline,autoPlayNext,position,duration]);

  const prev = useCallback(() => {
    const previewWasPlaying=cancelNotePreviewRef.current();
    cancelCrossfade();
    if(previewWasPlaying)resumeAndPlay(activeEl());
    const a = activeEl();
    if (a && a.currentTime > 3) {
      a.currentTime = 0;
      setPosition(0);
      return;
    }
    if (currentIndex - 1 >= 0) setCurrentIndex(currentIndex - 1);
    else if (repeat === "all") setCurrentIndex(queue.length - 1);
  }, [currentIndex, queue.length, repeat,cancelCrossfade,currentTrack,resumeAndPlay]);

  const getBars = useCallback((seed) => {
    let s = 0;
    for (const c of String(seed || "x")) s = (s * 31 + c.charCodeAt(0)) | 0;
    const bars = [];
    for (let i = 0; i < 64; i++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const v = (s % 1000) / 1000;
      bars.push(0.25 + 0.75 * v);
    }
    return bars;
  }, []);

  // Music has no speed control. Legacy clients can only restore original speed.
  const setPlaybackRate = useCallback(() => {
    els().forEach(a=>protectPlaybackRate(a,1));
  }, []);

  const skipBy=useCallback(delta=>{
    const value=Number(delta),a=activeEl();if(!a||!Number.isFinite(value))return;
    seek((a.currentTime||0)+value);
  },[seek]);

  const addToQueue = useCallback((track) => {
    setDismissed(false);
    setQueue((prev) => [...prev, track]);
  }, []);

  const addNextToQueue = useCallback((track) => {
    if (!track) return;
    setDismissed(false);
    setQueue((prev) => {
      const insertAt = Math.max(0, Math.min(currentIndex + 1, prev.length));
      const next = [...prev];
      next.splice(insertAt, 0, track);
      return next;
    });
  }, [currentIndex]);

  const addManyToQueue = useCallback((tracks) => {
    setDismissed(false);
    setQueue((prev) => [...prev, ...tracks]);
  }, []);

  const removeFromQueue = useCallback((index) => {
    setCurrentIndex((ci) => {
      setQueue((prev) => {
        if (index < 0 || index >= prev.length) return prev;
        return prev.filter((_, i) => i !== index);
      });
      if (index < ci) return ci - 1;
      if (index === ci) return -1;
      return ci;
    });
  }, []);

  // Reorder queued tracks. Only positions after the current track are ever
  // moved, so currentIndex (and playback) stays untouched.
  const moveInQueue = useCallback((from, to) => {
    setQueue((prev) => {
      if (
        from === to ||
        from <= currentIndexRef.current ||
        to <= currentIndexRef.current ||
        from < 0 ||
        to < 0 ||
        from >= prev.length ||
        to >= prev.length
      )
        return prev;
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }, []);

  const syncLoungeQueue = useCallback((tracks) => {
    const desired = Array.isArray(tracks) ? tracks : [];
    const desiredIds = new Set(desired.map(track => track?._loungeRowId).filter(Boolean));
    setQueue(prev => {
      const current = currentIndexRef.current;
      const currentRowId = prev[current]?._loungeRowId;
      const upcoming = desired.filter(track => track?._loungeRowId !== currentRowId);
      const upcomingIds = new Set(upcoming.map(track => track?._loungeRowId).filter(Boolean));
      const slots = [];
      prev.forEach((track,index) => { if(index > current && track?._loungeRowId && (desiredIds.has(track._loungeRowId) || upcomingIds.has(track._loungeRowId))) slots.push(index); });
      const next = [...prev];
      slots.forEach((slot,index) => { if(upcoming[index]) next[slot] = upcoming[index]; });
      const present = new Set(next.map(track => track?._loungeRowId).filter(Boolean));
      upcoming.forEach(track => { if(track?._loungeRowId && !present.has(track._loungeRowId)) next.push(track); });
      return next;
    });
  }, []);

  const playQueueItem = useCallback(
    (index) => {
      if (index >= 0 && index < queue.length) {
        setDismissed(false);
        setCurrentIndex(index);
        countedRef.current = new Set();
      }
    },
    [queue.length]
  );

  const stopPlayback = useCallback(()=>{
    // Invalidate asynchronous loads before changing React state.
    cancelNotePreviewRef.current();
    loadTokenRef.current++;cancelCrossfade();queueRef.current=[];currentIndexRef.current=-1;
    pendingSeekRef.current=null;autoPlayOnLoadRef.current=true;
    for(const audio of els()){try{audio?.pause();audio?.removeAttribute("src");audio?.load();}catch{}}
    for(const ref of blobUrlRefs){if(ref.current)URL.revokeObjectURL(ref.current);ref.current=null;}
    for(const ref of sideLoadedIdRef)ref.current=null;
    for(const ref of sideReadyRef)ref.current=false;
    if(sleepTimerRef.current)clearTimeout(sleepTimerRef.current);
    sleepTimerRef.current=null;
    setQueue([]);setCurrentIndex(-1);setIsPlaying(false);setPosition(0);setDuration(0);setDismissed(true);setSleepTimerEndsAt(null);
  },[cancelCrossfade]);

  useEffect(()=>{
    const clearSession=stopPlayback;
    window.addEventListener("account:cleared",clearSession);
    window.addEventListener("offlinecache:account",clearSession);
    return()=>{window.removeEventListener("account:cleared",clearSession);window.removeEventListener("offlinecache:account",clearSession);};
  },[stopPlayback]);

  const clearQueue = useCallback(() => {
    stopPlayback();
    // Clear playback state across ALL of the user's devices so the song
    // doesn't auto-resume on another device after the user dismissed it here.
    if (user?.id) {
      base44.entities.PlaybackState.updateMany(
        { user_id: user.id },
        { $set: { track_id: "", track: "", is_playing: false, position_seconds: 0, sampled_at: new Date().toISOString() } }
      ).catch(() => {});
    }
  }, [user?.id,stopPlayback]);

  const setSleepTimer = useCallback((minutes) => {
    if (sleepTimerRef.current) {
      clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
    if (!minutes || minutes <= 0) {
      setSleepTimerEndsAt(null);
      return;
    }
    const ends = Date.now() + minutes * 60 * 1000;
    setSleepTimerEndsAt(ends);
    sleepTimerRef.current = setTimeout(() => {
      cancelNotePreviewRef.current();loadTokenRef.current++;cancelCrossfade();
      els().forEach(el=>el?.pause());
      setIsPlaying(false);
      setSleepTimerEndsAt(null);
      sleepTimerRef.current = null;
    }, minutes * 60 * 1000);
  }, [cancelCrossfade]);

  // Dedicated resume / pause so the lock-screen "play" action always plays
  // (toggling on a "play" event could accidentally pause if iOS double-fires).
  const resumePlayback = useCallback(() => {
    cancelNotePreviewRef.current();
    const a = activeEl();
    if (!a || !currentTrack) return;
    // The page may have been frozen by the OS while backgrounded, leaving the
    // element with no source / nothing decoded. Reload the current track so
    // the lock-screen play button always produces sound instead of no-op.
    if (!a.src || a.readyState === 0) {
      return loadOnActive(currentTrack);
    }
    if (graphNeeded()) ensureGraph();
    return resumeAndPlay(a);
  }, [currentTrack, ensureGraph, graphNeeded, loadOnActive, resumeAndPlay]);

  const pausePlayback = useCallback(() => {
    cancelNotePreviewRef.current();cancelCrossfade();
    const a = activeEl();
    if (!a) return;
    els().forEach(el=>el?.pause());
    setIsPlaying(false);
    try{navigator.mediaSession.playbackState="paused";}catch{}
    syncPositionState(a);
  }, [syncPositionState,cancelCrossfade]);

  // iOS suspends the AudioContext when a standalone PWA is backgrounded /
  // the screen locks, which silences Web-Audio-routed playback. On return to
  // the foreground, re-arm the context and resume the track if it was playing.
  useEffect(() => {
    const onVis = () => {
      if(externalPlaybackRef.current||notePreviewRef.current||document.visibilityState!=="visible")return;
      els().forEach(a=>protectPlaybackRate(a,requestedRate.current));
      if(!isPlayingRef.current)return;
      configurePlaybackSession();
      const ctx=audioCtxRef.current;
      if(ctx&&(ctx.state==="suspended"||ctx.state==="interrupted"))ctx.resume().then(()=>els().forEach(a=>protectPlaybackRate(a,requestedRate.current))).catch(()=>{});
      const a = activeEl();
      if (a && a.paused && !a.ended && !a.error && a.src && sideLoadedIdRef[activeIdxRef.current].current===queueRef.current[currentIndexRef.current]?.id) {
        if (!crossfadingRef.current) setGainImmediate(activeIdxRef.current, 1);
        a.play().then(() => setIsPlaying(true)).catch(() => {});
      }
    };
    // Older Android WebViews fire the prefixed variant.
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("webkitvisibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("webkitvisibilitychange", onVis);
    };
  }, [setGainImmediate]);

  // Cached audio remains the active source when the connection changes.
  // Replacing its blob URL on every online event interrupts saved playback.

  // Keep the screen awake while a track is actively playing so iOS doesn't
  // auto-lock and suspend the audio engine on the open page.
  useWakeLock(isPlaying && !!currentTrack);

  // --- Media Session API: lock-screen / Control Center metadata + controls ---
  // Without this, iOS falls back to the app name + icon instead of the track's
  // title, artist, and cover art on the lock-screen / now-playing widget.
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const t = currentTrack;
    if (!t) {
      try{const session=Reflect.get(navigator,"audioSession");if(session?.type==="playback")session.type="auto";}catch{}
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = "none";
      return;
    }
    // Multiple sizes widen compatibility: iOS lock screen wants 512+,
    // Android notifications often prefer a smaller bitmap.
    const artwork = t.cover_art_url
      ? [
          { src: t.cover_art_url, sizes: "96x96", type: "image/jpeg" },
          { src: t.cover_art_url, sizes: "128x128", type: "image/jpeg" },
          { src: t.cover_art_url, sizes: "192x192", type: "image/jpeg" },
          { src: t.cover_art_url, sizes: "256x256", type: "image/jpeg" },
          { src: t.cover_art_url, sizes: "384x384", type: "image/jpeg" },
          { src: t.cover_art_url, sizes: "512x512", type: "image/jpeg" },
        ]
      : [];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title || "PUBLIC.",
        artist: t.artist || t.uploader_name || "Unknown",
        album: "PUBLIC.",
        artwork,
      });
      navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
    } catch {}
  }, [currentTrack, isPlaying]);

  // Register once; every OS action reads the current controls rather than an
  // old track/queue closure while React is catching up in the background.
  const mediaControls=useRef(null);
  mediaControls.current={resumePlayback,pausePlayback,prev,next,seek,skipBy};
  useEffect(()=>{
    if(!("mediaSession" in navigator))return;
    const invoke=(name,...args)=>{try{const result=(externalPlaybackRef.current||mediaControls.current)?.[name]?.(...args);result?.catch?.(()=>{});}catch{}};
    const actions={
      play:()=>invoke("resumePlayback"),pause:()=>invoke("pausePlayback"),
      previoustrack:()=>invoke("prev"),nexttrack:()=>invoke("next"),
      seekto:details=>{if(Number.isFinite(details?.seekTime))invoke("seek",details.seekTime);},
      stop:()=>{invoke("pausePlayback");invoke("seek",0);},
    };
    for(const [action,handler] of Object.entries(actions)){try{navigator.mediaSession.setActionHandler(/** @type {MediaSessionAction} */ (action),handler);}catch{}}
    return()=>{for(const action of Object.keys(actions)){try{navigator.mediaSession.setActionHandler(/** @type {MediaSessionAction} */ (action),null);}catch{}}};
  },[]);

  useEffect(()=>()=>{cancelNotePreviewRef.current();els().forEach(a=>a?.pause());if(crossfadeTimerRef.current)clearTimeout(crossfadeTimerRef.current);if(sleepTimerRef.current)clearTimeout(sleepTimerRef.current);audioCtxRef.current?.close().catch(()=>{});},[]);

  // Read the actual active media clock for lyrics without updating the entire
  // player tree at animation-frame frequency. Never expose the outgoing side.
  const getPlaybackPosition=useCallback((trackId)=>{
    const side=activeIdxRef.current;
    if(queueRef.current[currentIndexRef.current]?.id!==trackId||sideLoadedIdRef[side].current!==trackId)return null;
    const time=els()[side]?.currentTime;
    return Number.isFinite(time)?Math.max(0,time):null;
  },[]);

  // An external destination owns playback until explicitly released. Invalidate
  // pending local loads and reject late play events before they can overlap it.
  const setExternalPlayback = useCallback((controls) => {
    if (controls && !externalPlaybackRef.current) {
      externalPlaybackRef.current = controls;
      cancelNotePreviewRef.current();cancelCrossfade();loadTokenRef.current++;
      isPlayingRef.current=false;els().forEach(a=>a?.pause());setIsPlaying(false);
    }
    externalPlaybackRef.current=controls;
  }, [cancelCrossfade]);

  const restoreSession = useCallback((session, autoplay=false) => {
    const tracks=session.queue||[],index=session.currentIndex;
    if(!tracks[index]){stopPlayback();return;}
    pendingSeekRef.current={id:tracks[index].id,at:Math.max(0,session.position||0)};
    autoPlayOnLoadRef.current=autoplay;
    setDismissed(false);setQueue(tracks);setCurrentIndex(index);
    setRepeat(session.repeat||'off');setShuffle(!!session.shuffle);
    if(currentTrack?.id===tracks[index].id)loadOnActive(tracks[index]);
  },[currentTrack?.id,loadOnActive,stopPlayback]);

  const value = {
    setExternalPlayback, restoreSession, resumePlayback,
    queue,
    setQueue,
    currentIndex,
    setCurrentIndex,
    isPlaying,
    position,
    getPlaybackPosition,
    duration,
    volume,
    muted,
    repeat,
    shuffle,
    autoPlayNext,autoplayLoading:autoplayLoading||autoplaySaving,setRecommendationContext,
    setAutoPlayNext,
    currentTrack,
    togglePlay,
    pausePlayback,
    duckForVoice,
    acquireNotePreview,
    seek,
    setVolume,
    prepareVolumeControl,
    setSwipeLevel,
    setMuted,
    next,
    prev,
    playTrackAt,
    resumeTrack,
    setRepeat,
    setShuffle,
    getBars,
    playbackRate,
    setPlaybackRate,
    getAudioDiagnostics:musicGuard.current.read,
    skipBy,
    addToQueue,
    addNextToQueue,
    addManyToQueue,
    removeFromQueue,
    moveInQueue,
    syncLoungeQueue,
    playQueueItem,
    clearQueue,
    sleepTimerEndsAt,
    setSleepTimer,
    getAnalyser,
    enableAnalyser,
    dismissed,
    audioOutput,
    sound,soundError,setSound,
    nativeAudioMode:nativeAudio.current,
    pure:nativeAudio.current?{...pure,enabled:false}:pure, pureError, setPureEnabled, pureSuspended: pureRemote,
  };

  return (
    <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>
  );
}