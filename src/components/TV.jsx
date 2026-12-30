import AutoRecover from "./AutoRecover";
import PlayPauseButton from './PlayPauseButton';
import PlaybackSeekSlider from './PlaybackSeekSlider';
import TVQueue from './tv/TVQueue';
import { pairingURL } from '@/lib/tvPairing';
import { createContext, useContext, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { SkipBack, SkipForward, Music2, Check } from 'lucide-react';
import { PlayerContext, usePlayer } from '@/context/PlayerContext';
import useTVController from '@/hooks/useTVController';
import useTVReceiver from '@/hooks/useTVReceiver';
import { useCoverUrl } from '@/hooks/useCoverUrl';
import { useColorPalette } from '@/hooks/useColorPalette';
import MotionGradient from './MotionGradient';
import Logo from './Logo';
import TVLyrics from './tv/TVLyrics';
import './tv.css';
const Devices = createContext(null);
export const useTV = () => useContext(Devices);
export function TVProvider({ children }) {
  const local = usePlayer(),tv = useTVController(local);
  return <Devices.Provider value={tv}><PlayerContext.Provider value={tv.facade}>{children}</PlayerContext.Provider></Devices.Provider>;
}
export default function TV() {
  const native = usePlayer(),receiver = useTVReceiver(native),t = native.currentTrack;
  const p = { ...native, seek: receiver.seek };
  const [queueOpen, setQueueOpen] = useState(false);
  const { code, pin, paired, error, preferences, accept, release } = receiver;
  const cover = useCoverUrl(t?.cover_art_url),colors = useColorPalette(cover, true, 5);
  return <main className="public-tv" style={preferences.theme} data-lyrics={paired && (preferences.lyrics || queueOpen) || undefined} data-hidden-palette={!preferences.flow && preferences.hiddenPalette || undefined}>
   {!paired&&!pin&&receiver.startup==="error"&&<AutoRecover scope="tv-startup" run={receiver.retry}/>}
   {preferences.flow && <MotionGradient colors={preferences.flowColors || colors} speed={preferences.speed * .78} motion={preferences.motion} active className="public-tv-flow" />}
   <header><Logo width="clamp(140px,14vw,250px)" />{(paired||(!pin&&receiver.startup==="ready"))&&<button type="button" onClick={paired?release:receiver.newCode}>{paired?'Disconnect':'New code'}</button>}</header>
   {paired ? <>
    <div className="public-tv-stage">
     <section className="public-tv-song">
      <div className="public-tv-art">{cover ? <img key={t?.id} src={cover} alt="" /> : <Music2 size={90} />}</div>
      <div className="public-tv-meta"><h1>{t?.title || 'TV connected'}</h1><p>{t?.artist || t?.uploader_name || 'Choose a song in Public Music.'}</p></div>
     </section>
     {queueOpen ? <TVQueue player={p} onClose={() => setQueueOpen(false)} /> : preferences.lyrics && t && <TVLyrics player={p} sharedLyrics={receiver.lyricsRecord} />}
    </div>
    <footer>
     <PlaybackSeekSlider key={t?.id} position={p.position} duration={p.duration} onSeek={p.seek} />
     <div className="public-tv-transport"><button type="button" onClick={p.prev} aria-label="Previous"><SkipBack fill="currentColor" /></button><PlayPauseButton isPlaying={p.isPlaying} onClick={p.togglePlay} /><button type="button" onClick={p.next} aria-label="Next"><SkipForward fill="currentColor" /></button></div>
     
    </footer>
   </> : <section className="public-tv-pair">
     {pin ? <><div className="public-tv-pair-mark" aria-hidden="true"><Check size={72} /></div><div><h1>{pin}</h1><p>Confirm this number matches your device.</p><div className="public-tv-approval-actions"><button type="button" autoFocus onClick={accept}>Accept connection</button><button type="button" className="public-tv-decline" onClick={receiver.decline}>Decline</button></div></div></> : <><div className="public-tv-qr">{code ? <QRCodeSVG value={pairingURL(location.origin, { code, session: receiver.pairSession, expires: receiver.expires })} size={320} marginSize={6} level="M" bgColor="#ffffff" fgColor="#000000" /> : <div className="public-tv-pair-loading" role="status">{receiver.startup === 'error' ? <span>Connection unavailable</span> : <span>Preparing your TV code…</span>}</div>}</div><div><h1>Music on your TV.</h1><p>Scan with your camera or enter the number in your player under Connect → Public TV.</p><strong className="public-tv-code" aria-live="polite" aria-atomic="true">{code ? code.slice(0, 3) + ' ' + code.slice(3) : receiver.startup === 'error' ? 'Reconnecting automatically' : 'Connecting…'}</strong></div></>}
   </section>}
   <p className="public-tv-status" role="status">{error}</p>
 </main>;
}