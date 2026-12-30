import {readAllPages} from './readPages.js';
import {withReadTimeout} from './readTimeout.js';

// Existing native entity reads enforce the same Track RLS. This workspace is
// deliberately owner-only even when the current account is an administrator.
const FIELDS=['id','uploader_id','uploader_name','uploader_avatar_url','title','artist','artist_id','genre','description','lyrics_text','bpm','hide_from_release_feeds','published_at','album_id','album_name','album_artist','release_year','track_number','disc_number','duration_seconds','explicit','is_downloadable','is_published','approval_status','rights_confirmed','library_status','media_type','audio_url','audio_file_uri','cover_art_url','cover_file_uri','music_video_file_uri','music_video_youtube_id','music_video_youtube_ids','music_video_rights_confirmed_at','file_size','play_count','like_count','created_date','updated_date'];
export function ownedUploadRow(raw,uid){
 if(!uid||raw?.uploader_id!==uid||typeof raw.id!=='string'||!raw.id)return null;
 const {audio_file_uri,cover_file_uri,music_video_file_uri,audio_sha256,upload_request_id,...row}=raw;
 const result=Object.fromEntries(FIELDS.filter(k=>k in row&&!k.endsWith('_file_uri')).map(k=>[k,row[k]]));
 if(audio_file_uri||!row.audio_url||raw._private_audio){result._private_audio=true;result.audio_url='';}
 if(cover_file_uri)result._has_private_cover=true;
 if(music_video_file_uri||raw._has_music_video){result._has_music_video=true;result.music_video_url='';}
 return result;
}
export async function readOwnUploads(client,uid,{current=()=>true,progress=()=>{}}={}){
 const check=async()=>{
  const identity=await withReadTimeout(client.auth.me(),12000);
  if(!current()||!uid||identity?.id!==uid||identity.disabled||identity.is_blocked)throw Error('Your upload account changed.');
 };
 await check();
 let count=0;
 const rows=await readAllPages(async options=>{
  if(!current())throw Error('Your upload account changed.');
  const page=await client.entities.Track.filter({uploader_id:uid},{...options,limit:200,sort:'-created_date',fields:FIELDS});
  if(!current())throw Error('Your upload account changed.');
  count+=Array.isArray(page)?page.length:page?.items?.length||0;
  if(page?.has_more)progress(count);
  return page;
 });
 await check();
 const safe=rows.map(raw=>ownedUploadRow(raw,uid));
 if(safe.some(row=>!row))throw Error('Your upload list could not be verified.');
 return [...new Map(safe.map(row=>[row.id,row])).values()];
}
