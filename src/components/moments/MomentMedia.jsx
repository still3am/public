import { useEffect, useRef, useState } from 'react';
import { photoAutoplayDelay } from './momentSwipePreferences';
import {momentDraftClipPosition} from '@/lib/momentClipTiming';
import {isMomentDiscoverSwipe} from '@/lib/momentFeedGesture';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useCoverUrl } from '@/hooks/useCoverUrl';
import { Play, Music2, Pause, Volume2, VolumeX, ChevronLeft, ChevronRight } from 'lucide-react';
import {ReelPlayback} from './ReelActions';
import MomentFormatArt from './MomentFormatArt';
import ArtworkFlow from '@/components/ArtworkFlow';
import MotionGradient from '@/components/MotionGradient';
import './moment-format.css';
import { base44,readPublishedProfileTracks } from '@/api/base44Client';
import {momentNoteStream} from '@/lib/noteAudioSource';
import { usePlayer } from '@/context/PlayerContext';

// One audible Moment at a time. Scrolling away, opening a dialog, hiding
// the app or starting the regular player releases both audio and video.
export default function MomentMedia({ post, active, onActive, muted = false, onToggleMute = undefined, draftPreview = false, draftPlayback = true, editorPlay = false, editorPlayHost = null, draftMotion = true, card = false, reelControls = false, swipeDiscover = false, viewerForeground = true }) {
  const visualFormat=post.moment_style==='artwork'||post.moment_style==='lyrics'||post.moment_style==='card';
 const cardUI=card||visualFormat;
 const delay = photoAutoplayDelay(post.photo_autoplay);
  const audio = useRef(null),video = useRef(null),box = useRef(null),progressBar = useRef(null),player = usePlayer(),alive = useRef(true),request = useRef(0);
  const [loadedSong, setLoadedSong] = useState(null),[loading, setLoading] = useState(false),[error, setError] = useState(''),[index, setIndex] = useState(0);
  const [inView, setInView] = useState(false),[controls, setControls] = useState(false),[needsTap, setNeedsTap] = useState(false);
  const mouse = useRef(null), manuallyPaused = useRef(false), songUrls = useRef(new Map());
  const [artHost, setArtHost] = useState(null);
  const [creditHost, setCreditHost] = useState(null);
  const [playbackHost,setPlaybackHost]=useState(null);
  const autoRequest = useRef(null);
  const photoLoads = useRef(new Map()), photoRequest = useRef(0), desiredPhoto = useRef(0), currentPhoto = useRef(0);
  currentPhoto.current = index;
  const touch = useRef(null),lastSwipe = useRef(0),direction = useRef(1),photoSizes = useRef(new Map());
  const [touching, setTouching] = useState(false),[photoChanged, setPhotoChanged] = useState(false);
  const hideTimer = useRef(null),photo = useRef(null),still = useRef(null);
  const [pausedGif, setPausedGif] = useState(false);
  const [widePhoto, setWidePhoto] = useState('');
  const [heldPhoto, setHeldPhoto] = useState(null);
  const [expired,setExpired]=useState(false);
  const [holding,setHolding]=useState(false),[photoError,setPhotoError]=useState('');
  const photoProgress=useRef(null),slideClock=useRef(null),holdPress=useRef(null),skipTap=useRef(false);
  const expires=post.lifetime==='24h'?(post._expires_local_at??Date.parse(post.expires_at)):Infinity;
  const visiblePhoto = useRef(null);
  const photoCount = post.media?.length || 0;
  const slide = post.media?.[index];
  const photoUrl = slide?.url;
  const slideTrack = slide?.track && slide.track.id !== post.track?.id ? slide.track : null;
  const currentTrack = slideTrack || post.track;
  const flowActive=inView&&viewerForeground&&!holding&&(!draftPreview||draftMotion);
  const mediaFlowSource=slide?.type==='image'?photoUrl:currentTrack?.cover_art_url;
  const source = loadedSong?.id === currentTrack?.id ? loadedSong?.url || '' : '';
  const isGif = slide?.file?.type==='image/gif'|| /\.gif(?:[?#]|$)/i.test(photoUrl || '');
  const showPhotoBackdrop = !pausedGif && !!photoUrl && (widePhoto === photoUrl || photoSizes.current.get(photoUrl) === true);
  const isVideo = post.media?.[0]?.type === 'video',isStory=reelControls&&!draftPreview&&photoCount>1&&post.media[0]?.type==='image',start = slideTrack ? 0 : Number(post.clip_start) || 0,length = slideTrack ? Math.min(30,Number(slideTrack.duration_seconds)||30) : Number(post.clip_duration) || 30;
  const playerRef = useRef(player);playerRef.current = player;
  const previousDraftClip=useRef(null);
  const holdContext=useRef(null);holdContext.current={active,inView,viewerForeground,expires,playerPlaying:player.isPlaying};
  const stop = () => {request.current++;audio.current?.pause();video.current?.pause();};
  useEffect(()=>{let timer;const check=()=>{clearTimeout(timer);if(expires<=Date.now()||Number.isNaN(expires)){stop();manuallyPaused.current=true;setExpired(true);onActive(false);}else if(Number.isFinite(expires))timer=setTimeout(check,Math.min(2147483647,Math.max(1,expires-Date.now())));};check();document.addEventListener('visibilitychange',check);return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',check);};},[expires,post.id]);
  useEffect(() => {alive.current = true;return () => {alive.current = false;photoRequest.current++;clearTimeout(hideTimer.current);clearTimeout(holdPress.current?.timer);holdPress.current=null;stop();};}, []);
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    const reel = node.closest('.reel');
    setArtHost(reel?.querySelector('.reel-actions') || null);
    setCreditHost(reel?.querySelector('.reel-music-credit-slot') || null);
    setPlaybackHost(reel?.querySelector('.reel-playback-slot')||null);
    const observer = new IntersectionObserver((entries) => {
      const visible = (entries[0]?.intersectionRatio ?? 0) >= .6;
      setInView(visible);
      if (!visible) {
        finishHold(null,false);
        manuallyPaused.current = false;
        photoRequest.current++;
        desiredPhoto.current = currentPhoto.current;
        setPausedGif(false);
        clearTimeout(hideTimer.current);
        setControls(false);
        setNeedsTap(false);
        stop();
        onActive(false);
      }
    }, { threshold: .6 });
    observer.observe(node);
    return () => { observer.disconnect(); stop(); };
  }, [post.id]);
  useEffect(() => {
    if (!inView || !viewerForeground || !currentTrack?.id) return;
    const id = currentTrack.id;
    const cached = songUrls.current.get(id);
    let cancelled = false;
    stop();
    updateProgress(0);
    setError('');
    if (cached) {
      setLoadedSong({ id, url: cached });
      setLoading(false);
      return;
    }
    setLoading(true);
    async function load() {
      try {
        // Published public media has a native metadata route. Do not spend
        // a function call just to read an existing public URL.
        let url=momentNoteStream(currentTrack,{reelSource:true});
        if(!url&&!draftPreview){
          try{
            const [published]=await readPublishedProfileTracks([id]);
            if(published?.id===id)url=momentNoteStream(published,{reelSource:true});
          }catch(error){
            if([401,403].includes(Number(error?.response?.status??error?.status)))throw error;
          }
        }
        if(cancelled)return;
        // Protected audio still goes through its authorized signing route.
        if(!url){
          const track=await base44.entities.Track.get(id);
          if(!draftPreview&&(track?.is_published!==true||track?.approval_status!=="approved"))throw Error("Song unavailable.");
          url=track?.audio_url;
        }
        if (!url) throw Error('Song unavailable.');
        songUrls.current.set(id, url);
        if (!cancelled) setLoadedSong({ id, url });
      } catch {
        if (!cancelled) {
          setLoadedSong({id,url:''});
          if(!isVideo)setError('This song is temporarily unavailable. You can still view the Moment.');
          onActive(false);
        }
      } finally { if (!cancelled) setLoading(false); }
    }
    load();
    return () => { cancelled = true; };
  }, [inView, viewerForeground, currentTrack?.id, currentTrack?.audio_url]);
  useEffect(() => {if (!active) stop();}, [active]);
  useEffect(()=>{if(!viewerForeground){finishHold(null,false);stop();onActive(false);}},[viewerForeground]);
  useEffect(() => {
    if(!draftPreview){
      stop();onActive(false);photoRequest.current++;desiredPhoto.current=0;setHeldPhoto(null);setIndex(0);
      if(audio.current)audio.current.currentTime=start;
      if(video.current)video.current.currentTime=0;
      updateProgress(0);return;
    }
    const previous=previousDraftClip.current;
    previousDraftClip.current={start:post.clip_start,length:post.clip_duration};
    if(!previous||slideTrack||!audio.current||!source)return;
    const startChanged=previous.start!==post.clip_start;
    const apply=()=>{
      const a=audio.current;if(!a)return;
      const next=momentDraftClipPosition({start,length,position:a.currentTime,videoTime:isVideo?video.current?.currentTime:undefined,startChanged});
      if(Math.abs(next-a.currentTime)>.015)try{a.currentTime=next;}catch{/* Metadata can still be loading. */}
      if(!isVideo)updateProgress((next-start)/length);
    };
    if(typeof requestAnimationFrame!=='function'){apply();return;}
    const frame=requestAnimationFrame(apply);return()=>cancelAnimationFrame(frame);
  },[post.clip_start,post.clip_duration,draftPreview]);
  useEffect(() => {if (player.isPlaying) {stop();onActive(false);}}, [player.isPlaying]);
  useEffect(() => {const hide = () => {if (document.hidden) {finishHold(null,false);stop();onActive(false);}};document.addEventListener('visibilitychange', hide);return () => document.removeEventListener('visibilitychange', hide);}, []);
  useEffect(() => {if (audio.current) {audio.current.volume = Number(post.music_volume ?? .8);audio.current.muted = muted || Number(post.music_volume ?? .8) === 0;}if (video.current) {video.current.volume = Number(post.original_volume ?? 0);video.current.muted = muted || Number(post.original_volume ?? 0) === 0;}}, [muted, post.music_volume, post.original_volume]);
  useEffect(() => {
    const ready=source||(isVideo&&(!currentTrack?.id||loadedSong?.id===currentTrack.id));
    if ((!draftPreview || active) && !manuallyPaused.current && inView && viewerForeground && !holding && ready && !player.isPlaying && !document.hidden && (draftPreview || !document.querySelector('[role="dialog"][data-state="open"]'))) startPlayback();
  }, [inView, source, currentTrack?.id, loadedSong?.id, viewerForeground]);
  function revealControls() {
    clearTimeout(hideTimer.current);
    setControls(true);
    hideTimer.current = setTimeout(() => setControls(false), 3200);
  }
  function tapSurface(event) {
    if (skipStoryTap(event)) return;
    if (needsTap && source) {startPlayback();return;}
    if (controls) {clearTimeout(hideTimer.current);setControls(false);} else revealControls();
  }
  function play() {
    revealControls();
    if (active) {
      manuallyPaused.current = true;
      stop();
      if (isGif && photo.current?.complete && photo.current.naturalWidth) {
        const image = photo.current,canvas = still.current;
        if (canvas) {
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext('2d');
          if (context) {context.drawImage(image, 0, 0);setPausedGif(true);}
        }
      }
      onActive(false);
      return;
    }
    manuallyPaused.current = false;
    startPlayback();
  }
  async function startPlayback(resumeHold=false) {
    if(!viewerForeground||(holding&&!resumeHold))return;
    if(expired||expires<=Date.now()||Number.isNaN(expires)){stop();onActive(false);return;}
    if (!source && !isVideo) {if(!error)setError(loading?'The music is loading.':'This song is temporarily unavailable. You can still view the Moment.');return;}
    setPausedGif(false);setError('');setNeedsTap(false);playerRef.current.pausePlayback?.();onActive(true);const version = ++request.current;
    try {
      const a = audio.current,v = video.current;if (a && source) {if (a.currentTime < start || a.currentTime >= start + length) a.currentTime = start;}
      const promises = [];if (v) promises.push(v.play());if (a && source) promises.push(a.play());await Promise.all(promises);
      if (!alive.current||expires<=Date.now()) {a?.pause();v?.pause();onActive(false);}
    } catch (e) {if (version !== request.current || !alive.current) return;stop();onActive(false);setNeedsTap(true);if (e?.name !== 'NotAllowedError' && e?.name !== 'AbortError') setError('Could not start playback. Tap play to retry.');}
  }
  function updateProgress(fraction) {
    if (progressBar.current) progressBar.current.style.transform = 'scaleX(' + Math.max(0, Math.min(1, fraction || 0)) + ')';
  }
  const skipStoryTap=event=>event?.detail!==0&&(skipTap.current||Date.now()-lastSwipe.current<350);
  function beginHold(event){
    if(!reelControls||draftPreview||!event.isPrimary||event.button!==0||event.target.closest?.('a,input,textarea,summary,button:not(.moment-story-edge):not(.moment-tap-surface)'))return;
    skipTap.current=false;
    clearTimeout(holdPress.current?.timer);
    const hold={id:event.pointerId,x:event.clientX,y:event.clientY,engaged:false,resume:false};
    holdPress.current=hold;
    hold.timer=setTimeout(()=>{
      const state=holdContext.current;
      if(holdPress.current!==hold||!state.inView||!state.viewerForeground||!(state.expires>Date.now())||document.hidden)return;
      hold.engaged=true;hold.resume=state.active;skipTap.current=true;setHolding(true);
      if(state.active)stop();
    },280);
  }
  function moveHold(event){
    const hold=holdPress.current;
    if(hold?.id===event.pointerId&&!hold.engaged&&Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>11)finishHold(event,false);
  }
  function finishHold(event,resume=true){
    const hold=holdPress.current;
    if(!hold||(event&&hold.id!==event.pointerId))return;
    holdPress.current=null;clearTimeout(hold.timer);
    if(!hold.engaged)return;
    setHolding(false);
    const state=holdContext.current;
    if(resume&&hold.resume&&state.active&&state.inView&&state.viewerForeground&&state.expires>Date.now()&&!state.playerPlaying&&!document.hidden&&!document.querySelector('[role="dialog"][data-state="open"]'))startPlayback(true);
    else if(hold.resume&&state.active)onActive(false);
  }
  function preparePhoto(url) {
    if (!url) return Promise.resolve(false);
    const cached = photoLoads.current.get(url);
    if (cached) return cached;
    const pending = new Promise((resolve) => {
      const image = new Image();
      let finished = false;
      const timeout = setTimeout(() => finish(false), 7000);
      function finish(ok) {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        image.onload = null;
        image.onerror = null;
        if (ok) photoSizes.current.set(url, image.naturalWidth / image.naturalHeight >= .82);
        resolve(ok);
      }
      image.onerror = () => finish(false);
      image.onload = () => {
        if (typeof image.decode !== 'function') finish(true);
        else image.decode().then(() => finish(true), () => finish(!!image.naturalWidth));
      };
      image.src = url;
    });
    photoLoads.current.set(url, pending);
    pending.then((ok) => { if (!ok && photoLoads.current.get(url) === pending) photoLoads.current.delete(url); });
    return pending;
  }

  async function showPhoto(next, step, automatic = false) {
    const request = ++photoRequest.current;
    setPhotoError('');
    autoRequest.current = automatic ? request : null;
    desiredPhoto.current = next;
    const count = post.media.length;
    for (let attempt = 0; attempt < (automatic ? count - 1 : 1); attempt++) {
      if (await preparePhoto(post.media[next]?.url)) {
        if (request !== photoRequest.current || !alive.current || (automatic && document.hidden)) return;
        autoRequest.current = null;
        desiredPhoto.current = next;
        direction.current = step;
        setPhotoChanged(true);
        setHeldPhoto(visiblePhoto.current);
        setPausedGif(false);
        slideClock.current=null;
        setIndex(next);
        return;
      }
      if (request !== photoRequest.current || !alive.current) return;
      next++;
      if(next>=count)break;
    }
    if (request === photoRequest.current){desiredPhoto.current=currentPhoto.current;autoRequest.current=null;if(!automatic)setPhotoError('Couldn’t load that photo. Try again.');}
  }

  const slideIdentity=post.media?.[index]?.url;
  useEffect(() => {
    if(!slideClock.current||slideClock.current.entry!==slideIdentity||slideClock.current.delay!==delay)slideClock.current={entry:slideIdentity,delay,elapsed:0};
    const clock=slideClock.current;
    const draw=fraction=>{if(photoProgress.current)photoProgress.current.style.transform='scaleX('+Math.max(0,Math.min(1,fraction))+')';};
    draw(!delay||index===photoCount-1?1:clock.elapsed/delay);
    if(isVideo||photoCount<2||index>=photoCount-1||!inView||!viewerForeground||(!active&&!needsTap)||touching||holding||document.hidden||!delay)return;
    const started=performance.now(),before=clock.elapsed;
    let frame=0,finished=false;
    function paint(now){
      draw((before+now-started)/delay);
      frame=requestAnimationFrame(paint);
    }
    if(isStory&&typeof requestAnimationFrame==='function')frame=requestAnimationFrame(paint);
    const timer=setTimeout(()=>{
      finished=true;clock.elapsed=delay;if(frame)cancelAnimationFrame(frame);draw(1);
      if(document.hidden||(document.querySelector('[role="dialog"][data-state="open"]')&&!draftPreview))return;
      showPhoto(currentPhoto.current+1,1,true);
    },Math.max(0,delay-before));
    return ()=>{
      clearTimeout(timer);if(frame)cancelAnimationFrame(frame);
      if(!finished)clock.elapsed=Math.min(delay,before+performance.now()-started);
      if(autoRequest.current===photoRequest.current){
        photoRequest.current++;desiredPhoto.current=currentPhoto.current;autoRequest.current=null;
      }
    };
  },[active,needsTap,inView,viewerForeground,isVideo,isStory,photoCount,touching,holding,index,draftPreview,delay,slideIdentity]);

  useEffect(() => {
    if (isVideo || !inView || photoCount < 2) return;
    const neighbors = [index + 1,index - 1].filter(position=>position>=0&&position<photoCount);
    for (const position of neighbors) preparePhoto(post.media[position]?.url);
  }, [post.media, photoCount, inView, isVideo, index]);
  function tick() {
    const a = audio.current;
    if (!a) return;
    if (a.currentTime >= start + length) a.currentTime = start;
    if(!isVideo)updateProgress((a.currentTime - start) / length);
  }
  function videoTick() {const a = audio.current,v = video.current;if (!v || !active || holding) return;updateProgress(v.currentTime/v.duration);if (!a || !source) return;const desired = start + v.currentTime % length;if (Math.abs(a.currentTime - desired) > .6) a.currentTime = desired;}
  function end() {stop();onActive(false);updateProgress(0);if (video.current) video.current.currentTime = 0;if (audio.current) audio.current.currentTime = start;}
  function movePhoto(step) {
    const next = Math.max(0, Math.min(post.media.length - 1, desiredPhoto.current + step));
    if (next === currentPhoto.current) { photoRequest.current++; desiredPhoto.current = next; return; }
    showPhoto(next, step);
  }
  function startSwipe(event) {
    const point = event.touches[0];
    if (isVideo || post.media.length < 2 || event.touches.length !== 1 || event.target.closest('.moment-photo-controls, .moment-media-play, .moment-editor-play, .moment-media-mute, .moment-card-transport')) {touch.current = null;return;}
    touch.current = { x: point.clientX, y: point.clientY, time: performance.now() };setTouching(true);
  }
  function finishSwipe(event) {
    const origin = touch.current,point = event.changedTouches[0];
    touch.current = null;setTouching(false);
    if (!origin || !point) return;
    const x = point.clientX - origin.x,y = point.clientY - origin.y;
    if(swipeDiscover&&isMomentDiscoverSwipe(x,y)){lastSwipe.current=Date.now();return;}
    const quickFlick = performance.now() - origin.time < 240 && Math.abs(x) >= 25;
    if ((!quickFlick && Math.abs(x) < 42) || Math.abs(x) < Math.abs(y) * 1.4) return;
    lastSwipe.current = Date.now();movePhoto(x < 0 ? 1 : -1);
  }
  function mouseDown(event) {
    if (event.pointerType !== 'mouse' || event.button !== 0 || isVideo || photoCount < 2 || event.target.closest('.moment-photo-controls, .moment-media-play, .moment-editor-play, .moment-media-mute, .moment-card-transport')) return;
    mouse.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
  }
  function mouseMove(event) {
    const drag = mouse.current;
    if (!drag || drag.id !== event.pointerId || drag.dragging) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      drag.dragging = true;
      setTouching(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }
  function mouseEnd(event) {
    const drag = mouse.current;
    if (!drag || drag.id !== event.pointerId) return;
    mouse.current = null;
    if (!drag.dragging) return;
    setTouching(false);
    lastSwipe.current = Date.now();
    const dx = event.clientX - drag.x;
    if (event.type === 'pointerup' && Math.abs(dx) >= 40) movePhoto(dx < 0 ? 1 : -1);
  }
  useEffect(() => {
    const surface = box.current;
    if (!surface || isVideo || photoCount < 2) return;
    let distance = 0, used = false, previous = 0;
    function onWheel(event) {
      if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.35 || swipeDiscover&&event.deltaX>0&&event.deltaX>=Math.abs(event.deltaY)*1.45) return;
      if (event.cancelable) event.preventDefault();
      const now = Date.now();
      if (now - previous > 210) { distance = 0; used = false; }
      previous = now;
      if (used) return;
      distance += event.deltaX * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? surface.clientWidth : 1);
      if (Math.abs(distance) >= 38) { used = true; movePhoto(distance > 0 ? 1 : -1); }
    }
    surface.addEventListener('wheel', onWheel, { passive: false });
    return () => surface.removeEventListener('wheel', onWheel);
  }, [isVideo, photoCount, swipeDiscover]);
  const playControl=((!cardUI&&!reelControls)||(draftPreview&&draftPlayback))&&(currentTrack?.id||isVideo)
    ? <button type="button" className={editorPlay?'moment-editor-play':'moment-media-play'} onClick={play}
        disabled={(!source&&!isVideo)||loading&&!isVideo} aria-busy={loading||undefined}
        aria-label={active?'Pause moment':'Play moment'}>
        {active?<Pause size={20} aria-hidden="true"/>:<Play size={20} fill="currentColor" aria-hidden="true"/>}
      </button>
    : null;
  if(expired)return <div className="moment-expired-state" role="status">This 24-hour Moment has expired.</div>;
  return <div ref={box} className="moment-media-wrap" data-photo-swipe={!isVideo && post.media.length > 1} data-moment-held={holding||undefined}
  onPointerDown={event=>{beginHold(event);mouseDown(event);}} onPointerMove={event=>{moveHold(event);mouseMove(event);}}
  onPointerUp={event=>{finishHold(event);mouseEnd(event);}}
  onPointerCancel={event=>{finishHold(event);mouseEnd(event);}}
  onLostPointerCapture={event=>{finishHold(event);mouseEnd(event);}}
  onPointerLeave={event=>{if(!mouse.current?.dragging){finishHold(event);mouseEnd(event);}}} onTouchStart={startSwipe} onTouchEnd={finishSwipe} onTouchCancel={() => {touch.current = null;setTouching(false);}}>
  <div className={'moment-media' + (cardUI?' moment-media-card':'') + (!isVideo && showPhotoBackdrop ? ' is-wide-photo' : '')} data-feed-frame={draftPreview||reelControls||undefined} data-playing={active} data-controls={controls || needsTap} style={!isVideo && showPhotoBackdrop ? { '--moment-photo': 'url(' + JSON.stringify(photoUrl) + ')' } : undefined}>
   {visualFormat ? <MomentFormatArt post={post} active={flowActive} draft={draftPreview} readTime={()=>{const a=audio.current;return a?Number(a.currentTime)||0:start;}}/> : isVideo ? <video ref={video} src={post.media[0].url} playsInline preload="metadata" muted={muted || Number(post.original_volume ?? 0) === 0} onTimeUpdate={videoTick} onEnded={end} onError={() => setError('This video cannot play in this browser.')} aria-label="Moment video" /> : [
    { url: photoUrl, held: false },
    ...(heldPhoto?.url && heldPhoto.url !== photoUrl ? [{ ...heldPhoto, held: true }] : []),
   ].map(({ url, held, wide }) => <img key={url} ref={held ? null : photo} draggable={false}
      data-held-photo={held ? 'true' : undefined}
      style={held ? {objectFit: wide ? 'contain' : 'cover'} : undefined}
      hidden={!held && pausedGif} src={url} alt={held ? '' : post.caption || 'Photo shared in a Moment'}
      aria-hidden={held || undefined} loading={held || photoChanged ? 'eager' : 'lazy'}
      onLoad={held ? undefined : (event) => {
        const { naturalWidth, naturalHeight } = event.currentTarget;
        const wide = !!naturalHeight && naturalWidth / naturalHeight >= .82;
        visiblePhoto.current = { url, wide };
        setWidePhoto(wide ? url : '');
        setHeldPhoto(null);
      }} />)}

   {!visualFormat&&post.flow_enabled===true&&<div className="moment-media-flow" aria-hidden="true">
     {mediaFlowSource?<ArtworkFlow key={mediaFlowSource} url={mediaFlowSource} active={flowActive} reel/>:<MotionGradient active={flowActive} pauseWhenCovered className="reel-art-flow"/>}
   </div>}
   {isGif && <canvas ref={still} className={showPhotoBackdrop || widePhoto === photoUrl ? 'moment-gif-still is-wide' : 'moment-gif-still'} hidden={!pausedGif} aria-hidden="true" />}
   {!reelControls && !draftPreview && !cardUI && <button type="button" className="moment-tap-surface" onClick={tapSurface} aria-label={needsTap ? 'Tap to start playback' : 'Toggle playback controls'} />}
   {editorPlay?(editorPlayHost&&playControl?createPortal(playControl,editorPlayHost):null):playControl}
   {!draftPreview && !cardUI && !reelControls && <button type="button" className="moment-media-mute" onClick={() => {onToggleMute?.();revealControls();}} aria-label={muted ? 'Unmute moment' : 'Mute moment'}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>}
   {!isVideo && post.media.length > 1 && <div className={'moment-photo-controls'+(draftPreview&&draftPlayback?' moment-draft-photos':' hidden')}><button data-navigation-circle="" type="button" aria-label="Previous photo" disabled={index === 0} onClick={() => movePhoto(-1)}><ChevronLeft size={20} /></button><span>{index + 1} / {post.media.length}</span><button data-navigation-circle="" type="button" aria-label="Next photo" disabled={index === post.media.length - 1} onClick={() => movePhoto(1)}><ChevronRight size={20} /></button></div>}
   {isStory&&<>
     <div className="moment-story-segments" role="img" aria-label={`Photo ${index+1} of ${photoCount}`} style={{position:'absolute',width:1,height:1,padding:0,margin:-1,overflow:'hidden',clipPath:'inset(50%)',whiteSpace:'nowrap',border:0}} />
     {[-1,1].map(step=><button key={step} type="button" className="moment-story-edge" data-step={step} aria-label={step<0?'Previous photo':'Next photo'}
       disabled={step<0?index===0:index===photoCount-1} onClick={event=>{if(!skipStoryTap(event))movePhoto(step);}}>{step<0?<ChevronLeft size={22}/>:<ChevronRight size={22}/>}</button>)}
   </>}
   {!isStory&&<div className="moment-playback-progress" aria-hidden="true"><span ref={progressBar} /></div>}
   <audio ref={audio} src={source || undefined} preload="metadata" onLoadedMetadata={() => {if(audio.current)audio.current.currentTime=draftPreview?momentDraftClipPosition({start,length,videoTime:isVideo?video.current?.currentTime:undefined,startChanged:true}):start;}} onTimeUpdate={tick} onEnded={() => {if (active&&!holding&&viewerForeground) {audio.current.currentTime = start;audio.current.play().catch(end);}}} onError={() => {if(isVideo){audio.current?.pause();songUrls.current.delete(currentTrack?.id);setLoadedSong({id:currentTrack?.id,url:''});}else{setError('This song preview could not load.');end();}}} />
  </div>
  {reelControls&&!draftPreview&&playbackHost&&createPortal(<ReelPlayback playing={active} loading={loading} disabled={!source&&!isVideo} muted={muted} onToggle={play} onMute={onToggleMute}/>,playbackHost)}
  {currentTrack?.title && creditHost && !draftPreview && createPortal(<TrackCredit track={currentTrack} />, creditHost)}
  {slideTrack && artHost && !draftPreview && createPortal(<SlideTrackArtwork track={slideTrack} />, artHost)}
  {(photoError||error)&&<p className="moment-inline-message" role="status">{photoError||error}</p>}
 </div>;
}
function TrackCredit({ track }) {
  const credit = [track.artist, track.title].filter(Boolean).join(' · ');
  return <Link className="reel-music-credit" to={'/track/' + encodeURIComponent(track.id)} title={credit}>
    <Music2 size={13} aria-hidden="true" />
    <span>{credit}</span>
  </Link>;
}
function SlideTrackArtwork({ track }) {
  const cover = useCoverUrl(track.cover_art_url);
  return <Link className="reel-track-art moment-photo-track" to={'/track/' + encodeURIComponent(track.id)}
    aria-label={'Open ' + track.title + (track.artist ? ' by ' + track.artist : '')} title={track.title}>
    {cover ? <img src={cover} alt="" /> : <Music2 size={20} />}
  </Link>;
}