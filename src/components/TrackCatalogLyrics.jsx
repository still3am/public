import {usePlayer} from '@/context/PlayerContext';
import { useEffect, useState, useRef } from 'react';
import { findLyricsCatalog } from '@/lib/lyricsCatalog';
import { publicCatalogInfoAllowed } from '@/lib/trackFacts';
import CollapsibleText from '@/components/CollapsibleText';
/** @param {{track:any}} props */
export default function TrackCatalogLyrics({ track }) {
  const player=usePlayer(),measuredDuration=player.currentTrack?.id===track.id&&player.duration>0?player.duration:track.duration_seconds;
  // Private or unapproved upload metadata must not be sent to a third-party lyrics provider.
  const allowLookup=publicCatalogInfoAllowed(track);
  const identity=JSON.stringify([track.id,track.title,track.artist,measuredDuration,allowLookup]);
  const storedText=typeof track.lyrics_text==='string'?track.lyrics_text.trim():'';
  const [storedState, setState] = useState({ identity: '', loading: true, result: null, error: '' }),[revision, setRevision] = useState(0);
  const state=!allowLookup?{loading:false,result:storedText?{available:true,text:storedText}:null,error:''}:storedState.identity===identity?storedState:{loading:true,result:null,error:''};
  const retries=useRef(0);
  useEffect(()=>{retries.current=0;},[identity]);
  useEffect(()=>{
    if(!allowLookup||!state.error||retries.current>=3)return;
    const retry=()=>{if(document.visibilityState!=='hidden'){retries.current++;setRevision(v=>v+1);}};
    const timer=setTimeout(retry,60000);
    window.addEventListener('online',retry);
    return()=>{clearTimeout(timer);window.removeEventListener('online',retry);};
  },[allowLookup,state.error,identity,revision]);
  useEffect(()=>{const changed=event=>{if(event.detail?.trackId===track.id)setRevision(v=>v+1);};window.addEventListener('lyrics:changed',changed);return()=>window.removeEventListener('lyrics:changed',changed);},[track.id]);
  useEffect(() => {
    if(!allowLookup)return;
    const controller = new AbortController();setState({ identity, loading: true, result: null, error: '' });
    findLyricsCatalog({...track,duration_seconds:measuredDuration}, { signal: controller.signal }).then((result) => {if (!controller.signal.aborted) setState({ identity, loading: false, result, error: '' });}).catch((error) => {if (!controller.signal.aborted) setState({ identity, loading: false, result: null, error: error.message });});
    return () => controller.abort();
  }, [track.id, track.title, track.artist, track.duration_seconds, measuredDuration, revision, identity, allowLookup]);
  return <section className="track-page-section" aria-label="Song lyrics"><div className="track-lyrics-heading"><h2 className="text-lg font-extrabold tracking-tight mb-3">Lyrics</h2></div>
  {state.loading ? <p role="status" className="text-sm text-muted-foreground">Loading lyrics…</p> : state.error ? <p role="status" className="text-sm text-muted-foreground">{state.error} </p> : state.result?.available ? <><p className="text-xs text-muted-foreground mb-3 hidden">{state.result.record ? 'Synced lyrics available in the player' : 'Plain lyrics · timing unavailable'}</p><CollapsibleText text={state.result.text} className="track-page-lyrics selectable-content whitespace-pre-line leading-relaxed" clampClass="max-h-64" /></> : <p className="text-sm text-muted-foreground">{state.result?.instrumental ? 'This recording is marked instrumental.' : !allowLookup?'No saved lyrics for this upload.':'No matching lyrics available yet.'}</p>}
 </section>;
}