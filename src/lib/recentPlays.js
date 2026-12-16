// Persists the user's most recently played tracks in localStorage.
// PlayerContext writes here; Home reads via the "recentplays:change" custom
// event so the "Recently Played" row updates live within the same tab.

const KEY = "public:recently_played";
const MAX = 20;

let memory = [], volatile=false;
function slim(track) {
  if (!track || typeof track.id !== "string" || !track.id.trim()) return null;
  const result = { id:track.id, played_at:Number.isFinite(track.played_at)?track.played_at:0 };
  for (const key of ['title','artist','uploader_name','uploader_id','cover_art_url','audio_url','genre']) result[key]=typeof track[key]==='string'?track[key]:'';
  result._private_audio=track._private_audio===true;
  result.explicit=track.explicit===true;
  result.is_published=track.is_published===true;
  result.hide_from_release_feeds=track.hide_from_release_feeds===true;
  result.duration_seconds=Number.isFinite(track.duration_seconds)&&track.duration_seconds>=0?track.duration_seconds:0;
  return result;
}
function normalize(value) {
  if (!Array.isArray(value)) return [];
  const seen=new Set();
  return value.map(slim).filter(track=>track&&!seen.has(track.id)&&seen.add(track.id)).slice(0,MAX);
}
export function getRecentPlays() {
  if(!volatile)try { memory=normalize(JSON.parse(localStorage.getItem(KEY)||"[]")); } catch {}
  return memory.slice();
}
export function addRecentPlay(track) {
  const song=slim(track);
  if(!song)return getRecentPlays();
  song.played_at=Date.now();
  memory=normalize([song,...getRecentPlays()]);
  try { localStorage.setItem(KEY,JSON.stringify(memory)); volatile=false; } catch {volatile=true;}
  window.dispatchEvent(new CustomEvent("recentplays:change"));
  return memory.slice();
}
export function clearRecentPlays() {
  memory=[];
  try { localStorage.removeItem(KEY); volatile=false; } catch {volatile=true;}
  window.dispatchEvent(new CustomEvent("recentplays:change"));
}
window.addEventListener("account:cleared",()=>{memory=[];volatile=false;});

// Only confirmed playback progress counts. Ignore preloads, paused seeks and stale clocks.
export function makeRecentTracker(){
 let previous=null;
 return (track,time,playing,owner)=>{
   if(!track?.id||!Number.isFinite(time)||!playing){previous=null;return;}
   const last=previous;
   previous={id:track.id,time,owner,recorded:false};
   if(!last||last.id!==track.id||owner!==last.owner)return;
   previous.recorded=last.recorded;
   if(last.recorded||time<=last.time||time-last.time>4)return;
   previous.recorded=true;
   addRecentPlay(track);
 };
}
window.addEventListener('storage',event=>{
 if(event.key===KEY||event.key===null)window.dispatchEvent(new CustomEvent('recentplays:change'));
});
