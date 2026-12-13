import {readTake,clearTake} from '@/lib/studioHandoff';
import {canUploadMusic} from '@/lib/creatorAccess';
import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, ArrowUp, Plus, Music2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useUpload } from '@/context/UploadContext';
import { useUploadsEnabled } from '@/hooks/useUploadsEnabled';
import { AUDIO_ACCEPT, IMAGE_ACCEPT, isAudioFile } from '@/lib/audio-utils';
import UploadBatchProgress from '@/components/upload/UploadBatchProgress';
import './upload-studio.css';

export default function Upload() {
  const { user } = useAuth();
  const q = useUpload();
  const { loading, enabled, error: availabilityError, reload } = useUploadsEnabled();
  const location = useLocation();
  const studioId=location.state?.studioId;
  const [sent,setSent]=useState(null);
  const studioFile=studioId&&readTake(user?.id,studioId);
  const sending=useRef(false);
  const requestParams = new URLSearchParams(location.search),requestTitle = (requestParams.get('request_title') || '').slice(0, 200),requestArtist = (requestParams.get('request_artist') || '').slice(0, 200),requestKey = requestParams.get('request') || '';
  let requestSource = '';try {const url = new URL(requestParams.get('request_source') || '');if (url.protocol === 'https:' && url.hostname === 'open.spotify.com' && /^\/track\/[a-zA-Z0-9]{22}$/.test(url.pathname) && !url.username && !url.password && !url.port) requestSource = url.origin + url.pathname;} catch {}
  const input = useRef(null);
  const [consentAccount, setConsentAccount] = useState(null);
  const [options, setOptions] = useState({explicit:false,allowDownloads:false,catalogOnly:false});
  const [drag, setDrag] = useState(false);
  const [notice, setNotice] = useState('');
  const admin = user?.role === 'admin';
  const rightsConfirmed = !!user?.id && consentAccount === user.id;
  const uploadsAllowed = !loading && (enabled || admin);
  const hasBatch = q.items.length > 0;
  const pending = q.items.filter((item) => item.status !== 'done' && item.status !== 'error' && !item.error);
  const canChoose = uploadsAllowed && rightsConfirmed && !pending.length;

  async function add(files) {
    if (!uploadsAllowed) return;
    if (!rightsConfirmed) {
      setNotice('Confirm you have permission to share these files before uploading.');
      return;
    }
    if (!canChoose) return;
    const list = Array.from(files || []);
    if (!list.some(isAudioFile)) {
      setNotice('Choose an audio file. You can include cover artwork with it.');
      return;
    }
    setNotice('');
    try {
      await q.addFiles(list, {...options,autoUpload:true,rightsConfirmed:true});
      return true;
    } catch {
      setNotice('Files could not be prepared. Please try again.');
    }
  }
  if(!canUploadMusic(user))return <div className="upload-redesign"><div className="upload-empty"><Music2 size={36}/><h1>For approved creators.</h1><p>Music uploads are available to admins, approved uploaders, and artists. Listeners can explore, save, and share music.</p><Link className="upload-primary" to="/artist-registration">Apply as an artist</Link><Link to="/">Explore music</Link></div></div>;
  if (!hasBatch && !loading && availabilityError && !admin) return <div className="upload-redesign"><div className="upload-empty"><Music2 size={36} /><h1>Couldn’t check upload availability</h1><p>Try again to check whether uploads are open.</p><button type="button" className="upload-primary" onClick={reload}>Retry</button></div></div>;
  if (!hasBatch && !loading && !enabled && !admin) return <div className="upload-redesign"><div className="upload-empty"><Music2 size={36} /><h1>Uploads are paused</h1><p>Come back soon to share your music.</p><Link to="/library">Go to library</Link></div></div>;
  if (pending.length) return <div className="upload-redesign upload-flow upload-single-page upload-automatic is-waiting">
    <UploadBatchProgress items={q.items} pending={pending} />
  </div>;

  const failed = q.items.filter((item) => item.error && !['duplicate','possible-duplicate','preview-unavailable','offline'].includes(item.issue));
  const waitingForConnection = q.items.some((item) => item.issue === 'offline');
  const previewUnavailable = q.items.some((item) => item.issue === 'preview-unavailable');
  const failureReasons = [...new Set(failed.map((item) => item.feedback || 'Try again.'))];
  const failureMessage = failureReasons.length === 1 ? failureReasons[0] : 'Try again.';
  const possibleDuplicates = q.items.filter((item) => item.issue === 'possible-duplicate');
  const duplicates = q.items.filter((item) => item.issue === 'duplicate').length;
  const privateCount = q.items.filter((item) => item.status === 'done' && item.releaseStatus === 'private').length;
  const catalogOnlyCount = q.items.filter((item) => item.status === 'done' && item.releaseStatus === 'approved' && item.catalogOnly).length;
  const messages = [
    failed.length ? `${failed.length} ${failed.length === 1 ? 'song couldn’t upload' : 'songs couldn’t upload'}. ${failureMessage}` : '',
    previewUnavailable ? 'This Base44 preview can’t run upload checks.' : '',
    waitingForConnection ? 'Uploads paused. They’ll resume when your connection returns.' : '',
    duplicates ? `${duplicates} ${duplicates === 1 ? 'duplicate skipped' : 'duplicates skipped'}.` : '',
    possibleDuplicates.length ? `${possibleDuplicates.length} possible ${possibleDuplicates.length === 1 ? 'duplicate skipped' : 'duplicates skipped'}.` : '',
    privateCount ? `${privateCount} saved privately.` : '',
    catalogOnlyCount ? `${catalogOnlyCount} added to the public catalog.` : '',
  ].filter(Boolean);

  return <div className="upload-redesign upload-flow upload-single-page upload-automatic">
    <header className="upload-new-header">
      <h1>Upload music</h1>
      <div className="flex flex-wrap gap-3">
        <Link to="/music-requests" className="upload-saved">Music Requests <ArrowUpRight size={16} /></Link>
        <Link to="/unfinished-uploads" className="upload-saved">Saved uploads <ArrowUpRight size={16} /></Link>
      </div>
    </header>
    {studioId&&sent!==studioId&&<section className="upload-warning" aria-label="Public Studio take">
      {studioFile?<><strong>{studioFile.name}</strong><p>Review the options and confirm your rights below before uploading this Studio take.</p>
      <button type="button" className="upload-primary" disabled={!canChoose} onClick={async()=>{
        if(sending.current||!canChoose)return;
        if(readTake(user.id,studioId)!==studioFile){setNotice('Open the take in Studio again.');return;}
        sending.current=true;
        try{if(await add([studioFile])){setSent(studioId);clearTake();}}finally{sending.current=false;}
      }}>Upload Studio take</button></>:<Link to="/studio">Return to Studio to reopen this take</Link>}
    </section>}
 {requestTitle && requestArtist && requestSource && <section className="upload-warning" aria-label="Requested song"><div><strong>Requested on PUBLIC</strong><p>{requestTitle} — {requestArtist}</p><p>Choose the matching audio file below.</p></div><div className="flex flex-wrap gap-3 mt-3"><a className="upload-saved" href={requestSource} target="_blank" rel="noopener noreferrer">Open Spotify <ArrowUpRight size={15} /></a><button type="button" className="upload-saved" onClick={async () => {try {await navigator.clipboard.writeText(requestTitle + ' — ' + requestArtist);setNotice('Song details copied.');} catch {setNotice('Could not copy. You can select the title and artist above.');}}}>Copy song details</button><Link className="upload-saved" to={/^[0-9a-f]{64}$/.test(requestKey) ? '/music-requests?request=' + requestKey : '/music-requests'}>Back to request</Link></div></section>}
    <section className={'upload-drop-new' + (drag ? ' is-dragging' : '')}
      onDragOver={(event) => {event.preventDefault();event.dataTransfer.dropEffect=canChoose ? 'copy' : 'none';setDrag(canChoose);}}
      onDragLeave={() => setDrag(false)}
      onDrop={(event) => {event.preventDefault();setDrag(false);void add(event.dataTransfer.files);}}
      aria-label="Add audio files">
      <div className="upload-drop-symbol"><ArrowUp size={29} /></div>
      <div className="upload-automatic-copy">
        <h2>Upload one song or a batch</h2>
        <p>Choose or drop audio files. PUBLIC finds the song details and uploads each track automatically.</p>
        <label className="upload-rights">
          <input type="checkbox" checked={rightsConfirmed} disabled={!uploadsAllowed} onChange={(event) => {setConsentAccount(event.target.checked ? user.id : null);setNotice('');}} />
          <span>I own or have permission to share the audio and artwork I upload.</span>
        </label>
        <p className="upload-publish-note">Complete tracks go live. Songs missing an artist or cover are saved privately.</p>
        <div className="upload-catalog-choice">
          <button type="button" className="upload-back" aria-pressed={options.catalogOnly} aria-describedby="upload-catalog-description"
            disabled={!uploadsAllowed} onClick={() => setOptions((previous) => ({...previous,catalogOnly:!previous.catalogOnly}))}>Catalog only</button>
          <p id="upload-catalog-description">Keep songs searchable and shareable. Leave them off Home and Recently Added.</p>
        </div>
        <details className="upload-batch-options">
          <summary>Upload options</summary>
          <label><input type="checkbox" checked={options.explicit} onChange={(event) => setOptions({...options,explicit:event.target.checked})} /> Mark these songs explicit</label>
          <label><input type="checkbox" checked={options.allowDownloads} onChange={(event) => setOptions({...options,allowDownloads:event.target.checked})} /> Allow file downloads</label>
        </details>
      </div>
      <input ref={input} type="file" multiple hidden accept={AUDIO_ACCEPT + ',' + IMAGE_ACCEPT} disabled={!canChoose} onChange={(event) => {void add(event.target.files);event.target.value = '';}} />
      <button type="button" className="upload-primary" disabled={!canChoose} onClick={() => input.current?.click()}><Plus size={17} />Choose files</button>
    </section>
    {loading && <p role="status" className="upload-note">Checking upload availability…</p>}
    {notice && <p role="status" className="upload-note">{notice}</p>}
    {messages.length > 0 && <div className="upload-feedback">
      <p role="status">{messages.join(' ')}</p>
      <div>
        {previewUnavailable && <a className="upload-back" href="https://publicmusic.base44.app/upload" target="_blank" rel="noopener noreferrer">Open PUBLIC</a>}
        {uploadsAllowed && failed.length > 0 && <button type="button" className="upload-back" onClick={() => failed.forEach((item) => q.retry(item.id))}>Retry uploads</button>}
        {uploadsAllowed && possibleDuplicates.length > 0 && <button type="button" className="upload-back" onClick={() => {
          if (window.confirm('Upload these songs only if they are different recordings. Continue?')) possibleDuplicates.forEach((item) => q.retry(item.id,true));
        }}>Upload different recordings</button>}
        {catalogOnlyCount > 0 && <Link className="upload-back" to="/my-uploads">View uploads</Link>}
        {privateCount > 0 && <Link className="upload-back" to="/unfinished-uploads">Saved uploads</Link>}
        {!waitingForConnection && <button type="button" className="upload-back" onClick={q.clearSettled}>Dismiss</button>}
      </div>
    </div>}
    {hasBatch && !loading && !uploadsAllowed && <p role="status" className="upload-note">{availabilityError ? "Upload availability could not be checked." : "Uploads are paused."} {availabilityError && <button type="button" onClick={reload}>Retry check</button>}</p>}
  </div>;
}
