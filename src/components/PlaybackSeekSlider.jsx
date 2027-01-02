import { useEffect, useRef, useState } from 'react';
import { formatTime } from '@/lib/audio-utils';
import './playback-seek-slider.css';

export function seekKeyValue(key, value, limit, fine = false) {
  if (!(limit > 0)) return null;
  const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1 }[key];
  const next = key === 'Home' ? 0 : key === 'End' ? limit
    : key === 'PageUp' ? value + limit / 10 : key === 'PageDown' ? value - limit / 10
    : direction ? value + direction * (fine ? 1 : 5) : null;
  return next === null ? null : Math.min(limit, Math.max(0, next));
}

export default function PlaybackSeekSlider({ position, duration, onSeek, showTimes = true, overlay = false, onHold, momentMarkers = [] }) {
  const limit = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const clamp = value => Math.min(limit, Math.max(0, Number(value) || 0));
  const [preview, setPreview] = useState(null);
  const gesture = useRef(null);
  const suppressChangeUntil=useRef(0);
  const holdCallback=useRef(onHold);holdCallback.current=onHold;
  const durationRef=useRef(limit);durationRef.current=limit;
  const holdEnabled=typeof onHold==="function";
  const haptic = useRef({ touch: false, at: 0, step: 0 });
  // A canceled gesture must never seek on pointer release or leave a floating preview.
  const clearGesture = () => {
    if(gesture.current)suppressChangeUntil.current=Math.max(suppressChangeUntil.current,Date.now()+350);
    clearTimeout(gesture.current?.holdTimer);
    gesture.current = null;
    haptic.current.touch = false;
    setPreview(null);
  };
  // Duration corrections, permission changes and app switching must invalidate
  // an unfinished pointer transaction, even when the track ID is unchanged.
  useEffect(() => {
    const active=gesture.current;
    if(active&&(active.limit!==limit||active.holdEnabled!==holdEnabled))clearGesture();
  }, [limit,holdEnabled]);
  useEffect(()=>{
    if(typeof window==="undefined"||typeof document==="undefined")return ()=>clearTimeout(gesture.current?.holdTimer);
    const abort=()=>{if(gesture.current)clearGesture();};
    const visibility=()=>{if(document.hidden)abort();};
    window.addEventListener("blur",abort);window.addEventListener("resize",abort);
    window.visualViewport?.addEventListener("resize",abort);
    document.addEventListener("visibilitychange",visibility);
    return()=>{
      clearTimeout(gesture.current?.holdTimer);
      window.removeEventListener("blur",abort);window.removeEventListener("resize",abort);
      window.visualViewport?.removeEventListener("resize",abort);
      document.removeEventListener("visibilitychange",visibility);
    };
  },[]);
  const tick = next => {
    if (!haptic.current.touch || !limit || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const step = Math.round(next / limit * 50);
    const now = performance.now();
    if (step === haptic.current.step || now - haptic.current.at < 80) return;
    haptic.current.step = step;
    haptic.current.at = now;
    try { navigator.vibrate(5); } catch { /* Unsupported or blocked: seeking still works. */ }
  };
  const value = clamp(preview ?? position);
  const finish = event => {
    event.stopPropagation();
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    const next = clamp(active.pending),held=active.held,valid=active.limit===limit&&active.limit===durationRef.current&&active.holdEnabled===holdEnabled;
    clearGesture();
    if (limit&&!held&&valid) onSeek(next);
  };
  const cancel = event => {
    if (!gesture.current || (event.pointerId != null && event.pointerId !== gesture.current.id)) return;
    event.stopPropagation();
    clearGesture();
  };
  const begin = event => {
    event.stopPropagation();
    if (!limit || event.button !== 0 || !event.isPrimary || gesture.current) {
      event.preventDefault();
      return;
    }
    suppressChangeUntil.current=0;
    const rect=typeof onHold==='function'?event.currentTarget.getBoundingClientRect():null;
    const startX=event.clientX,startY=event.clientY;
    const ratio=rect?(startX-rect.left-12)/Math.max(1,rect.width-24):0;
    const exact=rect?clamp(ratio*limit):value;
    const active={id:event.pointerId,pending:typeof onHold==='function'?exact:value,captured:false,startX,startY,held:false,holdTimer:null,limit,holdEnabled};
    gesture.current=active;
    if(typeof onHold==='function'){
      active.holdTimer=setTimeout(()=>{
        if(gesture.current!==active||!holdCallback.current||active.limit!==durationRef.current||(typeof document!=="undefined"&&document.hidden))return;
        active.held=true;suppressChangeUntil.current=Date.now()+1000;
        setPreview(null);
        holdCallback.current(exact,{x:Math.max(rect.left+12,Math.min(rect.right-12,startX)),y:rect.top+rect.height/2});
      },450);
    }
    haptic.current = { touch: event.pointerType === 'touch', at: 0, step: Math.round(value / limit * 50) };
    setPreview(active.pending);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current.captured = true;
    } catch { /* Ordinary in-control mouse/touch movement still works. */ }
  };
  const move=event=>{const active=gesture.current;if(!active||active.id!==event.pointerId||active.held||!active.holdTimer)return;if(Math.hypot(event.clientX-active.startX,event.clientY-active.startY)>8){clearTimeout(active.holdTimer);active.holdTimer=null;}};
  const change = event => {
    if (!limit||gesture.current?.held||(!gesture.current&&Date.now()<suppressChangeUntil.current)) return;
    const next = clamp(event.target.value);
    if (gesture.current) {
      gesture.current.pending = next;
      setPreview(next);
      tick(next);
    } else onSeek(next);
  };
  const key = event => {
    if (!limit || gesture.current || event.altKey || event.metaKey || event.ctrlKey) return;
    if(typeof onHold==='function'&&((event.shiftKey&&event.key==='Enter')||event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))){event.preventDefault();event.stopPropagation();const rect=event.currentTarget.getBoundingClientRect();onHold(value,{x:rect.left+12+(rect.width-24)*value/limit,y:rect.top+rect.height/2});return;}
    suppressChangeUntil.current=0;
    const next = seekKeyValue(event.key, value, limit, event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    onSeek(next);
  };
  return <div className="public-playback-seek" data-overlay={overlay} data-dragging={preview !== null} data-disabled={!limit}>
    <div className="public-playback-seek-control" style={{ '--seek-progress': (limit ? value / limit * 100 : 0) + '%' }}>
      {preview !== null && <output className="pm-seek-time" aria-hidden="true">{formatTime(value)}</output>}
      <div className="public-playback-seek-track" aria-hidden="true"><div /><i />{momentMarkers.map(marker=><span key={marker.id} className="public-seek-moment-emoji" style={{left:100*clamp(marker.seconds)/Math.max(1,limit)+'%'}} title={marker.label} data-floating={marker.floating||undefined} aria-hidden="true">{marker.emoji}</span>)}</div>
      <input type="range" aria-label="Seek playback" aria-valuetext={formatTime(value) + ' of ' + formatTime(limit)}
        min={0} max={limit || 1} step="0.1" value={value} disabled={!limit} aria-description={onHold?"Press and hold to add a Song Moment. Keyboard: Shift plus Enter.":undefined}
        onKeyDown={key}
        onClick={event => event.stopPropagation()}
        onTouchStart={event => event.stopPropagation()}
        onTouchMove={event => event.stopPropagation()}
        onTouchEnd={event => event.stopPropagation()}
        onPointerDown={begin} onPointerMove={move} onChange={change}
        onContextMenu={event=>{if(onHold)event.preventDefault();}}
        onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel} onBlur={cancel}
        onPointerLeave={event => { if (gesture.current && !gesture.current.captured) cancel(event); }} />
    </div>
    {showTimes && <div className="public-playback-seek-times"><span>{formatTime(value)}</span><span>-{formatTime(Math.max(0, limit - value))}</span></div>}
  </div>;
}
