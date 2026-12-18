import {useEffect,useMemo,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {findLyricsCatalog} from '@/lib/lyricsCatalog';
import {usePlayer} from '@/context/PlayerContext';
import {findLyricIndex} from '@/lib/lyricClock';
import {clampMomentClipStart,momentClipTime} from '@/lib/momentClipTiming';
import {Play,Pause,Music2,Loader2} from 'lucide-react';
import './moment-soundtrack-editor.css';

const STYLES=[{id:'card',label:'Card'},{id:'artwork',label:'Artwork'},{id:'lyrics',label:'Lyrics'}];

export default function MomentSoundtrackEditor({track,start,duration,songLength,maxDuration,excerpt='',video=false,musicVolume=0,originalVolume=0,disabled=false,onTrim,onSoundMode,onChangeSong,onClose}){
 const [style,setStyle]=useState('card');
 const [audioUrl,setAudioUrl]=useState('');
 const [loading,setLoading]=useState(true);
 const [playing,setPlaying]=useState(false);
 const [position,setPosition]=useState(Number(start)||0);
 const [message,setMessage]=useState('');
 const [lyrics,setLyrics]=useState(null);
 const [lyricState,setLyricState]=useState('idle');
 const audio=useRef(null),playhead=useRef(null),positionRef=useRef(Number(start)||0),done=useRef(null);
 const cover=useCoverUrl(track?.cover_art_url),player=usePlayer();
 const total=Math.max(3,Number(songLength)||3);
 const end=start+duration;
 const maxLength=Math.max(3,Math.min(Number(maxDuration)||3,total));

 useEffect(()=>{
  let cancelled=false;
  setAudioUrl('');setLoading(true);setMessage('');
  (async()=>{
   try{
    const song=track?.audio_url?track:await base44.entities.Track.get(track.id);
    if(!song?.audio_url)throw Error('No audio');
    if(!cancelled)setAudioUrl(song.audio_url);
   }catch{
    if(!cancelled)setMessage('This song’s audio could not load.');
   }finally{
    if(!cancelled)setLoading(false);
   }
  })();
  return()=>{cancelled=true;};
 },[track?.id,track?.audio_url]);

 useEffect(()=>{done.current?.focus({preventScroll:true});},[]);

 useEffect(()=>{
  const a=audio.current;
  if(!a||!audioUrl)return;
  try{a.currentTime=Number(start)||0;}catch{/* metadata can still be loading */}
  positionRef.current=Number(start)||0;setPosition(Number(start)||0);
 },[audioUrl]);

 useEffect(()=>{
  const a=audio.current;
  if(!a||!audioUrl)return;
  if(a.currentTime<start||a.currentTime>=start+duration)try{a.currentTime=start;positionRef.current=start;setPosition(start);}catch{/* ignore */}
 },[start,duration,audioUrl]);

 useEffect(()=>{
  if(!playing)return;
  let frame=0;
  const tick=()=>{
   const a=audio.current;
   if(a){
    if(a.currentTime>=start+duration-.02){try{a.currentTime=start;}catch{/* ignore */}}
    playhead.current?.style.setProperty('--play-left',100*Math.min(Math.max(a.currentTime,0)/total,1)+'%');
    if(Math.abs(a.currentTime-positionRef.current)>=.2){positionRef.current=a.currentTime;setPosition(a.currentTime);}
   }
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  return()=>cancelAnimationFrame(frame);
 },[playing,start,duration,total]);

 useEffect(()=>{if(style!=='lyrics'||!track?.id)return;
  const controller=new AbortController();
  setLyricState('loading');setLyrics(null);
  findLyricsCatalog(track,{signal:controller.signal}).then(result=>{
   if(controller.signal.aborted)return;
   setLyrics(result||{});setLyricState('ready');
  }).catch(()=>{
   if(!controller.signal.aborted){setLyrics(null);setLyricState('error');}
  });
  return()=>controller.abort();
 },[style,track?.id]);

 const timed=useMemo(()=>{
  const lines=lyrics?.record?.lines;
  if(!Array.isArray(lines)||!lines.length)return [];
  return lines.every(line=>Number.isFinite(Number(line.start_time_ms)))?lines:[];
 },[lyrics]);
 const plain=useMemo(()=>{
  if(String(excerpt||'').trim())return String(excerpt).split(/\r?\n/).map(text=>text.trim()).filter(Boolean);
  return String(lyrics?.text||'').split(/\r?\n/).map(text=>text.trim()).filter(Boolean);
 },[excerpt,lyrics]);
 const active=timed.length?findLyricIndex(timed,position):-1;
 const from=Math.max(0,active-4);
 const visible=timed.length?timed.slice(from,from+9):[];

 async function toggle(){
  const a=audio.current;
  if(!a||!audioUrl||disabled)return;
  if(!a.paused){a.pause();return;}
  if(a.currentTime<start||a.currentTime>=start+duration)try{a.currentTime=start;}catch{/* ignore */}
  player.pausePlayback?.();
  try{await a.play();}
  catch{setMessage('Playback could not start. Tap play to try again.');}
 }

 function changeStart(value){
  const next=clampMomentClipStart(value,Math.max(0,total-duration));
  onTrim(next,duration);
 }
 function changeEnd(value){
  const next=Math.min(Math.max(Number(value)||0,start+3),Math.min(total,start+maxLength));
  onTrim(start,Math.round((next-start)*10)/10);
 }
 function changeLength(value){
  const length=Math.min(value,maxLength);
  onTrim(clampMomentClipStart(start,Math.max(0,total-length)),length);
 }
 const lengths=[...new Set([10,15,30,60].map(value=>Math.min(value,maxLength)))];

 return <div className="moment-sound-editor" role="group" aria-label="Soundtrack editor">
  <header className="moment-sound-head">
   <div><strong>Soundtrack</strong><small>{[track?.title,track?.artist].filter(Boolean).join(' · ')}</small></div>
   <button type="button" className="moment-sound-change" disabled={disabled} onClick={onChangeSong}>Change</button>
   <button type="button" ref={done} className="moment-sound-done" onClick={onClose}>Done</button>
  </header>

  <div className="moment-sound-styles" role="group" aria-label="Soundtrack style">
   {STYLES.map(({id,label})=><button key={id} type="button" aria-pressed={style===id} disabled={disabled} onClick={()=>setStyle(id)}>{label}</button>)}
  </div>

  <div className="moment-sound-canvas" data-style={style}>
   {style==='card'&&<div className="moment-sound-card">
    <span className="moment-sound-card-cover">{cover?<img src={cover} alt=""/>:<Music2 size={22} aria-hidden="true"/>}</span>
    <span className="moment-sound-card-copy"><strong>{track?.title}</strong><small>{track?.artist||'PUBLIC'}</small></span>
    <span className="moment-sound-card-range">{momentClipTime(start)}–{momentClipTime(end)}</span>
   </div>}
   {style==='artwork'&&<div className="moment-sound-artwork">
    <span className="moment-sound-artwork-cover">{cover?<img src={cover} alt=""/>:<Music2 size={44} aria-hidden="true"/>}</span>
    <span className="moment-sound-artwork-meta"><strong>{track?.title}</strong><small>{track?.artist||'PUBLIC'}</small></span>
   </div>}
   {style==='lyrics'&&<div className="moment-sound-lyrics" role="list" aria-label="Lyrics">
    {lyricState==='loading'&&<p className="moment-sound-note" role="status"><Loader2 size={15} className="animate-spin" aria-hidden="true"/> Loading lyrics…</p>}
    {lyricState!=='loading'&&visible.map((line,index)=>{
     const key=from+index,distance=Math.abs(key-active);
     return <p key={key} role="listitem" data-state={key===active?'active':distance<=1?'near':'far'}>{line.text?.trim()||'♪'}</p>;
    })}
    {lyricState!=='loading'&&!timed.length&&plain.map((line,index)=><p key={'plain-'+index} role="listitem" data-state="plain">{line}</p>)}
    {lyricState!=='loading'&&!timed.length&&!plain.length&&<p className="moment-sound-note">No lyrics for this song.</p>}
   </div>}
  </div>

  <footer className="moment-sound-dock">
   <div className="moment-sound-transport">
    <button type="button" className="moment-sound-play" onClick={toggle} disabled={disabled||loading||!audioUrl} aria-busy={loading||undefined} aria-label={playing?'Pause clip':'Play clip'}>
     {playing?<Pause size={20} aria-hidden="true"/>:<Play size={20} fill="currentColor" aria-hidden="true"/>}
    </button>
    <span className="moment-sound-readout"><strong>{momentClipTime(start)} – {momentClipTime(end)}</strong><small>{Number(duration.toFixed(1))}s clip · {momentClipTime(total)} song</small></span>
   </div>

   <div className="moment-sound-timeline" aria-hidden="true">
    <div className="moment-sound-track">
     <span className="moment-sound-selection" style={{'--sel-left':100*Math.min(start/total,1)+'%','--sel-width':100*Math.min(duration/total,Math.max(0,1-start/total))+'%'}}/>
     <span ref={playhead} className="moment-sound-playhead" style={{'--play-left':100*Math.min(Math.max(position,0)/total,1)+'%'}}/>
    </div>
   </div>

   <div className="moment-sound-trim">
    <label>Start<output>{momentClipTime(start)}</output>
     <input type="range" min="0" max={Math.max(0,Math.round((total-duration)*10)/10)} step=".1" value={Math.min(start,Math.max(0,total-duration))} disabled={disabled||total<=duration} aria-valuetext={momentClipTime(start)} onChange={event=>changeStart(event.target.value)}/>
    </label>
    <label>End<output>{momentClipTime(end)}</output>
     <input type="range" min={Math.round((start+3)*10)/10} max={Math.round(Math.min(total,start+maxLength)*10)/10} step=".1" value={Math.min(end,Math.min(total,start+maxLength))} disabled={disabled} aria-valuetext={momentClipTime(end)} onChange={event=>changeEnd(event.target.value)}/>
    </label>
   </div>

   <div className="moment-sound-lengths" role="group" aria-label="Clip length">
    <span>Length</span>
    {lengths.map(value=><button key={value} type="button" aria-pressed={Number(duration.toFixed(1))===value} disabled={disabled} onClick={()=>changeLength(value)}>{value}s</button>)}
   </div>

   {video&&onSoundMode&&<div className="moment-sound-lengths" role="group" aria-label="Video sound">
    <span>Sound</span>
    {[['Music',.8,0],['Original',0,1],['Both',.8,.8]].map(([label,music,original])=><button key={label} type="button" disabled={disabled} aria-pressed={(music>0)===(musicVolume>0)&&(original>0)===(originalVolume>0)} onClick={()=>onSoundMode(music,original)}>{label}</button>)}
   </div>}

   {message&&<p className="moment-sound-note" role="alert">{message}</p>}
   <audio ref={audio} src={audioUrl||undefined} preload="metadata" onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onLoadedMetadata={event=>{try{event.currentTarget.currentTime=start;}catch{/* ignore */}}} onTimeUpdate={event=>setPosition(event.currentTarget.currentTime)} onError={()=>setMessage('This song’s audio could not play.')}/>
  </footer>
 </div>;
}