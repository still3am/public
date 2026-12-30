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

export default function PlaybackSeekSlider({ position, duration, onSeek, showTimes = true, overlay = false }) {
  const limit = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const clamp = value => Math.min(limit, Math.max(0, Number(value) || 0));
  const [preview, setPreview] = useState(null);
  const gesture = useRef(null);
  const haptic = useRef({ touch: false, at: 0, step: 0 });
  // A canceled gesture must never seek on pointer release or leave a floating preview.
  const clearGesture = () => {
    gesture.current = null;
    haptic.current.touch = false;
    setPreview(null);
  };
  const enabled = limit > 0;
  useEffect(() => {
    if (!enabled) {
      gesture.current = null;
      haptic.current.touch = false;
      setPreview(null);
    }
  }, [enabled]);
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
    const next = clamp(active.pending);
    clearGesture();
    if (limit) onSeek(next);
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
    gesture.current = { id: event.pointerId, pending: value, captured: false };
    haptic.current = { touch: event.pointerType === 'touch', at: 0, step: Math.round(value / limit * 50) };
    setPreview(value);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.current.captured = true;
    } catch { /* Ordinary in-control mouse/touch movement still works. */ }
  };
  const change = event => {
    if (!limit) return;
    const next = clamp(event.target.value);
    if (gesture.current) {
      gesture.current.pending = next;
      setPreview(next);
      tick(next);
    } else onSeek(next);
  };
  const key = event => {
    if (gesture.current || event.altKey || event.metaKey || event.ctrlKey) return;
    const next = seekKeyValue(event.key, value, limit, event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    onSeek(next);
  };
  return <div className="public-playback-seek" data-overlay={overlay} data-dragging={preview !== null} data-disabled={!limit}>
    <div className="public-playback-seek-control" style={{ '--seek-progress': (limit ? value / limit * 100 : 0) + '%' }}>
      {preview !== null && <output className="pm-seek-time" aria-hidden="true">{formatTime(value)}</output>}
      <div className="public-playback-seek-track" aria-hidden="true"><div /><i /></div>
      <input type="range" aria-label="Seek playback" aria-valuetext={formatTime(value) + ' of ' + formatTime(limit)}
        min={0} max={limit || 1} step="0.1" value={value} disabled={!limit}
        onKeyDown={key}
        onClick={event => event.stopPropagation()}
        onTouchStart={event => event.stopPropagation()}
        onTouchMove={event => event.stopPropagation()}
        onTouchEnd={event => event.stopPropagation()}
        onPointerDown={begin} onChange={change}
        onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel} onBlur={cancel}
        onPointerLeave={event => { if (gesture.current && !gesture.current.captured) cancel(event); }} />
    </div>
    {showTimes && <div className="public-playback-seek-times"><span>{formatTime(value)}</span><span>-{formatTime(Math.max(0, limit - value))}</span></div>}
  </div>;
}
