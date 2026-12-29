import {useEffect,useRef} from 'react';
import {base44} from '@/api/base44Client';
import {peekPublishedTracks} from '@/lib/catalogCache';
import {createTakedownTracker} from '@/lib/catalogTrackEvents';

// One entity subscription per app tab. Each mounted discovery surface gets
// the removal, while the shared catalog is invalidated only once.
const listeners=new Set();
const tracker=createTakedownTracker(id=>peekPublishedTracks().some(track=>track.id===id));
let stop=null;
function attach(){
 if(stop||!listeners.size)return;
 try{stop=base44.entities.Track.subscribe(event=>{
  const change=tracker.receive(event);if(!change)return;
  if(change.invalidate)window.dispatchEvent(new Event('catalog:invalidate'));
  if(change.notify)for(const callback of [...listeners]){try{callback(change.id);}catch{}}
 });}catch{stop=null;}
}
window.addEventListener('account:cleared',()=>tracker.clear());
export function useUnpublishedSync(onUnpublished){
 const ref=useRef(onUnpublished);ref.current=onUnpublished;
 useEffect(()=>{
  const run=id=>ref.current?.(id);listeners.add(run);attach();
  return()=>{listeners.delete(run);if(!listeners.size&&stop){try{stop();}catch{}stop=null;}};
 },[]);
}
