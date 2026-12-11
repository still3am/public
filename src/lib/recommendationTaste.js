const normalize=value=>String(value||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function recordingKey(track){const isrc=String(track?.catalog_metadata?.isrc||'').toUpperCase().replace(/[- ]/g,'');return /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(isrc)?isrc:track?.title&&track?.artist?normalize(track.title)+'|'+normalize(track.artist):track?.id;}
export function listenerAffinity({recent=[],savedIds=new Set(),favoriteArtists=[],favoriteTrackIds=[]}={}){
 const artist=new Map(),genres=new Map(),recentIds=new Set();
 recent.slice(0,20).forEach((t,i)=>{recentIds.add(t.id);const weight=Math.max(.5,3-i*.12);artist.set(normalize(t.artist),(artist.get(normalize(t.artist))||0)+weight);genres.set(normalize(t.genre),(genres.get(normalize(t.genre))||0)+weight);});
 const favorites=new Set(favoriteTrackIds),preferred=new Set(favoriteArtists.map(normalize));
 return t=>Number(savedIds.has(t.id))*3+Number(favorites.has(t.id))*6+Number(preferred.has(normalize(t.artist)))*6+Math.min(4,artist.get(normalize(t.artist))||0)+Math.min(3,genres.get(normalize(t.genre))||0)-Number(recentIds.has(t.id))*1.5;
}
export function variedSongs(list,limit=24,artistCap=3){
 const seen=new Set(),counts=new Map(),chosen=[],overflow=[];
 for(const t of list){const key=recordingKey(t);if(seen.has(key))continue;seen.add(key);const artist=normalize(t.artist)||t.id;if((counts.get(artist)||0)>=artistCap){overflow.push(t);continue;}counts.set(artist,(counts.get(artist)||0)+1);chosen.push(t);if(chosen.length===limit)return chosen;}
 return chosen.concat(overflow).slice(0,limit);
}
