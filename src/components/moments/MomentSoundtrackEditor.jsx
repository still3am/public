import {useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {useCoverPalette} from '@/hooks/useCoverPalette';
import {usePlayer} from '@/context/PlayerContext';
import {clampMomentClipStart,momentClipTime,waveformClipStart} from '@/lib/momentClipTiming';
import {loadMomentWaveform} from '@/lib/momentWaveform';
import {Play,Pause,Music2} from 'lucide-react';
import './moment-soundtrack-editor.css';

// Sound stays focused on trim and mix. The format lives on the Edit canvas.
export default function MomentSoundtrackEditor({track,start,duration,songLength,maxDuration,video=false,videoSrc='',musicVolume=0,originalVolume=0,disabled=false,onTrim,onSoundMode,onChangeSong,onClose,look=null}){
 const [audioUrl,setAudioUrl]=useState('');
 const [loading,setLoading]=useState(true);
 const [playing,setPlaying]=useState(false);
 const [position,setPosition]=useState(Number(start)||0);
 const [message,setMessage]=useState('');
 const [wave,setWave]=useState(null);
 const previewRun=useRef(0),audio=useRef(null),videoPreview=useRef(null),playhead=useRef(null),positionRef=useRef(Number(start)||0),done=useRef(null),waveDrag=useRef(null);
 const cover=useCoverUrl(track?.cover_art_url),palette=useCoverPalette(track?.cover_art_url||'').colors,player=usePlayer();
 const total=Math.max(3,Number(songLength)||3);
 const end=start+duration;
 const maxLength=Math.max(3,Math.min(Number(maxDuration)||3,total));
 const videoAvailable=Boolean(video&&videoSrc);
 const canPlay=Boolean(audioUrl||videoAvailable&&Number(musicVolume)===0);
 const stopPreview=()=>{previewRun.current++;audio.current?.pause();videoPreview.current?.pause();setPlaying(false);};
 useEffect(()=>{
  const a=audio.current,v=videoPreview.current;
  const hide=()=>{if(document.hidden)stopPreview();};
  document.addEventListener('visibilitychange',hide);
  return()=>{previewRun.current++;document.removeEventListener('visibilitychange',hide);a?.pause();v?.pause();};
 },[track?.id,videoSrc]);
 useEffect(()=>{if(player.isPlaying)stopPreview();},[player.isPlaying]);
 useEffect(()=>{if(disabled)stopPreview();},[disabled]);
 useEffect(()=>{const v=videoPreview.current;if(v){v.volume=Math.max(0,Math.min(1,Number(originalVolume)||0));v.muted=Number(originalVolume)===0;}},[videoAvailable,originalVolume,videoSrc]);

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

 useEffect(()=>{
  const controller=new AbortController();
  setWave(null);
  loadMomentWaveform(track,controller.signal)
   .then(shape=>{if(!controller.signal.aborted&&shape)setWave(shape);})
   .catch(()=>{/* the strip falls back to a plain shape */});
  return()=>controller.abort();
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
   const a=audio.current,v=videoPreview.current;
   if(a&&audioUrl){
    if(a.currentTime>=start+duration-.02){try{a.currentTime=start;}catch{/* ignore */}}
   }
   const current=a&&audioUrl?a.currentTime:start+((v?.currentTime||0)%Math.max(3,duration));
   playhead.current?.style.setProperty('--play-left',100*Math.min(Math.max(current,0)/total,1)+'%');
   if(Math.abs(current-positionRef.current)>=.2){positionRef.current=current;setPosition(current);}
   frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  return()=>cancelAnimationFrame(frame);
 },[playing,start,duration,total,audioUrl]);

 useEffect(()=>{const a=audio.current;if(a){a.volume=Math.max(0,Math.min(1,Number(musicVolume)||0));a.muted=Number(musicVolume)===0;}},[musicVolume,audioUrl]);
 const bars=Array.from({length:64},(_,index)=>wave?.peaks?.length?wave.peaks[index%wave.peaks.length]:0.32);
 const selectionLeft=100*Math.min(start/total,1);
 const selectionWidth=100*Math.min(duration/total,Math.max(0,1-start/total));
 const gradient=palette.filter(color=>/^#[0-9a-f]{6}$/i.test(color)).length>=2
  ? `linear-gradient(90deg,${palette.slice(0,3).join(',')})`
  : 'linear-gradient(90deg,hsl(var(--foreground)/.92),hsl(var(--muted-foreground)/.72))';

 async function toggle(){
  const a=audio.current,v=videoPreview.current;
  if(!canPlay||disabled)return;
  if(playing){stopPreview();return;}
  if(a&&audioUrl&&(a.currentTime<start||a.currentTime>=start+duration))try{a.currentTime=start;}catch{/* ignore */}
  if(v?.ended)try{v.currentTime=0;if(a&&audioUrl)a.currentTime=start;}catch{/* ignore */}
  player.pausePlayback?.();setMessage('');const run=++previewRun.current;
  try{const tasks=[];if(v)tasks.push(v.play());if(a&&audioUrl)tasks.push(a.play());await Promise.all(tasks);if(run!==previewRun.current){a?.pause();v?.pause();return;}setPlaying(true);}
  catch{if(run===previewRun.current){stopPreview();setMessage('Playback could not start. Tap play to try again.');}}
 }

 function changeStart(value){
  const next=clampMomentClipStart(value,Math.max(0,total-duration));
  onTrim(next,duration);
 }
 function changeEnd(value){
  const next=Math.min(Math.max(Number(value)||0,start+3),Math.min(total,start+maxLength));
  onTrim(start,Math.round((next-start)*10)/10);
 }
 function waveformPoint(event){const bounds=event.currentTarget.getBoundingClientRect();return Math.max(0,Math.min(1,(event.clientX-bounds.left)/Math.max(1,bounds.width)));}
 function setWavePosition(fraction,anchor){const next=waveformClipStart({fraction,total,duration,anchor});const a=audio.current;if(a&&audioUrl)try{a.currentTime=next;}catch{}positionRef.current=next;setPosition(next);onTrim(next,duration);}
 function beginWaveDrag(event){if(disabled||total<=duration||!event.isPrimary||event.button!==0)return;const fraction=waveformPoint(event),at=fraction*total,anchor=at>=start&&at<=end?at-start:duration/2;waveDrag.current={id:event.pointerId,anchor,x:event.clientX,y:event.clientY,moving:false};event.currentTarget.setPointerCapture?.(event.pointerId);}
 function moveWaveDrag(event){const drag=waveDrag.current;if(drag?.id!==event.pointerId)return;const dx=Math.abs(event.clientX-drag.x),dy=Math.abs(event.clientY-drag.y);if(!drag.moving){if(dy>dx&&dy>8){waveDrag.current=null;return;}if(dx<5)return;drag.moving=true;stopPreview();}setWavePosition(waveformPoint(event),drag.anchor);}
 function endWaveDrag(event){const drag=waveDrag.current;if(drag?.id!==event.pointerId)return;waveDrag.current=null;if(event.type==='pointerup'&&!drag.moving&&Math.abs(event.clientY-drag.y)<8){stopPreview();setWavePosition(waveformPoint(event),drag.anchor);}if(event.currentTarget.hasPointerCapture?.(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);}
 function waveKeys(event){if(disabled||total<=duration)return;let next;switch(event.key){case 'ArrowLeft':case 'ArrowDown':next=start-(event.shiftKey?5:1);break;case 'ArrowRight':case 'ArrowUp':next=start+(event.shiftKey?5:1);break;case 'Home':next=0;break;case 'End':next=total-duration;break;default:return;}event.preventDefault();stopPreview();setWavePosition(next/total,0);}
 function changeLength(value){
  const length=Math.min(value,maxLength);
  onTrim(clampMomentClipStart(start,Math.max(0,total-length)),length);
 }
 const lengths=[...new Set([10,15,30,60].map(value=>Math.min(value,maxLength)))];

 return <div className="moment-sound-editor" role="group" aria-label="Soundtrack editor">
  <header className="moment-sound-head">
   <span className="moment-sound-head-cover">{cover?<img src={cover} alt=""/>:<Music2 size={16} aria-hidden="true"/>}</span>
   <span className="moment-sound-head-copy"><strong>{track?.title||'Soundtrack'}</strong><small>{track?.artist||'PUBLIC'}</small></span>
   {look}
   <button type="button" className="moment-sound-tool moment-sound-tool-song" aria-label="Change song" title="Change song" disabled={disabled} onClick={()=>{stopPreview();onChangeSong();}}><Music2 size={19} aria-hidden="true"/></button>
   <button type="button" ref={done} className="moment-sound-done" onClick={()=>{stopPreview();onClose();}}>Done</button>
  </header>

  <div className="moment-sound-canvas">
   {videoAvailable?<div className="moment-sound-video-preview">
    <video ref={videoPreview} src={videoSrc} playsInline preload="metadata" aria-label="Video sound mix preview" onEnded={stopPreview} onError={()=>{stopPreview();setMessage('This video could not preview.');}}/>
    <small className="moment-sound-note">Hear your video and music together. Adjust each level below.</small>
   </div>:<div className="moment-sound-artwork" aria-hidden="true">
    <div className="moment-sound-artwork-cover">{cover?<img src={cover} alt=""/>:<Music2 size={52}/>}</div>
    <div className="moment-sound-artwork-meta"><strong>{track?.title||'Soundtrack'}</strong><small>{track?.artist||'PUBLIC'}</small></div>
   </div>}
  </div>
  <footer className="moment-sound-dock">
   <div className="moment-sound-transport">
    <span className="moment-sound-count" aria-hidden="true">{Math.round(duration)}</span>
    <div className="moment-sound-progress" aria-hidden="true">
     <span className="moment-sound-progress-selection" style={{left:selectionLeft+'%',width:selectionWidth+'%'}}/>
     <span ref={playhead} className="moment-sound-playhead" style={{'--play-left':100*Math.min(Math.max(position,0)/total,1)+'%'}}/>
    </div>
    <button type="button" className="moment-sound-play" onClick={toggle} disabled={disabled||!canPlay||(loading&&!videoAvailable)} aria-busy={loading&&!videoAvailable||undefined} aria-label={playing?'Pause clip':'Play clip'}>
     {playing?<Pause size={18} aria-hidden="true"/>:<Play size={18} fill="currentColor" aria-hidden="true"/>}
    </button>
   </div>

   <div className="moment-sound-wave" aria-label="Move selected clip" aria-valuemin={0} aria-valuemax={Math.max(0,total-duration)} aria-valuenow={start} aria-valuetext={momentClipTime(start)+' to '+momentClipTime(end)} aria-disabled={disabled||total<=duration||undefined} role="slider" tabIndex={disabled||total<=duration?-1:0} data-ready={wave?true:undefined} onPointerDown={beginWaveDrag} onPointerMove={moveWaveDrag} onPointerUp={endWaveDrag} onPointerCancel={endWaveDrag} onLostPointerCapture={()=>{waveDrag.current=null;}} onKeyDown={waveKeys}>
    <div className="moment-sound-wave-bars">
     {bars.map((peak,index)=>{
      const at=(index+0.5)/bars.length*total;
      return <span key={index} style={{height:Math.max(10,Math.round(peak*100))+'%'}} data-in={at>=start&&at<=end||undefined}/>;
     })}
    </div>
    <span className="moment-sound-wave-selection" style={{left:selectionLeft+'%',width:selectionWidth+'%','--wave-gradient':gradient}}/>
   </div>

   <p className="moment-sound-wave-hint">{total>duration?'Drag the highlighted section to move your clip.':'The full song fits in this clip.'}</p>
   <div className="moment-sound-readout"><strong>{momentClipTime(start)} – {momentClipTime(end)}</strong><small>{Number(duration.toFixed(1))}s clip · {momentClipTime(total)} song</small></div>

   <div className="moment-sound-trim">
    <label>Start<output>{momentClipTime(start)}</output>
     <input type="range" aria-label="Clip start" min="0" max={Math.max(0,Math.round((total-duration)*10)/10)} step=".1" value={Math.min(start,Math.max(0,total-duration))} disabled={disabled||total<=duration} aria-valuetext={momentClipTime(start)} onChange={event=>changeStart(event.target.value)}/>
    </label>
    <label>End<output>{momentClipTime(end)}</output>
     <input type="range" aria-label="Clip end" min={Math.round((start+3)*10)/10} max={Math.round(Math.min(total,start+maxLength)*10)/10} step=".1" value={Math.min(end,Math.min(total,start+maxLength))} disabled={disabled} aria-valuetext={momentClipTime(end)} onChange={event=>changeEnd(event.target.value)}/>
    </label>
   </div>

   <div className="moment-sound-lengths" role="group" aria-label="Clip length">
    <span>Length</span>
    {lengths.map(value=><button key={value} type="button" aria-pressed={Number(duration.toFixed(1))===value} disabled={disabled} onClick={()=>changeLength(value)}>{value}s</button>)}
   </div>

   {video&&onSoundMode&&<>
    <div className="moment-sound-lengths" role="group" aria-label="Video sound">
     <span>Sound</span>
     {[['Music',.8,0],['Original',0,1],['Both',.65,.65]].map(([label,music,original])=><button key={label} type="button" disabled={disabled} aria-pressed={(music>0)===(musicVolume>0)&&(original>0)===(originalVolume>0)} onClick={()=>onSoundMode(music,original)}>{label}</button>)}
    </div>
    <div className="moment-sound-trim moment-sound-levels" role="group" aria-label="Mix audio levels">
     <label>Music<output>{Math.round(musicVolume*100)}%</output><input aria-label="Music volume" type="range" min="0" max="1" step=".01" value={musicVolume} disabled={disabled} aria-valuetext={Math.round(musicVolume*100)+'%'} onChange={e=>onSoundMode(Number(e.target.value),originalVolume)}/></label>
     <label>Original<output>{Math.round(originalVolume*100)}%</output><input aria-label="Original video volume" type="range" min="0" max="1" step=".01" value={originalVolume} disabled={disabled} aria-valuetext={Math.round(originalVolume*100)+'%'} onChange={e=>onSoundMode(musicVolume,Number(e.target.value))}/></label>
    </div>
   </>}

   {message&&<p className="moment-sound-note" role="alert">{message}</p>}
   <audio ref={audio} src={audioUrl||undefined} preload="metadata" onPause={()=>{if(!videoPreview.current||videoPreview.current.paused)setPlaying(false);}} onEnded={()=>{if(videoPreview.current&&!videoPreview.current.paused){const a=audio.current;if(a){a.currentTime=start;a.play().catch(stopPreview);}}else stopPreview();}} onLoadedMetadata={event=>{try{event.currentTarget.currentTime=start;}catch{/* ignore */}}} onTimeUpdate={event=>setPosition(event.currentTarget.currentTime)} onError={()=>{stopPreview();setMessage('This song’s audio could not play.');}}/>
  </footer>
 </div>;
}