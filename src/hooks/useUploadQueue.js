import {useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {canUploadMusic} from '@/lib/creatorAccess';
import {deriveDefaultTitle,extractEmbeddedTitle,extractEmbeddedArtist,extractEmbeddedCover} from '@/lib/audio-utils';
import {hashAudioFile} from '@/lib/duplicateCheck';
export const MEDIA_ACCEPT='.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus,.mp4,.webm';
// The live Base44 uploader has different limits for audio and video.
const permanentUploadError=message=>Object.assign(Error(message),{retryable:false});
export function validateMediaFile(file){
 if(!file||!/\.(mp3|m4a|aac|wav|flac|ogg|opus|mp4|webm)$/i.test(file.name))throw permanentUploadError('Choose MP3, M4A, AAC, WAV, FLAC, Ogg, Opus, MP4 or WebM.');
 const video=/\.(mp4|webm)$/i.test(file.name),limit=video?100:50;
 if(!Number.isFinite(file.size)||file.size<=0||file.size>limit*1024*1024)throw permanentUploadError(`Choose a non-empty ${video?'video':'audio'} file up to ${limit} MB.`);
 return video?'video':'audio';
}
export async function inspectMedia(file){
 const media_type=validateMediaFile(file);
 return new Promise((resolve,reject)=>{
  const media=document.createElement(media_type==='video'?'video':'audio'),url=URL.createObjectURL(file);
  let settled=false;
  const timer=setTimeout(()=>finish(permanentUploadError('This browser could not decode the file. Try MP3, WAV or MP4 (AAC/H.264).')),15000);
  function finish(error){
   if(settled)return;settled=true;clearTimeout(timer);
   const duration=media.duration;
   media.onloadedmetadata=null;media.onerror=null;
   media.removeAttribute('src');media.load();URL.revokeObjectURL(url);
   error?reject(error):resolve({duration_seconds:Number.isFinite(duration)?duration:0,media_type});
  }
  media.preload='metadata';media.onloadedmetadata=()=>finish();
  media.onerror=()=>finish(permanentUploadError('This file uses a codec your browser cannot play. Try MP3, WAV or MP4 (AAC/H.264).'));media.src=url;
 });
}
export function useUploadQueue({user}){
 const [items,setItems]=useState([]),live=useRef([]),generation=useRef(0),active=useRef(new Set()),owner=useRef(user.id),queueOwner=useRef(user.id);owner.current=user.id;
 const update=fn=>{live.current=fn(live.current);setItems(live.current);};
 const patch=(id,values)=>update(rows=>rows.map(t=>t.id===id?{...t,...values}:t));
 useEffect(()=>{generation.current++;active.current.clear();live.current=[];queueOwner.current=user.id;setItems([]);},[user.id]);
 async function uploadOne(item,epoch=generation.current){
  if(queueOwner.current!==user.id||owner.current!==user.id||active.current.has(item.id)||item.status==='done'||!canUploadMusic(user))return;
  const account=user.id;active.current.add(item.id);const valid=()=>epoch===generation.current&&owner.current===account;
  const change=data=>{Object.assign(item,data);if(valid())patch(item.id,data);};
  try{
   change({status:'processing',progress:5,error:'',feedback:'Checking file'});
   const meta=await inspectMedia(item.file);if(!valid())return;
   const checksum=item.checksum||await hashAudioFile(item.file);if(!valid())return;change({checksum,progress:15,feedback:'Reading metadata'});
   if(!item.title){const [title,artist]=await Promise.all([extractEmbeddedTitle(item.file).catch(()=>''),extractEmbeddedArtist(item.file).catch(()=>'')]);if(!valid())return;change({title:title||deriveDefaultTitle(item.file.name),artist:artist||'Unknown artist'});}
   if(!item.audioUri){change({status:'uploading',progress:25,feedback:'Transferring private file'});const result=await base44.integrations.Core.UploadPrivateFile({file:item.file});if(!valid())return;if(!result?.file_uri)throw Error('The private file did not upload. Please retry.');change({audioUri:result.file_uri,progress:65});}
   // Embedded artwork is optional. Once audio is safely transferred, a failed
   // artwork transfer must not prevent saving the listener's own media.
   if(!item.coverUri&&!item.coverAttempted){
    const embedded=await extractEmbeddedCover(item.file).catch(()=>null);if(!valid())return;
    if(embedded instanceof Blob&&embedded.size>0&&embedded.size<=10*1024*1024){
     try{const art=await base44.integrations.Core.UploadPrivateFile({file:new File([embedded],'artwork.jpg',{type:embedded.type||'image/jpeg'})});if(!valid())return;if(art?.file_uri)change({coverUri:art.file_uri});else change({coverUnavailable:true});}
     catch{if(!valid())return;change({coverUnavailable:true});}
    }
    change({coverAttempted:true});
   }
   if(!valid())return;change({status:'saving',progress:85,feedback:'Saving to your library'});
   const track=await base44.entities.Track.create({title:item.title,artist:item.artist,genre:'Other',...meta,audio_file_uri:item.audioUri,...(item.coverUri?{cover_file_uri:item.coverUri}:{}),...(meta.media_type==='video'?{music_video_file_uri:item.audioUri,video_rights_confirmed:true}:{}),rights_confirmed:true,audio_sha256:checksum,upload_request_id:item.requestId});
   if(!valid())return;change({track,status:'done',progress:100,releaseStatus:'private',feedback:item.coverUnavailable?'Saved privately · artwork not imported':'Saved privately'});window.dispatchEvent(new Event('library:changed'));
  }catch(e){const status=Number(e?.response?.status??e?.status),message=e?.response?.data?.error||e?.message||'Upload failed';const detail=[message,e?.code,e?.response?.data?.code].filter(Boolean).join(' ');const retryable=e?.retryable!==false&&(!Number.isFinite(status)||status===408||status>=500)&&!/integration[ _-]credits?|credits_exhausted|quota exhausted/i.test(detail);change({status:'error',retryable,error:message,feedback:message});}finally{active.current.delete(item.id);}
 }
 async function addFiles(files,{rightsConfirmed=false}={}){
  if(queueOwner.current!==user.id||owner.current!==user.id)throw Error('Account changed. Choose your media again.');
  if(!canUploadMusic(user)||!rightsConfirmed)throw Error('Sign in and confirm you have permission to store these files.');
  const epoch=generation.current,batch=[];
  for(const file of Array.from(files)){if(live.current.some(t=>t.file?.name===file.name&&t.file?.size===file.size&&t.file?.lastModified===file.lastModified))continue;const id=crypto.randomUUID();batch.push({id,requestId:id,file,status:'queued',progress:0});}
  update(rows=>[...rows,...batch]);let cursor=0;await Promise.all(Array.from({length:Math.min(2,batch.length)},async()=>{while(epoch===generation.current&&cursor<batch.length)await uploadOne(batch[cursor++],epoch);}));
 }
 const visibleItems=queueOwner.current===user.id?items:[];
 return {items:visibleItems,addFiles,uploadOne,retry:id=>{const item=live.current.find(t=>t.id===id);if(item&&item.retryable!==false)return uploadOne(item);},patch,remove:id=>update(rows=>rows.filter(t=>t.id!==id||active.current.has(id))),clearSettled:()=>update(rows=>rows.filter(t=>t.status!=='done')),uploadedCount:visibleItems.filter(t=>t.status==='done').length};
}
