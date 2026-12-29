const clean=value=>typeof value==="string"?value.trim().replace(/\s+/g," "):"";
export const genreKey=value=>clean(value).toLocaleLowerCase("en");
export const isGenreTrack=track=>!!track?.id&&track.is_published===true&&(!track.approval_status||track.approval_status==="approved");
export const isGenrePlayable=track=>isGenreTrack(track)&&!!(track.audio_url||track._private_audio);
export const newestGenreDate=track=>Date.parse(track?.published_at||track?.created_date||"")||0;
export const genrePlayCount=track=>Math.max(0,Number(track?.play_count)||0);
export function genreRanking(tracks){
 return [...tracks].filter(isGenreTrack).sort((a,b)=>genrePlayCount(b)-genrePlayCount(a)||newestGenreDate(b)-newestGenreDate(a)||String(a.id).localeCompare(String(b.id)));
}
export function genreTracksFor(tracks,genre){
 const key=genreKey(genre);if(!key)return [];
 const found=new Map();
 for(const track of tracks)if(isGenreTrack(track)&&genreKey(track.genre)===key&&!found.has(track.id))found.set(track.id,track);
 return [...found.values()];
}
export function pickGenreArtwork(tracks,max=2){
 const covers=[];const seen=new Set();
 for(const t of genreRanking(tracks)){
  const cover=clean(t.cover_art_url);
  if(!cover||seen.has(cover))continue;
  seen.add(cover);covers.push(cover);if(covers.length>=max)break;
 }
 return covers;
}
export function genreInventory(tracks){
 const groups=new Map();
 for(const track of tracks){
  const name=clean(track?.genre),key=genreKey(name);if(!key||!isGenreTrack(track))continue;
  let group=groups.get(key);
  if(!group){group={genre:name,tracks:new Map()};groups.set(key,group);}
  if(!group.tracks.has(track.id))group.tracks.set(track.id,track);
 }
 return [...groups.values()].map(g=>({genre:g.genre,count:g.tracks.size,cover:pickGenreArtwork([...g.tracks.values()],1)[0]||""})).sort((a,b)=>Number(genreKey(a.genre)==="other")-Number(genreKey(b.genre)==="other")||b.count-a.count||a.genre.localeCompare(b.genre));
}
export function summarizeGenre(tracks){
 const rows=genreRanking(tracks);const artists=new Set(rows.map(t=>clean(t.artist).toLocaleLowerCase("en")).filter(Boolean));
 return {count:rows.length,artists:artists.size,playable:rows.filter(isGenrePlayable),covers:pickGenreArtwork(rows,2)};
}
