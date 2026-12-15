import {useEffect,useState} from 'react';
import {findLyricsCatalog} from '@/lib/lyricsCatalog';
import SyncedLyrics from '@/components/SyncedLyrics';
export default function TVLyrics({player,sharedLyrics}){
 const t=player.currentTrack;
 const [resolved,setResolved]=useState(null),[revision,setRevision]=useState(0);
 useEffect(()=>{
   if(!t)return;
   const controller=new AbortController();let alive=true;
   setResolved({trackId:t.id,loading:true});
   findLyricsCatalog({...t,duration_seconds:player.duration||t.duration_seconds},{signal:controller.signal})
    .then(result=>{if(alive)setResolved({trackId:t.id,loading:false,...result});})
    .catch(error=>{if(alive)setResolved({trackId:t.id,loading:false,error:error.message});});
   return()=>{alive=false;controller.abort();};
 },[t?.id,t?.title,t?.artist,player.duration,revision]);
 return <section className="public-tv-lyrics" aria-label="Lyrics"><SyncedLyrics trackId={t?.id} position={player.position} resolvedLyrics={sharedLyrics?.trackId===t?.id?sharedLyrics:resolved} getPlaybackPosition={player.getPlaybackPosition} onSeek={player.seek} onRetry={()=>setRevision(v=>v+1)}/></section>;
}
