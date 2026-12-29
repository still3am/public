import './moments.css';
import './moment-lifetime.css';
import './moment-create-studio.css';
import './moment-format.css';
import './moment-story-composer.css';
import './moment-editor-polish.css';
import './moment-editor-panels.css';
import { useEffect, useRef, useState } from 'react';
import { Camera, ImageIcon, LayoutGrid, Music2, Loader2, Quote, SlidersHorizontal, Disc3, Waves, Bookmark, ChevronLeft, ChevronRight, Maximize2, Type, Check, RectangleHorizontal } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { usePlayer } from '@/context/PlayerContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import LyricSharePicker from '@/components/LyricSharePicker';
import { MOMENT_LYRIC_LIMIT, momentLyricSelection } from '@/lib/momentLyricSelection';
import TrackPickerSheet from '@/components/profile/TrackPickerSheet';
import { MOMENT_FORMATS, MOMENT_SYNCED_LYRIC_MARK, momentDraftReady, momentDraftPost } from '@/lib/momentFormats';
import { loadMomentLyrics, lyricLinesInClip } from '@/lib/momentLyrics';
import MomentDraftCanvas from './MomentDraftCanvas';
import { makeMomentCollage, MOMENT_PHOTOS, MOMENT_MEDIA, prepareMomentPhoto, MOMENT_COLLAGE_LAYOUTS, nudgeMomentPhoto } from '@/lib/momentCreateStudio';
import MomentSoundtrackEditor from './MomentSoundtrackEditor';
import { PHOTO_AUTOPLAY } from './momentSwipePreferences';
import { momentsApi, momentError } from '@/lib/momentsApi';
import { clampMomentClipStart } from '@/lib/momentClipTiming';
import { getMomentDraft, keepMomentDraft, forgetMomentDraft, isCurrentMomentOwner } from '@/lib/momentDrafts';
const time = (n) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
function MomentPanelHeader({ title, detail, icon: Icon, onClose }) {
  return <header className="moment-quick-heading moment-panel-heading"><span className="moment-panel-icon"><Icon size={19} aria-hidden="true" /></span><div><strong>{title}</strong>{detail && <small>{detail}</small>}</div><button type="button" className="moment-panel-done" onClick={onClose}><Check size={15} aria-hidden="true" />Done</button></header>;
}
const LYRIC_LOOKS = [{ id: 'bold', label: 'Bold' }, { id: 'classic', label: 'Classic' }, { id: 'minimal', label: 'Minimal' }];
export default function MomentComposer({ seedTrack, onClose, onPublished, artistId, draftOwner, resume = false, defaultLifetime = "keep" }) {
  const [media, setMedia] = useState([]),[track, setTrack] = useState(seedTrack || null),[caption, setCaption] = useState(''),[start, setStart] = useState(0),[duration, setDuration] = useState(15),[musicVolume, setMusicVolume] = useState(.8),[originalVolume, setOriginalVolume] = useState(0),[rights, setRights] = useState(false),[picker, setPicker] = useState(false),[busy, setBusy] = useState(false),[progress, setProgress] = useState(''),[error, setError] = useState(''),[preview, setPreview] = useState(false);
  const [style, setStyle] = useState('artwork'),[excerpt, setExcerpt] = useState('');
  const [photoPicker, setPhotoPicker] = useState(null);
  const [photoAutoplay, setPhotoAutoplay] = useState('normal');
  const [lifetime, setLifetime] = useState(defaultLifetime === '24h' ? '24h' : 'keep');
  const input = useRef(null),cameraInput = useRef(null),collageInput = useRef(null),musicButton = useRef(null),pickerReturn = useRef(null),live = useRef(true),mediaRef = useRef([]),lock = useRef(false),uploadCache = useRef(new Map()),requestId = useRef(crypto.randomUUID());const player = usePlayer();
  useEffect(() => {live.current = true;return () => {live.current = false;mediaRef.current.forEach((m) => URL.revokeObjectURL(m.url));};}, []);
  useEffect(() => {mediaRef.current = media;}, [media]);
  const video = media[0]?.type === 'video',songLength = Math.max(3, Number(track?.duration_seconds) || 60);
  const maxDuration = Math.max(3, Math.floor(Math.min(60, songLength, style === 'media' && video ? media[0].duration : 60) * 10) / 10);
  useEffect(() => {setDuration((v) => Math.min(v, maxDuration));setStart((v) => Math.min(v, Math.max(0, songLength - Math.min(duration, maxDuration))));}, [maxDuration, songLength, track?.id, duration]);

  async function choose(files, collage = false, editNow = stage === 'edit') {
    if (lock.current) return;setError('');setPreview(false);let selected = [...files];if (!selected.length) return;
    const isVideo = selected[0].type.startsWith('video/');
    const heic = (f) => /^image\/hei[cf](?:-sequence)?$/i.test(f.type) || !f.type && /\.hei[cf]$/i.test(f.name);
    const photo = (f) => MOMENT_PHOTOS.includes(f.type) || heic(f);
    if (collage && (selected.length < 2 || selected.length > 6 || selected.some((file) => !photo(file) || file.type === 'image/gif'))) {setError('Choose 2–6 JPEG, HEIC, PNG or WebP photos for a collage.');return;}
    if (selected.length > 6 || isVideo && selected.length !== 1 || selected.some((f) => isVideo ? !['video/mp4', 'video/quicktime', 'video/webm'].includes(f.type) : !photo(f))) {setError('Choose one MP4, MOV or WebM video, or up to six JPEG, HEIC, PNG, WebP or GIF photos.');return;}
    if (selected.some((f) => f.size > (isVideo ? 100 : 10) * 1024 * 1024)) {setError(isVideo ? 'Choose a video under 100 MB.' : 'Choose photos under 10 MB each.');return;}
    lock.current = true;setBusy(true);let next = [],originals = [];
    try {for (let i = 0; i < selected.length; i++) {if (heic(selected[i])) selected[i] = await prepareMomentPhoto(selected[i]);if (!live.current) return;}if (collage) {originals = selected;selected = [await makeMomentCollage(originals, 'grid')];}for (const file of selected) {const url = URL.createObjectURL(file);next.push({ file, url, size: file.size, type: isVideo ? 'video' : 'image', duration: 0 });if (isVideo) {const length = await new Promise((resolve, reject) => {const el = document.createElement('video'),timer = setTimeout(() => {el.removeAttribute('src');reject(Error('Video details could not load. Try an MP4 video.'));}, 15000);el.preload = 'metadata';el.onloadedmetadata = () => {clearTimeout(timer);resolve(el.duration);el.removeAttribute('src');el.load();};el.onerror = () => {clearTimeout(timer);reject(Error('This browser cannot read that video. Try an MP4 video.'));};el.src = url;});if (!Number.isFinite(length) || length < 3 || length > 60.25) throw Error('Choose a video between 3 and 60 seconds.');next[0].duration = length;}}
      if (!live.current) {next.forEach((m) => URL.revokeObjectURL(m.url));return;}collageTracks.current = collage ? originals.map((file) => mediaRef.current.find((item) => item.file === file)?.track || null) : [];mediaRef.current.forEach((m) => URL.revokeObjectURL(m.url));mediaRef.current = next;setMedia(next);collageFiles.current = originals;setLayout(collage ? 'grid' : '');setStyle('media');setStage(editNow || collage ? 'edit' : 'library');setPanel(collage ? 'media' : '');setMusicVolume(.8);setOriginalVolume(0);setRights(false);requestId.current = crypto.randomUUID();uploadCache.current.clear();
    } catch (e) {next.forEach((m) => URL.revokeObjectURL(m.url));if (live.current) setError(momentError(e));} finally {lock.current = false;if (live.current) setBusy(false);}
  }
  const [promotion, setPromotion] = useState(false);
  const [stage, setStage] = useState(seedTrack ? 'edit' : 'library'),[lyricPicker, setLyricPicker] = useState(false),[captionOpen, setCaptionOpen] = useState(false);
  const lyricFromSong = useRef(false),lyricReturn = useRef(null);
  const [panel, setPanel] = useState('');
  const [manualLyricOpen, setManualLyricOpen] = useState(false);
  const [flow, setFlow] = useState(true),[lyricStyle, setLyricStyle] = useState('bold'),[layout, setLayout] = useState('');
  const collageFiles = useRef([]),collageTracks = useRef([]);
  const [exitMode, setExitMode] = useState('');
  const savedDraftId = useRef(null);
  const resumeTried = useRef(false);
  const hasWork = !!(media.length || track || caption.trim() || excerpt.trim());
  const savedDraft = getMomentDraft(draftOwner);
  const replacingDraft = !!(savedDraft && savedDraft.requestId !== savedDraftId.current);
  const workspace = useRef(null),captionTrigger = useRef(null),captionField = useRef(null);
  function closeLyrics(showOptions = true) {setLyricPicker(false);if (showOptions) setPanel('lyrics');globalThis.requestAnimationFrame?.(() => lyricReturn.current?.focus({ preventScroll: true }));}
  function pickLyrics(event) {
    lyricReturn.current = event?.currentTarget || null;setStyle('lyrics');setPanel('');if (musicVolume === 0) setMusicVolume(.8);setOriginalVolume(0);setPreview(false);setStage('edit');
    if (track) setLyricPicker(true);else {lyricFromSong.current = true;openMusic();}
  }
  function openLyrics(event) {
    lyricReturn.current = event?.currentTarget || null;setPreview(false);setError('');setCaptionOpen(false);
    if (!track) {lyricFromSong.current = true;openMusic();return;}
    setStyle('lyrics');if (musicVolume === 0) setMusicVolume(.8);setOriginalVolume(0);
    setPanel((old) => old === 'lyrics' ? '' : 'lyrics');
  }
  function chooseLook(id) {
    if (busy || lock.current || style === id) return;
    setPreview(false);setError('');setStyle(id);
    if (musicVolume === 0) setMusicVolume(.8);setOriginalVolume(0);
  }
  function setFormat(id) {
    if (busy || lock.current) return;
    setPreview(false);setError('');setRights(false);setStyle(id);setStage('edit');setPanel('');
    if (id !== 'media') {if (musicVolume === 0) setMusicVolume(.8);setOriginalVolume(0);}
    if (id === 'lyrics') pickLyrics();else
    if ((id === 'artwork' || id === 'card') && !track) openMusic();
  }
  function applyLyrics({ lines, startMs, endMs, synced = false }) {
    setPreview(false);setRights(false);setError('');
    if (synced && Number.isFinite(startMs)) {
      // Timed lyrics stay on the approved source: only the clip is saved.
      const limit = Math.max(3, Number(track?.duration_seconds) || songLength || 60);
      const nextStart = Math.max(0, Math.min(startMs / 1000, Math.max(0, limit - 3)));
      const target = Number.isFinite(endMs) && endMs > startMs ? (endMs - startMs) / 1000 + 1 : 15;
      const nextLength = Math.min(maxDuration, Math.max(3, Math.min(60, Math.round(target * 10) / 10)));
      setExcerpt('');setStart(nextStart);setDuration(nextLength);
      closeLyrics(false);setPanel('lyrics');return;
    }
    const selection = momentLyricSelection(lines, startMs, endMs, track?.duration_seconds);
    if (!selection) {setError('Choose up to four lines you have permission to share.');return;}
    setExcerpt(selection.excerpt);
    if (selection.start !== undefined) {setStart(selection.start);setDuration(selection.duration);}
    closeLyrics(false);setPanel('lyrics');
  }
  const canPromote = Boolean(artistId && track?.uploader_id === artistId);
  async function publish() {
    const stillCurrent = () => live.current && (!draftOwner || isCurrentMomentOwner(draftOwner));
    if (lock.current || !ready || stage !== 'review' || !stillCurrent()) return;lock.current = true;setBusy(true);setPreview(false);setError('');
    try {const uploaded = [];for (let i = 0; i < (style === 'media' ? media.length : 0); i++) {if (!stillCurrent()) return;setProgress(`Uploading ${i + 1} of ${media.length}…`);const m = media[i];let saved = uploadCache.current.get(m.file);if (!saved || lifetime === '24h' && !saved.file_uri || lifetime === 'keep' && !saved.url) {const temporary = lifetime === '24h';const r = await base44.integrations.Core[temporary ? 'UploadPrivateFile' : 'UploadFile']({ file: m.file });if (temporary ? !r?.file_uri : !r?.file_url) throw Error('Your upload was not confirmed. Please retry.');saved = temporary ? { file_uri: r.file_uri } : { url: r.file_url };uploadCache.current.set(m.file, saved);}uploaded.push({ ...saved, type: m.type, size: m.size, duration: m.duration, ...(m.track?.id ? { track_id: m.track.id } : {}) });}
      if (!stillCurrent()) return;setProgress('Publishing your moment…');const result = await momentsApi('publish', { lifetime, media: uploaded, caption, moment_style: style, lyric_excerpt: style === 'lyrics' ? excerpt.trim() ? excerpt : MOMENT_SYNCED_LYRIC_MARK : '', ...(style === 'lyrics' ? { lyric_style: lyricStyle } : {}), flow_enabled: flow, artist_promotion: canPromote && promotion, photo_autoplay: photoAutoplay, track_id: track.id, clip_start: start, clip_duration: duration, music_volume: musicVolume, original_volume: originalVolume, rights_confirmed: true, request_id: requestId.current });if (!result.post?.id) throw Error('Your post was not confirmed. Please retry.');if (stillCurrent()) {forgetMomentDraft(draftOwner, savedDraftId.current);window.dispatchEvent(new CustomEvent('moments:changed', { detail: { type: 'published', post: result.post } }));onPublished(result.post);}
    } catch (e) {if (live.current) setError(momentError(e));} finally {lock.current = false;if (live.current) {setBusy(false);setProgress('');}}
  }
  const openMusic = () => {pickerReturn.current = globalThis.document?.activeElement;setPreview(false);player.pausePlayback?.();setPhotoPicker(null);setPicker(true);};
  const closeMusic = () => {lyricFromSong.current = false;setPhotoPicker(null);setPicker(false);globalThis.requestAnimationFrame?.(() => {const target = pickerReturn.current?.isConnected ? pickerReturn.current : musicButton.current;target?.focus({ preventScroll: true });});};
  // One normalized draft model for the editor canvas, review, share and preview.
  // The key leaves out the format so switching keeps the same playback position.
  const draft = momentDraftPost({ id: 'draft-' + media.map((item) => item.url).join('|') + (track?.id || ''), caption, style, media, track, excerpt, lyricStyle, flow, photoAutoplay, start, duration, musicVolume, originalVolume });
  const focusCaption = (event) => {captionTrigger.current = event.currentTarget;setPanel('');setCaptionOpen(true);};
  const closeCaption = () => {setCaptionOpen(false);captionTrigger.current?.focus({ preventScroll: true });};
  useEffect(() => {
    if (!captionOpen && !['lyrics', 'media'].includes(panel)) return;
    if (captionOpen) captionField.current?.focus({ preventScroll: true });
    const view = window.visualViewport,node = workspace.current;
    if (!view || !node) return;
    const fit = () => {
      node.style.setProperty('--moment-keyboard-lift', Math.max(0, window.innerHeight - view.height - view.offsetTop) + 'px');
      node.style.setProperty('--moment-caption-available', view.height + 'px');
    };
    fit();view.addEventListener('resize', fit);view.addEventListener('scroll', fit);
    return () => {view.removeEventListener('resize', fit);view.removeEventListener('scroll', fit);node.style.removeProperty('--moment-keyboard-lift');node.style.removeProperty('--moment-caption-available');};
  }, [captionOpen, panel]);
  useEffect(() => {if (workspace.current) workspace.current.scrollTop = 0;}, [stage]);
  const panelTrigger = useRef(null),reviewPreviewButton = useRef(null),previewBack = useRef(null),reviewFocus = useRef(false);
  const [orderNotice, setOrderNotice] = useState('');
  const [editorPlayHost, setEditorPlayHost] = useState(null);
  useEffect(() => {if (stage === 'preview') previewBack.current?.focus({ preventScroll: true });if (stage === 'review' && reviewFocus.current) {reviewFocus.current = false;reviewPreviewButton.current?.focus({ preventScroll: true });}}, [stage]);
  const openPanel = (name, event) => {
    panelTrigger.current = event?.currentTarget || null;
    if (name === 'sound') setPreview(false);
    setPanel((old) => old === name ? '' : name);setCaptionOpen(false);
  };
  const dismissPanel = () => {
    setPanel('');
    globalThis.requestAnimationFrame?.(() => {(panelTrigger.current?.isConnected ? panelTrigger.current : lyricReturn.current)?.focus({ preventScroll: true });});
  };
  function restoreDraft(saved) {
    if (!saved || lock.current) return;
    const next = [];
    try {
      for (const item of saved.media) next.push({ ...item, url: URL.createObjectURL(item.file) });
    } catch {
      next.forEach((item) => URL.revokeObjectURL(item.url));setError('Couldn’t reopen this draft’s media.');return;
    }
    mediaRef.current.forEach((item) => URL.revokeObjectURL(item.url));mediaRef.current = next;
    setMedia(next);setTrack(saved.track);setCaption(saved.caption);setStart(saved.start);setDuration(saved.duration);
    setMusicVolume(saved.musicVolume);setOriginalVolume(saved.originalVolume);setStyle(saved.style);setExcerpt(saved.excerpt);
    setPhotoAutoplay(saved.photoAutoplay);setLifetime(saved.lifetime);setPromotion(saved.promotion);
    setFlow(saved.flow);setLyricStyle(saved.lyricStyle);setLayout(saved.layout);collageFiles.current = saved.originals;collageTracks.current = saved.originalTracks || [];
    setRights(false);setPreview(false);setError('');setPanel('');setStage('edit');setExitMode('');
    uploadCache.current.clear();requestId.current = saved.requestId;savedDraftId.current = saved.requestId;
  }
  useEffect(() => {
    if (!draftOwner || !resume || resumeTried.current) return;
    resumeTried.current = true;
    const saved = getMomentDraft(draftOwner);
    if (saved) restoreDraft(saved);
  }, [draftOwner, resume]);
  function leave(mode = 'close') {
    if (busy || lock.current || picker || lyricPicker) return;
    setPreview(false);
    if (!hasWork) {onClose();return;}
    setExitMode(mode);
  }
  function saveAndClose() {
    if (lock.current || !hasWork) return;
    if (!keepMomentDraft(draftOwner, { requestId: requestId.current, media, track, caption, start, duration, style, excerpt,
      flow, lyricStyle, layout, originals: collageFiles.current, originalTracks: collageTracks.current, lifetime, promotion, musicVolume, originalVolume, photoAutoplay })) return;
    onClose();
  }
  const goBack = () => {
    if (stage === 'library') {leave();return;}
    setPreview(false);setCaptionOpen(false);setPanel('');setError('');
    if (stage === 'preview') {reviewFocus.current = true;setStage('review');} else
    setStage(stage === 'review' ? 'edit' : 'library');
  };
  const goToReview = () => {
    if (busy || !canReview) return;
    setPreview(false);setCaptionOpen(false);setPanel('');setError('');setStage('review');
  };
  const showFullPreview = () => {
    if (busy || stage !== 'review') return;
    setPreview(false);setStage('preview');
  };
  const reorderPhoto = (index, step) => {
    if (busy || lock.current) return;
    const next = nudgeMomentPhoto(media, index, step);
    if (next === media) return;
    setPreview(false);setRights(false);setMedia(next);mediaRef.current = next;
    requestId.current = crypto.randomUUID();
    setOrderNotice('Moved photo ' + (index + 1) + ' to position ' + (index + step + 1) + '.');
  };
  function trimSound(nextStart, nextLength) {
    const length = Math.min(Math.max(3, nextLength), maxDuration);
    setDuration(length);setStart(clampMomentClipStart(nextStart, Math.max(0, songLength - length)));
  }
  async function changeCollage(nextLayout) {
    if (lock.current || nextLayout === layout || !collageFiles.current.length) return;
    lock.current = true;setBusy(true);setError('');setPreview(false);
    try {
      const file = await makeMomentCollage(collageFiles.current, nextLayout);
      if (!live.current) return;
      const next = [{ file, url: URL.createObjectURL(file), size: file.size, type: 'image', duration: 0 }];
      mediaRef.current.forEach((item) => URL.revokeObjectURL(item.url));mediaRef.current = next;setMedia(next);
      setLayout(nextLayout);setRights(false);requestId.current = crypto.randomUUID();uploadCache.current.clear();
    } catch (e) {if (live.current) setError(momentError(e));} finally
    {lock.current = false;if (live.current) setBusy(false);}
  }
  function restoreCollagePhotos() {
    if (busy || lock.current || !collageFiles.current.length) return;
    const next = [];
    try {for (let i = 0; i < collageFiles.current.length; i++) {const file = collageFiles.current[i];next.push({ file, url: URL.createObjectURL(file), size: file.size, type: 'image', duration: 0, track: collageTracks.current[i] || null });}}
    catch {next.forEach((item) => URL.revokeObjectURL(item.url));setError('Could not restore the source photos.');return;}
    setPreview(false);setError('');setRights(false);mediaRef.current.forEach((item) => URL.revokeObjectURL(item.url));mediaRef.current = next;setMedia(next);setLayout('');collageFiles.current = [];collageTracks.current = [];setPanel('media');requestId.current = crypto.randomUUID();uploadCache.current.clear();
  }
  const removeMedia = (index) => {
    const next = mediaRef.current.filter((item, i) => {if (i !== index) return true;URL.revokeObjectURL(item.url);uploadCache.current.delete(item.file);return false;});
    mediaRef.current = next;setMedia(next);if (!next.length) {collageFiles.current = [];collageTracks.current = [];setLayout('');}setRights(false);setError('');requestId.current = crypto.randomUUID();
  };
  const [lyrics, setLyrics] = useState({ state: 'idle', timed: [] });
  // Reuse the Music Player's approved timed-lyrics source for the lyric format.
  useEffect(() => {
    if (style !== 'lyrics' || !track?.id) {setLyrics({ state: 'idle', timed: [] });return;}
    let cancelled = false;const controller = new AbortController();
    setLyrics({ state: 'loading', timed: [] });
    loadMomentLyrics(track, { signal: controller.signal }).then((result) => {
      if (!cancelled) setLyrics({ state: 'ready', timed: result.timed });
    }).catch((error) => {
      if (cancelled || error?.name === 'AbortError') return;
      setLyrics({ state: 'unavailable', timed: [] });
    });
    return () => {cancelled = true;controller.abort();};
  }, [style, track?.id, track?.title, track?.artist]);
  const syncedLines = style === 'lyrics' ? lyricLinesInClip(lyrics.timed, start, duration).length : 0;
  const ready = momentDraftReady({ style, track, rights: true, files: media.length, excerpt, synced: syncedLines > 0 });
  const canReview = ready;
  return <><Dialog open onOpenChange={(open) => {if (!open && !exitMode) leave();}}>
 <DialogContent showClose={false} className="moment-composer moment-create-studio moment-composer-redesign moment-story-composer" data-stage={stage} onEscapeKeyDown={(e) => {e.preventDefault();if (busy || picker || lyricPicker || exitMode) return;if (captionOpen) closeCaption();else if (panel) dismissPanel();else if (stage === 'preview') goBack();else leave();}} onPointerDownOutside={(e) => e.preventDefault()}>
  {stage === 'edit' || stage === 'preview' ? <>
   <DialogTitle className="sr-only">{stage === 'preview' ? 'Full-screen Moment preview' : 'Edit Moment'}</DialogTitle>
   <DialogDescription className="sr-only">{stage === 'preview' ? 'Preview only. Go back to review before sharing.' : 'Preview and edit your Moment, then select Next to review.'}</DialogDescription>
  </> : <DialogHeader className="moment-story-header hidden">
   <button type="button" className="moment-story-back" aria-label={stage === 'library' ? 'Close composer' : 'Back'} disabled={busy} onClick={goBack}>{stage === 'library' ? '×' : '‹'}</button>
   <DialogTitle className="hidden">{stage === 'library' ? 'New Moment' : 'Share Moment'}</DialogTitle>
   <DialogDescription className="sr-only">Choose media, preview your Moment, then review before posting.</DialogDescription>
  </DialogHeader>}
  <div className="moment-compose-workspace" ref={workspace}>
   <input ref={input} type="file" className="hidden" accept={MOMENT_MEDIA} multiple disabled={busy} onChange={(e) => {choose(e.target.files || []);e.target.value = '';}} />
   <input ref={cameraInput} type="file" className="hidden" accept="image/*" capture="environment" disabled={busy} onChange={(e) => {choose(e.target.files || [], false, true);e.target.value = '';}} />
   <input ref={collageInput} type="file" className="hidden" accept="image/*" multiple disabled={busy} onChange={(e) => {choose(e.target.files || [], true);e.target.value = '';}} />
   {stage === 'edit' && panel === 'sound' && track && <MomentSoundtrackEditor track={track} start={start} duration={duration} songLength={songLength} maxDuration={maxDuration} video={style === 'media' && video} videoSrc={style === 'media' && video ? media[0]?.url : ''} musicVolume={musicVolume} originalVolume={originalVolume} disabled={busy} onTrim={trimSound} onSoundMode={(music, original) => {setMusicVolume(music);setOriginalVolume(original);}} onChangeSong={openMusic} onClose={dismissPanel} look={['artwork', 'card'].includes(style) ? <>
     <button type="button" className="moment-sound-tool" aria-label="Card" title="Card" aria-pressed={style === 'card'} disabled={busy} onClick={() => chooseLook('card')}><RectangleHorizontal size={18} aria-hidden="true" /></button>
     <button type="button" className="moment-sound-tool" aria-label="Artwork" title="Artwork" aria-pressed={style === 'artwork'} disabled={busy} onClick={() => chooseLook('artwork')}><Disc3 size={18} aria-hidden="true" /></button>
    </> : null} />}
   {stage === 'library' ? <section className="moment-create-start" aria-label="Choose what to post">
    {savedDraft && !hasWork && <button type="button" className="moment-resume-card" onClick={() => restoreDraft(savedDraft)}><Bookmark size={19} aria-hidden="true" /><span><strong>Resume draft</strong><small>Only in this tab. Not posted.</small></span></button>}
    <div className="moment-create-intro"><span className="hidden">CREATE</span><h3>Make it a Moment.</h3><p>Start with a song, a lyric, or something from your camera roll.</p></div>
    <div className="moment-create-tiles">{MOMENT_FORMATS.filter(({ id }) => id !== 'media').map(({ id, hint }) => {const Icon = id === 'lyrics' ? Quote : Music2;return <button key={id} type="button" disabled={busy} onClick={() => setFormat(id)}><Icon size={23} /><strong>{id === 'lyrics' ? 'Lyrics' : 'Music'}</strong><small>{hint}</small></button>;})}
    <button type="button" disabled={busy} onClick={() => collageInput.current?.click()}><LayoutGrid size={23} /><strong>Collage</strong><small>Combine photos</small></button></div>
    <div className="moment-gallery-header"><div><strong>Photos &amp; videos</strong><span>{media.length ? `${media.length} selected · only visible to you` : 'Choose from your device’s photo library.'}</span></div>{media.length > 0 && <button type="button" disabled={busy} onClick={() => input.current?.click()}>Change selection</button>}</div>
    {!media.length && <p className="moment-library-privacy">PUBLIC only sees the items you pick. They aren’t uploaded until you share.</p>}
    {busy && <p className="moment-inline-message" role="status">Getting your media ready…</p>}
    <div className="moment-create-grid">
     <button type="button" disabled={busy} onClick={() => cameraInput.current?.click()}><Camera size={23} />Camera</button>
     {!media.length && <button className="moment-library-pick" type="button" disabled={busy} onClick={() => input.current?.click()}><ImageIcon size={23} />Choose photos or video</button>}
     {media.map((item, i) => <div key={item.url} className="moment-create-thumbnail">
      {item.type === 'image' ? <img src={item.url} alt={`Selected photo ${i + 1}`} /> : <video src={item.url + '#t=0.1'} muted playsInline preload="metadata" aria-label="Selected video" />}
      <span aria-hidden="true">{i + 1}</span><button type="button" aria-label={item.type === 'video' ? 'Remove video' : `Remove photo ${i + 1}`} disabled={busy} onClick={() => removeMedia(i)}>×</button>
     </div>)}
    </div>
    {error && <p className="moment-inline-message" role="alert">{error}</p>}
   </section> : <>
   <section className="moment-compose-media moment-story-preview" aria-label="Moment preview" inert={panel === 'sound' ? '' : undefined} aria-hidden={panel === 'sound' ? true : undefined}>
    {style === 'media' && !media.length ? <button type="button" className="moment-upload-zone" disabled={busy} onClick={() => input.current?.click()}><ImageIcon size={32} /><strong>Add a photo or video</strong><span>Choose from your device</span></button> : <MomentDraftCanvas draft={draft} active={preview && panel !== 'sound' && !picker && !lyricPicker} onActive={setPreview} editorPlay={stage === 'edit'} editorPlayHost={editorPlayHost} motion={!picker && !lyricPicker && panel !== 'sound'} showCaption={stage !== 'edit'} fullscreen={stage === 'preview'} />}
    {stage === 'edit' && <>
      {!track && style === 'media' && media.length > 0 && <button type="button" className="moment-media-soundtrack" disabled={busy} onClick={openMusic}><Music2 size={18} aria-hidden="true" /> Add your soundtrack</button>}
      <button type="button" className="moment-story-back moment-canvas-back" aria-label="Back" disabled={busy} onClick={goBack}><ChevronLeft size={23} aria-hidden="true" /></button>
      <div className="moment-editor-nav" aria-label="Preview and save">
       <span className="moment-editor-play-slot" ref={setEditorPlayHost} />
       {draftOwner && hasWork && <button type="button" className="moment-canvas-draft" aria-label="Save draft" title="Save draft" disabled={busy} onClick={() => leave('save')}><Bookmark size={19} aria-hidden="true" /></button>}
       <button type="button" className="moment-primary moment-canvas-next" aria-label="Next: review Moment" title={!track ? 'Choose a PUBLIC song first' : style === 'lyrics' && !canReview ? 'Choose lyrics first' : style === 'media' && !media.length ? 'Choose a photo or video first' : undefined} disabled={busy || !canReview} onClick={goToReview}>Next</button>
      </div>
      <div className="moment-story-tools" role="group" aria-label="Edit Moment tools">
       <button type="button" aria-label="Caption" title="Caption" disabled={busy} aria-expanded={captionOpen} aria-controls={captionOpen ? 'moment-caption-panel' : undefined} onClick={(event) => captionOpen ? closeCaption() : focusCaption(event)}>Aa</button>
       <button type="button" ref={musicButton} aria-label="Choose music" title="Music" disabled={busy} onClick={openMusic}><Music2 size={21} aria-hidden="true" /></button>
       <button type="button" aria-label="Lyrics" title="Lyrics" disabled={busy} aria-expanded={panel === 'lyrics'} onClick={openLyrics}><Quote size={21} aria-hidden="true" /></button>
       <button type="button" className="moment-flow-button" aria-label="Flow" title={flow ? 'Turn Flow off' : 'Turn Flow on'} aria-pressed={flow} disabled={busy} onClick={() => setFlow((value) => !value)}><Waves size={21} aria-hidden="true" /></button>
       <button type="button" aria-label="Media options" title="Media" disabled={busy} aria-expanded={panel === 'media'} aria-controls={panel === 'media' ? 'moment-edit-options' : undefined} onClick={(event) => openPanel('media', event)}><ImageIcon size={21} aria-hidden="true" /></button>
       <button type="button" aria-label="Sound options" title={track ? 'Sound' : 'Choose a song to edit sound'} disabled={busy || !track} aria-expanded={panel === 'sound'} onClick={(event) => openPanel('sound', event)}><SlidersHorizontal size={21} aria-hidden="true" /></button>
      </div>
      {caption.trim() && !captionOpen && <button type="button" className="moment-story-canvas-caption" aria-label="Edit caption" disabled={busy} onClick={focusCaption}>{caption.trim()}</button>}
      {captionOpen && <div className="moment-story-caption-sheet" id="moment-caption-panel" role="group" aria-label="Caption editor">
       <MomentPanelHeader title="Caption" detail="Add context to your Moment." icon={Type} onClose={closeCaption} />
       <div className="moment-caption-writing">
        <textarea ref={captionField} aria-label="Moment caption" maxLength={1000} rows={2} value={caption} disabled={busy} placeholder="Write a caption…" onChange={(e) => setCaption(e.target.value)} />
        <small className="moment-panel-count">{caption.length} / 1,000</small>
       </div>
       <div className="moment-caption-presets" role="group" aria-label="Quick captions">{['On repeat', 'Current mood', 'Tonight’s soundtrack', 'A favorite'].map((value) => <button key={value} type="button" disabled={busy} aria-pressed={caption === value} onClick={() => setCaption(value)}>{value}</button>)}{caption && <button type="button" disabled={busy} onClick={() => setCaption('')}>Clear</button>}</div><small className="moment-panel-hint">The caption appears below your Moment in the feed.</small>
      </div>}
    </>}
    {stage === 'review' && <button type="button" ref={reviewPreviewButton} className="moment-review-full" onClick={showFullPreview} disabled={busy}><Maximize2 size={16} aria-hidden="true" /> Full-screen preview</button>}
    {stage === 'preview' && <>
      <button type="button" ref={previewBack} className="moment-story-back moment-canvas-back" aria-label="Back to review" onClick={goBack}><ChevronLeft size={22} aria-hidden="true" /></button>
      <span className="moment-preview-label">Preview</span>
      <div className="moment-preview-copy"><strong>{track?.title}</strong>{track?.artist && <small>{track.artist}</small>}</div>
    </>}
   </section>
   {stage === 'edit' && (panel && panel !== 'sound' || error) && <section className="moment-compose-fields moment-story-edit-fields" aria-label="Moment settings">
    {panel === 'lyrics' && style === 'lyrics' && <div className="moment-quick-panel" id="moment-edit-options">
     <MomentPanelHeader title="Lyrics" detail={track?.title || 'Choose a PUBLIC song first.'} icon={Quote} onClose={dismissPanel} />
     <div className="moment-lyric-controls">
      {lyrics.state === 'loading' && <p className="moment-panel-hint" role="status">Finding timed lyrics…</p>}
      {lyrics.state === 'unavailable' && <p className="moment-panel-hint">Timed lyrics aren’t available for this song. You can add a short excerpt you have permission to share.</p>}
      {lyrics.state === 'ready' && syncedLines > 0 && <p className="moment-panel-hint">{syncedLines} timed {syncedLines === 1 ? 'line' : 'lines'} in this clip. They stay in sync with playback.</p>}
      {lyrics.state === 'ready' && !syncedLines && <p className="moment-panel-hint">No timed lyrics in this clip. Move the clip, or add your own excerpt.</p>}
      <button type="button" className="moment-editor-action-row" disabled={busy} onClick={pickLyrics}><Quote size={18} aria-hidden="true" /><span><strong>{syncedLines > 0 ? 'Change lyric section' : 'Pick from song lyrics'}</strong><small>{syncedLines > 0 ? `${syncedLines} ${syncedLines === 1 ? 'line' : 'lines'} in this clip` : 'Choose any timed section'}</small></span><ChevronRight size={16} aria-hidden="true" /></button>
      <details className="moment-editor-detail" open={manualLyricOpen || undefined} onToggle={(event) => setManualLyricOpen(event.currentTarget.open)}><summary>Use your own excerpt</summary><label className="moment-caption-label"><span className="sr-only">Lyric excerpt</span><textarea rows={3} maxLength={MOMENT_LYRIC_LIMIT} value={excerpt} disabled={busy} placeholder="Up to four lines you have permission to share" onChange={(event) => {setExcerpt(event.target.value);setRights(false);}} /><small>{excerpt.length} / {MOMENT_LYRIC_LIMIT}</small></label></details>
     </div>
     {(syncedLines > 0 || excerpt.trim()) && <><p className="moment-panel-kicker">Text style</p><div className="moment-style-options" role="group" aria-label="Lyrics look">{LYRIC_LOOKS.map(({ id, label }) => <button type="button" key={id} data-look={id} disabled={busy} aria-pressed={lyricStyle === id} onClick={() => setLyricStyle(id)}><span aria-hidden="true">Aa</span>{label}</button>)}</div></>}
    </div>}
    {panel === 'media' && <div className="moment-quick-panel" id="moment-edit-options">
     <MomentPanelHeader title={style === 'media' && layout ? 'Collage' : 'Media'} detail={style === 'media' && layout ? 'Try a different layout.' : 'Choose what fills the canvas.'} icon={style === 'media' && layout ? LayoutGrid : ImageIcon} onClose={dismissPanel} />
     {style === 'media' && layout && <div className="moment-style-options" role="group" aria-label="Collage layout">{MOMENT_COLLAGE_LAYOUTS.map(({ id, label }) => <button type="button" key={id} data-layout={id} disabled={busy} aria-pressed={layout === id} onClick={() => changeCollage(id)}><span className="moment-layout-glyph" aria-hidden="true"><i /><i /><i /></span>{label}</button>)}</div>}
     {style === 'media' && layout && collageFiles.current.length > 0 && <button type="button" className="moment-editor-action-row" disabled={busy} onClick={restoreCollagePhotos}><LayoutGrid size={17} aria-hidden="true" /><span><strong>Restore individual photos</strong><small>Keep your original photos and music choices</small></span><ChevronRight size={16} aria-hidden="true" /></button>}
     {busy && <p className="moment-inline-message" role="status">Getting your media ready…</p>}
     {!media.length && <><button type="button" className="moment-editor-action-row" disabled={busy} onClick={() => input.current?.click()}><ImageIcon size={17} aria-hidden="true" /><span><strong>Add photos or a video</strong><small>Choose from your device</small></span><ChevronRight size={16} aria-hidden="true" /></button><button type="button" className="moment-editor-action-row" disabled={busy} onClick={() => collageInput.current?.click()}><LayoutGrid size={17} aria-hidden="true" /><span><strong>Create a collage</strong><small>Combine 2–6 photos</small></span><ChevronRight size={16} aria-hidden="true" /></button></>}
     {media.length > 0 && <button type="button" className="moment-editor-action-row" disabled={busy} onClick={() => style === 'media' ? (layout ? collageInput.current : input.current)?.click() : setFormat('media')}><ImageIcon size={17} aria-hidden="true" /><span><strong>{style !== 'media' ? 'Use selected media' : layout ? 'Change collage photos' : 'Replace selected media'}</strong><small>{layout ? 'Collage' : video ? 'One video' : `${media.length} ${media.length === 1 ? 'photo' : 'photos'}`}</small></span><ChevronRight size={16} aria-hidden="true" /></button>}
     {style === 'media' && !layout && media.length > 1 && <button type="button" className="moment-editor-action-row" disabled={busy} onClick={() => choose(media.map((item) => item.file), true, true)}><LayoutGrid size={17} aria-hidden="true" /><span><strong>Make a collage</strong><small>Combine the selected photos</small></span><ChevronRight size={16} aria-hidden="true" /></button>}
     {style === 'media' && !layout && media.length > 0 && <div className="moment-photo-order" role="group" aria-label="Selected media">{media.map((item, index) => <div key={item.url} className="moment-photo-order-row">{item.type === 'video' ? <video src={item.url} muted preload="metadata" playsInline /> : <img src={item.url} alt="" />}<span>{item.type === 'video' ? 'Video' : `Photo ${index + 1}`}</span>{media.length > 1 && <><button type="button" aria-label={`Move photo ${index + 1} earlier`} title="Move earlier" disabled={busy || index === 0} onClick={() => reorderPhoto(index, -1)}><ChevronLeft size={18} /></button><button type="button" aria-label={`Move photo ${index + 1} later`} title="Move later" disabled={busy || index === media.length - 1} onClick={() => reorderPhoto(index, 1)}><ChevronRight size={18} /></button></>}<button type="button" aria-label={`Remove ${item.type === 'video' ? 'video' : `photo ${index + 1}`}`} disabled={busy} onClick={() => removeMedia(index)}>×</button></div>)}<span className="sr-only" role="status">{orderNotice}</span></div>}
     {style === 'media' && media.length > 1 && <>
      <label className="moment-caption-label">Photo autoplay<select className="min-h-11 rounded-lg border bg-background px-3 text-sm" value={photoAutoplay} disabled={busy} onChange={(e) => setPhotoAutoplay(e.target.value)}>{PHOTO_AUTOPLAY.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select></label>
      <details className="moment-sound-options"><summary>Music for each photo<span>Optional</span></summary><div className="moment-photo-songs">{media.map((item, index) => <div key={item.url}><img src={item.url} alt="" /><button type="button" disabled={busy} onClick={(event) => {pickerReturn.current = event.currentTarget;setPreview(false);player.pausePlayback?.();setPhotoPicker(index);setPicker(true);}}><strong>Photo {index + 1}</strong><span>{item.track?.title || 'Use the Moment song'}</span></button>{item.track && <button type="button" disabled={busy} onClick={() => {setPreview(false);setMedia((old) => old.map((row, i) => i === index ? { ...row, track: null } : row));}}>Reset</button>}</div>)}</div></details>
     </>}
    </div>}
    {error && <p className="moment-inline-message" role="alert">{error}</p>}
   </section>}
   {stage === 'review' && <section className="moment-compose-fields moment-story-review" aria-label="Review your Moment">
    {track && <div className="moment-review-sound"><div><strong>{track.title}</strong><small>{[track.artist, time(start) + '–' + time(start + duration)].filter(Boolean).join(' · ')}</small></div><button type="button" className="moment-review-edit-sound" disabled={busy} onClick={() => {setPreview(false);setStage('edit');setPanel('sound');}}><SlidersHorizontal size={17} aria-hidden="true" /> Edit</button></div>}
    {track && <div className="moment-story-review-lengths" role="group" aria-label="Clip length">
     <span>Length</span>
     {[...new Set([10, 15, 30, 60].map((value) => Math.min(value, Math.floor(maxDuration))).filter((value) => value >= 3))].map((value) => <button key={value} type="button" aria-pressed={Math.abs(duration - value) < .05} disabled={busy} onClick={() => trimSound(start, value)}>{value}s</button>)}
    </div>}
    <fieldset className="moment-lifetime" disabled={busy}><legend>How long should it stay up?</legend><div><label data-selected={lifetime === '24h'}><input type="radio" name="moment-lifetime" value="24h" checked={lifetime === '24h'} onChange={() => setLifetime('24h')} /><strong>24 hours</strong><span>Disappears automatically</span></label><label data-selected={lifetime === 'keep'}><input type="radio" name="moment-lifetime" value="keep" checked={lifetime === 'keep'} onChange={() => setLifetime('keep')} /><strong>Keep on Moments</strong><span>Stays until removed</span></label></div></fieldset>
    <p className="moment-panel-hint moment-review-rights">By sharing, you confirm you have permission to share the selected content.</p>
    {canPromote && <label className="moment-rights"><input type="checkbox" checked={promotion} disabled={busy} onChange={(e) => setPromotion(e.target.checked)} /><span>Post as an artist promotion</span></label>}
    {error && <p className="moment-inline-message" role="alert">{error}</p>}
   </section>}</>}
  </div>
  {(stage === 'review' || stage === 'library' && media.length > 0) && <footer className="moment-composer-footer moment-story-footer">{stage === 'library' ? <button type="button" className="moment-primary" disabled={busy} onClick={() => setFormat('media')}>Edit Moment</button> : <button type="button" className="moment-primary" disabled={busy || !ready} onClick={publish}>{busy ? <Loader2 size={17} className="animate-spin" /> : null} {busy ? progress || 'Preparing…' : 'Share Moment'}</button>}</footer>}
 </DialogContent></Dialog>
 {exitMode && <Dialog open onOpenChange={(open) => {if (!open) setExitMode('');}}>
  <DialogContent className="moment-draft-dialog">
   <DialogHeader><DialogTitle>{replacingDraft && draftOwner ? 'Replace saved draft?' : 'Keep this Moment?'}</DialogTitle><DialogDescription>{draftOwner ? 'Drafts stay in this tab. Your media won’t be uploaded, and refreshing or closing the tab clears the draft.' : 'Leaving now will discard your unsaved changes.'}</DialogDescription></DialogHeader>
   <div className="moment-draft-options">
    {draftOwner && <button type="button" className="moment-draft-save" onClick={saveAndClose}>{replacingDraft ? 'Replace draft' : 'Save draft'}</button>}
    <button type="button" onClick={() => setExitMode('')}>Keep editing</button>
    {exitMode === 'close' && <button type="button" className="moment-draft-discard" onClick={onClose}>Discard unsaved changes</button>}
    {exitMode === 'close' && savedDraftId.current && savedDraftId.current === savedDraft?.requestId && <button type="button" className="moment-draft-discard" onClick={() => {forgetMomentDraft(draftOwner, savedDraftId.current);onClose();}}>Delete saved draft</button>}
   </div>
  </DialogContent>
 </Dialog>}
 {picker && <TrackPickerSheet momentMode title="Find your soundtrack." description="Choose a song from PUBLIC to bring your Moment to life." className="moment-track-picker" selectedIds={photoPicker === null ? track ? [track.id] : [] : media[photoPicker]?.track ? [media[photoPicker].track.id] : []} onClose={closeMusic} onToggle={async (id, song) => {if (Number(song.duration_seconds) > 0 && Number(song.duration_seconds) < 3) throw Error("Choose a song longer than three seconds.");setError("");const chooseLyrics = photoPicker === null && lyricFromSong.current;if (photoPicker === null) {if (track?.id !== song.id) {setExcerpt('');setRights(false);setStart(0);}setTrack(song);} else {setMedia((old) => old.map((item, i) => i === photoPicker ? { ...item, track: song } : item));}closeMusic();if (chooseLyrics) setLyricPicker(true);}} />}
 {lyricPicker && track && <LyricSharePicker key={track.id} track={track} moment maxChars={MOMENT_LYRIC_LIMIT} maxLines={Number.MAX_SAFE_INTEGER} onManual={() => {setManualLyricOpen(true);closeLyrics();}} onClose={() => closeLyrics()} onSelect={applyLyrics} />}</>;
}