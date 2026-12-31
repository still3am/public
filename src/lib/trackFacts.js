// Treat numeric placeholders as absent; never turn an unset year into "0".
export function releaseYear(value){
 const s=typeof value==='number'?String(value):typeof value==='string'?value.trim():'';
 if(!/^\d{4}$/.test(s))return '';
 const n=Number(s);return n>=1900&&n<=2200?s:'';
}
export function releaseDate(value){
 if(typeof value!=='string')return releaseYear(value);
 const s=value.trim(),m=s.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
 if(!m||!releaseYear(m[1]))return '';
 if(!m[2])return m[1];
 const month=Number(m[2]),day=m[3]?Number(m[3]):1;
 if(month<1||month>12||day<1)return '';
 const max=new Date(Date.UTC(Number(m[1]),month,0)).getUTCDate();
 return day<=max?s:'';
}
const clean=value=>typeof value==='string'?value.trim():'';
const albumKey=value=>clean(value).normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
export function knownAlbum(track){
 return [track?.album_name,track?.album_title,track?.album].map(clean).find(v=>v&&!/^(unknown|unknown album|single|n\/a|0)$/i.test(v))||'';
}
export function knownGenre(value){
 const s=clean(value);return /^(other|unknown|unknown genre|n\/a|0)$/i.test(s)?'':s;
}
export function publicCatalogInfoAllowed(track){
 return track?.is_published===true&&track.approval_status==='approved'&&!!clean(track.title)&&!!clean(track.artist);
}
export function songReleaseDate(track,info){
 const local=releaseDate(track?.release_date),year=releaseYear(track?.release_year);
 if(local)return local;
 const remote=releaseDate(info?.releaseDate),album=knownAlbum(track);
 const match=!album||albumKey(info?.album)===albumKey(album);
 // Never replace an explicitly stored year with a different release date,
 // or pull a reissue date from a mismatched album.
 if(remote&&match&&(!year||remote.slice(0,4)===year))return remote;
 return year;
}
export function trackFactsIdentity(track){
 return JSON.stringify([track?.id,track?.title,track?.artist,track?.duration_seconds,track?.album_name,track?.album_title,track?.album,publicCatalogInfoAllowed(track)]);
}
