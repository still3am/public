import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/lib/AuthContext";
import { EQ_BANDS, DEFAULT_SOUND, SOUND_PRESETS, normalizeSound } from "@/lib/playerSound";
import { soundControlState, stageSoundBand, sameSound, canResetSound } from "@/lib/soundControlPresentation";
import "./player-sound.css";

export default function PlayerSoundDialog(props){const {user}=useAuth();return <SoundWorkspace key={user?.id||"guest"} {...props}/>;}
function SoundWorkspace({ onClose }) {
 const p=usePlayer(),state=soundControlState(p),confirmed=normalizeSound(p?.sound);
 const latest=useRef(p);latest.current=p;
 const [preview,setPreview]=useState(null),[pending,setPending]=useState(false),[error,setError]=useState("");
 const draft=useRef(null),gesture=useRef(null),timer=useRef(null),operation=useRef(null),alive=useRef(true);
 const shown=preview||confirmed,disabled=!state.allowed||pending;
 const setDraft=value=>{draft.current=value;setPreview(value);};
 function cancel(){
  clearTimeout(timer.current);timer.current=null;gesture.current=null;draft.current=null;if(alive.current)setPreview(null);
 }
 useEffect(()=>{alive.current=true;const hide=()=>{if(document.hidden)cancel();};window.addEventListener("blur",cancel);document.addEventListener("visibilitychange",hide);return()=>{alive.current=false;clearTimeout(timer.current);gesture.current=null;draft.current=null;window.removeEventListener("blur",cancel);document.removeEventListener("visibilitychange",hide);};},[]);
 useEffect(()=>{if(!state.allowed)cancel();},[state.allowed]);
 async function commit(value){
  clearTimeout(timer.current);timer.current=null;gesture.current=null;
  const player=latest.current;
  if(!alive.current||operation.current||!soundControlState(player).allowed){cancel();return;}
  const next=normalizeSound(value);
  if(sameSound(next,player.sound)){cancel();return;}
  const attempt={};operation.current=attempt;setDraft(next);setPending(true);setError("");
  try{
   // One intentional commit per gesture. The engine owns the confirmed
   // state and may decline processing on an unsupported device.
   await player.setSound(next);
  }catch{if(alive.current&&operation.current===attempt)setError("Sound settings could not be confirmed.");}
  finally{if(operation.current===attempt){operation.current=null;draft.current=null;if(alive.current){setPreview(null);setPending(false);}}}
 }
 function flush(){if(draft.current&&!operation.current)void commit(draft.current);else cancel();}
 function start(event,index){
  if(disabled||operation.current||event.pointerType==="mouse"&&event.button!==0)return;
  clearTimeout(timer.current);timer.current=null;gesture.current={id:event.pointerId,index};
 }
 function band(event,index){
  if(disabled||operation.current||gesture.current&&gesture.current.index!==index)return;
  const next=stageSoundBand(draft.current||latest.current.sound,index,event.target.value);setDraft(next);
  if(!gesture.current){clearTimeout(timer.current);timer.current=setTimeout(flush,120);}
 }
 function end(event,index){
  if(gesture.current?.id===event.pointerId&&gesture.current.index===index){gesture.current=null;if(draft.current)flush();}
 }
 function cancelPointer(event){if(gesture.current?.id===event.pointerId)cancel();}
 function close(){cancel();onClose();}
 const formatGain=gain=>(gain>0?"+":"")+gain.toFixed(gain%1?1:0)+" dB";
 return <Dialog open onOpenChange={open=>{if(!open)close();}}>
  <DialogContent className="player-sound-dialog" aria-busy={pending} onEscapeKeyDown={event=>{if(gesture.current||timer.current){event.preventDefault();cancel();}}}>
   <div className="player-sound-intro"><DialogTitle>Sound</DialogTitle><DialogDescription>Adjust the sound on this device.</DialogDescription></div>
   {!state.allowed&&<p className="player-sound-status" role="status">{state.reason}</p>}
   <div className="player-sound-group">
    <div className="player-sound-heading"><h3>Equalizer</h3><small>Adjust frequencies</small></div>
    <div className="player-sound-presets" role="group" aria-label="Equalizer presets">
     {Object.entries(SOUND_PRESETS).map(([name,bands])=><button key={name} type="button" disabled={disabled} aria-pressed={bands.every((gain,i)=>gain===shown.bands[i])} onClick={()=>{cancel();void commit({...latest.current.sound,bands:[...bands]});}}>{name}</button>)}
    </div>
    <div className="player-equalizer" role="group" aria-label="Equalizer">
     {EQ_BANDS.map((frequency,i)=><label key={frequency}>
      <span>{frequency>=1000?frequency/1000+"k":frequency} Hz</span>
      <input type="range" min={-6} max={6} step={.5} value={shown.bands[i]} disabled={disabled} aria-label={frequency+" Hz"} aria-valuetext={formatGain(shown.bands[i])}
       onPointerDown={event=>start(event,i)} onPointerUp={event=>end(event,i)} onPointerCancel={cancelPointer} onLostPointerCapture={cancelPointer} onChange={event=>band(event,i)}
       onKeyUp={event=>{if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","PageUp","PageDown"].includes(event.key)&&!gesture.current&&draft.current)flush();}}
       onBlur={()=>{if(!gesture.current&&timer.current)flush();}}/>
      <output aria-hidden="true">{formatGain(shown.bands[i])}</output>
     </label>)}
    </div>
   </div>
   <div className="player-sound-group">
    <div className="player-sound-heading"><h3>Playback effects</h3></div>
    <button type="button" className="player-sound-toggle" aria-pressed={shown.louder} disabled={disabled} onClick={()=>{cancel();void commit({...latest.current.sound,louder:!confirmed.louder});}}><span><strong>Louder</strong><small>Lift quieter passages with peak control.</small></span><span className="player-sound-switch" aria-hidden="true"><i/></span></button>
    <button type="button" className="player-sound-toggle" aria-pressed={shown.reduceVocals} disabled={disabled} onClick={()=>{cancel();void commit({...latest.current.sound,reduceVocals:!confirmed.reduceVocals});}}><span><strong>Reduce vocals</strong><small>Reduce centered vocals and keep the bass. Results vary by recording.</small></span><span className="player-sound-switch" aria-hidden="true"><i/></span></button>
   </div>
   {(error||p?.soundError)&&<p className="player-sound-status" role="alert">{error||p.soundError}</p>}
   {pending&&<p className="player-sound-status" role="status">Updating sound…</p>}
   <button type="button" className="player-sound-reset" disabled={disabled||!canResetSound(p)} onClick={()=>{cancel();void commit(DEFAULT_SOUND);}}>Reset sound</button>
  </DialogContent>
 </Dialog>;
}
