import {FREE_SOCIAL_CAPTIONS,isFreeSocialCaption} from '../../../base44/shared/freeSocialCaption.js';
import './moments.css';
import './moment-lifetime.css';
import './moment-create-studio.css';
import './moment-format.css';
import './moment-story-composer.css';
import {useEffect,useRef,useState} from 'react';
import {Camera,Disc3,ImageIcon,LayoutGrid,Music2,Plus,Trash2,Loader2,Quote} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {usePlayer} from '@/context/PlayerContext';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import LyricSharePicker from '@/components/LyricSharePicker';
import {MOMENT_LYRIC_LIMIT,momentLyricSelection} from '@/lib/momentLyricSelection';
import TrackPickerSheet from '@/components/profile/TrackPickerSheet';
import {MOMENT_FORMATS,momentDraftReady} from '@/lib/momentFormats';
import {makeMomentCollage,MOMENT_PHOTOS,MOMENT_MEDIA} from '@/lib/momentCreateStudio';
import MomentMedia from './MomentMedia';
import MomentWaveform from './MomentWaveform';
import { PHOTO_AUTOPLAY } from './momentSwipePreferences';
import {momentsApi,momentError} from '@/lib/momentsApi';
const seconds=n=>`${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,'0')}`;
export default function MomentComposer({seedTrack,onClose,onPublished,artistId,defaultLifetime="keep"}){
 const [media,setMedia]=useState([]),[track,setTrack]=useState(seedTrack||null),[caption,setCaption]=useState(''),[start,setStart]=useState(0),[duration,setDuration]=useState(15),[musicVolume,setMusicVolume]=useState(.8),[originalVolume,setOriginalVolume]=useState(0),[rights,setRights]=useState(false),[picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState(''),[preview,setPreview]=useState(false);
 const [style,setStyle]=useState('artwork'),[excerpt,setExcerpt]=useState('');
 const [photoPicker,setPhotoPicker]=useState(null);
 const [photoAutoplay,setPhotoAutoplay]=useState('normal');
 const [lifetime,setLifetime]=useState(defaultLifetime==='24h'?'24h':'keep');
 const input=useRef(null),cameraInput=useRef(null),collageInput=useRef(null),musicButton=useRef(null),pickerReturn=useRef(null),live=useRef(true),mediaRef=useRef([]),lock=useRef(false),uploadCache=useRef(new Map()),requestId=useRef(crypto.randomUUID());const player=usePlayer();
 useEffect(()=>{live.current=true;return()=>{live.current=false;mediaRef.current.forEach(m=>URL.revokeObjectURL(m.url));};},[]);
 useEffect(()=>{mediaRef.current=media;},[media]);
 const video=media[0]?.type==='video',maxDuration=Math.max(3,Math.min(60,track?.duration_seconds||60,style==='media'&&video?media[0].duration:60));
 useEffect(()=>{setDuration(v=>Math.min(v,maxDuration));setStart(v=>Math.min(v,Math.max(0,(track?.duration_seconds||3600)-Math.min(duration,maxDuration))));},[maxDuration,track?.id,duration]);
 async function choose(files,collage=false){
  if(lock.current)return;setError('');setPreview(false);let selected=[...files];if(!selected.length)return;
  const isVideo=selected[0].type.startsWith('video/');
  if(collage&&(selected.length<2||selected.length>6||selected.some(file=>!MOMENT_PHOTOS.includes(file.type)||file.type==='image/gif'))){setError('Choose 2–6 JPG, PNG or WebP photos for a collage.');return;}
  if(selected.length>6||(isVideo&&selected.length!==1)||selected.some(f=>isVideo?!['video/mp4','video/quicktime','video/webm'].includes(f.type):!MOMENT_PHOTOS.includes(f.type))){setError('Choose one MP4, MOV or WebM video, or up to six JPG, PNG, WebP or GIF photos.');return;}
  if(selected.some(f=>f.size>(isVideo?100:10)*1024*1024)){setError(isVideo?'Choose a video under 100 MB.':'Choose photos under 10 MB each.');return;}
  lock.current=true;setBusy(true);let next=[];
  try{if(collage)selected=[await makeMomentCollage(selected)];for(const file of selected){const url=URL.createObjectURL(file);next.push({file,url,size:file.size,type:isVideo?'video':'image',duration:0});if(isVideo){const length=await new Promise((resolve,reject)=>{const el=document.createElement('video'),timer=setTimeout(()=>{el.removeAttribute('src');reject(Error('Video details could not load. Try an MP4 video.'));},15000);el.preload='metadata';el.onloadedmetadata=()=>{clearTimeout(timer);resolve(el.duration);el.removeAttribute('src');el.load();};el.onerror=()=>{clearTimeout(timer);reject(Error('This browser cannot read that video. Try an MP4 video.'));};el.src=url;});if(!Number.isFinite(length)||length<3||length>60.25)throw Error('Choose a video between 3 and 60 seconds.');next[0].duration=length;}}
   if(!live.current){next.forEach(m=>URL.revokeObjectURL(m.url));return;}mediaRef.current.forEach(m=>URL.revokeObjectURL(m.url));mediaRef.current=next;setMedia(next);setStyle('media');setStage('edit');setRights(false);requestId.current=crypto.randomUUID();uploadCache.current.clear();
  }catch(e){next.forEach(m=>URL.revokeObjectURL(m.url));if(live.current)setError(momentError(e));}finally{lock.current=false;if(live.current)setBusy(false);}
 }
 const [promotion,setPromotion]=useState(false);
 const [stage,setStage]=useState(seedTrack?'edit':'library'),[lyricPicker,setLyricPicker]=useState(false),[captionOpen,setCaptionOpen]=useState(false);
 const lyricFromSong=useRef(false),lyricReturn=useRef(null);
 function closeLyrics(){setLyricPicker(false);globalThis.requestAnimationFrame?.(()=>lyricReturn.current?.focus({preventScroll:true}));}
 function pickLyrics(event){
  lyricReturn.current=event?.currentTarget||null;setStyle('lyrics');setPreview(false);setStage('edit');
  if(track)setLyricPicker(true);else{lyricFromSong.current=true;openMusic();}
 }
 function setFormat(id){
  setPreview(false);setError('');setRights(false);setStyle(id);setStage('edit');
  if(id==='lyrics')pickLyrics();
  else if(id==='artwork'&&!track)openMusic();
 }
 function applyLyrics({lines,startMs,endMs}){
  const selection=momentLyricSelection(lines,startMs,endMs,track?.duration_seconds);
  if(!selection)return;
  setExcerpt(selection.excerpt);setPreview(false);setRights(false);setError('');
  if(selection.start!==undefined){setStart(selection.start);setDuration(selection.duration);}
  closeLyrics();
 }
 const ready=momentDraftReady({style,track,rights,files:media.length,excerpt});
 const canPromote=Boolean(artistId&&track?.uploader_id===artistId);
 async function publish(){
  if(lock.current||!ready||stage!=='review')return;lock.current=true;setBusy(true);setPreview(false);setError('');
  try{const uploaded=[];for(let i=0;i<(style==='media'?media.length:0);i++){setProgress(`Uploading ${i+1} of ${media.length}…`);const m=media[i];let saved=uploadCache.current.get(m.file);if(!saved||(lifetime==='24h'&&!saved.file_uri)||(lifetime==='keep'&&!saved.url)){const temporary=lifetime==='24h';const r=await base44.integrations.Core[temporary?'UploadPrivateFile':'UploadFile']({file:m.file});if(temporary?!r?.file_uri:!r?.file_url)throw Error('Your upload was not confirmed. Please retry.');saved=temporary?{file_uri:r.file_uri}:{url:r.file_url};uploadCache.current.set(m.file,saved);}uploaded.push({...saved,type:m.type,size:m.size,duration:m.duration,...(m.track?.id?{track_id:m.track.id}:{})});}
   setProgress('Publishing your moment…');const result=await momentsApi('publish',{lifetime,media:uploaded,caption,moment_style:style,lyric_excerpt:style==='lyrics'?excerpt:'',artist_promotion:canPromote&&promotion,photo_autoplay:photoAutoplay,track_id:track.id,clip_start:start,clip_duration:duration,music_volume:musicVolume,original_volume:originalVolume,rights_confirmed:rights,request_id:requestId.current});if(!result.post?.id)throw Error('Your post was not confirmed. Please retry.');if(live.current){window.dispatchEvent(new CustomEvent('moments:changed',{detail:{type:'published',post:result.post}}));onPublished(result.post);}
  }catch(e){if(live.current)setError(momentError(e));}finally{lock.current=false;if(live.current){setBusy(false);setProgress('');}}
 }
 const openMusic=()=>{pickerReturn.current=globalThis.document?.activeElement;setPreview(false);player.pausePlayback?.();setPhotoPicker(null);setPicker(true);};
 const closeMusic=()=>{lyricFromSong.current=false;setPhotoPicker(null);setPicker(false);globalThis.requestAnimationFrame?.(()=>{const target=pickerReturn.current?.isConnected?pickerReturn.current:musicButton.current;target?.focus({preventScroll:true});});};
 const draft={id:'draft-'+style+(media[0]?.url||'')+(track?.id||''),caption,media:style==='media'?media:[],track,moment_style:style,lyric_excerpt:excerpt,photo_autoplay:photoAutoplay,clip_start:start,clip_duration:duration,music_volume:musicVolume,original_volume:originalVolume};
 const focusCaption=()=>{setCaptionOpen(true);globalThis.requestAnimationFrame?.(()=>document.getElementById('moment-story-caption')?.focus());};
 const canReview=momentDraftReady({style,track,rights:true,files:media.length,excerpt});
 return <><Dialog open onOpenChange={open=>{if(!open&&!busy&&!picker&&!lyricPicker)onClose();}}>
 <DialogContent showClose={false} className="moment-composer moment-create-studio moment-composer-redesign moment-story-composer" data-stage={stage} onEscapeKeyDown={e=>{if(busy||picker||lyricPicker)e.preventDefault();}} onPointerDownOutside={e=>e.preventDefault()}>
  <DialogHeader className="moment-story-header"><button type="button" className="moment-story-back" aria-label={stage==='library'?'Close composer':'Back'} disabled={busy} onClick={()=>{setPreview(false);if(stage==='library')onClose();else setStage(stage==='review'?'edit':'library');}}>{stage==='library'?'×':'‹'}</button><DialogTitle>{stage==='library'?'New Moment':stage==='edit'?'Edit Moment':'Share Moment'}</DialogTitle><DialogDescription className="sr-only">Choose media, preview your Moment, then review before posting.</DialogDescription></DialogHeader>
  <div className="moment-compose-workspace">
   <input ref={input} type="file" className="hidden" accept={MOMENT_MEDIA} multiple disabled={busy} onChange={e=>{choose(e.target.files||[]);e.target.value='';}}/>
   <input ref={cameraInput} type="file" className="hidden" accept="image/*" capture="environment" disabled={busy} onChange={e=>{choose(e.target.files||[]);e.target.value='';}}/>
   <input ref={collageInput} type="file" className="hidden" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e=>{choose(e.target.files||[],true);e.target.value='';}}/>
   {stage==='library'?<section className="moment-create-start" aria-label="Choose what to post">
    <div className="moment-create-tiles">{MOMENT_FORMATS.filter(({id})=>id!=='media').map(({id,hint})=>{const Icon=id==='lyrics'?Quote:Music2;return <button key={id} type="button" disabled={busy} onClick={()=>setFormat(id)}><Icon size={23}/><strong>{id==='lyrics'?'Lyrics':'Music'}</strong><small>{hint}</small></button>})}
    <button type="button" disabled={busy} onClick={()=>collageInput.current?.click()}><LayoutGrid size={23}/><strong>Collage</strong><small>Combine photos</small></button></div>
    <div className="moment-gallery-header"><div><strong>Photos &amp; videos</strong><span>Only files you select appear here.</span></div><button type="button" disabled={busy} onClick={()=>input.current?.click()}>Select media</button></div>
    <div className="moment-create-grid"><button type="button" disabled={busy} onClick={()=>cameraInput.current?.click()}><Camera size={25}/>Camera</button><button type="button" disabled={busy} onClick={()=>input.current?.click()}><ImageIcon size={25}/>Browse files</button>
    {media.map((item,i)=><button key={item.url} className="moment-create-thumbnail" type="button" aria-label={'Preview selected media '+(i+1)} onClick={()=>{setStyle('media');setStage('edit');}}>{item.type==='image'?<img src={item.url} alt=""/>:<video src={item.url} muted preload="metadata"/>}</button>)}</div>
    {error&&<p className="moment-inline-message" role="alert">{error}</p>}
   </section>:<>
   <section className="moment-compose-media moment-story-preview" aria-label="Moment preview">
    {style==='media'&&!media.length?<button type="button" className="moment-upload-zone" disabled={busy} onClick={()=>input.current?.click()}><ImageIcon size={32}/><strong>Add a photo or video</strong><span>Choose from your device</span></button>:<MomentMedia key={draft.id} post={draft} active={stage==='edit'&&preview} onActive={setPreview} draftPreview card/>}
    {stage==='edit'&&<div className="moment-story-tools" aria-label="Edit Moment">
      <button type="button" aria-label="Caption" title="Caption" onClick={focusCaption}>Aa</button>
      <button type="button" ref={musicButton} aria-label="Choose music" title="Music" onClick={openMusic}><Music2 size={20}/></button>
      <button type="button" aria-label="Choose lyrics" title="Lyrics" onClick={pickLyrics}><Quote size={20}/></button>
    </div>}
    {stage==='edit'&&<button type="button" className="moment-story-canvas-caption" aria-label="Edit caption" onClick={focusCaption}>{caption.trim()||'Add a caption…'}</button>}
    {stage==='edit'&&captionOpen&&<div className="moment-story-caption-sheet">
      <textarea id="moment-story-caption" maxLength={1000} rows={3} value={caption} disabled={busy} placeholder="Say something about this Moment…" onChange={e=>setCaption(e.target.value)}/>
      <div><small>{caption.length} / 1,000</small><button type="button" onClick={()=>setCaptionOpen(false)}>Done</button></div>
    </div>}
   </section>
   {stage==='edit'&&error&&<p className="moment-inline-message" role="alert">{error}</p>}
   <section className="moment-compose-fields moment-story-edit-fields" aria-label="Soundtrack and posting options" hidden={stage!=='edit'}>
    <button type="button" ref={musicButton} className="moment-song-choice" disabled={busy} onClick={openMusic}><Music2 size={22}/><span><strong>{track?.title||'Choose a song'}</strong><small>{track?.artist||'Browse music on PUBLIC'}</small></span><Plus size={18}/></button>
    {panel==='media'&&<div className="moment-media-tools"><button type="button" disabled={busy} onClick={()=>setFormat('artwork')}><Disc3 size={15}/>Artwork</button><button type="button" disabled={busy} onClick={()=>input.current?.click()}><ImageIcon size={15}/>Photo or video</button><button type="button" disabled={busy} onClick={()=>collageInput.current?.click()}><LayoutGrid size={15}/>Collage</button>{!!media.length&&<button type="button" disabled={busy} onClick={()=>{setPreview(false);mediaRef.current.forEach(m=>URL.revokeObjectURL(m.url));mediaRef.current=[];setMedia([]);setStyle('artwork');setRights(false);}}><Trash2 size={15}/>Remove media</button>}</div>}
    {style==='lyrics'&&<div className="moment-lyric-controls"><button type="button" className="moment-story-action" disabled={busy} onClick={pickLyrics}><Quote size={17}/>{excerpt?'Change selected lyrics':'Pick from song lyrics'}</button><details><summary>Use your own excerpt</summary><label className="moment-caption-label"><span className="sr-only">Lyric excerpt</span><textarea rows={3} maxLength={MOMENT_LYRIC_LIMIT} value={excerpt} disabled={busy} placeholder="Up to four lines you have permission to share" onChange={event=>{setExcerpt(event.target.value);setRights(false);}}/><small>{excerpt.length} / {MOMENT_LYRIC_LIMIT}</small></label></details></div>}
    {track&&<details className="moment-sound-options"><summary>Trim &amp; mix<span>{seconds(start)} · {duration}s</span></summary><div className="moment-audio-editor">
     <MomentWaveform track={track} start={start} duration={duration} maxDuration={maxDuration} disabled={busy} onChange={(nextStart,nextDuration)=>{setPreview(false);setStart(nextStart);setDuration(nextDuration);}}/>
     <label>Music volume<input aria-label="Music volume" type="range" min="0" max="1" step=".05" value={musicVolume} disabled={busy} onChange={e=>setMusicVolume(Number(e.target.value))}/></label>
     {style==='media'&&video&&<label>Original video sound<input aria-label="Original video volume" type="range" min="0" max="1" step=".05" value={originalVolume} disabled={busy} onChange={e=>setOriginalVolume(Number(e.target.value))}/></label>}
    </div></details>}
    {style==='media'&&media.length>1&&<>
     <label className="moment-caption-label">Photo autoplay speed<select className="min-h-11 rounded-lg border bg-background px-3 text-sm" value={photoAutoplay} disabled={busy} onChange={e=>setPhotoAutoplay(e.target.value)}>{PHOTO_AUTOPLAY.map(({id,label})=><option key={id} value={id}>{label}</option>)}</select></label>
     <details className="moment-sound-options"><summary>Music for each photo<span>Optional</span></summary><div className="moment-photo-songs">{media.map((item,index)=><div key={item.url}><img src={item.url} alt=""/><button type="button" disabled={busy} onClick={event=>{pickerReturn.current=event.currentTarget;setPreview(false);player.pausePlayback?.();setPhotoPicker(index);setPicker(true);}}><strong>Photo {index+1}</strong><span>{item.track?.title||'Use the Moment song'}</span></button>{item.track&&<button type="button" disabled={busy} onClick={()=>{setPreview(false);setMedia(old=>old.map((row,i)=>i===index?{...row,track:null}:row));}}>Reset</button>}</div>)}</div></details>
    </>}
    <label className="moment-caption-label">Caption <textarea id="moment-story-caption" maxLength={1000} rows={2} value={caption} disabled={busy} placeholder="Say something about this Moment…" onChange={e=>setCaption(e.target.value)}/><small>{caption.length} / 1,000</small></label>
    {style==='artwork'&&<div className="moment-free-captions" role="group" aria-label="Ready-to-post captions">{FREE_SOCIAL_CAPTIONS.map(text=><button type="button" key={text} aria-pressed={caption===text} disabled={busy} onClick={()=>setCaption(caption===text?'':text)}>{text}</button>)}</div>}
    {error&&<p className="moment-inline-message" role="alert">{error}</p>}
   </section>
   {stage==='review'&&<section className="moment-compose-fields moment-story-review" aria-label="Review your Moment">
    <p className="moment-story-audience"><span>Posting to</span><strong>PUBLIC Moments</strong><small>This Moment will be public.</small></p>
    <p className="moment-credit-hint">{style==='artwork'&&(!caption.trim()||isFreeSocialCaption(caption.trim()))?'Reuses the song and artwork. No new upload or AI review; publishing can still use Base44 integration credits.':style==='media'?'Uploading new media and publishing may use Base44 integration credits.':'Lyrics and custom captions go through content review, which can use Base44 integration credits.'}</p>
    <fieldset className="moment-lifetime" disabled={busy}><legend>Visibility</legend><div><label data-selected={lifetime==='24h'}><input type="radio" name="moment-lifetime" value="24h" checked={lifetime==='24h'} onChange={()=>setLifetime('24h')}/><strong>24 hours</strong><span>Disappears automatically</span></label><label data-selected={lifetime==='keep'}><input type="radio" name="moment-lifetime" value="keep" checked={lifetime==='keep'} onChange={()=>setLifetime('keep')}/><strong>Keep on Moments</strong><span>Stays until removed</span></label></div></fieldset>
    {canPromote&&<label className="moment-rights"><input type="checkbox" checked={promotion} disabled={busy} onChange={e=>setPromotion(e.target.checked)}/><span>Post as an artist promotion</span></label>}
    <label className="moment-rights"><input type="checkbox" checked={rights} disabled={busy} onChange={e=>setRights(e.target.checked)}/><span>{style==='lyrics'?'I have permission to share this lyric excerpt.':style==='media'?'I have permission to share this media and any original audio.':'I have permission to share this Moment.'} My Moment will be public.</span></label>
    {error&&<p className="moment-inline-message" role="alert">{error}</p>}
   </section>}</>}
  </div>
  {stage!=='library'&&<footer className="moment-composer-footer moment-story-footer">{stage==='edit'?<button type="button" className="moment-primary" disabled={busy||!canReview} onClick={()=>{setPreview(false);setError('');setStage('review');}}>Review &amp; share</button>:<button type="button" className="moment-primary" disabled={busy||!ready} onClick={publish}>{busy?<Loader2 size={17} className="animate-spin"/>:null} {busy?(progress||'Preparing…'):'Share Moment'}</button>}</footer>}
 </DialogContent></Dialog>
 {picker&&<TrackPickerSheet momentMode title="Find your soundtrack." description="Choose a song from PUBLIC to bring your Moment to life." className="moment-track-picker" selectedIds={photoPicker===null?(track?[track.id]:[]):(media[photoPicker]?.track?[media[photoPicker].track.id]:[])} onClose={closeMusic} onToggle={async(id,song)=>{if(Number(song.duration_seconds)>0&&Number(song.duration_seconds)<3)throw Error("Choose a song longer than three seconds.");setError("");const chooseLyrics=photoPicker===null&&lyricFromSong.current;if(photoPicker===null){if(track?.id!==song.id){setExcerpt('');setRights(false);setStart(0);}setTrack(song);}else{setMedia(old=>old.map((item,i)=>i===photoPicker?{...item,track:song}:item));}closeMusic();if(chooseLyrics)setLyricPicker(true);}}/>}
 {lyricPicker&&track&&<LyricSharePicker key={track.id} track={track} moment maxChars={MOMENT_LYRIC_LIMIT} onClose={closeLyrics} onSelect={applyLyrics}/>}</>;
}