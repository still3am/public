import AutoRecover from "@/components/AutoRecover";
import {ListStart} from 'lucide-react';
import {findLyricIndex,prepareLyricTimeline} from '@/lib/lyricClock';
import {useLyricClock} from '@/hooks/useLyricClock';
import LyricInterlude from "@/components/LyricInterlude";
import { useEffect, useRef, useMemo, useState } from "react";


// Karaoke consumes the existing approved timing data only. Never invent word timings.
const isKaraokeInterlude=line=>/^(?:[♪♫]+|\[?(?:instrumental|music|interlude|solo)\]?)$/i.test(line?.text?.trim()||'');
function karaokeSegments(line){
  const text=String(line?.text||'').trim(),words=Array.isArray(line?.words)?line.words:[];
  if(!text||!words.length)return null;
  const start=Number(line.start_time_ms),end=Number(line.end_time_ms);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return null;
  let cursor=0,lastEnd=start;const result=[];
  for(const word of words){
    const token=typeof word?.text==='string'?word.text.trim():'';
    const a=Number(word?.start_time_ms),b=Number(word?.end_time_ms);
    if(!token||word.start_time_ms==null||word.end_time_ms==null||!Number.isFinite(a)||!Number.isFinite(b)||a<lastEnd||b<=a||b>end)return null;
    const ix=text.indexOf(token,cursor);
    if(ix<0||text.slice(cursor,ix).trim())return null;
    if(ix>cursor)result.push({text:text.slice(cursor,ix)});
    result.push({text:token,start:a,end:b});cursor=ix+token.length;lastEnd=b;
  }
  if(text.slice(cursor).trim())return null;
  if(cursor<text.length)result.push({text:text.slice(cursor)});
  return result;
}
function KaraokeWord({segment,ms}){
  if(segment.start==null)return segment.text;
  const progress=Math.max(0,Math.min(1,(ms-segment.start)/(segment.end-segment.start)))*100;
  return <span className="pm-karaoke-word" style={{'--pm-word-fill':progress+'%'}}>{segment.text}</span>;
}

/** @param {any} props */
export default function SyncedLyrics({ trackId, position, resolvedLyrics, onSeek, onRetry, getPlaybackPosition, onShareLine, enableKaraoke = false }) {
  const [karaoke,setKaraoke]=useState(false);
  const [karaokeOffset,setKaraokeOffset]=useState(0);
  const karaokeActive=enableKaraoke&&karaoke;
  useEffect(()=>{setKaraokeOffset(0);},[trackId]);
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
  const effectiveClock=Math.max(0,(Number(clock)||0)+(karaokeActive?karaokeOffset/1000:0));
  const ms=effectiveClock*1000;
  const activeIdx=hasTimed?findLyricIndex(displayLines,effectiveClock):-1;
  const timedWords=useMemo(()=>displayLines.map(line=>{
    if(isKaraokeInterlude(line))return null;
    const source=lines.find(raw=>Number(raw.start_time_ms)===Number(line.start_time_ms)&&raw.text?.trim()===line.text?.trim());
    return karaokeSegments({...line,words:source?.words??line.words});
  }),[lines,displayLines]);
  const upcoming=karaokeActive&&hasTimed&&(activeIdx<0||isKaraokeInterlude(displayLines[activeIdx]))?displayLines.slice(Math.max(0,activeIdx+1)).find(line=>!isKaraokeInterlude(line)&&Number(line.start_time_ms)>ms):null;
  const untilVocal=upcoming?Number(upcoming.start_time_ms)-ms:Infinity;
  const countIn=untilVocal>0&&untilVocal<=3000?Math.ceil(untilVocal/1000):null;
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
  }, [activeIdx, loading, trackId, displayLines, karaokeActive]);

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
    onSeek?.(Math.max(0,(Number(line.start_time_ms)-(karaokeActive?karaokeOffset:0))/1000));
  };

  const text = typeof trackLyrics === "string" ? trackLyrics.trim() : "";
  if (loading) return <div role="status" aria-label="Finding lyrics" className="public-lyrics-loading">
    <div className="public-lyrics-skeleton" aria-hidden="true"><span /><span /><span /></div>
    
  </div>;


  if (hasTimed) return (
    <div className="public-lyrics-view pm-timed-lyrics" data-karaoke={karaokeActive||undefined}>
    {enableKaraoke&&<>
      <style>{` .pm-karaoke-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none;padding:4px 8px;min-height:44px;z-index:2}.pm-karaoke-toolbar button{min-width:44px;min-height:44px;border-radius:999px;color:inherit;font-size:12px;border:0;background:rgba(255,255,255,.10);padding:0 12px}.pm-karaoke-toolbar button[aria-pressed=true]{background:rgba(255,255,255,.92);color:#121212}.pm-karaoke-toolbar button:disabled{opacity:.45}.pm-karaoke-offset{display:flex;align-items:center;gap:3px}.pm-karaoke-offset button{padding:0 8px}.pm-timed-lyrics[data-karaoke] .public-lyric-line{font-size:clamp(27px,4.6cqw,48px);line-height:1.18;letter-spacing:-.035em;font-weight:720}.pm-karaoke-word{color:inherit}@supports(background-clip:text){.pm-karaoke-word{background-image:linear-gradient(90deg,currentColor 0 var(--pm-word-fill),rgba(255,255,255,.47) var(--pm-word-fill) 100%);background-clip:text;-webkit-background-clip:text;-webkit-text-fill-color:transparent}.pm-karaoke-word:dir(rtl){background-image:linear-gradient(270deg,currentColor 0 var(--pm-word-fill),rgba(255,255,255,.47) var(--pm-word-fill) 100%)}}.pm-karaoke-countin{display:flex;gap:9px;align-items:center;justify-content:flex-start;min-height:24px}.pm-karaoke-countin i{display:inline-block;width:9px;height:9px;border-radius:50%;background:currentColor;opacity:.32}.pm-karaoke-countin i[data-lit]{opacity:1}.pm-karaoke-toolbar button:focus-visible{outline:2px solid currentColor;outline-offset:2px}@media (prefers-reduced-motion:reduce){.pm-timed-lyrics[data-karaoke] .public-lyric-line{transition:none!important}}@media(max-width:480px){.pm-timed-lyrics[data-karaoke] .public-lyric-line{font-size:clamp(25px,7vw,34px)}}`}</style>
      <div className="pm-karaoke-toolbar">
        <button type="button" aria-pressed={karaokeActive} onClick={()=>{setKaraoke(v=>!v);setKaraokeOffset(0);resumeLyrics();}}>Karaoke</button>
        {karaokeActive&&<div className="pm-karaoke-offset" role="group" aria-label="Lyric timing">
          <button type="button" aria-label="Delay lyrics 100 milliseconds" disabled={karaokeOffset<=-2000} onClick={()=>setKaraokeOffset(v=>Math.max(-2000,v-100))}>−</button>
          <button type="button" aria-label="Reset lyric timing" onClick={()=>setKaraokeOffset(0)}>{karaokeOffset>0?'+':''}{(karaokeOffset/1000).toFixed(1)}s</button>
          <button type="button" aria-label="Advance lyrics 100 milliseconds" disabled={karaokeOffset>=2000} onClick={()=>setKaraokeOffset(v=>Math.min(2000,v+100))}>+</button>
        </div>}
      </div>
    </>}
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
          {karaokeActive&&active&&timedWords[index]?timedWords[index].map((segment,part)=><KaraokeWord key={part} segment={segment} ms={ms}/>):karaokeActive&&active&&countIn!==null&&isKaraokeInterlude(line)?<span className="pm-karaoke-countin" aria-hidden="true">{[3,2,1].map(n=><i key={n} data-lit={n>=countIn||undefined}/>)}</span>:/^(?:[♪♫]+|\[?(?:instrumental|music|interlude|solo)\]?)$/i.test(line.text?.trim() || "") ? <LyricInterlude active={active} progress={progress} /> : line.text?.trim() || <LyricInterlude active={active} progress={progress} />}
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
    <div className="public-lyrics-view">
    <div className="public-lyrics-toolbar"><span>Lyrics · no timing available</span></div>
    <div role="region" tabIndex={0} className="public-lyrics-scroll no-scrollbar" aria-label="Song lyrics">
      {text.replace(/\r\n?/g, "\n").split("\n").map((line, index) =>
        line.trim() ? <p key={index} {...holdHandlers({text:line})} className="public-lyric-line public-lyric-plain selectable-content">{line}</p> :
        <div key={index} className="h-6" aria-hidden="true" />)}
    </div></div>);

}