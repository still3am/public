import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, GitMerge, AlignHorizontalJustifyCenter } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTransitions } from "@/hooks/useTransitions";
import {
  TRANSITION_MODES,
  CROSSFADE_MIN,
  CROSSFADE_MAX } from
"@/lib/transitions";

/** @param {any} props */
function OptionTile({ active, onClick, locked, icon: Icon, title, subtitle }) {
  return (
    <button
      aria-pressed={active} onClick={onClick}
      disabled={locked}
      className={"w-full min-h-[72px] flex items-center gap-3.5 px-4 py-3.5 text-left active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition "+(active?"bg-foreground/[0.055]":"hover:bg-foreground/[0.03]")}>
      <div className="shrink-0 w-9 h-9 rounded-[7px] bg-muted grid place-items-center">
        <Icon size={17} className="text-muted-foreground" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[15px] font-semibold text-foreground">{title}</span>
          {locked &&
          <span className="text-[9px] font-bold tracking-wide uppercase text-muted-foreground bg-muted border border-border rounded px-1 py-0.5">
              Testing
            </span>
          }
        </div>
        <p className="text-[13px] text-muted-foreground leading-snug mt-0.5">
          {subtitle}
        </p>
      </div>
      <div className="shrink-0">
        {locked ? null : active ?
        <Check size={18} className="text-primary" strokeWidth={3} /> :

        <div className="w-[18px] h-[18px] rounded-full border border-border" />
        }
      </div>
    </button>);

}

/** @param {any} props */
function CrossfadeSlider({ value, disabled, onChange }) {
  const [preview,setPreview]=useState(null);
  const gesture=useRef(null);
  const cancel=event=>{
    if(!gesture.current||(event?.pointerId!=null&&gesture.current.id!==event.pointerId))return;
    gesture.current=null;setPreview(null);
  };
  useEffect(()=>{
    if(gesture.current&&(disabled||gesture.current.start!==value))cancel();
  },[value,disabled]);
  const begin=event=>{
    if(disabled||!event.isPrimary||event.button!==0||gesture.current){event.preventDefault();return;}
    gesture.current={id:event.pointerId,start:value,pending:value,captured:false};
    setPreview(value);
    try{event.currentTarget.setPointerCapture(event.pointerId);gesture.current.captured=true;}catch{/* Cancel on leaving the control if capture is unavailable. */}
  };
  const change=event=>{
    if(disabled)return;
    const next=Number(event.target.value);
    if(gesture.current){gesture.current.pending=next;setPreview(next);}
    else if(next!==value)onChange(next);
  };
  const finish=event=>{
    const active=gesture.current;
    if(!active||active.id!==event.pointerId)return;
    gesture.current=null;setPreview(null);
    // Only one preference write and engine transition, after dragging ends.
    if(!disabled&&active.start===value&&active.pending!==value)onChange(active.pending);
  };
  const shown=preview??value;
  const pct=(shown-CROSSFADE_MIN)/(CROSSFADE_MAX-CROSSFADE_MIN)*100;
  return (
    <div className="rounded-2xl bg-card border border-border px-4 py-5">
        <div className="text-sm font-semibold text-foreground mb-4">
          {shown} seconds
        </div>
        <div className="transition-duration-slider relative h-11 flex items-center">
          <div className="relative w-full h-1.5 rounded-full bg-muted">
            <div
              className={"absolute inset-y-0 left-0 rounded-full "+(preview!==null?"transition-none ":"transition-[width] duration-150 motion-reduce:transition-none ")+(disabled?"bg-foreground/20":"bg-primary")}
              style={{ width: `${pct}%` }} />
            
          </div>
          <input
            aria-label="Crossfade duration in seconds" aria-valuetext={`${shown} seconds`}
            type="range"
            min={CROSSFADE_MIN}
            max={CROSSFADE_MAX}
            step={1}
            value={shown}
            disabled={disabled}
            onChange={change} onPointerDown={begin} onPointerUp={finish}
            onPointerCancel={cancel} onLostPointerCapture={cancel} onBlur={cancel}
            onPointerLeave={event=>{if(gesture.current&&!gesture.current.captured)cancel(event);}}
            onTouchStart={event=>event.stopPropagation()} onTouchMove={event=>event.stopPropagation()}
            onKeyDown={event=>{if(gesture.current)event.preventDefault();}}
            className="absolute inset-0 w-full h-full opacity-0 touch-none cursor-pointer disabled:cursor-not-allowed" />
          
          <div
            className={"pointer-events-none absolute top-1/2 -translate-y-1/2 w-6 h-6 rounded-full shadow-md transition-colors motion-reduce:transition-none "+(disabled?"bg-muted-foreground/35":"bg-foreground")}
            style={{ left: `clamp(0px, calc(${pct}% - 12px), calc(100% - 24px))` }} />
          
        </div>
        <div className="flex justify-between mt-4 text-[11px] text-muted-foreground">
          <span>1s</span>
          <span>12s</span>
        </div>
        {disabled&&<p className="mt-4 text-xs text-muted-foreground">Select Crossfade to adjust the duration. Your last setting is kept.</p>}
    </div>);

}

export default function SongTransitions() {
  const nav = useNavigate();
  const t = useTransitions();

  const back = () =>
  window.history.length > 1 ? nav(-1) : nav("/profile");

  const masterOn = t.isCrossfade || t.isGapless;
  const toggleMaster = () => t.setMode(masterOn ? TRANSITION_MODES.OFF : (t.preferredMode||TRANSITION_MODES.CROSSFADE));

  const selectCrossfade = () => t.setMode(TRANSITION_MODES.CROSSFADE);
  const selectGapless = () => t.setMode(TRANSITION_MODES.GAPLESS);

  return (
    <div className="song-transitions-page fixed inset-0 bg-background z-[70] flex flex-col text-foreground md:relative md:inset-auto md:z-auto md:w-full md:overflow-visible">
      {/* Top bar */}
      <div className="top-bar-safe flex items-center px-3 pt-2 pb-3 shrink-0 md:px-0 md:pb-6 md:gap-3">
        <button data-navigation-circle=""
          onClick={back}
          className="tap-target -ml-1 inline-flex items-center gap-1 font-medium hover:opacity-70 transition"
          aria-label="Back">
          <ArrowLeft size={22} />
        </button>
        <h1 className="flex-1 text-center text-[17px] font-bold truncate px-2 md:text-left md:text-3xl md:tracking-tight md:px-0">
          Song Transitions
        </h1>
        <div className="w-9 md:hidden" />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-16 space-y-6 md:px-0 md:pb-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
        {/* Master toggle */}
        <section className="lg:col-span-2">
          <div className="rounded-2xl bg-card border border-border px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[15px] font-semibold">Enable transitions</span>
              <button onClick={toggleMaster} role="switch" aria-label="Enable song transitions" aria-checked={masterOn} className="relative w-[56px] h-11 shrink-0 grid place-items-center">
                <span className={`relative block w-[51px] h-[31px] rounded-full transition-colors ${masterOn ? 'bg-primary' : 'bg-muted'}`}>
                  <span className={`absolute top-[2px] left-[2px] w-[27px] h-[27px] rounded-full bg-background shadow transition-transform ${masterOn ? 'translate-x-[20px]' : 'translate-x-0'}`} />
                </span>
              </button>
            </div>
            <p className="text-[13px] text-muted-foreground leading-snug mt-2">
              {masterOn?"Choose how songs join during playback.":"Last used: "+(t.preferredMode===TRANSITION_MODES.GAPLESS?"Gapless":"Crossfade")+". Your preferred style is kept."}
            </p>
          </div>
        </section>

        {/* Transition style */}
        <section>
          <h2 className="text-[13px] font-medium text-muted-foreground px-4 mb-2">
            Transition Style
          </h2>
          <div className="rounded-2xl bg-card border border-border overflow-hidden divide-y divide-border">
            <OptionTile
              icon={AlignHorizontalJustifyCenter}
              title="Gapless"
              subtitle="Play songs in sequence without overlapping their endings. Ideal for albums and live sets."
              active={t.isGapless}
              onClick={selectGapless} />
            
            <OptionTile
              icon={GitMerge}
              title="Crossfade"
              subtitle="Blend the end of one song into the beginning of the next."
              active={t.isCrossfade}
              onClick={selectCrossfade} />
            
          </div>
          <p className="text-[12px] text-muted-foreground px-1 mt-2.5">Choose a style to enable transitions.</p>
        </section>

        {/* Crossfade duration */}
        <section>
          <h2 className="text-[13px] font-medium text-muted-foreground px-4 mb-2">
            Crossfade Duration
          </h2>
          <CrossfadeSlider
            value={t.crossfadeSeconds}
            disabled={!t.isCrossfade}
            onChange={t.setCrossfadeSeconds} />
          
        </section>
        
      </div>
    </div>);

}