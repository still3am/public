import {groupAlbums} from './albumModel.js';
import {artistKey,artistReleaseNames} from './artistReleaseModel.js';

export function recapBounds(period,value){
 if(period==="all")return {start:new Date(0),end:new Date(8640000000000000)};
 const date=new Date(value||Date.now()),year=date.getFullYear(),month=date.getMonth();
 return {start:new Date(year,period==="year"?0:month,1),end:new Date(period==="year"?year+1:year,period==="year"?0:month+1,1)};
}
function recordArtist(rankings, key, artist, track, seconds) {
 const entry=rankings.get(key)||{key,title:artist,seconds:0,plays:0,cover_art_url:'',coverSeconds:-1};
 entry.seconds+=seconds;
 entry.plays++;
 if(track.cover_art_url&&seconds>entry.coverSeconds){
  entry.cover_art_url=track.cover_art_url;
  entry.coverSeconds=seconds;
 }
 rankings.set(key,entry);
}

function leadArtist(rankings) {
 return [...rankings.values()].sort((a,b)=>b.seconds-a.seconds||b.plays-a.plays||a.key.localeCompare(b.key))[0]||null;
}

export function buildRecap(sessions,events,catalog,period,value,albumRecords=[]){
 const {start,end}=recapBounds(period,value),tracks=new Map(catalog.map(t=>[t.id,t]));
 const inPeriod=value=>{const d=new Date(value);return d>=start&&d<end;};
 const deduped=new Map();
 for(const s of sessions){if(!s.session_key)continue;const old=deduped.get(s.session_key);if(!old||s.listened_seconds>old.listened_seconds)deduped.set(s.session_key,s);}
 const valid=[...deduped.values()].filter(s=>inPeriod(s.started_at)&&Number.isFinite(s.listened_seconds)&&s.listened_seconds>=5);
 const plays=valid.map(s=>({track_id:s.track_id,date:s.started_at,seconds:s.listened_seconds}));
 const sessionTimes=new Map();
 for(const s of valid){if(!sessionTimes.has(s.track_id))sessionTimes.set(s.track_id,[]);sessionTimes.get(s.track_id).push(new Date(s.started_at).getTime());}
 for(const times of sessionTimes.values())times.sort((a,b)=>a-b);
 for(const event of events){
  if(!inPeriod(event.created_date))continue;
  const time=new Date(event.created_date).getTime(),times=sessionTimes.get(event.track_id)||[];
  let lo=0,hi=times.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(times[mid]<=time-120000)lo=mid+1;else hi=mid;}
  if(lo===times.length||times[lo]>=time+120000)plays.push({track_id:event.track_id,date:event.created_date,seconds:0});
 }
 const secondsByTrack=new Map(),qualified=new Map();
 const artistRanks=new Map(),months=Array.from({length:12},()=>new Map());
 for(const play of plays){
  if(!tracks.has(play.track_id))continue;
  secondsByTrack.set(play.track_id,(secondsByTrack.get(play.track_id)||0)+play.seconds);
  const track=tracks.get(play.track_id);
  if(period==='year'){
   const artist=artistReleaseNames(track.artist)[0];
   const key=artistKey(artist);
   if(key){
    recordArtist(artistRanks,key,artist,track,play.seconds);
    recordArtist(months[new Date(play.date).getMonth()],key,artist,track,play.seconds);
   }
  }
  const duration=Number(track.duration_seconds);
  const threshold=duration>0&&duration<30?Math.max(1,Math.floor(duration)-1):30;
  if(play.seconds===0||play.seconds>=threshold)qualified.set(play.track_id,(qualified.get(play.track_id)||0)+1);
 }
 const albums=groupAlbums([...secondsByTrack].filter(([,seconds])=>seconds>0).map(([id])=>tracks.get(id)),albumRecords)
  .map(({tracks:members,...album})=>({...album,seconds:members.reduce((total,track)=>total+(secondsByTrack.get(track.id)||0),0)}))
  .sort((a,b)=>b.seconds-a.seconds||a.title.localeCompare(b.title));
 const topSong=[...qualified].sort((a,b)=>b[1]-a[1]||(secondsByTrack.get(b[0])||0)-(secondsByTrack.get(a[0])||0)||a[0].localeCompare(b[0]))[0];
 const counts=new Map(),artists=new Map(),genres=new Map();
 for(const play of plays){const t=tracks.get(play.track_id);if(!t)continue;counts.set(t.id,(counts.get(t.id)||0)+1);const a=t.artist||t.uploader_name||"Unknown";artists.set(a,(artists.get(a)||0)+1);if(t.genre)genres.set(t.genre,(genres.get(t.genre)||0)+1);}
 const ranked=[...counts].sort((a,b)=>b[1]-a[1]).map(([id,count])=>({...tracks.get(id),recap_plays:count}));
 return {seconds:[...secondsByTrack.values()].reduce((total,seconds)=>total+seconds,0),albums,topArtist:leadArtist(artistRanks),artistByMonth:months.map(leadArtist),topSong:topSong?{...tracks.get(topSong[0]),recap_plays:topSong[1]}:null,tracks:ranked,plays:ranked.reduce((n,t)=>n+t.recap_plays,0),artist:[...artists].sort((a,b)=>b[1]-a[1])[0]?.[0]||"",genre:[...genres].sort((a,b)=>b[1]-a[1])[0]?.[0]||"",unique:ranked.length};
}
