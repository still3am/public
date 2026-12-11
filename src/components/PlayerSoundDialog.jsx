import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { usePlayer } from "@/context/PlayerContext";
import { EQ_BANDS, DEFAULT_SOUND, SOUND_PRESETS } from "@/lib/playerSound";
import "./player-sound.css";

export default function PlayerSoundDialog({ onClose }) {
  const p = usePlayer();
  return <Dialog open onOpenChange={open => {if (!open) onClose();}}>
    <DialogContent className="player-sound-dialog">
      <DialogTitle>Sound</DialogTitle>
      <DialogDescription>Adjust playback on this device.</DialogDescription>
      <div className="player-sound-presets" role="group" aria-label="Equalizer presets">
        {Object.entries(SOUND_PRESETS).map(([name,bands])=><button key={name} type="button" disabled={p.pureSuspended} aria-pressed={bands.every((gain,i)=>gain===p.sound.bands[i])} onClick={()=>p.setSound({...p.sound,bands:[...bands]})}>{name}</button>)}
      </div>
      <div className="player-equalizer" role="group" aria-label="Equalizer">
        {EQ_BANDS.map((frequency, i) => <label key={frequency}>
          <span>{frequency >= 1000 ? frequency / 1000 + 'k' : frequency} Hz</span>
          <input type="range" min={-6} max={6} step={.5} value={p.sound.bands[i]} disabled={p.pureSuspended}
            aria-label={frequency + ' Hz'} aria-valuetext={p.sound.bands[i] + ' dB'}
            onChange={event => p.setSound({...p.sound,bands:p.sound.bands.map((gain,j)=>j===i?Number(event.target.value):gain)})} />
          <output>{p.sound.bands[i] > 0 ? '+' : ''}{p.sound.bands[i]} dB</output>
        </label>)}
      </div>
      <button type="button" className="player-sound-toggle" aria-pressed={p.sound.louder} disabled={p.pureSuspended} onClick={()=>p.setSound({...p.sound,louder:!p.sound.louder})}>
        <span><strong>Louder</strong><small>Lift quieter passages with peak control.</small></span><span>{p.sound.louder?'On':'Off'}</span>
      </button>
      <button type="button" className="player-sound-toggle" aria-pressed={p.sound.reduceVocals} disabled={p.pureSuspended} onClick={()=>p.setSound({...p.sound,reduceVocals:!p.sound.reduceVocals})}>
        <span><strong>Reduce vocals</strong><small>Reduce centered vocals and keep the bass. Results vary by recording.</small></span><span>{p.sound.reduceVocals?'On':'Off'}</span>
      </button>
      {p.soundError && <p role="alert">{p.soundError}</p>}
      {p.pureSuspended && <p role="status">Switch playback to this device to adjust sound.</p>}
      <button type="button" className="playlist-action" onClick={()=>p.setSound(DEFAULT_SOUND)}>Reset sound</button>
    </DialogContent>
  </Dialog>;
}
