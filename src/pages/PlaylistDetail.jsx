import {DragDropContext,Droppable,Draggable} from '@hello-pangea/dnd';
import './track-editorial.css';
import { getPlaylist } from "@/lib/collaborativePlaylists";
import PlaylistCollaborators from "@/components/playlist/PlaylistCollaborators";
import PlaylistActionsSheet from '@/components/playlist/PlaylistActionsSheet';
import PlaylistArtwork from '@/components/playlist/PlaylistArtwork';
import MotionGradient from '@/components/MotionGradient';
import { getUsersByIds } from '@/lib/userLookup';
import { shareLink } from '@/lib/shareLink';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { usePlayer } from '@/context/PlayerContext';
import { readAllPages } from '@/lib/readPages';
import { removePlaylistTracks, movePlaylistSong, shufflePlaylist } from '@/lib/playlistActions';
import { Play, Pause, Shuffle, Plus, Pencil, Trash2, Share2, ListMusic, Search, GripVertical, Users, X, Check, Loader2, ImagePlus, ChevronLeft, MoreHorizontal, Copy } from 'lucide-react';
import TrackRow from '@/components/TrackRow';
import AddToPlaylistPicker from '@/components/playlist/AddToPlaylistPicker';
import EmptyState from '@/components/EmptyState';
import LoadError from '@/components/LoadError';
import { useToast } from '@/components/ui/use-toast';
import { useCoverUrl } from '@/hooks/useCoverUrl';
import '@/components/playlist/playlist-detail.css';
const durationLabel = (seconds) => {
  if (!seconds) return '';
  const hours = Math.floor(seconds / 3600), minutes = Math.floor((seconds % 3600) / 60);
  return hours ? hours + ' hr ' + minutes + ' min' : minutes + ' min';
};
export default function PlaylistDetail() {
  const { id } = useParams(),nav = useNavigate(),{ user } = useAuth(),p = usePlayer(),{ toast } = useToast();
  const [playlist, setPlaylist] = useState(null),[tracks, setTracks] = useState([]),[loading, setLoading] = useState(true),[error, setError] = useState(false);
  const [showMore, setShowMore] = useState(false),[managing, setManaging] = useState(false);
  const [showCollaborators,setShowCollaborators]=useState(false);
  const [editing, setEditing] = useState(false),[showAdd, setShowAdd] = useState(false),[busy, setBusy] = useState(false),[savedState, setSavedState] = useState(null);
  const [query, setQuery] = useState(''),[sort, setSort] = useState('custom'),[selected, setSelected] = useState(new Set());
  const [form, setForm] = useState({ name: '', description: '', is_public: true }),[coverFile, setCoverFile] = useState(null),[preview, setPreview] = useState('');
  const [creator, setCreator] = useState(null);
  const version = useRef(0),writeLock = useRef(false),imageMemo = useRef(null),baseline = useRef(null),savedRead = useRef(0),dragSnapshot=useRef(null);
  const [loadedScope, setLoadedScope] = useState(null);
  const savedScope = JSON.stringify([user?.id, id]);
  const load = useCallback(async () => {
    const v = ++version.current;setLoading(true);setError(false);
    try {
      const pl = await getPlaylist(id),ids = [...new Set(pl.track_ids || [])];let list = [];
      for (let start = 0; start < ids.length; start += 200) list.push(...(await readAllPages((opts) => base44.entities.Track.filter({ id: { $in: ids.slice(start, start + 200) } }, { ...opts }))));
      if (v !== version.current) return;
      const order = new Map(ids.map((id, i) => [id, i]));list.sort((a, b) => order.get(a.id) - order.get(b.id));
      setPlaylist(pl);setLoadedScope(savedScope);setTracks(list);baseline.current = pl;setForm({ name: pl.name || '', description: pl.description || '', is_public: !!pl.is_public });
    } catch {if (v === version.current) setError(true);} finally {if (v === version.current) setLoading(false);}
  }, [id, savedScope]);
  useEffect(() => {setSelected(new Set());setManaging(false);setEditing(false);setShowAdd(false);setCoverFile(null);setPreview('');setQuery('');setSort('custom');setShowMore(false);setShowCollaborators(false);dragSnapshot.current=null;load();return () => {version.current++;};}, [load]);
  const saved = savedState?.scope === savedScope && savedState.value;
  useEffect(() => {
    if (!user?.id) return;
    let alive = true;
    const request = ++savedRead.current;
    base44.entities.SavedPlaylist.filter({ user_id: user.id, playlist_id: id }, { sort: '-created_date', limit: 1 }).then((page) => {
      const rows = Array.isArray(page) ? page : page?.items;
      if (alive && request === savedRead.current && Array.isArray(rows)) {
        setSavedState({ scope: savedScope, value: rows.length > 0 });
      }
    }).catch(() => {});
    return () => { alive = false; savedRead.current++; };
  }, [id, user?.id, savedScope]);
  useEffect(() => {if (!user?.id) return;let stop = () => {};try {stop = base44.entities.Playlist.subscribe((event) => {if (event.id === id && !writeLock.current && !dragSnapshot.current) load();});} catch {}return () => stop();}, [id, user?.id, load]);
  useEffect(() => () => {if (preview) URL.revokeObjectURL(preview);}, [preview]);
  const ownerId = playlist?.creator_id || '';
  useEffect(() => {
    if (!ownerId) {setCreator(null);return;}
    let alive = true;
    getUsersByIds([ownerId]).then((rows) => {if (alive) setCreator(rows[0] || null);}).catch(() => {if (alive) setCreator(null);});
    return () => {alive = false;};
  }, [ownerId]);
  const isOwn = !!user && playlist?.creator_id === user.id;
  const canEditSongs = isOwn || !!user && playlist?.collaboration_enabled && (playlist.collaborator_ids || []).includes(user.id);
  const cover = useCoverUrl(preview || playlist?.cover_art_url || tracks.find((t) => t.cover_art_url)?.cover_art_url || '');
  const collage = useMemo(() => [...new Set(tracks.map((t) => t.cover_art_url).filter(Boolean))].slice(0, 4), [tracks]);
  const useCollage = !preview && !playlist?.cover_art_url && collage.length === 4;
  const sameQueue = tracks.length > 0 && p.queue?.length === tracks.length && tracks.every((t, i) => p.queue[i]?.id === t.id);
  const playlistActive = sameQueue && tracks.some((t) => t.id === p.currentTrack?.id);
  const playlistPlaying = playlistActive && p.isPlaying;
  const filtered = !!query.trim();
  const view = useMemo(() => {
    const term = query.trim().toLowerCase(),rows = tracks.filter((t) => !term || [t.title, t.artist, t.uploader_name].some((s) => s?.toLowerCase().includes(term)));
    if (sort === 'title') rows.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    if (sort === 'artist') rows.sort((a, b) => (a.artist || '').localeCompare(b.artist || ''));
    if (sort === 'duration') rows.sort((a, b) => (b.duration_seconds || 0) - (a.duration_seconds || 0));
    if (sort === 'shortest') rows.sort((a, b) => (a.duration_seconds || 0) - (b.duration_seconds || 0));
    return rows;
  }, [tracks, query, sort]);
  const total = tracks.reduce((n, t) => n + (t.duration_seconds || 0), 0),missing = Math.max(0, new Set(playlist?.track_ids || []).size - tracks.length);
  const meta = [tracks.length + (tracks.length === 1 ? ' song' : ' songs'), durationLabel(total), missing > 0 ? missing + ' unavailable' : ''].filter(Boolean).join(' · ');
  const showFlow = !!playlist?.flow_colors?.length && !preview;
  const hasArtwork = showFlow || useCollage || !!cover;
  const hasRestrictedSongs = playlist?.is_public && tracks.some((track) => !track.is_published);
  const showAbout = playlist?.description || hasRestrictedSongs || !playlist?.is_public;
  const creatorName = creator?.display_name || creator?.full_name || '';
  async function write(fn) {
    if (writeLock.current) return;writeLock.current = true;setBusy(true);
    try {await fn();window.dispatchEvent(new Event('playlists:changed'));}
    catch (e) {toast({ title: e?.response?.data?.error || e.message || 'Could not save. Retry.', variant: 'destructive' });} finally
    {writeLock.current = false;setBusy(false);}
  }
  async function saveEdit() {
    if (!form.name.trim()) return;
    await write(async () => {
      let url = playlist.cover_art_url || '';
      if (coverFile) {
        if (imageMemo.current?.file !== coverFile) {const r = await base44.integrations.Core.UploadFile({ file: coverFile });if (!r.file_url) throw Error('Artwork did not upload.');imageMemo.current = { file: coverFile, url: r.file_url };}
        url = imageMemo.current.url;
      }
      const original = baseline.current || playlist,values = { name: form.name.trim(), description: form.description.trim(), is_public: form.is_public };
      const payload = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== (key === 'is_public' ? !!original[key] : original[key] || '')));
      if (coverFile) {
        payload.cover_art_url = url;
        payload.flow_colors = [];
      }
      const result = Object.keys(payload).length ? await base44.entities.Playlist.update(id, payload) : playlist;
      baseline.current = result;setPlaylist(result);setEditing(false);setPreview('');setCoverFile(null);toast({ title: 'Playlist updated' });
    });
  }
  function editSongs(){setEditing(false);setManaging(true);setSelected(new Set());setQuery('');setSort('custom');}
  async function finishDrag(result){
    const snapshot=dragSnapshot.current;dragSnapshot.current=null;
    if(!snapshot||snapshot.version!==version.current||!result.destination||result.source.index===result.destination.index||!canEditSongs||writeLock.current)return;
    const moving=snapshot.rows[result.source.index],target=snapshot.rows[result.destination.index];
    if(!moving||!target)return;
    const epoch=version.current,previous=tracks,optimistic=[...tracks];
    const from=optimistic.findIndex(t=>t.id===moving.id),to=optimistic.findIndex(t=>t.id===target.id);
    optimistic.splice(to,0,...optimistic.splice(from,1));setTracks(optimistic);
    await write(async()=>{
      let updated;
      try{updated=await movePlaylistSong(id,moving.id,target.id,result.source.index<result.destination.index);}
      catch(error){if(epoch===version.current)setTracks(previous);if((error.status??error.response?.status)===409)await load();throw error;}
      if(epoch!==version.current)return;
      setPlaylist(updated);
      const order=new Map([...new Set(updated.track_ids||[])].map((value,i)=>[value,i]));
      setTracks(previous=>[...previous].sort((a,b)=>order.get(a.id)-order.get(b.id)));
    });
  }
  async function remove(ids) {
    if (!ids.length || !window.confirm('Remove ' + ids.length + ' song' + (ids.length === 1 ? '' : 's') + ' from this playlist? The songs will stay on PUBLIC.')) return;
    await write(async () => {const updated = await removePlaylistTracks(id, ids);setPlaylist(updated);setTracks((prev) => prev.filter((t) => !ids.includes(t.id)));setSelected(new Set());toast({ title: 'Removed from playlist' });});
  }
  async function share() {
    try {const result = await shareLink({ title: playlist.name, url: window.location.origin + '/playlist/' + encodeURIComponent(id) });if (result === 'copied') toast({ title: 'Playlist link copied' });}
    catch {toast({ title: 'Couldn’t share this playlist. Please try again.', variant: 'destructive' });}
  }

  async function duplicate() {
    if (!user) {nav('/login?returnTo=' + encodeURIComponent(window.location.pathname));return;}
    await write(async () => {const copy = await base44.entities.Playlist.create({ name: (playlist.name + ' — Copy').slice(0, 160), description: playlist.description || '', cover_art_url: playlist.cover_art_url || '', ...(playlist.flow_colors?.length ? { flow_colors: playlist.flow_colors } : {}), is_public: false, track_ids: tracks.map((t) => t.id) });nav('/playlist/' + copy.id);toast({ title: 'Private playlist copy created' });});
  }
  async function toggleSaved() {
    if (!user) {nav('/login?returnTo=' + encodeURIComponent(window.location.pathname));return;}
    if (writeLock.current) return;
    const request = ++savedRead.current;
    await write(async () => {
      const filter = { user_id: user.id, playlist_id: id };
      const readSaved = async () => {
        const page = await base44.entities.SavedPlaylist.filter(filter, { sort: '-created_date', limit: 1 });
        const rows = Array.isArray(page) ? page : page?.items;
        if (!Array.isArray(rows)) throw Error('Could not check saved playlists. Please retry.');
        return rows.length > 0;
      };
      const wasSaved = await readSaved();
      if (request !== savedRead.current) return;
      let failure;
      try {
        if (wasSaved) await base44.entities.SavedPlaylist.deleteMany(filter);
        else await base44.entities.SavedPlaylist.create(filter);
      } catch (error) { failure = error; }
      if (request !== savedRead.current) return;
      const isSaved = await readSaved();
      if (request !== savedRead.current) return;
      setSavedState({ scope: savedScope, value: isSaved });
      if (isSaved === wasSaved) throw failure || Error('Playlist change could not be confirmed. Please retry.');
      toast({ title: isSaved ? 'Added to your library' : 'Removed from your library' });
    });
  }
  const playAll = (shuffle) => {if (!tracks.length) return;p.setShuffle(false);p.playTrackAt(shuffle ? shufflePlaylist(tracks) : tracks, 0);};
  if (playlist && (playlist.id !== id || loadedScope !== savedScope)) return error ? <LoadError onRetry={load} /> : <div className="py-16 grid place-items-center"><Loader2 className="animate-spin" /></div>;
  if (error && !playlist) return <LoadError onRetry={load} />;
  if (loading && !playlist) return <div className="py-16 grid place-items-center"><Loader2 className="animate-spin" /></div>;
  if (!playlist) return <EmptyState title="Playlist unavailable" />;
  return <div className="track-page track-editorial track-redesigned track-artist-layout release-page playlist-release-page pl-page" data-managing={managing && canEditSongs}>
  <div className="track-detail-content">
  <section className={'release-header release-header-full' + (hasArtwork ? ' has-release-art' : '')}>
   <div className="release-toolbar">
    <button data-navigation-circle="" type="button" disabled={busy} onClick={() => window.history.state?.idx > 0 ? nav(-1) : nav(user ? '/library' : '/search')} className="release-round" aria-label="Back"><ChevronLeft size={26} /></button>
    <div className="release-toolbar-actions">
     {!editing && <>
      {canEditSongs && <button type="button" disabled={busy} onClick={() => setShowAdd(true)} className="release-round" aria-label="Add songs to playlist"><Plus size={21} /></button>}
      {!isOwn && <button type="button" disabled={busy} onClick={toggleSaved} className="release-round" aria-label={saved ? 'Remove playlist from library' : 'Save playlist to library'} aria-pressed={saved}>{saved ? <Check size={20} /> : <Plus size={20} />}</button>}
      <button type="button" disabled={busy} onClick={share} className="release-round" aria-label="Share playlist"><Share2 size={21} /></button>
      <button type="button" disabled={busy} onClick={() => setShowMore(true)} className="release-round" aria-label="More playlist options" aria-haspopup="dialog" aria-expanded={showMore}><MoreHorizontal size={22} /></button>
     </>}
    </div>
   </div>
   <div className="release-art pl-hero-art">
    {showFlow ? (
      <MotionGradient colors={playlist.flow_colors} speed={0.5} pauseWhenCovered className="absolute inset-0" />
    ) : (
      <PlaylistArtwork name={playlist.name} cover={useCollage ? '' : cover} collage={useCollage ? collage : []} />
    )}
   </div>
   <div className="track-hero-shade" aria-hidden="true" />
   <div className="track-release-info">
    {editing ? <input aria-label="Playlist name" disabled={busy} maxLength={160} className="pl-name-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /> : <h1>{playlist.name}</h1>}
    {creatorName && !editing && <div className="release-artist"><Link to={'/profile/' + creator.id}>{creatorName}</Link></div>}
    <p className="release-subtitle">{playlist.is_public ? 'Public playlist' : 'Private playlist'} · {meta}</p>
    <div className="release-play-controls">
     {!editing && <>
      <button type="button" disabled={!tracks.length} onClick={() => playlistActive ? p.togglePlay() : playAll(false)} className="release-play-button" aria-label={(playlistPlaying ? 'Pause ' : playlistActive ? 'Resume ' : 'Play ') + playlist.name}>
       {playlistPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}{playlistPlaying ? 'Pause' : playlistActive ? 'Resume' : 'Play'}
      </button>
      <button type="button" disabled={tracks.length < 2} onClick={() => playAll(true)} className="release-add-button release-shuffle-button" aria-label="Shuffle playlist"><Shuffle size={20} /><span>Shuffle</span></button>
     </>}
    </div>
    {editing && <div className="pl-edit">
     <label className="pl-pill pl-cover-change"><ImagePlus size={17} />Change cover
      <input aria-label="Playlist cover" disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => {const f = e.target.files?.[0];e.target.value = '';if (!f || writeLock.current) return;if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 10 * 1024 * 1024) {toast({ title: 'Choose a JPEG, PNG or WebP image under 10 MB', variant: 'destructive' });return;}setCoverFile(f);setPreview(URL.createObjectURL(f));}} />
     </label>
     <textarea aria-label="Playlist description" disabled={busy} maxLength={2000} rows={3} className="pl-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
     <label className="pl-check"><input type="checkbox" disabled={busy} checked={form.is_public} onChange={(e) => setForm({ ...form, is_public: e.target.checked })} /><span>Public — anyone can find this playlist</span></label>
     <div className="pl-edit-actions">
      <button type="button" disabled={busy || !form.name.trim()} onClick={saveEdit} className="pl-pill primary">{busy ? 'Saving…' : 'Save changes'}</button>
      <button type="button" disabled={busy} onClick={() => {setEditing(false);setCoverFile(null);setPreview('');setForm({ name: playlist.name, description: playlist.description || '', is_public: !!playlist.is_public });}} className="pl-pill">Cancel</button>
      <button type="button" disabled={busy} className="pl-pill" onClick={() => {if (confirm('Delete this playlist? Your songs will remain on PUBLIC.')) write(async () => {await base44.entities.Playlist.delete(id);nav('/library');});}}><Trash2 size={16} />Delete playlist</button>
     </div>
    </div>}
   </div>
  </section>

  <div className="pl-body">
  {error && <div className="pl-refresh"><button type="button" disabled={loading || busy || editing} onClick={load} className="pl-pill">Refresh playlist</button></div>}

  <section className="pl-section" aria-label="Playlist songs">
   <div className="pl-section-head"><div className="pl-section-title"><h2 className="track-details-title">{managing && canEditSongs ? 'Edit songs' : 'Songs'}</h2>{busy && <span className="pl-saving" role="status">Saving…</span>}</div>{managing && canEditSongs && <button type="button" className="pl-pill" disabled={busy} onClick={() => {setManaging(false);setSelected(new Set());}}><Check size={16} />Done</button>}</div>
   {canEditSongs && managing && <p className="pl-hint" role="status">{filtered || sort !== 'custom' ? 'Clear search and choose Playlist order to rearrange songs.' : 'Hold the handle and drag a song to change its order. Changes save automatically.'}</p>}
   {tracks.length > 0 && <div className="pl-tools" hidden={!managing || !canEditSongs}>
    <label className="pl-search"><Search size={17} aria-hidden="true" /><input aria-label="Find songs in playlist" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a song" /></label>
    <select aria-label="Sort playlist songs" value={sort} onChange={(e) => setSort(e.target.value)} className="pl-sort"><option value="custom">Playlist order</option><option value="title">Song title</option><option value="artist">Artist</option><option value="duration">Longest first</option><option value="shortest">Shortest first</option></select>
    {canEditSongs && managing && view.length > 0 && <button type="button" disabled={busy} className="pl-pill" onClick={() => setSelected((prev) => new Set([...prev, ...view.map((t) => t.id)]))}>Select visible</button>}
   </div>}
   {selected.size > 0 && canEditSongs && managing && <div className="pl-selection"><span>{selected.size} selected</span><button type="button" disabled={busy} onClick={() => setSelected(new Set())} className="pl-clear">Clear selection</button><button type="button" disabled={busy} onClick={() => remove([...selected])} className="pl-remove-selected"><Trash2 size={15} />Remove selected</button></div>}
   {!view.length ? <div className="pl-empty"><EmptyState icon={ListMusic} title={filtered ? 'No matching songs' : 'No songs yet'} description={filtered ? 'Try a different title or artist.' : canEditSongs ? 'Add songs to make this playlist your own.' : 'Check back when new music is added.'} />{filtered ? <button type="button" className="pl-pill" onClick={() => setQuery('')}>Clear search</button> : canEditSongs && <button type="button" className="pl-pill primary" disabled={busy} onClick={() => setShowAdd(true)}><Plus size={17} />Add your first songs</button>}</div> :
    <DragDropContext onDragStart={()=>{dragSnapshot.current={rows:view,version:version.current};}} onDragEnd={finishDrag}>
    <Droppable droppableId={"playlist:"+id}>{drop=><div ref={drop.innerRef} {...drop.droppableProps} className="pl-list">
    {view.map((t,i)=><Draggable key={t.id} draggableId={"playlist-song:"+t.id} index={i} isDragDisabled={!managing||!canEditSongs||busy||editing||sort!=='custom'||filtered}>{(provided,snapshot)=><div ref={provided.innerRef} {...provided.draggableProps} style={provided.draggableProps.style} data-reordering={snapshot.isDragging} className={"pl-row" + (managing && canEditSongs ? " has-controls" : "")} data-current={p.currentTrack?.id === t.id} aria-current={p.currentTrack?.id === t.id ? "true" : undefined}>
    {canEditSongs && managing && <input disabled={busy} aria-label={'Select ' + t.title} type="checkbox" checked={selected.has(t.id)} onChange={() => setSelected((prev) => {const next = new Set(prev);next.has(t.id) ? next.delete(t.id) : next.add(t.id);return next;})} />}
    <div className="pl-row-main"><TrackRow track={t} index={i} queue={tracks} queueIndex={tracks.findIndex((row) => row.id === t.id)} showArt />{playlist.track_contributors?.[t.id] && <p className="pl-contributor">Added by {playlist.track_contributors[t.id].name || "a collaborator"}</p>}</div>
    {canEditSongs&&managing&&<div className="pl-row-actions">
     <div {...provided.dragHandleProps} className="pl-drag" aria-label={"Reorder "+t.title} title="Hold and drag to reorder"><GripVertical size={19}/></div>
     <button type="button" disabled={busy} onClick={()=>remove([t.id])} aria-label={'Remove '+t.title+' from playlist'}><X size={15}/></button>
    </div>}
   </div>}</Draggable>)}{drop.placeholder}</div>}</Droppable></DragDropContext>}
  </section>

  {showAbout && <section className="pl-about" aria-label="About this playlist">
   <h2 className="track-details-title">About this playlist</h2>
   {playlist.description && <p className="pl-desc">{playlist.description}</p>}
   {hasRestrictedSongs && <p className="pl-note">Private or pending songs are only playable by their owner until published.</p>}
   {!playlist.is_public && <p className="pl-note">Only accounts with access can open this private playlist link.</p>}
  </section>}
  </div>
  </div>

  {showMore && <PlaylistActionsSheet name={playlist.name} cover={cover} subtitle={meta + ' · ' + (playlist.is_public ? 'Public playlist' : 'Private playlist')} onClose={() => setShowMore(false)} actions={[
    { label: 'Add to queue', description: 'Play after your current queue', icon: ListMusic, disabled: !tracks.length, onClick: () => {p.addManyToQueue(tracks);toast({ title: 'Playlist added to queue' });} },
    ...(!isOwn && canEditSongs ? [{ label: 'Add songs', icon: Plus, disabled: busy, onClick: () => setShowAdd(true) }, { label: 'Edit songs', icon: ListMusic, disabled: busy, onClick: editSongs }] : []),
    ...(isOwn ? [
    { label: 'Add songs', icon: Plus, disabled: busy, onClick: () => setShowAdd(true) },
    { label: 'Edit songs', description: 'Hold and drag to reorder songs', icon: GripVertical, disabled: busy, onClick: editSongs },
    { label: playlist.collaboration_enabled?'Manage collaborators':'Invite collaborators', description:'Choose who can edit this playlist', icon: Users, disabled:busy, onClick:()=>setShowCollaborators(true) },
    { label: 'Edit playlist details', description: 'Artwork, name and privacy', icon: Pencil, disabled: busy, onClick: () => {setManaging(false);setSelected(new Set());setEditing(true);} }] :
    [{ label: saved ? 'Remove from library' : 'Save to library', icon: saved ? Check : Plus, disabled: busy, onClick: toggleSaved }]),
    { label: 'Make a copy', description: 'Create your own private version', icon: Copy, disabled: busy, onClick: duplicate }]
    } />}
  {showCollaborators&&isOwn&&<PlaylistCollaborators playlist={playlist} onSaved={setPlaylist} onClose={()=>setShowCollaborators(false)}/>}
  {showAdd && <AddToPlaylistPicker playlist={playlist} onClose={() => {setShowAdd(false);load();}} />}
 </div>;
}