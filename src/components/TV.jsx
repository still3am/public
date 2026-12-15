import {createContext,useContext} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import {Play,Pause,SkipBack,SkipForward,MessageSquareText,Waves,Music2} from 'lucide-react';
import {PlayerContext,usePlayer} from '@/context/PlayerContext';
import useTVController from '@/hooks/useTVController';
import useTVReceiver from '@/hooks/useTVReceiver';
import {useCoverUrl} from '@/hooks/useCoverUrl';
import {useColorPalette} from '@/hooks/useColorPalette';
import MotionGradient from './MotionGradient';
import Logo from './Logo';
import TVLyrics from './tv/TVLyrics';
import './tv.css';
const Devices=createContext(null);
export const useTV=()=>useContext(Devices);
export function TVProvider({children}){
 const local=usePlayer(),tv=useTVController(local);
 return <Devices.Provider value={tv}><PlayerContext.Provider value={tv.facade}>{children}</PlayerContext.Provider></Devices.Provider>;
}
const clock=value=>Math.floor((value||0)/60)+':'+String(Math.floor((value||0)%60)).padStart(2,'0');
export default function TV(){
 const p=usePlayer(),receiver=useTVReceiver(p),t=p.currentTrack;
 const {code,pin,paired,error,preferences,accept,release}=receiver;
 const cover=useCoverUrl(t?.cover_art_url),colors=useColorPalette(cover,true,5);
 return <main className="public-tv" style={preferences.theme} data-lyrics={paired&&preferences.lyrics||undefined}>
   {preferences.flow&&<MotionGradient colors={colors} speed={preferences.speed} motion={preferences.motion} active={p.isPlaying||!paired} className="public-tv-flow"/>}
   <div className="public-tv-shade"/>
   <header><Logo width="clamp(140px,14vw,250px)"/><button type="button" onClick={release}>{paired?'Disconnect':'Cancel pairing'}</button></header>
   {paired?<>
    <div className="public-tv-stage">
     <section className="public-tv-song">
      <div className="public-tv-art">{cover?<img key={t?.id} src={cover} alt=""/>:<Music2 size={90}/>}</div>
      <div className="public-tv-meta"><h1>{t?.title||'TV connected'}</h1><p>{t?.artist||t?.uploader_name||'Choose a song in Public Music.'}</p></div>
     </section>
     {preferences.lyrics&&t&&<TVLyrics player={p} sharedLyrics={receiver.lyricsRecord}/>}
    </div>
    <footer>
     <div className="public-tv-progress"><span>{clock(p.position)}</span><input type="range" min="0" max={p.duration||1} value={Math.min(p.position,p.duration||1)} onChange={e=>p.seek(+e.target.value)} aria-label="Playback position"/><span>{clock(p.duration)}</span></div>
     <div className="public-tv-transport"><button type="button" onClick={p.prev} aria-label="Previous"><SkipBack/></button><button type="button" onClick={p.togglePlay} className="public-tv-play" aria-label={p.isPlaying?'Pause':'Play'}>{p.isPlaying?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button><button type="button" onClick={p.next} aria-label="Next"><SkipForward/></button><span>Controlled from your device</span><MessageSquareText aria-label={preferences.lyrics?'Lyrics on':'Lyrics off'}/><Waves aria-label={preferences.flow?'Flow on':'Flow off'}/></div>
    </footer>
   </>:<section className="public-tv-pair">
     {pin?<><Logo compact width="18vw"/><div><h1>{pin}</h1><p>Confirm this number matches your device.</p><button type="button" autoFocus onClick={accept}>Accept connection</button></div></>:<><div className="public-tv-qr">{code?<QRCodeSVG value={location.origin+'/#tv='+code} size={300} marginSize={4}/>:<Logo compact width={140}/>}</div><div><h1>Music on your TV.</h1><p>Scan the code or open Connect in your music player and choose Public TV.</p><strong className="public-tv-code">{code?code.slice(0,5)+' '+code.slice(5):'Connecting…'}</strong></div></>}
   </section>}
   <p className="public-tv-status" role="status">{error}</p>
 </main>;
}
