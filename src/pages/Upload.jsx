import AutoRecover from "@/components/AutoRecover";
import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Upload as UploadIcon, Lock } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useUpload } from '@/context/UploadContext';
import { useUploadsEnabled } from '@/hooks/useUploadsEnabled';
import { MEDIA_ACCEPT } from '@/hooks/useUploadQueue';
export default function Upload() {
  const { user } = useAuth(),q = useUpload(),availability = useUploadsEnabled(),input = useRef(null);const [consent, setConsent] = useState(''),[error, setError] = useState('');
  const allowed = !!user?.id && (user.role === 'admin' || availability.enabled) && !availability.loading && !user.disabled && !user.is_blocked;
  const params = new URLSearchParams(useLocation().search),title = params.get('request_title'),artist = params.get('request_artist'),source = params.get('request_source'),key = params.get('request');
  async function add(files) {if (!allowed || consent !== user?.id) return;setError('');try {await q.addFiles(files, { rightsConfirmed: consent === user.id });} catch (e) {setError(e.message);}}
  return <div className="max-w-3xl mx-auto pb-8 space-y-5">
  <header className="page-intro">
   
   <h1>Your files. Your music.</h1>
   <p>Upload for private listening. Request publication separately when you want to share a release with Public.</p>
  </header>
  {title && artist && /^https:\/\/open\.spotify\.com\/track\/[a-zA-Z0-9]{22}$/.test(source) &&
    <section aria-label="Requested song" className="rounded-2xl border border-border p-4 space-y-3">
    <div className="min-w-0"><p className="eyebrow">Requested song</p><strong className="block break-words">{title} — {artist}</strong></div>
    <p className="text-sm text-muted-foreground">Upload privately, then request publication from your library.</p>
    <div className="flex flex-wrap gap-2">
     <a className="playlist-action" href={source} target="_blank" rel="noopener noreferrer">Open Spotify</a>
     <button className="playlist-action" onClick={() => navigator.clipboard.writeText(title + ' — ' + artist).catch(() => setError('Select the song name to copy it.'))}>Copy song details</button>
     <Link className="playlist-action" to={/^[0-9a-f]{64}$/.test(key) ? '/music-requests?request=' + key : '/music-requests'}>Back to request</Link>
    </div>
   </section>}
  <section aria-label="Add audio files" className="rounded-3xl border border-border/70 bg-card p-4 sm:p-6 space-y-4" onDragOver={(e) => e.preventDefault()} onDrop={(e) => {e.preventDefault();if (allowed && consent === user.id) void add(e.dataTransfer.files);}}>
   <div className="flex items-center gap-3">
    <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-foreground/[.07]"><Lock size={22} aria-hidden="true" /></span>
    <div className="min-w-0">
     <h2 className="text-lg font-bold tracking-tight">Private by default</h2>
     <p className="text-xs text-muted-foreground">Files stay in your private library unless published.</p>
    </div>
   </div>
   <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-muted/60 p-3 text-center">
    {[['Audio', '50 MB'], ['Video', '100 MB'], ['Library', '1 GB']].map(([name, value]) => <div key={name} className="min-w-0"><dt className="text-xs text-muted-foreground">{name}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd></div>)}
   </dl>
   <label className="flex items-start gap-3 text-sm leading-relaxed">
    <input type="checkbox" className="mt-1 shrink-0" checked={consent === user?.id && !!user?.id} onChange={(e) => setConsent(e.target.checked ? user.id : '')} disabled={!allowed} />
    I have permission to store and listen to these files.
   </label>
   <input ref={input} aria-label="Choose audio or video files" tabIndex={-1} type="file" multiple accept={MEDIA_ACCEPT} className="sr-only" onChange={(e) => {void add(e.target.files);e.target.value = '';}} />
   <div className="grid gap-2 sm:grid-cols-2">
    <button type="button" className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-foreground px-4 py-3 text-sm font-semibold text-background disabled:opacity-40" disabled={!allowed || consent !== user?.id} onClick={() => input.current.click()}><UploadIcon size={18} aria-hidden="true" />Choose files</button>
    <Link className="playlist-action min-h-12" to="/my-uploads">Open personal library</Link>
   </div>
   {!user?.id && <p className="text-sm" role="status">Sign in to upload your files.</p>}
   {!availability.loading && availability.error && <AutoRecover scope="Upload.jsx3590" run={availability.reload} />}
   {!availability.loading && !availability.enabled && user?.role !== 'admin' && <p className="text-sm" role="status">Uploads are currently paused.</p>}
   {error && <p role="alert" className="text-sm break-words">{error}</p>}
   <div className="border-t border-border/60 pt-3 space-y-2 text-xs leading-relaxed text-muted-foreground">
    <p>Audio and video · MP3, M4A, AAC, WAV, FLAC, Ogg, Opus, MP4 and WebM. Codec support depends on your browser; every file is checked before upload.</p>
    <p>Limits are per audio or video file and per account library. Artwork up to 10 MB. Storage is also subject to platform capacity.</p>
    <p>Files play after validation and saving. Uploads continue while you browse Public; keep this tab open.</p>
   </div>
  </section>
  <div className="space-y-3" aria-live="polite">
   {q.items.length > 0 && <h2 className="text-base font-semibold">Upload activity</h2>}
   {q.items.map((item) => <article key={item.id} className="rounded-2xl border border-border p-4 space-y-2">
    <p className="font-semibold break-words">{item.title || item.file.name}</p>
    <p className="text-sm text-muted-foreground">{item.feedback || 'Waiting'}{item.status === 'error' ? (item.retryable===false?' · Automatic retry is paused.':' · Your file is retained in this open tab for retry.') : ''}</p>
    <progress max="100" value={item.progress} className="w-full h-2 accent-foreground" aria-label={`Upload ${item.file.name}`} />
    {item.status === 'error' && item.retryable!==false && <AutoRecover scope="Upload.jsx4306" run={() => q.retry(item.id)} />}
    {item.status === 'error' && <button type="button" className="min-h-11 text-sm text-muted-foreground underline" onClick={()=>q.remove(item.id)}>Remove from upload queue</button>}
    {item.status === 'done' && <Link className="text-sm underline" to="/my-uploads">Play or edit in your library</Link>}
   </article>)}
  </div>
 </div>;
}