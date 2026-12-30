// Only confirmed positive metadata contributes to displayed playback length.
// Missing recordings or duration metadata make the total partial, not zero.
function playableDuration(track) {
  const seconds=track?.duration_seconds;
  return Number.isFinite(seconds)&&seconds>0?seconds:null;
}
function lengthLabel(seconds) {
  if (!(seconds>0)) return '';
  if(seconds<60)return Math.max(1,Math.floor(seconds))+' sec';
  const hours=Math.floor(seconds/3600),minutes=Math.floor((seconds%3600)/60);
  return hours?hours+' hr '+minutes+' min':minutes+' min';
}
export function playlistSummary(tracks,trackIds=[]) {
  const count=tracks.length;
  const missing=Math.max(0,new Set(trackIds||[]).size-count);
  let known=0,seconds=0;
  for(const track of tracks){
    const duration=playableDuration(track);
    if(duration!==null){known++;seconds+=duration;}
  }
  const partial=known<count||missing>0;
  const time=known?lengthLabel(seconds)+(partial?' known':''):count?'Duration unavailable':'';
  return [count+(count===1?' song':' songs'),time,missing?missing+' unavailable':''].filter(Boolean).join(' · ');
}
const normalize=value=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
export function playlistView(tracks,query,sort) {
  const term=normalize(query);
  const rows=tracks.filter(track=>!term||[track.title,track.artist,track.uploader_name].some(value=>normalize(value).includes(term)));
  if(sort==='title'||sort==='artist')rows.sort((a,b)=>String(a[sort]??'').localeCompare(String(b[sort]??'')));
  if(sort==='duration'||sort==='shortest')rows.sort((a,b)=>{
    const x=playableDuration(a),y=playableDuration(b);
    if(x===null||y===null)return x===y?0:x===null?1:-1;
    return sort==='duration'?y-x:x-y;
  });
  return rows;
}
// Shuffling changes the order, not the set of recordings that belongs to the
// playlist. A different queue or a queue with extra copies must not match.
export function playlistQueueMatches(tracks,queue) {
  if(!tracks.length||!Array.isArray(queue)||tracks.length!==queue.length)return false;
  const counts=new Map();
  for(const row of tracks){if(!row?.id)return false;counts.set(row.id,(counts.get(row.id)||0)+1);}
  for(const row of queue){
    const left=counts.get(row?.id);
    if(!left)return false;
    if(left===1)counts.delete(row.id);else counts.set(row.id,left-1);
  }
  return counts.size===0;
}
