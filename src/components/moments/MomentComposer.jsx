import {isFreeSocialCaption} from '../../../base44/shared/freeSocialCaption.js';
import './moments.css';
import './moment-lifetime.css';
import './moment-create-studio.css';
import './moment-format.css';
import './moment-story-composer.css';
import './moment-editor-polish.css';
import './moment-editor-panels.css';
import {useEffect,useRef,useState} from 'react';
import {Camera,ImageIcon,LayoutGrid,Music2,Loader2,Quote,SlidersHorizontal,Disc3,Waves,Bookmark,ChevronLeft,ChevronRight,Maximize2,Type,Check} from 'lucide-react';
import {base44} from '@/api/base44Client';
import {usePlayer} from '@/context/PlayerContext';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import LyricSharePicker from '@/components/LyricSharePicker';
import {MOMENT_LYRIC_LIMIT,momentLyricSelection} from '@/lib/momentLyricSelection';
import TrackPickerSheet from '@/components/profile/TrackPickerSheet';
import {MOMENT_FORMATS,momentDraftReady} from '@/lib/momentFormats';
import {makeMomentCollage,MOMENT_PHOTOS,MOMENT_MEDIA,prepareMomentPhoto,MOMENT_COLLAGE_LAYOUTS,nudgeMomentPhoto} from '@/lib/momentCreateStudio';
import MomentMedia from './MomentMedia';
import { PHOTO_AUTOPLAY } from './momentSwipePreferences';
import {momentsApi,momentError} from '@/lib/momentsApi';
import {getMomentDraft,keepMomentDraft,forgetMomentDraft,isCurrentMomentOwner} from '@/lib/momentDrafts';
const time=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
function MomentPanelHeader({title,detail,icon:Icon,onClose}){
 return <header className="moment-quick-heading moment-panel-heading"><span className="moment-panel-icon"><Icon size={19} aria-hidden="true"/></span><div><strong>{title}</strong>{detail&&<small>{detail}</small>}</div><button type="button" className="moment-panel-done" onClick={onClose}><Check size={15} aria-hidden="true"/>Done</button></header>;
}
const LYRIC_LOOKS=[{id:'bold',label:'Bold'},{id:'classic',label:'Classic'},{id:'minimal',label:'Minimal'}];
export default function MomentComposer({seedTrack,onClose,onPublished,artistId,draftOwner,resume=false,defaultLifetime="keep"}){
 const [media,setMedia]=useState([]),[track,setTrack]=useState(seedTrack||null),[caption,setCaption]=useState(''),[start,setStart]=useState(0),[duration,setDuration]=useState(15),[musicVolume,setMusicVolume]=useState(.8),[originalVolume,setOriginalVolume]=useState(0),[rights,setRights]=useState(false),[picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[error,setError]=useState(''),[preview,setPreview]=useState(false);
 const [style,setStyle]=useState('artwork'),[excerpt,setExcerpt]=useState('');
 const [photoPicker,setPhotoPicker]=useState(null);
 const [photoAutoplay,setPhotoAutoplay]=useState('normal');
 const [lifetime,setLifetime]=useState(defaultLifetime==='24h'?'24h':'keep');
 const input=useRef(null),cameraInput=useRef(null),collageInput=useRef(null),musicButton=useRef(null),pickerReturn=useRef(null),live=useRef(true),mediaRef=useRef([]),lock=useRef(false),uploadCache=useRef(new Map()),requestId=useRef(crypto.randomUUID());const player=usePlayer();
 useEffect(()=>{live.current=true;return()=>{live.current=false;mediaRef.current.forEach(m=>URL.revokeObjectURL(m.url));};},[]);
 useEffect(()=>{mediaRef.current=media;},[media]);
 const video=media[0]?.type==='video',songLength=Math.max(3,Number(track?.duration_seconds)||60);
 const maxDuration=Math.max(3,Math.floor(Math.min(60,songLength,style==='media'&&video?media[0].duration:60)*10)/10), maxStart=Math.max(0,Math.floor((songLength-duration)*10)/10);
 useEffect(()=>{setDuration(v=>Math.min(v,maxDuration));setStart(v=>Math.min(v,Math.max(0,songLength-Math.min(duration,maxDuration))));},[maxDuration,songLength,track?.id,duration]);
 async function choose(files,collage=false,editNow=stage==='edit'){
  if(lock.current)return;setError('');setPreview(false);let selected=[...files];if(!selected.length)return;
  const isVideo=selected[0].type.startsWith('video/');
  const heic=f=>/^image\/hei[cf](?:-sequence)?$/i.test(f.type)||(!f.type&&/\.hei[cf]$/i.test(f.name));
  const photo=f=>MOMENT_PHOTOS.includes(f.type)||heic(f);
  if(collage&&(selected.length<2||selected.length>6||selected.some(file=>!photo(file)||file.type==='image/gif'))){setError('Choose 2–6 JPEG, HEIC, PNG or WebP photos for a collage.');return;}
  if(selected.length>6||(isVideo&&selected.length!==1)||selected.some(f=>isVideo?!['video/mp4','video/quicktime','video/webm'].includes(f.type):!photo(f))){setError('Choose one MP4, MOV or WebM video, or up to six JPEG, HEIC, PNG, WebP or GIF photos.');return;}
  if(selected.some(f=>f.size>(isVideo?100:10)*1024*1024)){setError(isVideo?'Choose a video under 100 MB.':'Choose photos under 10 MB each.');return;}
  lock.current=true;setBusy(true);let next=[],originals=[];
  try{for(let i=0;i<selected.length;i++){if(heic(selected[i]))selected[i]=await prepareMomentPhoto(selected[i]);if(!live.current)return;}if(collage){originals=selected;selected=[await makeMomentCollage(originals,'grid')];}for(const file of selected){const url=URL.createObjectURL(file);next.push({file,url,size:file.size,type:isVideo?'video':'image',duration:0});if(isVideo){const length=await new Promise((resolve,reject)=>{const el=document.createElement('video'),timer=setTimeout(()=>{el.removeAttribute('src');reject(Error('Video details could not load. Try an MP4 video.'));},15000);el.preload='metadata';el.onloadedmetadata=()=>{clearTimeout(timer);resolve(el.duration);el.removeAttribute('src');el.load();};el.onerror=()=>{clearTimeout(timer);reject(Error('This browser cannot read that video. Try an MP4 video.'));};el.src=url;});if(!Number.isFinite(length)||length<3||length>60.25)throw Error('Choose a video between 3 and 60 seconds.');next[0].duration=length;}}
   if(!live.current){next.forEach(m=>URL.revokeObjectURL(m.url));return;}mediaRef.current.forEach(m=>URL.revokeObjectURL(m.url));mediaRef.current=next;setMedia(next);collageFiles.current=originals;setLayout(collage?'grid':'');setStyle('media');setStage(editNow||collage?'edit':'library');setPanel(collage?'media':'');setMusicVolume(.8);setOriginalVolume(0);setRights(false);requestId.current=crypto.randomUUID();uploadCache.current.clear();
  }catch(e){next.forEach(m=>URL.revokeObjectURL(m.url));if(live.current)setError(momentError(e));}finally{lock.current=false;if(live.current)setBusy(false);}
 }
 const [promotion,setPromotion]=useState(false);
 const [stage,setStage]=useState(seedTrack?'edit':'library'),[lyricPicker,setLyricPicker]=useState(false),[captionOpen,setCaptionOpen]=useState(false);
 const lyricFromSong=useRef(false),lyricReturn=useRef(null);
 const [panel,setPanel]=useState('');
 const [flow,setFlow]=useState(true),[lyricStyle,setLyricStyle]=useState('bold'),[layout,setLayout]=useState('');
 const collageFiles=useRef([]);
 const [exitMode,setExitMode]=useState('');
 const savedDraftId=useRef(null);
 const resumeTried=useRef(false);
 const hasWork=!!(media.length||track||caption.trim()||excerpt.trim());
 const savedDraft=getMomentDraft(draftOwner);
 const replacingDraft=!!(savedDraft&&savedDraft.requestId!==savedDraftId.current);
 const workspace=useRef(null),captionTrigger=useRef(null),captionField=useRef(null);
 function closeLyrics(showOptions=true){setLyricPicker(false);if(showOptions)setPanel('lyrics');globalThis.requestAnimationFrame?.(()=>lyricReturn.current?.focus({preventScroll:true}));}
 function pickLyrics(event){
  lyricReturn.current=event?.currentTarget||null;setStyle('lyrics');setPanel('');if(musicVolume===0)setMusicVolume(.8);setOriginalVolume(0);setPreview(false);setStage('edit');
  if(track)setLyricPicker(true);else{lyricFromSong.current=true;openMusic();}
 }
 function setFormat(id){
  setPreview(false);setError('');setRights(false);setStyle(id);setStage('edit');setPanel('');
  if(id!=='media'){if(musicVolume===0)setMusicVolume(.8);setOriginalVolume(0);}
  if(id==='lyrics')pickLyrics();
  else if(id==='artwork'&&!track)openMusic();
 }
 function applyLyrics({lines,startMs,endMs}){
  const selection=momentLyricSelection(lines,startMs,endMs,track?.duration_seconds);
  if(!selection)return;
  setExcerpt(selection.excerpt);setPreview(false);setRights(false);setError('');
  if(selection.start!==undefined){setStart(selection.start);setDuration(selection.duration);}
  closeLyrics(false);setPanel('lyrics');
 }
 const ready=momentDraftReady({style,track,rights,files:media.length,excerpt});
 const canPromote=Boolean(artistId&&track?.uploader_id===artistId);
 async function publish(){
  const stillCurrent=()=>live.current&&(!draftOwner||isCurrentMomentOwner(draftOwner));
  if(lock.current||!ready||stage!=='review'||!stillCurrent())return;lock.current=true;setBusy(true);setPreview(false);setError('');
  try{const uploaded=[];for(let i=0;i<(style==='media'?media.length:0);i++){if(!stillCurrent())return;setProgress(`Uploading ${i+1} of ${media.length}…`);const m=media[i];let saved=uploadCache.current.get(m.file);if(!saved||(lifetime==='24h'&&!saved.file_uri)||(lifetime==='keep'&&!saved.url)){const temporary=lifetime==='24h';const r=await base44.integrations.Core[temporary?'UploadPrivateFile':'UploadFile']({file:m.file});if(temporary?!r?.file_uri:!r?.file_url)throw Error('Your upload was not confirmed. Please retry.');saved=temporary?{file_uri:r.file_uri}:{url:r.file_url};uploadCache.current.set(m.file,saved);}uploaded.push({...saved,type:m.type,size:m.size,duration:m.duration,...(m.track?.id?{track_id:m.track.id}:{})});}
   if(!stillCurrent())return;setProgress('Publishing your moment…');const result=await momentsApi('publish',{lifetime,media:uploaded,caption,moment_style:style,lyric_excerpt:style==='lyrics'?excerpt:'',...(style==='lyrics'?{lyric_style:lyricStyle}:{}),flow_enabled:flow,artist_promotion:canPromote&&promotion,photo_autoplay:photoAutoplay,track_id:track.id,clip_start:start,clip_duration:duration,music_volume:musicVolume,original_volume:originalVolume,rights_confirmed:rights,request_id:requestId.current});if(!result.post?.id)throw Error('Your post was not confirmed. Please retry.');if(stillCurrent()){forgetMomentDraft(draftOwner,savedDraftId.current);window.dispatchEvent(new CustomEvent('moments:changed',{detail:{type:'published',post:result.post}}));onPublished(result.post);}
  }catch(e){if(live.current)setError(momentError(e));}finally{lock.current=false;if(live.current){setBusy(false);setProgress('');}}
 }
 const openMusic=()=>{pickerReturn.current=globalThis.document?.activeElement;setPreview(false);player.pausePlayback?.();setPhotoPicker(null);setPicker(true);};
 const closeMusic=()=>{lyricFromSong.current=false;setPhotoPicker(null);setPicker(false);globalThis.requestAnimationFrame?.(()=>{const target=pickerReturn.current?.isConnected?pickerReturn.current:musicButton.current;target?.focus({preventScroll:true});});};
 const draft={id:'draft-'+style+(media[0]?.url||'')+(track?.id||''),caption,media:style==='media'?media:[],track,moment_style:style,lyric_excerpt:excerpt,lyric_style:lyricStyle,flow_enabled:flow,photo_autoplay:photoAutoplay,clip_start:start,clip_duration:duration,music_volume:musicVolume,original_volume:originalVolume};
 const focusCaption=event=>{captionTrigger.current=event.currentTarget;setPanel('');setCaptionOpen(true);};
 const closeCaption=()=>{setCaptionOpen(false);captionTrigger.current?.focus({preventScroll:true});};
 useEffect(()=>{
  if(!captionOpen)return;
  captionField.current?.focus({preventScroll:true});
  const view=window.visualViewport,node=workspace.current;
  if(!view||!node)return;
  const fit=()=>{
   node.style.setProperty('--moment-keyboard-lift',Math.max(0,window.innerHeight-view.height-view.offsetTop)+'px');
   node.style.setProperty('--moment-caption-available',view.height+'px');
  };
  fit();view.addEventListener('resize',fit);view.addEventListener('scroll',fit);
  return ()=>{view.removeEventListener('resize',fit);view.removeEventListener('scroll',fit);node.style.removeProperty('--moment-keyboard-lift');node.style.removeProperty('--moment-caption-available');};
 },[captionOpen]);
 useEffect(()=>{if(workspace.current)workspace.current.scrollTop=0;},[stage]);
 const panelTrigger=useRef(null),reviewPreviewButton=useRef(null),previewBack=useRef(null),reviewFocus=useRef(false);
 const [orderNotice,setOrderNotice]=useState('');
 const [editorPlayHost,setEditorPlayHost]=useState(null);
 useEffect(()=>{if(stage==='preview')previewBack.current?.focus({preventScroll:true});if(stage==='review'&&reviewFocus.current){reviewFocus.current=false;reviewPreviewButton.current?.focus({preventScroll:true});}},[stage]);
 const openPanel=(name,event)=>{
  panelTrigger.current=event?.currentTarget||null;setPanel(old=>old===name?'':name);setCaptionOpen(false);
 };
 const dismissPanel=()=>{
  setPanel('');
  (panelTrigger.current?.isConnected?panelTrigger.current:lyricReturn.current)?.focus({preventScroll:true});
 };
 function restoreDraft(saved){
  if(!saved||lock.current)return;
  const next=[];
  try{
   for(const item of saved.media)next.push({...item,url:URL.createObjectURL(item.file)});
  }catch{
   next.forEach(item=>URL.revokeObjectURL(item.url));setError('Couldn’t reopen this draft’s media.');return;
  }
  mediaRef.current.forEach(item=>URL.revokeObjectURL(item.url));mediaRef.current=next;
  setMedia(next);setTrack(saved.track);setCaption(saved.caption);setStart(saved.start);setDuration(saved.duration);
  setMusicVolume(saved.musicVolume);setOriginalVolume(saved.originalVolume);setStyle(saved.style);setExcerpt(saved.excerpt);
  setPhotoAutoplay(saved.photoAutoplay);setLifetime(saved.lifetime);setPromotion(saved.promotion);
  setFlow(saved.flow);setLyricStyle(saved.lyricStyle);setLayout(saved.layout);collageFiles.current=saved.originals;
  setRights(false);setPreview(false);setError('');setPanel('');setStage('edit');setExitMode('');
  uploadCache.current.clear();requestId.current=saved.requestId;savedDraftId.current=saved.requestId;
 }
 useEffect(()=>{
  if(!draftOwner||!resume||resumeTried.current)return;
  resumeTried.current=true;
  const saved=getMomentDraft(draftOwner);
  if(saved)restoreDraft(saved);
 },[draftOwner,resume]);
 function leave(mode='close'){
  if(busy||lock.current||picker||lyricPicker)return;
  setPreview(false);
  if(!hasWork){onClose();return;}
  setExitMode(mode);
 }
 function saveAndClose(){
  if(lock.current||!hasWork)return;
  if(!keepMomentDraft(draftOwner,{requestId:requestId.current,media,track,caption,start,duration,style,excerpt,
   flow,lyricStyle,layout,originals:collageFiles.current,lifetime,promotion,musicVolume,originalVolume,photoAutoplay}))return;
  onClose();
 }
 const goBack=()=>{
  if(stage==='library'){leave();return;}
  setPreview(false);setCaptionOpen(false);setPanel('');setError('');
  if(stage==='preview'){reviewFocus.current=true;setStage('review');}
  else setStage(stage==='review'?'edit':'library');
 };
 const goToReview=()=>{
  if(busy||!canReview)return;
  setPreview(false);setCaptionOpen(false);setPanel('');setError('');setStage('review');
 };
 const showFullPreview=()=>{
  if(busy||stage!=='review')return;
  setPreview(false);setStage('preview');
 };
 const reorderPhoto=(index,step)=>{
  if(busy||lock.current)return;
  const next=nudgeMomentPhoto(media,index,step);
  if(next===media)return;
  setPreview(false);setRights(false);setMedia(next);mediaRef.current=next;
  requestId.current=crypto.randomUUID();
  setOrderNotice('Moved photo '+(index+1)+' to position '+(index+step+1)+'.');
 };
 const changeLength=value=>{setPreview(false);setDuration(value);setStart(old=>Math.min(old,Math.max(0,Math.floor((songLength-value)*10)/10)));};
 async function changeCollage(nextLayout){
  if(lock.current||nextLayout===layout||!collageFiles.current.length)return;
  lock.current=true;setBusy(true);setError('');setPreview(false);
  try{
   const file=await makeMomentCollage(collageFiles.current,nextLayout);
   if(!live.current)return;
   const next=[{file,url:URL.createObjectURL(file),size:file.size,type:'image',duration:0}];
   mediaRef.current.forEach(item=>URL.revokeObjectURL(item.url));mediaRef.current=next;setMedia(next);
   setLayout(nextLayout);setRights(false);requestId.current=crypto.randomUUID();uploadCache.current.clear();
  }catch(e){if(live.current)setError(momentError(e));}
  finally{lock.current=false;if(live.current)setBusy(false);}
 }
 const removeMedia=index=>{
  const next=mediaRef.current.filter((item,i)=>{if(i!==index)return true;URL.revokeObjectURL(item.url);uploadCache.current.delete(item.file);return false;});
  mediaRef.current=next;setMedia(next);if(!next.length){collageFiles.current=[];setLayout('');}setRights(false);setError('');requestId.current=crypto.randomUUID();
 };
 const canReview=momentDraftReady({style,track,rights:true,files:media.length,excerpt});
 return <><Dialog open onOpenChange={open=>{if(!open&&!exitMode)leave();}}>
 <DialogContent showClose={false} className="moment-composer moment-create-studio moment-composer-redesign moment-story-composer" data-stage={stage} onEscapeKeyDown={e=>{e.preventDefault();if(busy||picker||lyricPicker||exitMode)return;if(captionOpen)closeCaption();else if(panel)dismissPanel();else if(stage==='preview')goBack();else leave();}} onPointerDownOutside={e=>e.preventDefault()}>
  {stage==='edit'||stage==='preview'?<>
   <DialogTitle className="sr-only">{stage==='preview'?'Full-screen Moment preview':'Edit Moment'}</DialogTitle>
   <DialogDescription className="sr-only">{stage==='preview'?'Preview only. Go back to review before sharing.':'Preview and edit your Moment, then select Next to review.'}</DialogDescription>
  </>:<DialogHeader className="moment-story-header">
   <button type="button" className="moment-story-back" aria-label={stage==='library'?'Close composer':'Back'} disabled={busy} onClick={goBack}>{stage==='library'?'×':'‹'}</button>
   <DialogTitle>{stage==='library'?'New Moment':'Share Moment'}</DialogTitle>
   <DialogDescription className="sr-only">Choose media, preview your Moment, then review before posting.</DialogDescription>
  </DialogHeader>}
  <div className="moment-compose-workspace" ref={workspace}>
   <input ref={input} type="file" className="hidden" accept={MOMENT_MEDIA} multiple disabled={busy} onChange={e=>{choose(e.target.files||[]);e.target.value='';}}/>
   <input ref={cameraInput} type="file" className="hidden" accept="image/*" capture="environment" disabled={busy} onChange={e=>{choose(e.target.files||[],false,true);e.target.value='';}}/>
   <input ref={collageInput} type="file" className="hidden" accept="image/*" multiple disabled={busy} onChange={e=>{choose(e.target.files||[],true);e.target.value='';}}/>
   {stage==='library'?<section className="moment-create-start" aria-label="Choose what to post">
    {savedDraft&&!hasWork&&<button type="button" className="moment-resume-card" onClick={()=>restoreDraft(savedDraft)}><Bookmark size={19} aria-hidden="true"/><span><strong>Resume draft</strong><small>Only in this tab. Not posted.</small></span></button>}
    <div className="moment-create-intro"><span>CREATE</span><h3>Make it a Moment.</h3><p>Start with a song, a lyric, or something from your camera roll.</p></div>
    <div className="moment-create-tiles">{MOMENT_FORMATS.filter(({id})=>id!=='media').map(({id,hint})=>{const Icon=id==='lyrics'?Quote:Music2;return <button key={id} type="button" disabled={busy} onClick={()=>setFormat(id)}><Icon size={23}/><strong>{id==='lyrics'?'Lyrics':'Music'}</strong><small>{hint}</small></button>})}
    <button type="button" disabled={busy} onClick={()=>collageInput.current?.click()}><LayoutGrid size={23}/><strong>Collage</strong><small>Combine photos</small></button></div>
    <div className="moment-gallery-header"><div><strong>Photos &amp; videos</strong><span>{media.length?`${media.length} selected · only visible to you`:'Choose from your device’s photo library.'}</span></div>{media.length>0&&<button type="button" disabled={busy} onClick={()=>input.current?.click()}>Change selection</button>}</div>
    {!media.length&&<p className="moment-library-privacy">PUBLIC only sees the items you pick. They aren’t uploaded until you share.</p>}
    {busy&&<p className="moment-inline-message" role="status">Getting your media ready…</p>}
    <div className="moment-create-grid">
     <button type="button" disabled={busy} onClick={()=>cameraInput.current?.click()}><Camera size={23}/>Camera</button>
     {!media.length&&<button className="moment-library-pick" type="button" disabled={busy} onClick={()=>input.current?.click()}><ImageIcon size={23}/>Choose photos or video</button>}
     {media.map((item,i)=><div key={item.url} className="moment-create-thumbnail">
      {item.type==='image'?<img src={item.url} alt={`Selected photo ${i+1}`}/>:<video src={item.url+'#t=0.1'} muted playsInline preload="metadata" aria-label="Selected video"/>}
      <span aria-hidden="true">{i+1}</span><button type="button" aria-label={item.type==='video'?'Remove video':`Remove photo ${i+1}`} disabled={busy} onClick={()=>removeMedia(i)}>×</button>
     </div>)}
    </div>
    {error&&<p className="moment-inline-message" role="alert">{error}</p>}
   </section>:<>
   <section className="moment-compose-media moment-story-preview" aria-label="Moment preview">
    {style==='media'&&!media.length?<button type="button" className="moment-upload-zone" disabled={busy} onClick={()=>input.current?.click()}><ImageIcon size={32}/><strong>Add a photo or video</strong><span>Choose from your device</span></button>:<MomentMedia key={draft.id} post={draft} active={(stage==='edit'||stage==='preview')&&preview} onActive={setPreview} draftPreview draftPlayback={stage==='edit'||stage==='preview'} editorPlay={stage==='edit'} editorPlayHost={editorPlayHost} draftMotion={!picker&&!lyricPicker} card/>}
    {stage==='edit'&&<>
      <button type="button" className="moment-story-back moment-canvas-back" aria-label="Back" disabled={busy} onClick={goBack}><ChevronLeft size={23} aria-hidden="true"/></button>
      <div className="moment-editor-nav" aria-label="Preview and save">
       <span className="moment-editor-play-slot" ref={setEditorPlayHost}/>
       {draftOwner&&hasWork&&<button type="button" className="moment-canvas-draft" aria-label="Save draft" title="Save draft" disabled={busy} onClick={()=>leave('save')}><Bookmark size={19} aria-hidden="true"/></button>}
       <button type="button" className="moment-primary moment-canvas-next" aria-label="Next: review Moment" title={!track?'Choose a PUBLIC song first':style==='lyrics'&&!excerpt?'Choose lyrics first':undefined} disabled={busy||!canReview} onClick={goToReview}>Next</button>
      </div>
      <div className="moment-story-tools" role="group" aria-label="Edit Moment tools">
       <button type="button" aria-label="Caption" title="Caption" disabled={busy} aria-expanded={captionOpen} aria-controls={captionOpen?'moment-caption-panel':undefined} onClick={event=>captionOpen?closeCaption():focusCaption(event)}>Aa</button>
       <button type="button" ref={musicButton} aria-label="Choose music" title="Music" disabled={busy} onClick={openMusic}><Music2 size={21} aria-hidden="true"/></button>
       <button type="button" aria-label="Choose lyrics" title="Lyrics" disabled={busy} aria-expanded={panel==='lyrics'} aria-controls={panel==='lyrics'?'moment-edit-options':undefined} onClick={event=>{if(style==='lyrics')openPanel('lyrics',event);else pickLyrics(event);}}><Quote size={21} aria-hidden="true"/></button>
       <button type="button" className="moment-flow-button" aria-label="Flow" title={flow?'Turn Flow off':'Turn Flow on'} aria-pressed={flow} disabled={busy} onClick={()=>setFlow(value=>!value)}><Waves size={21} aria-hidden="true"/></button>
       <button type="button" aria-label="Media options" title="Media" disabled={busy} aria-expanded={panel==='media'} aria-controls={panel==='media'?'moment-edit-options':undefined} onClick={event=>openPanel('media',event)}><ImageIcon size={21} aria-hidden="true"/></button>
       <button type="button" aria-label="Sound options" title={track?'Sound':'Choose a song to edit sound'} disabled={busy||!track} aria-expanded={panel==='sound'} aria-controls={panel==='sound'?'moment-edit-options':undefined} onClick={event=>openPanel('sound',event)}><SlidersHorizontal size={21} aria-hidden="true"/></button>
      </div>
      {caption.trim()&&!captionOpen&&<button type="button" className="moment-story-canvas-caption" aria-label="Edit caption" disabled={busy} onClick={focusCaption}>{caption.trim()}</button>}
      {captionOpen&&<div className="moment-story-caption-sheet" id="moment-caption-panel" role="group" aria-label="Caption editor">
       <MomentPanelHeader title="Caption" detail="Add context to your Moment." icon={Type} onClose={closeCaption}/>
       <div className="moment-caption-writing">
        <textarea ref={captionField} aria-label="Moment caption" maxLength={1000} rows={2} value={caption} disabled={busy} placeholder="Write a caption…" onChange={e=>setCaption(e.target.value)}/>
        <small className="moment-panel-count">{caption.length} / 1,000</small>
       </div>
       <small className="moment-panel-hint">The caption appears below your Moment in the feed.</small>
      </div>}
    </>}
    {stage==='review'&&<button type="button" ref={reviewPreviewButton} className="moment-review-full" onClick={showFullPreview} disabled={busy}><Maximize2 size={16} aria-hidden="true"/> Full-screen preview</button>}
    {stage==='preview'&&<>
      <button type="button" ref={previewBack} className="moment-story-back moment-canvas-back" aria-label="Back to review" onClick={goBack}><ChevronLeft size={22} aria-hidden="true"/></button>
      <span className="moment-preview-label">Preview</span>
      <div className="moment-preview-copy"><strong>{track?.title}</strong>{track?.artist&&<small>{track.artist}</small>}{caption.trim()&&<p>{caption.trim()}</p>}</div>
    </>}
   </section>
   {stage==='edit'&&(panel||error)&&<section className="moment-compose-fields moment-story-edit-fields" aria-label="Moment settings">
    {panel==='lyrics'&&style==='lyrics'&&<div className="moment-quick-panel" id="moment-edit-options">
     <MomentPanelHeader title="Lyrics" detail={track?.title||'Choose a PUBLIC song first.'} icon={Quote} onClose={dismissPanel}/>
     <div className="moment-lyric-controls">
      <button type="button" className="moment-editor-action-row" disabled={busy} onClick={pickLyrics}><Quote size={18} aria-hidden="true"/><span><strong>{excerpt?'Change lyric lines':'Pick from song lyrics'}</strong><small>{excerpt?`${excerpt.trim().split(/\r?\n/).length} lines selected`:'Choose up to four lines'}</small></span><ChevronRight size={16} aria-hidden="true"/></button>
      <details className="moment-editor-detail"><summary>Use your own excerpt</summary><label className="moment-caption-label"><span className="sr-only">Lyric excerpt</span><textarea rows={3} maxLength={MOMENT_LYRIC_LIMIT} value={excerpt} disabled={busy} placeholder="Up to four lines you have permission to share" onChange={event=>{setExcerpt(event.target.value);setRights(false);}}/><small>{excerpt.length} / {MOMENT_LYRIC_LIMIT}</small></label></details>
     </div>
     {excerpt.trim()&&<><p className="moment-panel-kicker">Text style</p><div className="moment-style-options" role="group" aria-label="Lyrics look">{LYRIC_LOOKS.map(({id,label})=><button type="button" key={id} data-look={id} disabled={busy} aria-pressed={lyricStyle===id} onClick={()=>setLyricStyle(id)}><span aria-hidden="true">Aa</span>{label}</button>)}</div></>}
    </div>}
    {panel==='sound'&&track&&<div className="moment-quick-panel" id="moment-edit-options">
     <MomentPanelHeader title="Sound" detail={track.title} icon={SlidersHorizontal} onClose={dismissPanel}/>
     <div className="moment-editor-clip">
      <div className="moment-panel-timing"><strong>{time(start)} <span aria-hidden="true">–</span> {time(start+duration)}</strong><span>{Number(duration.toFixed(1))}s clip</span></div>
      <div className="moment-clip-overview" aria-hidden="true" style={{'--clip-left':100*Math.min(start/songLength,1)+'%','--clip-width':100*Math.min(duration/songLength,Math.max(0,1-start/songLength))+'%'}}><span/></div>
      <div className="moment-clip-ruler" aria-hidden="true"><span>0:00</span><span>{time(songLength)}</span></div>
      <label className="moment-clip-start">Start in song<input type="range" min="0" max={maxStart} step=".1" value={Math.min(start,maxStart)} disabled={busy||maxStart===0} aria-valuetext={time(start)} onChange={event=>{setPreview(false);setStart(Number(event.target.value));}}/></label>
      <div className="moment-clip-presets" role="group" aria-label="Clip length">{[...new Set([10,15,30,60].map(value=>Math.min(value,maxDuration)))].map(value=><button type="button" key={value} aria-pressed={duration===value} disabled={busy} onClick={()=>changeLength(value)}>{value}s</button>)}</div>
     </div>
     <button type="button" className="moment-editor-action-row" disabled={busy} onClick={openMusic}><Music2 size={17} aria-hidden="true"/><span><strong>Change soundtrack</strong></span><ChevronRight size={16} aria-hidden="true"/></button>
     {style==='media'&&video&&<div className="moment-sound-modes" role="group" aria-label="Video sound">{[['Music',.8,0],['Original',0,1],['Both',.8,.8]].map(([label,music,original])=><button type="button" key={label} disabled={busy} aria-pressed={(music>0)===(musicVolume>0)&&(original>0)===(originalVolume>0)} onClick={()=>{setMusicVolume(music);setOriginalVolume(original);}}>{label}</button>)}</div>}
    </div>}
    {panel==='media'&&<div className="moment-quick-panel" id="moment-edit-options">
     <MomentPanelHeader title={style==='media'&&layout?'Collage':'Media'} detail={style==='media'&&layout?'Try a different layout.':'Choose what fills the canvas.'} icon={style==='media'&&layout?LayoutGrid:ImageIcon} onClose={dismissPanel}/>
     {style==='media'&&layout&&<div className="moment-style-options" role="group" aria-label="Collage layout">{MOMENT_COLLAGE_LAYOUTS.map(({id,label})=><button type="button" key={id} data-layout={id} disabled={busy} aria-pressed={layout===id} onClick={()=>changeCollage(id)}><span className="moment-layout-glyph" aria-hidden="true"><i/><i/><i/></span>{label}</button>)}</div>}
     {busy&&<p className="moment-inline-message" role="status">Getting your media ready…</p>}
     <div className="moment-editor-media-mode" role="group" aria-label="Moment media format">
      <button type="button" aria-pressed={style==='artwork'} disabled={busy} onClick={()=>setFormat('artwork')}><Disc3 size={21} aria-hidden="true"/>Artwork</button>
      <button type="button" aria-pressed={style==='media'&&!layout} disabled={busy} onClick={()=>input.current?.click()}><ImageIcon size={21} aria-hidden="true"/>Photo or video</button>
      <button type="button" aria-pressed={style==='media'&&!!layout} disabled={busy} onClick={()=>collageInput.current?.click()}><LayoutGrid size={21} aria-hidden="true"/>Collage</button>
     </div>
     {media.length>0&&<button type="button" className="moment-editor-action-row" disabled={busy} onClick={()=>style==='media'?(layout?collageInput.current:input.current)?.click():setFormat('media')}><ImageIcon size={17} aria-hidden="true"/><span><strong>{style!=='media'?'Use selected media':layout?'Change collage photos':'Replace selected media'}</strong><small>{layout?'Collage':video?'One video':`${media.length} ${media.length===1?'photo':'photos'}`}</small></span><ChevronRight size={16} aria-hidden="true"/></button>}
     {style==='media'&&media.length>1&&<>
      <details className="moment-sound-options moment-photo-order"><summary>Photo order<span>{media.length} photos</span></summary>
       <ol>{media.map((item,index)=><li key={item.url}><img src={item.url} alt=""/><div><strong>Photo {index+1}</strong>{index===0&&<small>Shows first</small>}</div>
        <button type="button" disabled={busy||index===0} aria-label={`Move photo ${index+1} earlier`} title="Move earlier" onClick={()=>reorderPhoto(index,-1)}><ChevronLeft size={20} aria-hidden="true"/></button>
        <button type="button" disabled={busy||index===media.length-1} aria-label={`Move photo ${index+1} later`} title="Move later" onClick={()=>reorderPhoto(index,1)}><ChevronRight size={20} aria-hidden="true"/></button>
       </li>)}</ol>
       <span role="status" className="sr-only">{orderNotice}</span>
      </details>
      <label className="moment-caption-label">Photo autoplay<select className="min-h-11 rounded-lg border bg-background px-3 text-sm" value={photoAutoplay} disabled={busy} onChange={e=>setPhotoAutoplay(e.target.value)}>{PHOTO_AUTOPLAY.map(({id,label})=><option key={id} value={id}>{label}</option>)}</select></label>
      <details className="moment-sound-options"><summary>Music for each photo<span>Optional</span></summary><div className="moment-photo-songs">{media.map((item,index)=><div key={item.url}><img src={item.url} alt=""/><button type="button" disabled={busy} onClick={event=>{pickerReturn.current=event.currentTarget;setPreview(false);player.pausePlayback?.();setPhotoPicker(index);setPicker(true);}}><strong>Photo {index+1}</strong><span>{item.track?.title||'Use the Moment song'}</span></button>{item.track&&<button type="button" disabled={busy} onClick={()=>{setPreview(false);setMedia(old=>old.map((row,i)=>i===index?{...row,track:null}:row));}}>Reset</button>}</div>)}</div></details>
     </>}
    </div>}
    {error&&<p className="moment-inline-message" role="alert">{error}</p>}
   </section>}
   {stage==='review'&&<section className="moment-compose-fields moment-story-review" aria-label="Review your Moment">
    <p className="moment-story-audience"><span>PUBLIC POST</span><strong>PUBLIC Moments</strong><small>This Moment will be public.</small></p>
    {track&&<div className="moment-review-sound"><Music2 size={18} aria-hidden="true"/><div><strong>{track.title}</strong><small>{[track.artist,time(start)+'–'+time(start+duration)].filter(Boolean).join(' · ')}</small></div></div>}
    <p className="moment-credit-hint">{style==='artwork'&&(!caption.trim()||isFreeSocialCaption(caption.trim()))?'Reuses the song and artwork. No new upload or AI review; publishing can still use Base44 integration credits.':style==='media'?'Uploading new media and publishing may use Base44 integration credits.':'Lyrics and custom captions go through content review, which can use Base44 integration credits.'}</p>
    <fieldset className="moment-lifetime" disabled={busy}><legend>How long should it stay up?</legend><div><label data-selected={lifetime==='24h'}><input type="radio" name="moment-lifetime" value="24h" checked={lifetime==='24h'} onChange={()=>setLifetime('24h')}/><strong>24 hours</strong><span>Disappears automatically</span></label><label data-selected={lifetime==='keep'}><input type="radio" name="moment-lifetime" value="keep" checked={lifetime==='keep'} onChange={()=>setLifetime('keep')}/><strong>Keep on Moments</strong><span>Stays until removed</span></label></div></fieldset>
    {canPromote&&<label className="moment-rights"><input type="checkbox" checked={promotion} disabled={busy} onChange={e=>setPromotion(e.target.checked)}/><span>Post as an artist promotion</span></label>}
    <label className="moment-rights"><input type="checkbox" checked={rights} disabled={busy} onChange={e=>setRights(e.target.checked)}/><span>{style==='lyrics'?'I have permission to share this lyric excerpt.':style==='media'?'I have permission to share this media and any original audio.':'I have permission to share this Moment.'} My Moment will be public.</span></label>
    {error&&<p className="moment-inline-message" role="alert">{error}</p>}
   </section>}</>}
  </div>
  {(stage==='review'||stage==='library'&&media.length>0)&&<footer className="moment-composer-footer moment-story-footer">{stage==='library'?<button type="button" className="moment-primary" disabled={busy} onClick={()=>setFormat('media')}>Edit Moment</button>:<button type="button" className="moment-primary" disabled={busy||!ready} onClick={publish}>{busy?<Loader2 size={17} className="animate-spin"/>:null} {busy?(progress||'Preparing…'):'Share Moment'}</button>}</footer>}
 </DialogContent></Dialog>
 {exitMode&&<Dialog open onOpenChange={open=>{if(!open)setExitMode('');}}>
  <DialogContent className="moment-draft-dialog">
   <DialogHeader><DialogTitle>{replacingDraft&&draftOwner?'Replace saved draft?':'Keep this Moment?'}</DialogTitle><DialogDescription>{draftOwner?'Drafts stay in this tab. Your media won’t be uploaded, and refreshing or closing the tab clears the draft.':'Leaving now will discard your unsaved changes.'}</DialogDescription></DialogHeader>
   <div className="moment-draft-options">
    {draftOwner&&<button type="button" className="moment-draft-save" onClick={saveAndClose}>{replacingDraft?'Replace draft':'Save draft'}</button>}
    <button type="button" onClick={()=>setExitMode('')}>Keep editing</button>
    {exitMode==='close'&&<button type="button" className="moment-draft-discard" onClick={onClose}>Discard unsaved changes</button>}
    {exitMode==='close'&&savedDraftId.current&&savedDraftId.current===savedDraft?.requestId&&<button type="button" className="moment-draft-discard" onClick={()=>{forgetMomentDraft(draftOwner,savedDraftId.current);onClose();}}>Delete saved draft</button>}
   </div>
  </DialogContent>
 </Dialog>}
 {picker&&<TrackPickerSheet momentMode title="Find your soundtrack." description="Choose a song from PUBLIC to bring your Moment to life." className="moment-track-picker" selectedIds={photoPicker===null?(track?[track.id]:[]):(media[photoPicker]?.track?[media[photoPicker].track.id]:[])} onClose={closeMusic} onToggle={async(id,song)=>{if(Number(song.duration_seconds)>0&&Number(song.duration_seconds)<3)throw Error("Choose a song longer than three seconds.");setError("");const chooseLyrics=photoPicker===null&&lyricFromSong.current;if(photoPicker===null){if(track?.id!==song.id){setExcerpt('');setRights(false);setStart(0);}setTrack(song);}else{setMedia(old=>old.map((item,i)=>i===photoPicker?{...item,track:song}:item));}closeMusic();if(chooseLyrics)setLyricPicker(true);}}/>}
 {lyricPicker&&track&&<LyricSharePicker key={track.id} track={track} moment maxChars={MOMENT_LYRIC_LIMIT} onManual={()=>closeLyrics()} onClose={()=>closeLyrics()} onSelect={applyLyrics}/>}</>;
}