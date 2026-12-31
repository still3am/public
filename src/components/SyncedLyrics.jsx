import AutoRecover from "@/components/AutoRecover";
import {ListStart} from 'lucide-react';
import {findLyricIndex,prepareLyricTimeline} from '@/lib/lyricClock';
import {useLyricClock} from '@/hooks/useLyricClock';
import LyricInterlude from "@/components/LyricInterlude";
import { useEffect, useRef, useMemo, useState } from "react";


/** @param {any} props */
export default function SyncedLyrics({ trackId, position, resolvedLyrics, onSeek, onRetry, getPlaybackPosition, onShareLine, largeLyrics = false }) {
  const hold=useRef(null);
  const handled=useRef(false);
  function cancelHold(){
    clearTimeout(hold.current?.timer);
    hold.current=null;
  }
  useEffect(()=>()=>clearTimeout(hold.current?.timer),[trackId]);
  function holdHandlers(line){
    if(!onShareLine||!line.text?.trim()||line.text==='♪')return {};
    return {
      onPointerDown(event){
        if(event.button!==0)return;
        cancelHold();
        handled.current=false;
        const {clientX:x,clientY:y,pointerId:id}=event;
        hold.current={x,y,id,timer:setTimeout(()=>{
          handled.current=true;
          cancelHold();
          onShareLine(line);
        },450)};
      },
      onPointerMove(event){
        const press=hold.current;
        if(press?.id===event.pointerId&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>10)cancelHold();
      },
      onPointerUp:cancelHold,
      onPointerCancel:cancelHold,
      onPointerLeave:cancelHold,
      onContextMenu(event){
        event.preventDefault();
        if(handled.current)return;
        cancelHold();
        handled.current=true;
        onShareLine(line);
      },
    };
  }
  const lineRefs = useRef([]);
  const scrollRef = useRef(null);
  const activeRef = useRef(-1);
  const userScrollUntil = useRef(0);
  const resumeTimer = useRef(null);
  const touching=useRef(false);
  const [browsing, setBrowsing] = useState(false);
  const lastCentered = useRef({ trackId: null, index: -1 });

  useEffect(() => {setBrowsing(false);touching.current=false;userScrollUntil.current = 0;clearTimeout(resumeTimer.current);
    lastCentered.current = { trackId: null, index: -1 };
  }, [trackId, resolvedLyrics?.record]);
  const current = resolvedLyrics?.trackId === trackId ? resolvedLyrics : null;
  const lyrics = current?.record || null;
  const trackLyrics = current?.text || '';
  const loading = !current || current.loading === true;

  const lines = useMemo(() => (Array.isArray(lyrics?.lines) ? lyrics.lines : []).
  filter((line) => Number.isFinite(Number(line.start_time_ms)) && Number(line.start_time_ms) >= 0).
  slice().sort((a, b) => Number(a.start_time_ms) - Number(b.start_time_ms)), [lyrics?.lines]);
  const displayLines = useMemo(()=>prepareLyricTimeline(lines),[lines]);
  const hasTimed = displayLines.length > 0 && displayLines.some((line) => Number(line.start_time_ms) > 0 || Number(line.end_time_ms) > 0);
  const clock=useLyricClock({trackId,position,enabled:!!lyrics?.lines?.length,readPosition:getPlaybackPosition,viewport:scrollRef,lines:displayLines,continuous:true,paintWords:false});
  const ms=Math.max(0,Number(clock)||0)*1000;
  const activeIdx=hasTimed?findLyricIndex(displayLines,Math.max(0,Number(clock)||0)):-1;
  activeRef.current = activeIdx;

  const centerActive = () => {
    const container = scrollRef.current;
    const line = lineRefs.current[activeRef.current];
    if (!container || !line || touching.current || Date.now() < userScrollUntil.current) return;
    // Bounding rectangles use the actual scroll viewport, not an outer positioned ancestor.
    const top = container.scrollTop + line.getBoundingClientRect().top - container.getBoundingClientRect().top -
    container.clientHeight * 0.32;
    const target = Math.max(0, Math.min(container.scrollHeight - container.clientHeight, top));
    const previous = lastCentered.current;
    const jump = previous.trackId !== trackId || Math.abs(previous.index - activeRef.current) > 3;
    lastCentered.current = { trackId, index: activeRef.current };
    if (Math.abs(container.scrollTop - target) > 2) container.scrollTo({
      top: target,
      behavior: jump || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
    });
  };

  useEffect(() => {
    if (loading || activeIdx < 0) return;
    const frame = requestAnimationFrame(centerActive);
    return () => cancelAnimationFrame(frame);
  }, [activeIdx, loading, trackId, displayLines]);

  useEffect(() => () => clearTimeout(resumeTimer.current), []);
  const resumeLyrics = () => {
    clearTimeout(resumeTimer.current);
    userScrollUntil.current = 0;
    setBrowsing(false);
    centerActive();
  };
  const markUserScroll = () => {
    setBrowsing(true);
    userScrollUntil.current = Date.now() + 4000;
    clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(resumeLyrics, 4100);
  };
  const seekLine = (line) => {
    setBrowsing(false);
    clearTimeout(resumeTimer.current);
    userScrollUntil.current = 0;
    onSeek?.(Math.max(0,Number(line.start_time_ms)/1000));
  };

  const text = typeof trackLyrics === "string" ? trackLyrics.trim() : "";
  if (loading) return <div role="status" aria-label="Finding lyrics" className="public-lyrics-loading">
    <div className="public-lyrics-skeleton" aria-hidden="true"><span /><span /><span /></div>
    
  </div>;


  if (hasTimed) return (
    <div className={`public-lyrics-view pm-timed-lyrics${largeLyrics?' pm-large-lyrics':''}`}>
    {largeLyrics&&<style>{`.pm-large-lyrics .public-lyric-line{font-size:clamp(27px,4.6cqw,48px);line-height:1.18;letter-spacing:-.035em;font-weight:720}@media(max-width:480px){.pm-large-lyrics .public-lyric-line{font-size:clamp(25px,7vw,34px)}}@media(prefers-reduced-motion:reduce){.pm-large-lyrics .public-lyric-line{transition:none!important}}`}</style>}
    {browsing && activeIdx >= 0 && <button type="button" className="pm-lyric-follow" aria-label="Back to current line" title="Back to current line"
      onClick={() => {scrollRef.current?.focus({preventScroll:true});resumeLyrics();}}><ListStart size={21} strokeWidth={1.8} aria-hidden="true"/></button>}
    <div role="region" tabIndex={0} ref={scrollRef} onWheel={markUserScroll} onTouchStart={()=>{touching.current=true;markUserScroll();}} onTouchMove={markUserScroll}
      onTouchEnd={()=>{touching.current=false;markUserScroll();}} onTouchCancel={()=>{touching.current=false;markUserScroll();}}
      onKeyDown={(event) => {if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) markUserScroll();}}
      className="public-lyrics-scroll no-scrollbar" aria-label="Synced song lyrics">
      {displayLines.map((line, index) => {
          const active = index === activeIdx;
          const start=Number(line.start_time_ms),end=Number(line.end_time_ms);
          const progress=Number.isFinite(end)&&end>start?Math.max(0,Math.min(1,(ms-start)/(end-start))):null;
          const distance = activeIdx < 0 ? index : Math.abs(index - activeIdx);
          const opacity = active ? 1 : distance <= 1 ? 0.78 : distance === 2 ? 0.68 : 0.60;
          return <button type="button" key={index} ref={(element) => {lineRefs.current[index] = element;}}
          {...holdHandlers(line)}
          onClick={event => {if(handled.current&&event.detail){handled.current=false;return;}seekLine(line);}} title="Tap to play · hold to share"
          aria-label={(line.text === '♪' ? 'Instrumental passage' : line.text || 'Instrumental passage') + ' · Play from ' + Math.floor(Number(line.start_time_ms) / 60000) + ':' + String(Math.floor(Number(line.start_time_ms) / 1000) % 60).padStart(2, '0')} aria-current={active ? "true" : undefined}
          className="public-lyric-line selectable-content"
          style={{ opacity }}>
          {/^(?:[♪♫]+|\[?(?:instrumental|music|interlude|solo)\]?)$/i.test(line.text?.trim() || "") ? <LyricInterlude active={active} progress={progress} /> : line.text?.trim() || <LyricInterlude active={active} progress={progress} />}
        </button>;
        })}
    </div>
    </div>);


  if (!text) return <div className="public-lyrics-empty" role="status">
    <div className="public-lyrics-empty-mark" aria-hidden="true"><LyricInterlude active /></div>
    <h3>{current?.error ? 'Lyrics couldn’t load' : current?.instrumental ? 'An instrumental moment' : 'Lyrics aren’t here yet'}</h3>
    
    <div className="public-lyrics-actions">{current?.error && <AutoRecover scope="SyncedLyrics.jsx7946" run={onRetry}/>}</div>
  </div>;


  return (
    <div className={`public-lyrics-view${largeLyrics?' pm-large-lyrics':''}`}>
    {largeLyrics&&<style>{`.pm-large-lyrics .public-lyric-line{font-size:clamp(27px,4.6cqw,48px);line-height:1.18;letter-spacing:-.035em;font-weight:720}@media(max-width:480px){.pm-large-lyrics .public-lyric-line{font-size:clamp(25px,7vw,34px)}}@media(prefers-reduced-motion:reduce){.pm-large-lyrics .public-lyric-line{transition:none!important}}`}</style>}
    <div className="public-lyrics-toolbar"><span>Lyrics · no timing available</span></div>
    <div role="region" tabIndex={0} className="public-lyrics-scroll no-scrollbar" aria-label="Song lyrics">
      {text.replace(/\r\n?/g, "\n").split("\n").map((line, index) =>
        line.trim() ? <p key={index} {...holdHandlers({text:line})} className="public-lyric-line public-lyric-plain selectable-content">{line}</p> :
        <div key={index} className="h-6" aria-hidden="true" />)}
    </div></div>);

}