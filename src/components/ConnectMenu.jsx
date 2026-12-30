import ConnectNowPlaying from './ConnectNowPlaying';
import QRScannerModal from './QRScannerModal';
import {useEffect,useState} from 'react';
import {Tv,Smartphone,UsersRound,Check,Speaker,ScanLine,RefreshCw} from 'lucide-react';
import {useTV} from '@/components/TV';
import {usePlayer} from '@/context/PlayerContext';
import {useLoungeHost} from '@/hooks/useLoungeHost';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import LoungeHostModal from './LoungeHostModal';
import './connect-devices.css';
export default function ConnectMenu({lounge,onClose}){
 const tv=useTV(),p=usePlayer(),[friends,setFriends]=useState(false),[switching,setSwitching]=useState(false),[scanning,setScanning]=useState(false);
 useEffect(()=>{p.audioOutput?.controller.refresh().catch(()=>{});},[p.audioOutput?.controller]);
 if(friends)return <LoungeHostModal lounge={lounge} onClose={()=>setFriends(false)}/>;
 if(scanning)return <QRScannerModal onClose={()=>setScanning(false)} onTVPair={()=>{setFriends(false);onClose();}}/>;
 async function local(){setSwitching(true);try{await tv.disconnect(true);onClose();}finally{setSwitching(false);}}
 return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="connect-devices"><DialogHeader><DialogTitle>Connect</DialogTitle><DialogDescription>Choose where your music plays.</DialogDescription></DialogHeader><ConnectNowPlaying/><h3 className="connect-section-label">Playback destination</h3>
  <button type="button" className="connect-device-row" data-selected={!tv.active||undefined} disabled={switching} onClick={()=>{if(tv.active)local();else{if(tv.connecting)tv.cancelPairing();onClose();}}}><Smartphone/><span>This device<small>{tv.active?'Switch playback here':'Current playback device'}</small></span>{!tv.active&&<span className="connect-device-check"><Check size={16}/></span>}</button>
  <section className="connect-tv-section" data-selected={tv.active||undefined}>
   <div className="connect-device-row"><Tv/><span>Public TV<small>{tv.active?(tv.connected?'Connected · active playback device':'Reconnecting…'):'Play through your TV browser'}</small></span>{tv.active&&<span className="connect-device-check"><Check size={16}/></span>}</div>
   {tv.active?<>{!tv.connected&&<button type="button" onClick={tv.reconnect}><RefreshCw size={16}/> Reconnect TV</button>}<div className="connect-tv-options"><button type="button" aria-pressed={p.tv?.lyrics} onClick={()=>p.tv?.setLyrics(!p.tv.lyrics)}>Lyrics {p.tv?.lyrics?'on':'off'}</button></div><button type="button" disabled={switching} onClick={async()=>{setSwitching(true);await tv.disconnect(false);setSwitching(false);}}>Disconnect TV</button></>:<form onSubmit={e=>{e.preventDefault();tv.connect();}}><p>Open <strong>{location.host}/tv</strong> on your TV, then enter its code.</p><button type="button" className="connect-scan-tv" disabled={tv.connecting} onClick={()=>setScanning(true)}><ScanLine size={18}/> Scan TV code</button><label htmlFor="connect-tv-code">TV code</label><div><input id="connect-tv-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" value={tv.code} disabled={tv.connecting} onChange={e=>tv.setCode(e.target.value.replace(/\D/g,'').slice(0,6))}/><button type="submit" disabled={tv.code.length!==6||tv.connecting}>{tv.connecting?'Connecting…':'Connect'}</button></div>{tv.connecting&&<button type="button" className="connect-cancel-pairing" onClick={tv.cancelPairing}>Cancel pairing</button>}</form>}
  </section>
  {(p.audioOutput?.state.airplay||p.audioOutput?.state.remote)&&<button type="button" className="connect-device-row" disabled={tv.active||p.audioOutput.state.busy} onClick={()=>p.audioOutput.controller.wireless()}><Speaker/><span>Wireless speakers<small>{tv.active?'Choose this device before selecting a speaker':'AirPlay and available wireless devices'}</small></span></button>}
  {p.audioOutput?.state.canChoose&&<button type="button" className="connect-device-row" disabled={tv.active||p.audioOutput.state.busy} onClick={()=>p.audioOutput.controller.choose()}><Speaker/><span>Audio output<small>{p.audioOutput.state.label}</small></span></button>}
  <button type="button" className="connect-device-row" onClick={()=>setFriends(true)}><UsersRound/><span>Connect with friends<small>Shared listening, invitations and queue</small></span></button>
  <p role="status" className="connect-device-status">{switching?'Switching devices…':tv.message||p.audioOutput?.state.error}</p>
 </DialogContent></Dialog>;
}
export function ConnectEntry(){
 const tv=useTV(),lounge=useLoungeHost(),[open,setOpen]=useState(!!tv?.code||!!tv?.pairingRequested);
 useEffect(()=>{const show=()=>setOpen(true);window.addEventListener('public:open-connect',show);return()=>window.removeEventListener('public:open-connect',show);},[]);
 return open?<ConnectMenu lounge={lounge} onClose={()=>setOpen(false)}/>:null;
}
