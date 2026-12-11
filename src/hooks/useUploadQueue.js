import {readPublicMetadata,writePublicMetadata} from '@/lib/publicMetadataCache';
import {uploadPublicMedia} from '@/lib/uploadMedia';
import {canUploadMusic} from '@/lib/creatorAccess';
import {withReadTimeout} from '@/lib/readTimeout';
import {findSongInfo} from '@/lib/songInfo';
import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import {extractAlbumMetadata} from "@/lib/albumMetadata";
import {
  getAudioDuration,
  deriveDefaultTitle,
  extractEmbeddedCover,
  extractEmbeddedTitle,
  extractEmbeddedArtist,
  isAudioFile,
  GENRES,
} from "@/lib/audio-utils";

const IMAGE_EXT_RE =
  /\.(jpe?g|jfif|png|gif|webp|avif|heic|heif|bmp|tiff?|svg|ico|apng)$/i;
import { findDuplicateTracks, hashAudioFile } from "@/lib/duplicateCheck";
import { readAllPages } from "@/lib/readPages";
import { ensureHighResCover, getCoverImageDimensions } from "@/lib/coverImage";

let uid = 0;
const nextId = () => `u${Date.now()}_${uid++}`;

const normalizeGenre = value => String(value).toLowerCase().replace(/[^a-z0-9]/g,'');
const genresByKey = new Map(GENRES.map(genre => [normalizeGenre(genre), genre]));
const genreAliases = new Map([
 ['hiphoprap', 'Hip-Hop'], ['hiphopmusic', 'Hip-Hop'], ['alternativerap', 'Alternative Hip-Hop'],
 ['rbsoul', 'R&B'], ['contemporaryrb', 'R&B'], ['contemporaryrnb', 'R&B'], ['rhythmandblues', 'R&B'],
 ['electronica', 'Electronic'], ['electronicadance', 'Electronic'], ['edm', 'Electronic'],
 ['electropop', 'Pop'], ['latino', 'Latin'], ['musicalatina', 'Latin'],
 ['urbanlatin', 'Latin'], ['urbanolatino', 'Latin'], ['drumandbass', 'Drum & Bass'],
]);

function supportedGenres(tags) {
 return [...new Set(tags.flatMap(value => {
  const key = normalizeGenre(value);
  const exact = genresByKey.get(key) || genreAliases.get(key);
  if (exact) return [exact];
  return String(value).split(/[;,|]/).map(part => {
   const key = normalizeGenre(part);
   return genresByKey.get(key) || genreAliases.get(key);
  });
 }).filter(genre => genre && genre !== 'Other'))];
}

const supportedGenre = tags => supportedGenres(tags)[0] || '';
const needsGenre = genre => !genre || genre === 'Other';
const uploadIssue = (message, code) => Object.assign(new Error(message), {code});

function filenameCredits(name) {
 const match = String(name || '').replace(/\.[^.]+$/, '').match(/^(.+?)\s+[-–—]\s+(.+)$/);
 if (!match || /^\d+$/.test(match[1].trim())) return null;
 return {artist:match[1].trim().slice(0,200),title:match[2].trim().slice(0,200)};
}

async function findUploadGenre(title, artist, duration) {
 const key='upload-genre:'+JSON.stringify([title.trim(),artist.trim(),duration]);
 const stored=readPublicMetadata(key);
 if(stored&&supportedGenre([stored]))return stored;
 try {
  const {data} = await withReadTimeout(base44.functions.invoke('detectGenre', {
   action: 'preview', title: title.trim(), artist: artist.trim(), duration_seconds: duration,
  }), 8000);
  const genre=data?.matched ? supportedGenre([data.genre]) : '';
  if(genre)writePublicMetadata(key,genre,86400000);
  return genre;
 } catch {
  return '';
 }
}

async function detectMeta(title, artist, duration, albumTags, includeArtwork = false, lookupGenre = true) {
 try {
  const info=await withReadTimeout(Promise.resolve().then(() => findSongInfo({ title, artist, duration_seconds: duration, ...albumTags }, { includeArtwork, includeCatalogGenre:lookupGenre })), 12000).catch(() => null);
  const genre=lookupGenre ? supportedGenre(info?.genres||[]) || await findUploadGenre(title,artist,duration) : '';
  if (!info) return genre ? { genre } : null;
  return { title: info.title, genre:genre || (lookupGenre ? supportedGenre(info.genres || []) : ''), artist: info.artists,
   album_name: info.album, album_artist: info.albumArtist, release_year: Number(info.releaseDate?.slice(0, 4)) || 0,
   catalogCoverUrl: info.coverUrl || '' };
 } catch { return null; }
}

function rateLimitDelay(error) {
 const message=String(error?.response?.data?.error||error?.message||'');
 if(Number(error?.response?.status||error?.status)!==429&&!/rate limit exceeded/i.test(message))return null;
 const headers=error?.response?.headers;
 const hint=headers?.get?.('retry-after')??headers?.['retry-after']??message.match(/retry after (\d+(?:\.\d+)?)s/i)?.[1];
 const seconds=Number(hint);
 return Number.isFinite(seconds)&&seconds>0?Math.max(1000,seconds*1000):5000;
}

// A UI timeout leaves the SDK request alone. Retrying joins that request
// until it settles, so we don't send a second transfer or create concurrently.
function sharedUploadRequest(memo,key,start){
 if(memo[key])return memo[key];
 const task=Promise.resolve().then(start).finally(()=>{if(memo[key]===task)delete memo[key];});
 memo[key]=task;
 return task;
}
const offline = () => typeof navigator!=='undefined' && navigator.onLine===false;

export function useUploadQueue({ user }) {
 const [items,setItems]=useState([]),[dupes,setDupes]=useState(null),[uploadedCount,setUploadedCount]=useState(0);
 const [catalogError,setCatalogError]=useState('');
 const itemsRef=useRef(items);itemsRef.current=items;
 const catalog=useRef([]),assets=useRef(new Map()),busy=useRef(new Set()),claimedHashes=useRef(new Map()),savingCandidates=useRef(new Map()),generation=useRef(0),batchBusy=useRef(false);
 useEffect(()=>{generation.current++;setItems([]);setDupes(null);setUploadedCount(0);setCatalogError('');catalog.current=[];assets.current.clear();coverUploads.current=new WeakMap();genreLookups.current=new Set();claimedHashes.current.clear();savingCandidates.current.clear();metadataEdits.current.clear();busy.current.clear();uploadCooldown.current=0;batchBusy.current=false;return()=>{generation.current++;itemsRef.current.forEach(item=>{if(item.coverPreviewUrl)URL.revokeObjectURL(item.coverPreviewUrl);});};},[user?.id]);
 const metadataEdits=useRef(new Map()),duplicateRefresh=useRef(null),coverUploads=useRef(new WeakMap()),genreLookups=useRef(new Set());
 const updateItem=(id,data)=>setItems(prev=>prev.map(it=>it.id===id?{...it,...data}:it));
 const markEdited=(id,data)=>{
  const edited=metadataEdits.current.get(id)||{};
  for(const key of ['title','artist','genre','explicit','album_name','album_artist','track_number','disc_number','release_year','coverFile'])if(Object.hasOwn(data,key))edited[key]=true;
  metadataEdits.current.set(id,edited);
 };
 const patch=(id,data)=>{
  markEdited(id,data);
  const changedIdentity = ['title','artist'].some(key => Object.hasOwn(data,key));
  updateItem(id, changedIdentity ? {...data,genreChecked:false} : data);
 };
 function fillBatchDetails({artist,album,artwork}){
  const updates=new Map();
  for(const item of itemsRef.current){
   if(item.status!=='ready'||item.detecting||busy.current.has(item.id))continue;
   const changes={};
   if(artist&&!item.artist?.trim()){changes.artist=artist;changes.genreChecked=false;}
   if(album&&!item.album_name?.trim())changes.album_name=album;
   if(artwork&&!item.coverFile&&!item.catalogCoverUrl){
    changes.coverFile=artwork.file;
    changes.coverPreviewUrl=URL.createObjectURL(artwork.file);
    changes.coverQuality=artwork.quality;
    changes.rightsConfirmed=false;
   }
   if(!Object.keys(changes).length)continue;
   markEdited(item.id,changes);
   updates.set(item.id,changes);
  }
  if(updates.size)setItems(prev=>prev.map(item=>updates.has(item.id)?{...item,...updates.get(item.id)}:item));
  return updates.size;
 }
 async function uploadCoverOnce(file){
  const uploads=coverUploads.current;
  let request=uploads.get(file);
  if(!request){
   request=(async()=>{
    const result=await uploadPublicMedia(file);
    if(!result.file_url)throw Error('Artwork could not upload. Retry without re-uploading your audio.');
    return result.file_url;
   })();
   uploads.set(file,request);
  }
  try{return await request;}
  catch(error){if(uploads.get(file)===request)uploads.delete(file);throw error;}
 }
 function refreshDuplicates(){
  const epoch=generation.current;
  if(duplicateRefresh.current?.epoch===epoch)return duplicateRefresh.current.task;
  const task=(async()=>{
   try{
    const next=await readAllPages(opts=>base44.entities.Track.filter({},{sort:'-created_date',fields:['id','title','artist','duration_seconds','uploader_id','uploader_name','audio_url'],...opts}));
    if(epoch===generation.current){catalog.current=next;setCatalogError('');}
   }catch{
    if(epoch===generation.current)setCatalogError('Metadata comparison is unavailable. Exact-file verification still runs before upload. Retry the comparison.');
   }
  })();
  duplicateRefresh.current={epoch,task};
  void task.then(()=>{if(duplicateRefresh.current?.task===task)duplicateRefresh.current=null;});
  return task;
 }
 const warn=(item,hits)=>{
  if(!hits.length)return;
  const hit=hits[0];
  setDupes(prev=>[...(prev||[]).filter(d=>d.id!==item.id),{...item,existingId:hit.id,existingBy:hit.uploader_name||hit.artist||'',existingIsMine:hit.uploader_id===user?.id,reason:hit._match_reason,kind:hit._match_kind}]);
 };
 async function addFiles(fileList,{autoUpload=false,rightsConfirmed=false,explicit=false,allowDownloads=false,catalogOnly=false}={}){
  if(!canUploadMusic(user)||autoUpload&&!rightsConfirmed)return;const epoch=generation.current;
  const all=Array.from(fileList),files=all.filter(isAudioFile),coverFallback=all.find(f=>f.type.startsWith('image/')||IMAGE_EXT_RE.test(f.name||''));
  if(!files.length)return;
  const batch=files.map(file=>({id:nextId(),file,title:deriveDefaultTitle(file),artist:'',album_name:'',album_artist:'',track_number:0,disc_number:0,release_year:0,genre:'',duration:0,explicit,rightsConfirmed,autoUpload,allowDownloads,catalogOnly,batchArtwork:coverFallback,videoFile:null,coverFile:null,coverPreviewUrl:'',status:'analyzing',detecting:true,error:'',duplicateAcknowledged:false}));
  for(const item of batch)assets.current.set(item.id,{});
  setItems(prev=>[...prev,...batch]);
  const catalogReady=refreshDuplicates();
  const comparisonJobs=[];
  const lookupLanes=[Promise.resolve(),Promise.resolve()];
  let cursor=0,lookupIndex=0;
  let fallbackArtwork;
  const readArtwork=async file=>{
   try{
    const cover=ensureHighResCover(file);
    const coverQuality=cover?await getCoverImageDimensions(cover):null;
    return coverQuality?{cover,coverQuality}:null;
   }catch{return null;}
  };
  const worker=async()=>{while(epoch===generation.current&&cursor<batch.length){const item=batch[cursor++];try{
   const [duration,tagTitle,tagArtist,embedded,sha,{genre_tags,isrc_tags,bpm_tag,...albumTags}]=await Promise.all([getAudioDuration(item.file),extractEmbeddedTitle(item.file),extractEmbeddedArtist(item.file),extractEmbeddedCover(item.file),hashAudioFile(item.file),extractAlbumMetadata(item.file)]);
   if(epoch!==generation.current)return;if(!assets.current.has(item.id))continue;
   const taggedGenres=supportedGenres(genre_tags||[]);
   const taggedGenre=taggedGenres[0]||'';
   const filename=item.autoUpload?filenameCredits(item.file.name):null;
   const title=(tagTitle||filename?.title||item.title).slice(0,200);
   const artist=(tagArtist||filename?.artist||'').slice(0,200);
   const artwork=await readArtwork(embedded) || await (fallbackArtwork ||= readArtwork(coverFallback));
   const {cover=null,coverQuality=null}=artwork||{};
   const needsLookup=!!artist && !(tagTitle&&taggedGenre&&cover&&albumTags.album_name&&!/^(unknown(?: album)?|untitled|n\/a)$/i.test(albumTags.album_name));
   if(epoch!==generation.current)return;if(!assets.current.has(item.id))continue;
   const coverPreviewUrl=cover?URL.createObjectURL(cover):'';
   const analyzed={...item,title,artist,duration,audio_sha256:sha,coverFile:cover,coverPreviewUrl,coverQuality,status:'ready'};
   assets.current.set(item.id,{sha,recordingTags:{genres:taggedGenres.slice(0,8),isrcs:(isrc_tags||[]).slice(0,8),bpm:bpm_tag}});
   setItems(prev=>prev.map(it=>{
    if(it.id!==item.id)return it;
    const edited=metadataEdits.current.get(item.id)||{};
    return {...it,...Object.fromEntries(Object.entries(albumTags).filter(([key])=>!edited[key])),duration,audio_sha256:sha,
     title:edited.title?it.title:title,artist:edited.artist?it.artist:artist,genre:edited.genre?it.genre:taggedGenre||(!needsLookup&&it.autoUpload?'Other':''),
     coverFile:it.coverFile||cover,coverPreviewUrl:it.coverPreviewUrl||coverPreviewUrl,coverQuality:it.coverQuality||coverQuality,
     status:'ready',detecting:needsLookup,genreChecked:!needsLookup};
   }));
   if(!item.autoUpload)comparisonJobs.push(catalogReady.then(()=>{
    if(epoch!==generation.current||!assets.current.has(item.id))return;
    const local=catalog.current.concat(batch.filter(row=>row.id!==item.id&&assets.current.get(row.id)?.sha).map(row=>({...row,audio_sha256:assets.current.get(row.id).sha})));
    warn(analyzed,findDuplicateTracks(local,analyzed));
   }));
   if(!needsLookup)continue;
   const lane=lookupIndex++%lookupLanes.length;
   lookupLanes[lane]=lookupLanes[lane].then(async()=>{
    if(epoch!==generation.current||!assets.current.has(item.id))return;
    const meta=await detectMeta(title,artist,duration,albumTags,!cover,!taggedGenre);
    if(epoch!==generation.current)return;
    setItems(prev=>prev.map(it=>{
     if(it.id!==item.id)return it;
     if(it.status!=='ready')return {...it,detecting:false};
     const edited=metadataEdits.current.get(item.id)||{};
     const text=key=>typeof meta?.[key]==='string'?meta[key].trim():'';
     const missingAlbum=!it.album_name||/^(unknown(?: album)?|untitled|n\/a)$/i.test(it.album_name.trim());
     return {...it,detecting:false,genreChecked:it.title===title&&it.artist===artist,
      catalogCoverUrl:!edited.coverFile?(meta?.catalogCoverUrl||''):'',
      coverPreviewUrl:!edited.coverFile&&meta?.catalogCoverUrl?meta.catalogCoverUrl:it.coverPreviewUrl,
      coverQuality:!edited.coverFile&&meta?.catalogCoverUrl?{source:'catalog'}:it.coverQuality,
      album_name:!edited.album_name&&missingAlbum?(text('album_name')||it.album_name):it.album_name,
      album_artist:!edited.album_artist&&!it.album_artist?(text('album_artist')||it.album_artist):it.album_artist,
      release_year:!edited.release_year&&!it.release_year?(meta?.release_year||0):it.release_year,
      explicit:edited.explicit?it.explicit:it.explicit||meta?.explicit===true,
      title:!edited.title&&it.title===title?(text('title')||it.title):it.title,
      artist:edited.artist?it.artist:it.artist||text('artist'),
      genre:edited.genre || it.title!==title || it.artist!==artist ? it.genre : it.genre || text('genre') || (it.autoUpload ? 'Other' : '')};
    }));
   });
  }catch{
   if(epoch===generation.current){
    const feedback='This audio file couldn’t be read. Try again.';
    updateItem(item.id,{status:'error',detecting:false,error:feedback,feedback});
   }
  }}};
  await Promise.all(Array.from({length:Math.min(2,batch.length)},worker));
  await Promise.all([...lookupLanes,...comparisonJobs]);
 }
 async function findGenres(ids){
  const epoch=generation.current;
  const active=genreLookups.current;
  const selected=new Set(ids);
  const tracks=itemsRef.current.filter(item=>selected.has(item.id)&&!active.has(item.id)&&
   item.status==='ready'&&!item.detecting&&needsGenre(item.genre)&&item.title?.trim()&&item.artist?.trim());
  if(!tracks.length)return {checked:0,matched:0};
  const queued=new Set(tracks.map(item=>item.id));
  queued.forEach(id=>active.add(id));
  setItems(prev=>prev.map(item=>queued.has(item.id)?{...item,detecting:true,genreChecked:false}:item));

  let cursor=0,checked=0,matched=0;
  const isSameRecording=(row,item)=>row?.title===item.title&&row.artist===item.artist&&row.album_name===item.album_name;
  const worker=async()=>{
   while(epoch===generation.current&&cursor<tracks.length){
    const item=tracks[cursor++];
    const current=itemsRef.current.find(row=>row.id===item.id);
    const shouldCheck=current?.status==='ready'&&needsGenre(current.genre)&&isSameRecording(current,item);
    const genre=shouldCheck?await findUploadGenre(item.title,item.artist,item.duration):'';
    if(epoch!==generation.current)return;
    const latest=itemsRef.current.find(row=>row.id===item.id);
    if(shouldCheck&&latest?.status==='ready'&&needsGenre(latest.genre)&&isSameRecording(latest,item)){
     checked++;
     if(genre)matched++;
    }
    setItems(prev=>prev.map(row=>{
     if(row.id!==item.id)return row;
     const stillMatches=shouldCheck&&isSameRecording(row,item);
     return {...row,detecting:false,genreChecked:stillMatches,
      genre:row.status==='ready'&&stillMatches&&row.genre===item.genre ? genre||row.genre : row.genre};
    }));
   }
  };
  try{await Promise.all(Array.from({length:Math.min(2,tracks.length)},worker));}
  finally{queued.forEach(id=>active.delete(id));}
  return {checked,matched};
 }
 useEffect(()=>{
  const pending = items.filter(item => !item.autoUpload && item.status==='ready' && !item.detecting && !item.genreChecked &&
   !item.genre && !metadataEdits.current.get(item.id)?.genre && item.title?.trim() && item.artist?.trim());
  if (!pending.length) return;
  const timer = setTimeout(() => { void findGenres(pending.map(item => item.id)); }, 650);
  return () => clearTimeout(timer);
 // The lookup reads the latest rows from itemsRef.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[items]);
 const findGenre=id=>findGenres([id]);
 function remove(id){
  const item=itemsRef.current.find(it=>it.id===id);if(item?.coverPreviewUrl)URL.revokeObjectURL(item.coverPreviewUrl);
  assets.current.delete(id);metadataEdits.current.delete(id);setItems(prev=>prev.filter(it=>it.id!==id));setDupes(prev=>prev?.filter(it=>it.id!==id));
 }
 const uploadCooldown=useRef(0);
 async function retryUploadRequest(request,epoch){
  for(let attempt=0;;attempt++){
   const wait=uploadCooldown.current-Date.now();
   if(wait>60000)throw Object.assign(Error('Upload rate limit'),{status:429});
   if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
   if(epoch!==generation.current)throw Error('Account changed. Start this upload again.');
   try{return await request();}
   catch(error){
    const delay=rateLimitDelay(error);
    if(delay===null)throw error;
    uploadCooldown.current=Math.max(uploadCooldown.current,Date.now()+delay*(attempt+1)+250);
    if(attempt>=3)throw error;
   }
  }
 }
 async function uploadOne(given,expectedEpoch=generation.current){
  const item=itemsRef.current.find(it=>it.id===given.id);
  if(!item||expectedEpoch!==generation.current)return;
  if(!canUploadMusic(user)||busy.current.has(item.id)||item.detecting||['done','analyzing','error'].includes(item.status))return;
  busy.current.add(item.id);
  const epoch=generation.current;
  let phase='verifying';
  const moveTo=next=>{phase=next;updateItem(item.id,{status:'uploading',phase:next,error:'',issue:null});};
  moveTo(phase);
  try{
   if(!item.rightsConfirmed)throw Error('Confirm your rights to this audio, artwork, lyrics and any attached video.');
   if(!item.title.trim())throw Error('Enter a song title.');
   if(offline())throw uploadIssue('Waiting for a connection.','offline');
   const memo=assets.current.get(item.id)||{};
   memo.sha ||= item.audio_sha256||await hashAudioFile(item.file);if(epoch!==generation.current)throw Error('Account changed. Start this upload again.');assets.current.set(item.id,memo);
   const hashOwner=claimedHashes.current.get(memo.sha);
   if(hashOwner&&hashOwner!==item.id)throw uploadIssue('The same file is already uploading or was uploaded in this batch.','duplicate');
   // Reserve before the first server request: two manual upload clicks must
   // not both pass the same local-file check while awaiting verification.
   claimedHashes.current.set(memo.sha,item.id);
   const current=await withReadTimeout(base44.auth.me());if(current?.id!==user?.id)throw Error('Your account changed. Start this upload again.');if(!canUploadMusic(current))throw Error('Upload access requires administrator approval.');
   const candidate={...item,audio_sha256:memo.sha};
   const check=(await retryUploadRequest(()=>withReadTimeout(base44.functions.invoke('securityGateway',{
    entity:'Track', action:'checkDuplicate', args:[{audio_sha256:memo.sha,upload_request_id:item.id,...(item.catalogOnly?{hide_from_release_feeds:true}:{})}],
   })),epoch)).data;
   if(epoch!==generation.current)throw Error('Account changed. Start this upload again.');
   if(check?.result?.duplicate)throw uploadIssue('This identical file already exists. Use the existing song.','duplicate');
   if(!check?.result)throw Error('File verification is unavailable. Retry before uploading.');
   if(item.catalogOnly && check.result.supports_hidden_release_feeds!==true){
    throw uploadIssue('Catalog-only uploads are unavailable right now. Try again later.','catalog-only-unavailable');
   }
   const comparison=duplicateRefresh.current?.task;
   if(comparison)await withReadTimeout(comparison,6000).catch(()=>{});
   if(epoch!==generation.current)throw Error('Account changed. Start this upload again.');
   // A server-confirmed retry resumes the original upload rather than being
   // mistaken for a new recording with matching metadata.
   if(!check.result.resumable){
    const hits=findDuplicateTracks([...catalog.current,...savingCandidates.current.values()],candidate);
    if(hits.some(h=>h._match_kind==='exact')){warn(candidate,hits);throw uploadIssue('This identical file already exists. Use the existing song.','duplicate');}
    if(hits.length&&!item.duplicateAcknowledged){warn(candidate,hits);throw uploadIssue('A song with similar details is already on PUBLIC. Continue only if this is a different recording.','possible-duplicate');}
   }
   savingCandidates.current.set(item.id,candidate);
   moveTo('transferring');
   const userSelectedCover=!!metadataEdits.current.get(item.id)?.coverFile;
   const useCatalogCover=!!item.catalogCoverUrl&&!userSelectedCover;
   const audioTransfer=memo.file_uri ? Promise.resolve() : withReadTimeout(sharedUploadRequest(memo,'audioRequest',async()=>{
    if(epoch!==generation.current)throw Error('Account changed. Start this upload again.');
    memo.file_uri=(await base44.integrations.Core.UploadPrivateFile({file:item.file}))?.file_uri;
    if(!memo.file_uri)throw Error('Audio upload did not return a file.');
   }),Math.max(120000,Math.min(900000,(item.file.size||0)/32768*1000)));
   const coverTransfer=item.coverFile&&!useCatalogCover&&(memo.coverFile!==item.coverFile||!memo.cover_art_url)
    ? withReadTimeout(uploadCoverOnce(item.coverFile),20000).then(url=>{memo.cover_art_url=url;memo.coverFile=item.coverFile;})
    : Promise.resolve();
   const [audio,artwork]=await Promise.allSettled([audioTransfer,coverTransfer]);
   if(audio.status==='rejected')throw audio.reason;
   const coverUrl=useCatalogCover ? item.catalogCoverUrl
    : artwork.status==='fulfilled'&&item.coverFile ? memo.cover_art_url
    : item.catalogCoverUrl||'';
   if(epoch!==generation.current)throw Error('Account changed. Start this upload again.');
   if(item.videoFile){
    if(!/\.(mp4|webm)$/i.test(item.videoFile.name)||item.videoFile.size>100*1024*1024)throw Error('Choose an MP4 or WebM video under 100 MB.');
    if(memo.videoFile!==item.videoFile){memo.video_uri=(await base44.integrations.Core.UploadPrivateFile({file:item.videoFile})).file_uri;if(!memo.video_uri)throw Error('Video upload did not finish. Retry to resume.');memo.videoFile=item.videoFile;}
   }
   if(epoch!==generation.current)throw Error('Account changed. Start this upload again.');
   const ready=!!(item.artist.trim()&&coverUrl);
   const genre = needsGenre(item.genre) && !item.genreChecked && !metadataEdits.current.get(item.id)?.genre && item.artist.trim()
     ? (await findUploadGenre(item.title,item.artist,item.duration)) || 'Other'
     : item.genre?.trim() || 'Other';
   if(epoch!==generation.current)throw Error('Account changed. Start this upload again.');
   moveTo('saving');
   const payload={title:item.title.trim(),audio_url:'',audio_file_uri:memo.file_uri,...(item.videoFile?{music_video_file_uri:memo.video_uri,video_rights_confirmed:true}:{}),...(item.musicVideoYoutubeId?{music_video_youtube_id:item.musicVideoYoutubeId}:{}),audio_sha256:memo.sha,upload_request_id:item.id,...(item.catalogOnly?{hide_from_release_feeds:true}:{}),cover_art_url:coverUrl,artist:item.artist.trim(),album_name:(item.album_name||'').trim(),album_artist:(item.album_artist||'').trim(),track_number:Number(item.track_number)||0,disc_number:Number(item.disc_number)||0,release_year:Number(item.release_year)||0,genre,recording_tags:{...memo.recordingTags,genres:[...new Set([...(memo.recordingTags?.genres||[]),genre].filter(value=>value!=='Other'))].slice(0,8)},duration_seconds:item.duration,explicit:item.explicit,rights_confirmed:true,is_downloadable:item.allowDownloads===true,approval_status:ready?'approved':'private',is_published:ready};
   const track=memo.track || await withReadTimeout(sharedUploadRequest(memo,'saveRequest',async()=>{
    const saved=await retryUploadRequest(()=>base44.entities.Track.create(payload),epoch);
    if(!saved?.id)throw Error('Upload confirmation was missing.');
    memo.track=saved;
    return saved;
   }),30000);
   if(epoch!==generation.current)return;
   catalog.current.push({...track,audio_sha256:memo.sha});
   updateItem(item.id,{status:'done',detecting:false,genre:track.genre||genre,error:'',releaseStatus:track.approval_status});
   setUploadedCount(n=>n+1);
  }catch(e){
   if(epoch!==generation.current)return;
   const memo=assets.current.get(item.id);
   if(!memo?.track&&claimedHashes.current.get(memo?.sha)===item.id)claimedHashes.current.delete(memo?.sha);
   const detail=e?.response?.data;
   const message=String(detail?.error||detail?.message||e?.message||'');
   const status=Number(e?.response?.status||e?.status);
   const blockedPreview=/backend functions cannot be accessed from the platform domain/i.test(message);
   const invalidAudio=message==='Invalid private audio file';
   const exactDuplicate=e?.code==='duplicate'||status===409&&/identical file already exists/i.test(message);
   const possibleDuplicate=e?.code==='possible-duplicate';
   let issue=null;
   let uploadError={
    verifying:'Couldn’t verify the files. Try again.',
    transferring:'The audio transfer didn’t finish. Try again.',
    saving:'The audio uploaded, but PUBLIC couldn’t save the song. Retry to finish saving.',
   }[phase];
   if(e?.code==='offline'||offline()){
    issue='offline';
    uploadError='Waiting for a connection. Uploads will resume when you’re back online.';
   }else if(blockedPreview){
    issue='preview-unavailable';
    uploadError='This Base44 preview can’t run upload checks. Open PUBLIC outside the editor to upload.';
   }else if(e?.code==='catalog-only-unavailable'){
    uploadError=e.message;
   }else if(exactDuplicate){
    issue='duplicate';
    uploadError='This exact file already exists on PUBLIC.';
   }else if(possibleDuplicate){
    issue='possible-duplicate';
    uploadError='A song with similar details is already on PUBLIC.';
   }else if(invalidAudio){
    if(memo)delete memo.file_uri;
    uploadError='The audio file couldn’t be verified. Try again.';
   }else if(e?.code==='READ_TIMEOUT'&&phase==='saving')uploadError='Saving is taking longer than expected. Retry to check the current save.';
   else if(e?.code==='READ_TIMEOUT'&&phase==='transferring')uploadError='The transfer is taking longer than expected. Retry to check the current upload.';
   else if(message==='Your account changed. Start this upload again.')uploadError=message;
   else if(rateLimitDelay(e)!==null)uploadError='Uploads are busy. Try again in a moment.';
   else if(status===401)uploadError='Sign in again to retry the upload.';
   else if(status===402)uploadError='Uploads are temporarily unavailable. Try again later.';
   else if(status===403&&message==='Uploads are paused')uploadError='Music uploads are paused.';
   else if(status===403)uploadError='This account isn’t allowed to upload right now.';
   updateItem(item.id,{status:'ready',issue,error:uploadError,feedback:uploadError});
  }finally{if(epoch===generation.current){savingCandidates.current.delete(item.id);busy.current.delete(item.id);}}
 }
 async function uploadAll(selection = itemsRef.current){
  if(batchBusy.current)return;batchBusy.current=true;const epoch=generation.current;
  const queue=selection.filter(item=>item.status==='ready'&&!item.detecting&&item.rightsConfirmed);
  let cursor=0;
  const worker=async()=>{
   while(epoch===generation.current&&cursor<queue.length)await uploadOne(queue[cursor++],epoch);
  };
  try{await Promise.all(Array.from({length:Math.min(2,queue.length)},worker));}
  finally{if(epoch===generation.current)batchBusy.current=false;}
 }
 function retry(id, acknowledge = false){
  const item=itemsRef.current.find(row=>row.id===id);
  if(!item||!item.error||!item.rightsConfirmed||['duplicate','preview-unavailable','offline'].includes(item.issue)||item.issue==='possible-duplicate'&&!acknowledge)return;
  if(item.status==='error'){
   remove(id);
   void addFiles([item.file,item.batchArtwork].filter(Boolean),{
    autoUpload:true,rightsConfirmed:true,explicit:item.explicit,allowDownloads:item.allowDownloads,catalogOnly:item.catalogOnly,
   });
   return;
  }
  if(item.status!=='ready')return;
  updateItem(id,{error:'',issue:null,phase:null,autoUpload:true,duplicateAcknowledged:acknowledge||item.duplicateAcknowledged});
 }
 useEffect(()=>{
  const resume=()=>setItems(previous=>previous.map(item=>item.issue==='offline'&&item.rightsConfirmed
   ? {...item,error:'',issue:null,feedback:'',phase:null}
   : item));
  window.addEventListener('online',resume);
  return()=>window.removeEventListener('online',resume);
 },[user?.id]);
 useEffect(()=>{
  let available=2-busy.current.size;
  if(available<=0)return;
  for(const item of items){
   if(!item.autoUpload||!item.rightsConfirmed||item.status!=='ready'||item.detecting||item.error||busy.current.has(item.id))continue;
   void uploadOne(item);
   if(--available===0)break;
  }
 // Upload by ID using the provider's current queue and account epoch.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[items,user?.id]);
 function clearSettled(){
  for(const item of itemsRef.current){
   if(item.status==='done'||item.status==='error'||item.error)remove(item.id);
  }
 }
 return {items,addFiles,retry,fillBatchDetails,findGenre,findGenres,remove,uploadOne,uploadAll,patch,dupes,setDupes,uploadedCount,catalogError,refreshDuplicates,clearSettled};
}