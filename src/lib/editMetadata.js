// Metadata suggestions fill blanks only; typed values and explicit choices win.
export function missingMetadataPatch(form,info,genres){
 const result={};if(!info)return result;
 if((!form.genre||form.genre==='Other')&&genres.includes(info.genre))result.genre=info.genre;
 if(!String(form.album_name||'').trim()&&info.album)result.album_name=String(info.album).slice(0,300);
 if(!String(form.album_artist||'').trim()&&info.albumArtist)result.album_artist=String(info.albumArtist).slice(0,300);
 const year=Number(String(info.releaseDate||'').slice(0,4));if(!form.release_year&&year>=1900&&year<=2200)result.release_year=year;
 return result;
}
