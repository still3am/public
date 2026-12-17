import './moments.css';
import './moment-lifetime.css';
import './moment-create-studio.css';
import {useEffect,useRef,useState} from 'react';
import {Camera,Music2,Plus,Trash2,Loader2} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {usePlayer} from '@/context/PlayerContext';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import TrackPickerSheet from '@/components/profile/TrackPickerSheet';
import MomentCreateChoices from './MomentCreateChoices';
import {makeMomentCollage,MOMENT_PHOTOS,MOMENT_MEDIA} from '@/lib/momentCreateStudio';
import MomentMedia from './MomentMedia';
import MomentWaveform from './MomentWaveform';
import { PHOTO_AUTOPLAY } from './momentSwipePreferences';
import {momentsApi,momentError} from '@/lib/momentsApi';
const seconds=n=>`${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,'0')}`;
export default function MomentComposer({seedTrack,onClose,onPublished,artistId,defaultLifetime="keep"}){
 const [media,setMedia]=useState([]),[track,setTrack]=useState(seedTrack||null),[caption,setCaption]=useState(''),[start,setStart]=useState(0),[duration,setDuration]=useState(15),[musicVolume,setMusicVolume]=useState(.8),[originalVolume,setOriginalVolume]=useState(0),[rights,setRights]=useState(false),[picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState(''),[preview,setPreview]=useState(false);
 const [photoPicker,setPhotoPicker]=useState(null);
 const [photoAutoplay,setPhotoAutoplay]=useState('normal');
 const [lifetime,setLifetime]=useState(defaultLifetime==='24h'?'24h':'keep');
 const input=useRef(null),cameraInput=useRef(null),collageInput=useRef(null),musicButton=useRef(null),pickerReturn=useRef(null),live=useRef(true),mediaRef=useRef([]),lock=useRef(false),uploadCache=useRef(new Map()),requestId=useRef(crypto.randomUUID());const player=usePlayer();
 useEffect(()=>{live.current=true;return()=>{live.current=false;mediaRef.current.forEach(m=>URL.revokeObjectURL(m.url));};},[]);
 useEffect(()=>{mediaRef.current=media;},[media]);
 const video=media[0]?.type==='video',maxDuration=Math.max(3,Math.min(60,track?.duration_seconds||60,video?media[0].duration:60));
 useEffect(()=>{setDuration(v=>Math.min(v,maxDuration));setStart(v=>Math.min(v,Math.max(0,(track?.duration_seconds||3600)-Math.min(duration,maxDuration))));},[maxDuration,track?.id,duration]);
 async function choose(files,collage=false){
  if(lock.current)return;setError('');setPreview(false);let selected=[...files];if(!selected.length)return;
  const isVideo=selected[0].type.startsWith('video/');
  if(collage&&(selected.length<2||selected.length>6||selected.some(file=>!MOMENT_PHOTOS.includes(file.type)||file.type==='image/gif'))){setError('Choose 2–6 JPG, PNG or WebP photos for a collage.');return;}
  if(selected.length>6||(isVideo&&selected.length!==1)||selected.some(f=>isVideo?!['video/mp4','video/quicktime','video/webm'].includes(f.type):!MOMENT_PHOTOS.includes(f.type))){setError('Choose one MP4, MOV or WebM video, or up to six JPG, PNG, WebP or GIF photos.');return;}
  if(selected.some(f=>f.size>(isVideo?100:10)*1024*1024)){setError(isVideo?'Choose a video under 100 MB.':'Choose photos under 10 MB each.');return;}
  lock.current=true;setBusy(true);let next=[];
  try{if(collage)selected=[await makeMomentCollage(selected)];for(const file of selected){const url=URL.createObjectURL(file);next.push({file,url,size:file.size,type:isVideo?'video':'image',duration:0});if(isVideo){const length=await new Promise((resolve,reject)=>{const el=document.createElement('video'),timer=setTimeout(()=>{el.removeAttribute('src');reject(Error('Video details could not load. Try an MP4 video.'));},15000);el.preload='metadata';el.onloadedmetadata=()=>{clearTimeout(timer);resolve(el.duration);el.removeAttribute('src');el.load();};el.onerror=()=>{clearTimeout(timer);reject(Error('This browser cannot read that video. Try an MP4 video.'));};el.src=url;});if(!Number.isFinite(length)||length<3||length>60.25)throw Error('Choose a video between 3 and 60 seconds.');next[0].duration=length;}}
   if(!live.current){next.forEach(m=>URL.revokeObjectURL(m.url));return;}mediaRef.current.forEach(m=>URL.revokeObjectURL(m.url));mediaRef.current=next;setMedia(next);requestId.current=crypto.randomUUID();uploadCache.current.clear();
  }catch(e){next.forEach(m=>URL.revokeObjectURL(m.url));if(live.current)setError(momentError(e));}finally{lock.current=false;if(live.current)setBusy(false);}
 }
 const [promotion,setPromotion]=useState(false);
 const canPromote=Boolean(artistId&&track?.uploader_id===artistId);
 async function publish(){
  if(lock.current||!media.length||!track||!rights)return;lock.current=true;setBusy(true);setPreview(false);setError('');
  try{const uploaded=[];for(let i=0;i<media.length;i++){setProgress(`Uploading ${i+1} of ${media.length}…`);const m=media[i];let saved=uploadCache.current.get(m.file);if(!saved||(lifetime==='24h'&&!saved.file_uri)||(lifetime==='keep'&&!saved.url)){const temporary=lifetime==='24h';const r=await base44.integrations.Core[temporary?'UploadPrivateFile':'UploadFile']({file:m.file});if(temporary?!r?.file_uri:!r?.file_url)throw Error('Your upload was not confirmed. Please retry.');saved=temporary?{file_uri:r.file_uri}:{url:r.file_url};uploadCache.current.set(m.file,saved);}uploaded.push({...saved,type:m.type,size:m.size,duration:m.duration,...(m.track?.id?{track_id:m.track.id}:{})});}
   setProgress('Publishing your moment…');const result=await momentsApi('publish',{lifetime,media:uploaded,caption,artist_promotion:canPromote&&promotion,photo_autoplay:photoAutoplay,track_id:track.id,clip_start:start,clip_duration:duration,music_volume:musicVolume,original_volume:originalVolume,rights_confirmed:rights,request_id:requestId.current});if(!result.post?.id)throw Error('Your post was not confirmed. Please retry.');if(live.current){window.dispatchEvent(new CustomEvent('moments:changed',{detail:{type:'published',post:result.post}}));onPublished(result.post);}
  }catch(e){if(live.current)setError(momentError(e));}finally{lock.current=false;if(live.current){setBusy(false);setProgress('');}}
 }
 const openMusic=()=>{pickerReturn.current=globalThis.document?.activeElement;setPreview(false);player.pausePlayback?.();setPhotoPicker(null);setPicker(true);};
 const closeMusic=()=>{setPhotoPicker(null);setPicker(false);globalThis.requestAnimationFrame?.(()=>{const target=pickerReturn.current?.isConnected?pickerReturn.current:musicButton.current;target?.focus({preventScroll:true});});};
 const draft={id:'draft-'+(media[0]?.url||'')+(track?.id||''),caption,media,track,photo_autoplay:photoAutoplay,clip_start:start,clip_duration:duration,music_volume:musicVolume,original_volume:originalVolume};
 return <><Dialog open onOpenChange={open=>{if(!open&&!busy&&!picker)onClose();}}><DialogContent className="moment-composer moment-create-studio" onEscapeKeyDown={e=>{if(busy||picker)e.preventDefault();}} onPointerDownOutside={e=>{if(busy||picker)e.preventDefault();}}><DialogHeader><p className="moments-eyebrow">YOUR LIFE. YOUR SOUND.</p><DialogTitle>Add to Moment</DialogTitle><DialogDescription>A little of your world, with a song that says it.</DialogDescription></DialogHeader>
  <div className="moment-compose-workspace"><MomentCreateChoices media={media} track={track} busy={busy} onBrowse={()=>input.current?.click()} onCamera={()=>cameraInput.current?.click()} onCollage={()=>collageInput.current?.click()} onMusic={openMusic}/><section className="moment-compose-media" aria-label="Moment photos or video"><div className="moment-compose-step"><span>01</span>Your moment</div>
  <input ref={input} type="file" className="hidden" accept={MOMENT_MEDIA} multiple disabled={busy} onChange={e=>{choose(e.target.files||[]);e.target.value='';}}/>
  <input ref={cameraInput} type="file" className="hidden" accept="image/*" capture="environment" disabled={busy} onChange={e=>{choose(e.target.files||[]);e.target.value='';}}/>
  <input ref={collageInput} type="file" className="hidden" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e=>{choose(e.target.files||[],true);e.target.value='';}}/>
  {!media.length?<button type="button" className="moment-upload-zone" disabled={busy} onClick={()=>input.current?.click()}><Camera size={32}/><strong>Add photos or a video</strong><span>Up to 6 photos, or a video up to 60 seconds</span></button>:<><MomentMedia key={draft.id} post={draft} active={preview} onActive={setPreview} draftPreview/><div className="moment-composer-media-actions"><button type="button" disabled={busy} onClick={()=>input.current?.click()}>Change media</button><button type="button" disabled={busy} onClick={()=>{setPreview(false);media.forEach(m=>URL.revokeObjectURL(m.url));mediaRef.current=[];setMedia([]);}}><Trash2 size={15}/>Remove</button></div></>}
  </section><section className="moment-compose-fields" aria-label="Moment soundtrack and caption"><div className="moment-compose-step"><span>02</span>Your soundtrack</div>
  <button type="button" ref={musicButton} className="moment-song-choice" disabled={busy} onClick={openMusic}><Music2 size={22}/><span><strong>{track?.title||'Choose your song'}</strong><small>{track?.artist||'Find a song on PUBLIC'}</small></span><Plus size={18}/></button>
  {media.length>1&&<label className="moment-caption-label">
    Photo autoplay speed
    <select className="min-h-11 rounded-lg border bg-background px-3 text-sm" value={photoAutoplay} disabled={busy} onChange={(event)=>setPhotoAutoplay(event.target.value)}>
      {PHOTO_AUTOPLAY.map(({id,label,delay})=><option key={id} value={id}>{label}{delay?' · '+delay/1000+' seconds per photo':''}</option>)}
    </select>
    <small>Controls how your photos advance for viewers. They can still swipe manually.</small>
  </label>}
  {media.length>1&&<details className="moment-sound-options"><summary>Photo songs<span>Optional</span></summary><div className="moment-photo-songs">
    {media.map((item,index)=><div key={item.url}>
      <img src={item.url} alt="" />
      <button type="button" disabled={busy} onClick={(event)=>{pickerReturn.current=event.currentTarget;setPreview(false);player.pausePlayback?.();setPhotoPicker(index);setPicker(true);}}>
        <strong>Photo {index+1}</strong><span>{item.track?.title||'Use the Moment song'}</span>
      </button>
      {item.track&&<button type="button" disabled={busy} aria-label={'Use Moment song for photo '+(index+1)} onClick={()=>{setPreview(false);setMedia(old=>old.map((row,i)=>i===index?{...row,track:null}:row));}}>Reset</button>}
    </div>)}
  </div></details>}
  {track&&<details className="moment-sound-options"><summary>Trim & mix<span>{seconds(start)} · {duration}s</span></summary><div className="moment-audio-editor"><MomentWaveform track={track} start={start} duration={duration} maxDuration={maxDuration} disabled={busy} onChange={(nextStart,nextDuration)=>{setPreview(false);setStart(nextStart);setDuration(nextDuration);}} />
  {media.length>0&&<p className="moment-waveform-hint">Tap play on your preview to hear the selected clip with your media.</p>}<label>Music volume <input aria-label="Music volume" type="range" min="0" max="1" step=".05" value={musicVolume} disabled={busy} onChange={e=>setMusicVolume(Number(e.target.value))}/></label>{video&&<label>Original video sound<input aria-label="Original video volume" type="range" min="0" max="1" step=".05" value={originalVolume} disabled={busy} onChange={e=>setOriginalVolume(Number(e.target.value))}/></label>}</div></details>}
  <fieldset className="moment-lifetime" disabled={busy}><legend>How long should it stay?</legend><div><label data-selected={lifetime==='keep'}><input type="radio" name="moment-lifetime" value="keep" checked={lifetime==='keep'} onChange={()=>setLifetime('keep')}/><strong>Keep on Moments</strong><span>Stays until you remove it</span></label><label data-selected={lifetime==='24h'}><input type="radio" name="moment-lifetime" value="24h" checked={lifetime==='24h'} onChange={()=>setLifetime('24h')}/><strong>24 hours</strong><span>Disappears automatically</span></label></div><p>{lifetime==='24h'?'Your post, comments and shared links stop opening 24 hours after posting.':'Your post stays on Moments. It appears in Home bubbles for its first 24 hours.'}</p></fieldset>
  <label className="moment-caption-label">Caption<textarea placeholder="What does this moment sound like?" maxLength={1000} rows={3} value={caption} disabled={busy} onChange={e=>setCaption(e.target.value)}/><small>{caption.length} / 1,000</small></label>
  {canPromote&&<label className="moment-rights"><input type="checkbox" checked={promotion} disabled={busy} onChange={event=>setPromotion(event.target.checked)}/><span>Post as an artist promotion with a Play button</span></label>}
  <label className="moment-rights"><input type="checkbox" checked={rights} disabled={busy} onChange={e=>setRights(e.target.checked)}/><span>I can share this media and any original audio. My moment will be public.</span></label>
  {error&&<p className="moment-inline-message" role="alert">{error}</p>}
  </section></div><footer className="moment-composer-footer"><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="moment-primary" disabled={busy||!media.length||!track||!rights} onClick={publish}>{busy?<Loader2 size={17} className="animate-spin"/>:<Plus size={17}/>} {busy?(progress||'Preparing…'):'Post moment'}</button></footer>
 </DialogContent></Dialog>
  {picker&&<TrackPickerSheet momentMode title="Find your soundtrack." description="Choose a song from PUBLIC to bring your moment to life." className="moment-track-picker" selectedIds={photoPicker===null?(track?[track.id]:[]):(media[photoPicker]?.track?[media[photoPicker].track.id]:[])} onClose={closeMusic} onToggle={async(id,song)=>{if(Number(song.duration_seconds)>0&&Number(song.duration_seconds)<3)throw Error("Choose a song longer than three seconds.");setError("");if(photoPicker===null){setTrack(song);setStart(0);}else{setMedia(old=>old.map((item,i)=>i===photoPicker?{...item,track:song}:item));}closeMusic();}}/>}
 </>;
}
