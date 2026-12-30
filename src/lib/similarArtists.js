import {artistKey,artistReleaseNames} from './artistReleaseModel.js';
const genreKey=value=>String(value||"").trim().replace(/\s+/g," ").toLowerCase();
const validGenre=key=>!!key&&!["other","unknown","unknown genre"].includes(key);
export function rankSimilarArtists({target,tracks,artists,catalog,blocked=new Set(),limit=12}){
 const targetKey=artistKey(target),labels=new Map(),genres=new Set();
 for(const track of tracks){
  if(blocked.has(track.uploader_id)||track.is_published===false||track.approval_status&&track.approval_status!=="approved")continue;
  const key=genreKey(track.genre);if(validGenre(key)){genres.add(key);labels.set(key,track.genre);}
 }
 if(!targetKey||!genres.size)return [];
 const known=new Map();
 for(const artist of artists){const key=artistKey(artist.name);if(key&&artist.id&&!known.has(key))known.set(key,artist);}
 const stats=new Map(),seenTracks=new Set();
 for(const track of catalog){
  if(!track.id||seenTracks.has(track.id)||blocked.has(track.uploader_id)||track.is_published!==true||track.approval_status!=="approved")continue;
  seenTracks.add(track.id);
  const exact=artistKey(track.artist);
  // An exact named group stays intact. Otherwise attribute the recording to
  // recognized individual credited artists, not a synthetic combined artist.
  const credits=known.has(exact)?[exact]:artistReleaseNames(track.artist).map(artistKey);
  const feat=String(track.title||"").match(/\b(?:feat(?:uring)?\.?|ft\.?)\s+([^)\]}]+)/i);
  if(feat)credits.push(...artistReleaseNames(feat[1]).map(artistKey));
  for(const key of new Set(credits)){
   if(key===targetKey||!known.has(key))continue;
   let row=stats.get(key);
   if(!row){row={genres:new Set(),cover:"",songs:0,plays:0};stats.set(key,row);}
   const g=genreKey(track.genre);if(validGenre(g))row.genres.add(g);
   row.songs++;row.plays+=Math.max(0,Number(track.play_count)||0);
   if(!row.cover&&track.cover_art_url)row.cover=track.cover_art_url;
  }
 }
 const picks=[];
 for(const [key,row] of stats){
  const artist=known.get(key),sharedGenres=[...row.genres].filter(g=>genres.has(g)),shared=sharedGenres.length;
  if(!shared)continue;
  picks.push({...artist,image:artist.avatar_url||artist.cover_art_url||row.cover,shared,affinity:shared/Math.sqrt(genres.size*row.genres.size),genre:sharedGenres.slice(0,2).map(g=>labels.get(g)).join(" · "),songs:row.songs,plays:row.plays});
 }
 return picks.sort((a,b)=>b.affinity-a.affinity||b.shared-a.shared||b.plays-a.plays||a.name.localeCompare(b.name)).slice(0,limit);
}
