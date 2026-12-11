import {retryAfterMs} from './providerBackoff.js';
import {cachedPublicMetadata} from './publicMetadataCache.js';
const cache=new Map();let queue=Promise.resolve(),last=0,cooldown=0;
const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const title=s=>norm(String(s||'').replace(/\s*[([](?:feat\.?|ft\.?).*?[)\]]/gi,''));
const primary=s=>norm(String(s||'').split(/\s+(?:feat\.?|ft\.?|featuring|with|&)\s+|,/i)[0]);
const uuid=s=>/^[a-f0-9-]{36}$/.test(s||'');
export function selectRecording(track,rows){
 const duration=Number(track.duration_seconds);
 const matches=rows.filter(r=>uuid(r.id)&&(!/\b(live|remix|acoustic|demo|karaoke|instrumental)\b/i.test(r.disambiguation||'')||norm(track.title).includes(norm(r.disambiguation)))&&title(r.title)===title(track.title)&&(r['artist-credit']||[]).some(a=>norm(a.name||a.artist?.name)===primary(track.artist))&&(!duration||Number(r.length)>0&&Math.abs(r.length/1000-duration)<=4));
 const ranked=matches.sort((a,b)=>(Number(b.score)||0)-(Number(a.score)||0)||String(a['first-release-date']||'9999').localeCompare(String(b['first-release-date']||'9999'))||Math.abs(a.length/1000-duration)-Math.abs(b.length/1000-duration));
 if(!duration&&new Set(matches.map(r=>Math.round((r.length||0)/10000))).size>1)return null;
 return ranked[0]||null;
}
async function lookupItunesTrack(track){
 if(!track?.title||!track?.artist)return null;
 const term=[track.title,track.artist,track.album_name||track.album_title||track.album].filter(Boolean).join(' ');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{
  const response=await fetch('https://itunes.apple.com/search?'+new URLSearchParams({term,entity:'song',limit:'15'}),{signal:controller.signal,credentials:'omit'});
  if(!response.ok)return null;
  const data=await response.json();
  let matches=(data.results||[]).filter(row=>title(row.trackName)===title(track.title)&&primary(row.artistName)===primary(track.artist));
  if(!matches.length)return null;
  const album=track.album_name||track.album_title||track.album;
  const duration=Number(track.duration_seconds)||0;
  if(duration){
   const timed=matches.filter(row=>Number(row.trackTimeMillis)>0&&Math.abs(Number(row.trackTimeMillis)/1000-duration)<=8);
   if(timed.length)matches=timed;
  }
  matches.sort((a,b)=>{
   const albumScore=Number(!!album&&norm(b.collectionName)===norm(album))-Number(!!album&&norm(a.collectionName)===norm(album));
   const durationScore=duration?(Math.abs((Number(a.trackTimeMillis)||0)/1000-duration)-Math.abs((Number(b.trackTimeMillis)||0)/1000-duration)):0;
   return albumScore||durationScore;
  });
  const best = matches[0];
  let url = '';
  try {
   const artwork = new URL(best.artworkUrl100);
   if (artwork.protocol === 'https:' && /\.mzstatic\.com$/i.test(artwork.hostname)) {
    artwork.pathname = artwork.pathname.replace(/\/\d+x\d+bb\.(?:jpg|png)$/i, '/4096x4096bb.jpg');
    url = artwork.href;
   }
  } catch {}
  const matchingAlbum = album && matches.some(row => norm(row.collectionName) === norm(album));
  const verified = matches.filter(row => (!duration || Math.abs(Number(row.trackTimeMillis) / 1000 - duration) <= 8) &&
   (!matchingAlbum || norm(row.collectionName) === norm(album)));
  const genres = [...new Set(verified.map(row => row.primaryGenreName).filter(Boolean))];
  return { url, source: 'Apple Music catalog artwork', genre: genres.length === 1 ? genres[0] : '' };
 }catch{return null;}finally{clearTimeout(timer);}
}

export async function lookupItunesCover(track) {
 const result = await lookupItunesTrack(track);
 return result?.url ? { url: result.url, source: result.source } : null;
}

export async function getMusicBrainz(path){
 return cachedPublicMetadata('musicbrainz:'+path,()=>{
 const task=queue.catch(()=>{}).then(async()=>{
  if(Date.now()<cooldown)throw Error('The music catalog is busy. Please retry later.');
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,1100-(Date.now()-last))));last=Date.now();
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
  try{const r=await fetch('https://musicbrainz.org/ws/2/'+path,{signal:controller.signal,headers:{'User-Agent':'PUBLIC/1.0 (https://publicmusic.base44.app)'}});if(r.status===429||r.status===503)cooldown=Date.now()+retryAfterMs(r.headers?.get?.('Retry-After'));if(!r.ok)throw Error('Song details are temporarily unavailable.');return await r.json();}finally{clearTimeout(timeout);}
 });queue=task.then(()=>{},()=>{});return task;
 }, 86400000);
}
/** @param {any} track */
export async function findSongInfo(track,{includeArtwork=false,includeAlbumGenres=false,includeCatalogGenre=false}={}){
 if(!track.title||!track.artist)return null;
 const key=[track.title,track.artist,track.duration_seconds,track.album_name||track.album_title||track.album,includeArtwork,includeAlbumGenres,includeCatalogGenre].join('|'),old=cache.get(key);
 if(old&&Date.now()-old.time<600000)return old.value;
 const itunesPromise=includeArtwork||includeCatalogGenre?lookupItunesTrack(track):Promise.resolve(null);
 const quote=s=>'"'+String(s).replace(/[\\"]/g,' ').slice(0,180)+'"';
 const query='recording:'+quote(track.title)+' AND artist:'+quote(String(track.artist).split(/,| feat\.? | ft\.? /i)[0]);
 const found=await getMusicBrainz('recording/?'+new URLSearchParams({query,fmt:'json',limit:'20'})).catch(()=>({recordings:[]}));
 const match=selectRecording(track,found.recordings||[]);
 let value=null;
 if(match){
  const record=await getMusicBrainz('recording/'+match.id+'?fmt=json&inc=artist-credits+releases+artist-rels+release-groups+genres+work-rels+work-level-rels').catch(()=>({}));
  const releases=(record.releases||[]).filter(r=>r.status==='Official'&&r.title);
  const albumName=track.album_name||track.album_title||track.album;
  const preferred=releases.filter(r=>!(r['release-group']?.['secondary-types']||[]).some(t=>['Compilation','Live','DJ-mix'].includes(t))).sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999')));
  const release=releases.find(r=>norm(r.title)===norm(albumName))||preferred.find(r=>r['release-group']?.['primary-type']==='Album')||preferred[0];
  const workRelations=(record.relations||[]).flatMap(r=>r.work?.relations||[]);
  const writers=types=>[...new Set(workRelations.filter(r=>types.includes(r.type)&&r.artist?.name).map(r=>r.artist.name))].join(', ');
  const performers=[...new Set((record.relations||[]).filter(r=>['vocal','instrument','performer'].includes(r.type)&&r.artist?.name).map(r=>r.artist.name+((r.attributes||[]).length?' ('+r.attributes.join(', ')+')':'')))].join(', ');
  const cover=includeArtwork&&release?.id?await lookupReleaseCover(release.id).catch(()=>null):null;
  const itunes=await itunesPromise,bestCover=cover||(includeArtwork?itunes:null);
  const people=type=>[...new Set((record.relations||[]).filter(r=>r.type===type&&r.artist?.name).map(r=>r.artist.name))].join(', ');
  const rankGenres=rows=>[...(rows||[])].filter(g=>g.name&&Number(g.count??1)>0).sort((a,b)=>(b.count||0)-(a.count||0)).map(g=>g.name);
  const genres=rankGenres(record.genres);
  const groupId=release?.['release-group']?.id;
  if(includeAlbumGenres&&uuid(groupId)){
   const album=await getMusicBrainz('release-group/'+groupId+'?fmt=json&inc=genres').catch(()=>null);
   genres.push(...rankGenres(album?.genres));
  }
  if(includeCatalogGenre&&itunes?.genre)genres.push(itunes.genre);
  value={id:match.id,artistId:(record['artist-credit']||match['artist-credit']||[])[0]?.artist?.id,title:record.title,genres,artists:(record['artist-credit']||[]).map(a=>(a.name||a.artist?.name||'')+(a.joinphrase||'')).join(''),album:release?.title||'',albumArtist:(release?.['artist-credit']||record['artist-credit']||[]).map(a=>(a.name||a.artist?.name||'')+(a.joinphrase||'')).join(''),releaseDate:release?.date||'',producer:people('producer'),mixer:people('mix'),engineer:people('engineer'),composer:writers(['composer']),lyricist:writers(['lyricist']),writer:writers(['writer']),arranger:writers(['arranger']),performers,releaseId:release?.id||'',coverUrl:bestCover?.url||'',coverSource:bestCover?.source||''};
 }
 if(!value&&(includeArtwork||includeCatalogGenre)){const itunes=await itunesPromise;if(itunes?.url||itunes?.genre)value={title:track.title,artists:track.artist,album:track.album_name||track.album_title||track.album||'',albumArtist:'',releaseDate:'',genres:includeCatalogGenre&&itunes.genre?[itunes.genre]:[],coverUrl:includeArtwork?itunes.url:'',coverSource:includeArtwork&&itunes.url?itunes.source:''};}
 cache.set(key,{time:Date.now(),value});if(cache.size>50)cache.delete(cache.keys().next().value);return value;
}

export function selectReleaseCover(images){
 const front=(images||[]).find(image=>image.front===true&&image.approved===true);
 if(!front)return null;
 const raw=front.image||front.thumbnails?.['1200']||front.thumbnails?.['500'];
 try{const url=new URL(raw);if(url.protocol==='http:')url.protocol='https:';
 if(url.protocol!=='https:'||url.username||url.password||!(url.hostname==='coverartarchive.org'||url.hostname==='archive.org'||url.hostname.endsWith('.archive.org')))return null;
 return url.href;}catch{return null;}
}
export async function lookupReleaseCover(releaseId){
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(releaseId||''))return null;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{const response=await fetch('https://coverartarchive.org/release/'+releaseId,{signal:controller.signal,headers:{Accept:'application/json'},credentials:'omit'});
 if(response.status===404)return null;if(!response.ok)throw Error('Artwork lookup is unavailable.');
 const data=await response.json(),url=selectReleaseCover(data.images);
 return url?{url,source:'https://musicbrainz.org/release/'+releaseId}:null;
 }finally{clearTimeout(timer);}
}
