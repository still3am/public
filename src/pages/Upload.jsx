import {canUploadMusic} from '@/lib/creatorAccess';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ArrowUp, ArrowRight, ArrowLeft, Plus, Music2, Check, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useUpload } from '@/context/UploadContext';
import { useUploadsEnabled } from '@/hooks/useUploadsEnabled';
import { AUDIO_ACCEPT, GENRES, IMAGE_ACCEPT, isAudioFile } from '@/lib/audio-utils';
import UploadTrackEditor from '@/components/upload/UploadTrackEditor';
import DuplicateModal from '@/components/upload/DuplicateModal';
import { ensureHighResCover, getCoverImageDimensions } from '@/lib/coverImage';
import './upload-studio.css';
function hasReleaseMetadata(item) {
  return !!(item.artist?.trim() && (item.coverFile || item.catalogCoverUrl));
}

export default function Upload() {
  const { user } = useAuth(),q = useUpload(),{ loading, enabled, error: availabilityError, reload } = useUploadsEnabled(),location = useLocation(),navigate = useNavigate();
  const requestParams = new URLSearchParams(location.search),requestTitle = (requestParams.get('request_title') || '').slice(0, 200),requestArtist = (requestParams.get('request_artist') || '').slice(0, 200),requestKey = requestParams.get('request') || '';
  let requestSource = '';try {const url = new URL(requestParams.get('request_source') || '');if (url.protocol === 'https:' && url.hostname === 'open.spotify.com' && /^\/track\/[a-zA-Z0-9]{22}$/.test(url.pathname) && !url.username && !url.password && !url.port) requestSource = url.origin + url.pathname;} catch {}
  const requestSearch = requestTitle && requestArtist && requestSource ? '?' + new URLSearchParams({request: requestKey, request_title: requestTitle, request_artist: requestArtist, request_source: requestSource}).toString() : '',uploadRoute = (path) => path + requestSearch;
  const stepPath = location.pathname.replace(/\/+$/, '');
  const step = stepPath.endsWith('/publish') ? 2 : stepPath.endsWith('/review') ? 1 : 0;
  const titles = ['Bring your sound.', 'Make it yours.', 'Ready for the world.'],descriptions = ['Start with your audio files. We’ll take care of the details.', 'Review your tracks, artwork, and album details.', 'One final look. Then share your music.'];
  const batchLock = useRef(false),input = useRef(null),heading = useRef(null);
  const [drag, setDrag] = useState(false),[notice, setNotice] = useState(''),[sending, setSending] = useState(false),[batchGenre, setBatchGenre] = useState(''),[attentionOnly, setAttentionOnly] = useState(false);
  const [batchDetails, setBatchDetails] = useState({ artist: '', album: '', artwork: null });
  const [coverLoading, setCoverLoading] = useState(false),[batchFeedback, setBatchFeedback] = useState('');
  const coverInput = useRef(null);
  const [genreBatch, setGenreBatch] = useState({ running: false, message: '' });
  const admin = user?.role === 'admin',busy = sending || q.items.some((t) => ['uploading', 'enhancing'].includes(t.status));
  const pending = q.items.filter((t) => t.status !== 'done'),completed = q.items.filter((t) => t.status === 'done');
  const reviewable = pending.filter(item => item.status === 'ready' && !item.detecting);
  const needsGenre = reviewable.filter(item => !item.genre);
  const searchableGenres = needsGenre.filter(item => item.title?.trim() && item.artist?.trim());
  const missingArtist = reviewable.filter(item => !item.artist?.trim()).length;
  const missingAlbum = reviewable.filter(item => !item.album_name?.trim()).length;
  const missingCover = reviewable.filter(item => !item.coverFile && !item.catalogCoverUrl).length;
  const hasBatchDetails = !!(
    (missingArtist && batchDetails.artist.trim()) ||
    (missingAlbum && batchDetails.album.trim()) ||
    (missingCover && batchDetails.artwork)
  );
  const processing = pending.filter(item => item.detecting || item.status === 'analyzing');
  const matching = processing.length > 0;
  const needsAttention = pending.filter(item => item.error || (
    item.status === 'ready' && !item.detecting && (!item.genre || !item.title?.trim() || !hasReleaseMetadata(item))
  ));
  const visibleTracks = attentionOnly && needsAttention.length ? needsAttention : q.items;
  const ready = pending.filter((t) => t.status === 'ready' && !t.detecting && t.rightsConfirmed);
  const directRelease = admin && step === 1;
  const publishable = ready.filter((item) => item.title?.trim() && hasReleaseMetadata(item));
  useEffect(() => {heading.current?.focus();window.scrollTo({ top: 0, behavior: 'instant' });}, [step]);
  async function add(files) {if (loading || !enabled && !admin || busy) return;const list = Array.from(files || []);if (!list.some(isAudioFile)) {setNotice('Choose an audio file. You can include artwork with it.');return;}setNotice('');setAttentionOnly(false);try {const adding = q.addFiles(list);if (step === 0) navigate(uploadRoute('/upload/review'));await adding;} catch {setNotice('Files could not be added. Please try again.');}}
  async function pickBatchCover(file) {
    if (!file || coverLoading) return;
    setCoverLoading(true);
    setBatchFeedback('');
    try {
      const cover = await ensureHighResCover(file);
      const quality = await getCoverImageDimensions(cover);
      setBatchDetails(previous => ({ ...previous, artwork: { file: cover, quality, name: file.name } }));
    } catch {
      setBatchFeedback('Artwork could not load. Choose another image.');
    } finally {
      setCoverLoading(false);
    }
  }
  function applyBatchDetails() {
    const count = q.fillBatchDetails({
      artist: batchDetails.artist.trim(), album: batchDetails.album.trim(), artwork: batchDetails.artwork,
    });
    setBatchFeedback(count ? `Updated ${count} ${count === 1 ? 'track' : 'tracks'}.` : 'No tracks needed those details.');
    setBatchDetails({ artist: '', album: '', artwork: null });
  }
  async function findBatchGenres() {
    if (genreBatch.running || !searchableGenres.length) return;
    setGenreBatch({ running: true, message: `Looking up genres for ${searchableGenres.length} tracks…` });
    try {
      const { checked, matched } = await q.findGenres(searchableGenres.map(item => item.id));
      setGenreBatch({ running: false, message: checked ? `Found genres for ${matched} of ${checked} ${checked === 1 ? 'track' : 'tracks'}.` : 'No tracks needed a lookup.' });
    } catch {
      setGenreBatch({ running: false, message: 'Genre lookup could not finish. Try again or choose genres manually.' });
    }
  }
  async function upload(items) {if (batchLock.current || busy || loading || !items.length) return;batchLock.current = true;setSending(true);try {await q.uploadAll(items);} finally {batchLock.current = false;setSending(false);}}
  if(!canUploadMusic(user))return <div className="upload-redesign"><div className="upload-empty"><Music2 size={36}/><h1>For approved creators.</h1><p>Music uploads are available to admins, approved uploaders, and artists. Listeners can explore, save, and share music.</p><Link className="upload-primary" to="/artist-registration">Apply as an artist</Link><Link to="/">Explore music</Link></div></div>;
  if (!loading && availabilityError && !admin) return <div className="upload-redesign"><div className="upload-empty"><Music2 size={36} /><h1>Couldn’t check upload availability</h1><p>Try again to check whether uploads are open.</p><button type="button" className="upload-primary" onClick={reload}>Retry</button></div></div>;
  if (!loading && !enabled && !admin) return <div className="upload-redesign"><div className="upload-empty"><Music2 size={36} /><h1>Uploads are paused</h1><p>Come back soon to share your music.</p><Link to="/library">Go to library</Link></div></div>;
  return <div className="upload-redesign upload-flow"><nav className="upload-step-nav" aria-label="Upload progress">{['Add files', 'Review', 'Upload'].map((name, index) => <button type="button" key={name} aria-current={step === index ? 'step' : undefined} disabled={busy || index > 0 && !q.items.length} onClick={() => navigate(uploadRoute(['/upload', '/upload/review', '/upload/publish'][index]))}><span>{index < step ? <Check size={14} /> : index + 1}</span>{name}</button>)}</nav>
 <header className="upload-new-header"><div><span className="upload-kicker">PUBLIC. STUDIO / 0{step + 1}</span><h1 ref={heading} tabIndex={-1}>{titles[step]}</h1><p>{descriptions[step]}</p></div><div className="flex flex-wrap gap-3"><Link to="/music-requests" className="upload-saved">Music Requests <ArrowUpRight size={16}/></Link><Link to="/unfinished-uploads" className="upload-saved">Saved uploads <ArrowUpRight size={16} /></Link></div></header>
 {requestTitle && requestArtist && requestSource && <section className="upload-warning" aria-label="Requested song"><div><strong>Requested on PUBLIC</strong><p>{requestTitle} — {requestArtist}</p><p>Choose the matching audio file below.</p></div><div className="flex flex-wrap gap-3 mt-3"><a className="upload-saved" href={requestSource} target="_blank" rel="noopener noreferrer">Open Spotify <ArrowUpRight size={15} /></a><button type="button" className="upload-saved" onClick={async () => {try {await navigator.clipboard.writeText(requestTitle + ' — ' + requestArtist);setNotice('Song details copied.');} catch {setNotice('Could not copy. You can select the title and artist above.');}}}>Copy song details</button><Link className="upload-saved" to={/^[0-9a-f]{64}$/.test(requestKey) ? '/music-requests?request=' + requestKey : '/music-requests'}>Back to request</Link></div></section>}
 <input ref={input} type="file" multiple hidden accept={AUDIO_ACCEPT + ',' + IMAGE_ACCEPT} disabled={loading || busy} onChange={(e) => {add(e.target.files);e.target.value = '';}} />
 {step === 0 && <><section className={'upload-drop-new' + (drag ? ' is-dragging' : '')} onDragOver={(e) => {e.preventDefault();setDrag(true);}} onDragLeave={() => setDrag(false)} onDrop={(e) => {e.preventDefault();setDrag(false);add(e.dataTransfer.files);}} aria-label="Add audio files"><div className="upload-drop-symbol"><ArrowUp size={29} /></div><div><h2>Add one or more audio files.</h2><p>Drop your tracks here, or choose files from your device.</p></div><button type="button" className="upload-primary" disabled={loading || busy} onClick={() => input.current?.click()}><Plus size={17} />Choose files</button><small>File tags and catalog matches fill in song details.</small></section>
 {!!q.items.length && <section className="upload-file-selection"><h2>Your selection <span>{q.items.length}</span></h2>{q.items.map((item) => <div className="upload-file-summary" key={item.id}><Music2 size={18} /><span><strong>{item.file?.name || item.title}</strong><small>{item.detecting ? 'Finding details…' : item.status === 'analyzing' ? 'Reading audio…' : item.artist || 'Ready to review'}</small></span><button type="button" disabled={busy || item.status === 'analyzing'} onClick={() => q.remove(item.id)} aria-label={'Remove ' + (item.title || 'file')}>Remove</button></div>)}</section>}</>}
 {step === 1 && (q.items.length ? <section className="upload-new-list">
  <div className="upload-session-header">
    <div>
      <h2>{q.items.length} {q.items.length === 1 ? 'track' : 'tracks'} in this batch</h2>
      <p role="status">{[
        completed.length ? completed.length + ' uploaded' : '',
        processing.length ? processing.length + ' checking details' : '',
        needsAttention.length ? needsAttention.length + ' to review' : '',
      ].filter(Boolean).join(' · ') || 'Ready to review'}</p>
    </div>
    <div className="upload-session-actions">
      {q.items.length > 1 && needsAttention.length > 0 && <button type="button" className="upload-back" aria-pressed={attentionOnly} onClick={() => setAttentionOnly(value => !value)}>{attentionOnly ? 'Show all tracks' : 'Needs attention'}</button>}
      <button type="button" className="upload-saved" disabled={loading || busy} onClick={() => input.current?.click()}><Plus size={16} /> Add files</button>
    </div>
  </div>
  {q.items.length > 1 && needsGenre.length > 0 && <div className="upload-warning flex flex-wrap items-end gap-3">
    <label className="flex flex-col gap-1">Genre for {needsGenre.length} unassigned {needsGenre.length === 1 ? 'track' : 'tracks'}
      <select className="rounded-md border bg-background px-3 py-2" value={batchGenre} disabled={loading || busy} onChange={event => setBatchGenre(event.target.value)}>
        <option value="">Choose a genre</option>
        {GENRES.map(genre => <option key={genre} value={genre}>{genre}</option>)}
      </select>
    </label>
    <button type="button" className="upload-back" disabled={!batchGenre || loading || busy} onClick={() => {
      needsGenre.forEach(item => q.patch(item.id, { genre: batchGenre }));
      setBatchGenre('');
    }}>Fill missing genres</button>
    {!!searchableGenres.length && <button type="button" className="upload-back" disabled={loading || busy || genreBatch.running} onClick={findBatchGenres}>Find missing genres</button>}
  </div>}
  {genreBatch.message && <p className="upload-note" role="status">{genreBatch.message}</p>}
  {q.items.length > 1 && (missingArtist > 0 || missingAlbum > 0 || missingCover > 0) && <details className="upload-warning">
    <summary className="cursor-pointer font-medium">Fill missing artist, album, or artwork</summary>
    <div className="mt-3 flex flex-wrap items-end gap-3">
      {missingArtist > 0 && <label className="flex flex-col gap-1">Artist for {missingArtist} {missingArtist === 1 ? 'track' : 'tracks'}
        <input className="rounded-md border bg-background px-3 py-2" maxLength={200} value={batchDetails.artist} disabled={busy || loading} onChange={event => setBatchDetails(previous => ({ ...previous, artist: event.target.value }))} />
      </label>}
      {missingAlbum > 0 && <label className="flex flex-col gap-1">Album for {missingAlbum} {missingAlbum === 1 ? 'track' : 'tracks'}
        <input className="rounded-md border bg-background px-3 py-2" maxLength={300} value={batchDetails.album} disabled={busy || loading} onChange={event => setBatchDetails(previous => ({ ...previous, album: event.target.value }))} />
      </label>}
      {missingCover > 0 && <div className="flex max-w-full flex-col gap-1">
        <span>Artwork for {missingCover} {missingCover === 1 ? 'track' : 'tracks'}</span>
        <input ref={coverInput} type="file" accept={IMAGE_ACCEPT} hidden onChange={event => {
          void pickBatchCover(event.target.files?.[0]);event.target.value = '';
        }} />
        <button type="button" className="upload-saved" disabled={busy || loading || coverLoading} onClick={() => coverInput.current?.click()}>
          {coverLoading ? 'Preparing artwork…' : batchDetails.artwork ? 'Change batch artwork' : 'Choose batch artwork'}
        </button>
        {batchDetails.artwork && <small className="break-all">{batchDetails.artwork.name}</small>}
      </div>}
      <button type="button" className="upload-back" disabled={busy || loading || coverLoading || !hasBatchDetails} onClick={applyBatchDetails}>Apply missing details</button>
    </div>
  </details>}
  {batchFeedback && <p className="upload-note" role="status">{batchFeedback}</p>}
  {visibleTracks.map((item) => <UploadTrackEditor key={item.id} item={item} initiallyExpanded={q.items.length <= 2 || !!item.error} reviewOnly isAdmin={admin} disabled={loading || busy} onChange={(data) => q.patch(item.id, data)} onFindGenre={() => q.findGenre(item.id)} onRemove={() => q.remove(item.id)} onUpload={() => {}} />)}</section> : <EmptyUpload to={uploadRoute('/upload')} />)}
 {step === 2 && (q.items.length ? <section className="upload-publish-panel"><div className="upload-publish-heading"><span className="upload-track-icon hidden"><Music2 size={24} /></span><div><h2>{q.items.length} {q.items.length === 1 ? 'track' : 'tracks'} in your session</h2><p>{completed.length} complete{matching ? ' · Matching metadata…' : ''}</p></div></div>{q.items.map((item) => {const publicReady = hasReleaseMetadata(item);return <div className="upload-file-summary" key={item.id}>{item.coverPreviewUrl ? <img src={item.coverPreviewUrl} alt="" /> : <Music2 size={22} />}<span><strong>{item.title}</strong><small>{item.artist || 'Artist not set'} · {item.status === 'done' ? item.releaseStatus === 'approved' ? 'Published' : item.releaseStatus === 'pending' ? 'Awaiting review' : 'Saved privately' : publicReady ? 'Publish on PUBLIC.' : 'Save privately'}</small>{item.error && <small role="alert" className="upload-inline-error">{item.error}</small>}</span>{item.status === 'done' ? <Check size={19} /> : ['uploading', 'enhancing'].includes(item.status) ? <Loader2 size={19} className="animate-spin" /> : <Link to={uploadRoute('/upload/review')}>Edit</Link>}</div>;})}

 {!pending.length && <div className="upload-success" role="status"><Check size={24} /><h3>You’re all set.</h3><p>Your tracks have been saved. Finished releases are live on PUBLIC.</p><Link to="/my-uploads">View your uploads <ArrowUpRight size={15} /></Link></div>}</section> : <EmptyUpload to={uploadRoute('/upload')} />)}
 {(step === 2 || directRelease) && !!pending.length && <label className="upload-rights"><input type="checkbox" checked={pending.every((t) => t.rightsConfirmed)} disabled={busy} onChange={(e) => pending.forEach((item) => q.patch(item.id, { rightsConfirmed: e.target.checked }))} />I own or have permission to share the audio, artwork, and videos in this session.</label>}
 {loading && <p role="status" className="upload-note">Checking upload availability…</p>}{notice && <p role="alert" className="upload-inline-error">{notice}</p>}{q.catalogError && <div className="upload-warning" role="alert"><p>{q.catalogError}</p><button type="button" onClick={q.refreshDuplicates}>Retry check</button></div>}
 <footer className="upload-flow-footer"><div>{step > 0 ? <button type="button" className="upload-back" disabled={busy} onClick={() => navigate(uploadRoute(step === 2 ? '/upload/review' : '/upload'))}><ArrowLeft size={16} />{step === 2 ? 'Back to review' : 'Add more files'}</button> : <span>Step 1 of 3</span>}</div><div className="upload-flow-next">{step === 0 ? <button type="button" className="upload-primary" disabled={!q.items.length || loading || busy} onClick={() => navigate(uploadRoute('/upload/review'))}>Review tracks <ArrowRight size={16} /></button> : directRelease ? <>
   <button type="button" className="upload-primary" disabled={loading || busy || !publishable.length} onClick={() => upload(publishable)}>{busy ? 'Uploading…' : 'Upload ' + publishable.length + (publishable.length === 1 ? ' track to PUBLIC' : ' tracks to PUBLIC')} <ArrowUp size={16} /></button>
   {!!pending.length && <button type="button" className="upload-back" disabled={loading || busy} onClick={() => navigate(uploadRoute('/upload/publish'))}>Upload options <ArrowRight size={16} /></button>}
   {!pending.length && !!completed.length && <Link className="upload-saved" to="/my-uploads">View your uploads <ArrowUpRight size={16} /></Link>}
 </> : step === 1 ? <button type="button" className="upload-primary" disabled={!q.items.length || loading || busy} onClick={() => navigate(uploadRoute('/upload/publish'))}>Continue<ArrowRight size={16} /></button> : pending.length ? <button type="button" className="upload-primary" disabled={busy || loading || !ready.length} onClick={() => upload(ready)}>{busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={16} />} {busy ? 'Uploading…' : 'Upload ' + ready.length + ' ' + (ready.length === 1 ? 'track' : 'tracks')}</button> : <Link className="upload-primary" to={uploadRoute('/upload')}>Add more music <Plus size={16} /></Link>}</div></footer>
 <p className="upload-bottom-note">Your queue stays with you as you move between steps. Keep this tab open until uploads finish.</p>
 {q.dupes?.length > 0 && <DuplicateModal tracks={q.dupes} onClose={() => q.setDupes(null)} onRemove={(id) => q.remove(id)} />}</div>;
}
function EmptyUpload({to}) {return <div className="upload-empty"><Music2 size={32} /><h2>Add your music first.</h2><p>Your session is empty. Choose audio files to get started.</p><Link className="upload-primary" to={to}>Choose files</Link></div>;}