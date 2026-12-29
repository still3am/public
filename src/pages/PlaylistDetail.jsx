import {ReleaseLoading} from "@/components/ContentSkeleton";
import {BrandMark} from '@/components/Logo';
import ArtworkViewer from "@/components/ArtworkViewer";
import {DragDropContext,Droppable,Draggable} from '@hello-pangea/dnd';
import './track-editorial.css';
import { getPlaylist } from "@/lib/collaborativePlaylists";
import { DEVICE_PLAYLIST_SIGNAL, isDevicePlaylistId, deviceAccountActive, updateDevicePlaylist, deleteDevicePlaylist, createDevicePlaylist, getDevicePlaylistCover, resolveDevicePlaylistTracks } from '@/lib/devicePlaylists';
import { useDevicePlaylistCover } from '@/hooks/usePlaylistCover';
import { useSafety } from '@/context/SafetyContext';
import { listRecords } from '@/lib/offlineCache';
import { withReadTimeout } from '@/lib/readTimeout';
import { createPlaylist, saveErrorMessage } from '@/lib/playlistStudio';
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
import { Play, Pause, Shuffle, Plus, Pencil, Trash2, Share2, ListMusic, Search, GripVertical, Users, X, Check, ImagePlus, ChevronLeft, MoreHorizontal, Copy } from 'lucide-react';
import TrackRow from '@/components/TrackRow';
import AddToPlaylistPicker from '@/components/playlist/AddToPlaylistPicker';
import EmptyState from '@/components/EmptyState';
import LoadError from '@/components/LoadError';
import { useToast } from '@/components/ui/use-toast';
import { useCoverUrl } from '@/hooks/useCoverUrl';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { formatTime } from '@/lib/audio-utils';
import '@/components/playlist/playlist-detail.css';
const durationLabel = (seconds) => {
  if (!seconds) return '';
  const hours = Math.floor(seconds / 3600), minutes = Math.floor((seconds % 3600) / 60);
  return hours ? hours + ' hr ' + minutes + ' min' : minutes + ' min';
};
function PlaylistEditRow({track, provided, isDragging, selecting, checked, disabled, onChange, onRemove}) {
  const artwork = useCoverUrl(track.cover_art_url);
  const menuButton = useRef(null);
  const artist = track.artist || track.uploader_name || 'Unknown artist';
  const duration = Number.isFinite(track.duration_seconds) && track.duration_seconds > 0 ? formatTime(track.duration_seconds) : '';
  const song = <>
    <span className="queue-track-art" aria-hidden="true">{artwork ? <img src={artwork} alt="" loading="lazy" /> : <ListMusic size={17} />}</span>
    <span className="queue-track-copy"><strong title={track.title}>{track.title}</strong><span title={artist}>{artist}</span></span>
    {duration && <span className="queue-track-duration">{duration}</span>}
  </>;
  return <div ref={provided.innerRef} {...provided.draggableProps} style={provided.draggableProps.style}
    className="pl-edit-row queue-upcoming-row song-menu-surface" data-reordering={isDragging} data-selected={checked}>
    {selecting ? <label className="pl-select-content">
      <span className="pl-row-select"><input type="checkbox" aria-label={'Select ' + track.title} checked={checked} disabled={disabled} onChange={onChange} /></span>
      {song}
    </label> : <>
      <div {...provided.dragHandleProps} className="queue-drag-handle" aria-label={provided.dragHandleProps ? 'Reorder ' + track.title : undefined} title={provided.dragHandleProps ? 'Drag to reorder' : undefined}><GripVertical size={17} /></div>
      {song}
    </>}
    {!selecting && <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button ref={menuButton} type="button" className="queue-track-menu song-menu-reveal" disabled={disabled} aria-label={'Options for ' + track.title}><MoreHorizontal size={18} /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="pl-edit-row-menu">
        <DropdownMenuItem className="min-h-11" onSelect={() => onRemove([track.id], menuButton.current)}><Trash2 size={16} />Remove from playlist</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>}
  </div>;
}
export default function PlaylistDetail() {
  const { id } = useParams(),nav = useNavigate(),{ user } = useAuth(),p = usePlayer(),{ toast } = useToast();
  const deviceOnly=isDevicePlaylistId(id),{blocked}=useSafety();
  const blockedRef=useRef(blocked);blockedRef.current=blocked;
  const [localPartial,setLocalPartial]=useState(false);
  const [playlist, setPlaylist] = useState(null),[tracks, setTracks] = useState([]),[loading, setLoading] = useState(true),[error, setError] = useState(false);
  const [showMore, setShowMore] = useState(false),[managing, setManaging] = useState(false);
  const [showCollaborators,setShowCollaborators]=useState(false);
  const [editing, setEditing] = useState(false),[showAdd, setShowAdd] = useState(false),[busy, setBusy] = useState(false),[savedState, setSavedState] = useState(null);
  const [query, setQuery] = useState(''),[sort, setSort] = useState('custom'),[selected, setSelected] = useState(new Set());
  const [form, setForm] = useState({ name: '', description: '', is_public: true }),[coverFile, setCoverFile] = useState(null),[preview, setPreview] = useState('');
  const [creator, setCreator] = useState(null);
  const [selecting, setSelecting] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [discarding, setDiscarding] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState(null);
  const [removalError, setRemovalError] = useState('');
  const [dragging, setDragging] = useState(false);
  const manageTitle = useRef(null), optionsButton = useRef(null), removalTrigger = useRef(null);
  const restoreOptionsFocus = useRef(false);
  const version = useRef(0),writeLock = useRef(false),imageMemo = useRef(null),baseline = useRef(null),savedRead = useRef(0),dragSnapshot=useRef(null);
  const [loadedScope, setLoadedScope] = useState(null);
  const savedScope = JSON.stringify([user?.id, id]);
  const load = useCallback(async () => {
    const v = ++version.current;setLoading(true);setError(false);
    try {
      const pl = await getPlaylist(id);
      if (!pl || pl.id !== id || (pl.track_ids != null && !Array.isArray(pl.track_ids))) throw new Error("Invalid playlist response");
      const ids = [...new Set(pl.track_ids || [])];let list = [];
      if(deviceOnly){
        if(!deviceAccountActive(user?.id))throw Error('Switch back to the account that saved this playlist.');
        const resolved=await resolveDevicePlaylistTracks({uid:user.id,ids,readTracks:group=>withReadTimeout(readAllPages(opts=>base44.entities.Track.filter({id:{$in:group}},{...opts})),10000),readDownloads:listRecords,blocked:blockedRef.current,online:navigator.onLine});
        if(v!==version.current||!deviceAccountActive(user.id))return;
        list=resolved.tracks;setLocalPartial(resolved.partial);
      }else for (let start = 0; start < ids.length; start += 200) list.push(...(await readAllPages((opts) => base44.entities.Track.filter({ id: { $in: ids.slice(start, start + 200) } }, { ...opts }))));
      if (v !== version.current) return;
      const order = new Map(ids.map((id, i) => [id, i]));list.sort((a, b) => order.get(a.id) - order.get(b.id));
      setPlaylist(pl);setLoadedScope(savedScope);setTracks(list);
    } catch {if (v === version.current) setError(true);} finally {if (v === version.current) setLoading(false);}
  }, [id, savedScope, deviceOnly, user?.id]);
  useEffect(() => {setSelected(new Set());setManaging(false);setEditing(false);setShowAdd(false);setCoverFile(null);setPreview('');setQuery('');setSort('custom');setShowMore(false);setShowCollaborators(false);setDragging(false);setSelecting(false);setOrderError('');setPendingRemoval(null);dragSnapshot.current=null;load();return () => {version.current++;};}, [load]);
  const saved = savedState?.scope === savedScope && savedState.value;
  useEffect(() => {
    if (!user?.id || deviceOnly) return;
    let alive = true;
    const request = ++savedRead.current;
    base44.entities.SavedPlaylist.filter({ user_id: user.id, playlist_id: id }, { sort: '-created_date', limit: 1 }).then((page) => {
      const rows = Array.isArray(page) ? page : page?.items;
      if (alive && request === savedRead.current && Array.isArray(rows)) {
        setSavedState({ scope: savedScope, value: rows.length > 0 });
      }
    }).catch(() => {});
    return () => { alive = false; savedRead.current++; };
  }, [id, user?.id, savedScope,deviceOnly]);
  useEffect(() => {if (!user?.id||deviceOnly) return;let stop = () => {};try {stop = base44.entities.Playlist.subscribe((event) => {if (event.id === id && !writeLock.current && !dragSnapshot.current) load();});} catch {}return () => stop();}, [id, user?.id, load,deviceOnly]);
  useEffect(()=>{if(!deviceOnly)return;const changed=event=>{if(event.type==='account:cleared'||event.key==='public:active-account'){if(!deviceAccountActive(user?.id)){version.current++;setPlaylist(null);setTracks([]);setLoading(false);setError(false);return;}}if(event.key===DEVICE_PLAYLIST_SIGNAL&&!editing&&!writeLock.current&&!dragSnapshot.current)load();};window.addEventListener('storage',changed);window.addEventListener('account:cleared',changed);return()=>{window.removeEventListener('storage',changed);window.removeEventListener('account:cleared',changed);};},[deviceOnly,user?.id,editing,load]);
  useEffect(() => () => {if (preview) URL.revokeObjectURL(preview);}, [preview]);
  const ownerId = playlist?.creator_id || '';
  useEffect(() => {
    if (deviceOnly) {setCreator(null);return;}
    if (!ownerId) {setCreator(null);return;}
    let alive = true;
    getUsersByIds([ownerId]).then((rows) => {if (alive) setCreator(rows[0] || null);}).catch(() => {if (alive) setCreator(null);});
    return () => {alive = false;};
  }, [ownerId,deviceOnly]);
  const isOwn = !!user && playlist?.creator_id === user.id;
  const canEditSongs = isOwn || !!user && playlist?.collaboration_enabled && (playlist.collaborator_ids || []).includes(user.id);
  const editMode = managing && canEditSongs;
  useEffect(() => {
    if (editMode) manageTitle.current?.focus();
    else if (restoreOptionsFocus.current) {
      restoreOptionsFocus.current = false;
      optionsButton.current?.focus();
    }
  }, [editMode]);
  const localCover=useDevicePlaylistCover(playlist);
  const resolvedCover = useCoverUrl(playlist?.cover_art_url || tracks.find((t) => t.cover_art_url)?.cover_art_url || '');
  const cover=localCover||resolvedCover;
  const collage = useMemo(() => [...new Set(tracks.map((t) => t.cover_art_url).filter(Boolean))].slice(0, 4), [tracks]);
  const useCollage = !playlist?.cover_art_url && !playlist?.has_device_cover && collage.length === 4;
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
  const showFlow = !!playlist?.flow_colors?.length;
  const allVisibleSelected = view.length > 0 && view.every((track) => selected.has(track.id));
  const originalDetails = baseline.current || playlist;
  const detailsPatch = {};
  if (editing && originalDetails) {
    if (form.name.trim() !== (originalDetails.name || '').trim()) detailsPatch.name = form.name.trim();
    if (form.description.trim() !== (originalDetails.description || '').trim()) detailsPatch.description = form.description.trim();
    if (!deviceOnly && form.is_public !== !!originalDetails.is_public) detailsPatch.is_public = form.is_public;
  }
  const detailsDirty = !!coverFile || Object.keys(detailsPatch).length > 0;
  const hasArtwork = showFlow || useCollage || !!cover;
  const hasRestrictedSongs = playlist?.is_public && tracks.some((track) => !track.is_published);
  const showAbout = playlist?.description || hasRestrictedSongs || !playlist?.is_public;
  const creatorName = creator?.display_name || creator?.full_name || '';
  async function write(fn, reportError) {
    if (writeLock.current) return;writeLock.current = true;setBusy(true);
    try {await fn();window.dispatchEvent(new Event('playlists:changed'));}
    catch (error) {
      const message = saveErrorMessage(error,error?.response?.data?.error || error.message || 'Could not save. Please retry.');
      if (reportError) reportError(message);
      else toast({title: message, variant: 'destructive'});
    } finally
    {writeLock.current = false;setBusy(false);}
  }
  function openDetails() {
    baseline.current = playlist;
    setForm({ name: playlist.name || '', description: playlist.description || '', is_public: !!playlist.is_public });
    setConfirmDelete(false);
    setDiscarding(false);
    setDetailError('');
    setEditing(true);
  }
  function closeDetails() {
    setEditing(false);
    setPreview('');
    setCoverFile(null);
    imageMemo.current = null;
  }
  function requestCloseDetails() {
    if (writeLock.current) return;
    if (discarding) setDiscarding(false);
    else if (detailsDirty) {
      setConfirmDelete(false);
      setDiscarding(true);
    } else closeDetails();
  }
  function chooseCover(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || writeLock.current) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setDetailError('Choose a JPEG, PNG, or WebP image up to 10 MB.');
      return;
    }
    setDetailError('');
    setCoverFile(file);
    setPreview(URL.createObjectURL(file));
  }
  async function saveEdit() {
    if (!isOwn || !form.name.trim() || !detailsDirty || confirmDelete || discarding) return;
    setDetailError('');
    await write(async () => {
      /** @type {typeof detailsPatch & {cover_art_url?:string,flow_colors?:string[]}} */
      const payload = {...detailsPatch};
      if(deviceOnly){const result=await updateDevicePlaylist(user.id,id,payload,{expectedRevision:baseline.current?.revision,coverFile:coverFile||undefined});setPlaylist(result);closeDetails();toast({title:'Playlist updated on this device'});return;}
      if (coverFile) {
        if (imageMemo.current?.file !== coverFile) {
          const upload = await base44.integrations.Core.UploadFile({file: coverFile});
          if (!upload.file_url) throw Error('Artwork did not upload.');
          imageMemo.current = {file: coverFile, url: upload.file_url};
        }
        payload.cover_art_url = imageMemo.current.url;
        payload.flow_colors = [];
      }
      const result = await base44.entities.Playlist.update(id, payload);
      setPlaylist(result);
      closeDetails();
      toast({ title: 'Playlist updated' });
    }, setDetailError);
  }
  function deletePlaylist() {
    if (!isOwn || !confirmDelete) return;
    setDetailError('');
    write(async () => {if(deviceOnly)await deleteDevicePlaylist(user.id,id);else await base44.entities.Playlist.delete(id);nav('/library');}, setDetailError);
  }
  function editSongs() {
    setOrderError('');
    setSelecting(false);
    setSelected(new Set());
    setQuery('');
    setSort('custom');
    setManaging(true);
  }
  function closeManage() {
    restoreOptionsFocus.current = true;
    setManaging(false);
    setQuery('');
    setSort('custom');
    setSelected(new Set());
  }
  function toggleSelecting() {
    setSelecting(!selecting);
    setSelected(new Set());
  }
  function toggleSong(id) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function toggleVisible() {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const track of view) {
        if (allVisibleSelected) next.delete(track.id);
        else next.add(track.id);
      }
      return next;
    });
  }
  async function finishDrag(result){
    const snapshot=dragSnapshot.current;dragSnapshot.current=null;setDragging(false);
    if(!snapshot||snapshot.version!==version.current||!result.destination||result.source.index===result.destination.index||!canEditSongs||writeLock.current)return;
    const moving=snapshot.rows[result.source.index],target=snapshot.rows[result.destination.index];
    if(!moving||!target)return;
    setOrderError('');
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
    }, setOrderError);
  }
  function confirmRemoval(ids, trigger) {
    removalTrigger.current = trigger;
    setRemovalError('');
    setPendingRemoval(ids);
  }
  async function remove() {
    if (!canEditSongs || !pendingRemoval?.length) return;
    setRemovalError('');
    const ids = new Set(pendingRemoval);
    await write(async () => {
      const updated = await removePlaylistTracks(id, pendingRemoval);
      setPlaylist(updated);
      setTracks((previous) => previous.filter((track) => !ids.has(track.id)));
      setSelected((previous) => new Set([...previous].filter((trackId) => !ids.has(trackId))));
      setPendingRemoval(null);
      toast({ title: 'Removed from playlist' });
    }, setRemovalError);
  }
  async function share() {
    if(deviceOnly)return;
    try {const result = await shareLink({ title: playlist.name, url: window.location.origin + '/playlist/' + encodeURIComponent(id) });if (result === 'copied') toast({ title: 'Playlist link copied' });}
    catch {toast({ title: 'Couldn’t share this playlist. Please try again.', variant: 'destructive' });}
  }

  async function duplicate() {
    if (!user) {nav('/login?returnTo=' + encodeURIComponent(window.location.pathname));return;}
    await write(async () => {const payload={name:(playlist.name+' — Copy').slice(0,160),description:playlist.description||'',flow_colors:playlist.flow_colors||[],is_public:false,track_ids:deviceOnly?playlist.track_ids:tracks.map(t=>t.id)};const copy=deviceOnly?await createDevicePlaylist(user.id,payload,await getDevicePlaylistCover(id,user.id)):await createPlaylist(base44,{...payload,cover_art_url:playlist.cover_art_url||''});nav('/playlist/'+copy.id);toast({title:deviceOnly?'Private device playlist copy created':'Private playlist copy created'});});
  }
  async function copyToDevice(){
    if(!user?.id||deviceOnly)return;
    await write(async()=>{const copy=await createDevicePlaylist(user.id,{name:(playlist.name+' — Copy').slice(0,160),description:playlist.description||'',is_public:false,flow_colors:playlist.flow_colors||[],track_ids:tracks.map(t=>t.id)});nav('/playlist/'+copy.id);toast({title:'Private copy saved on this device'});});
  }
  async function copyToAccount(){
    if(!deviceOnly||!deviceAccountActive(user?.id))return;
    await write(async()=>{const blob=await getDevicePlaylistCover(id,user.id);let cover_art_url='';if(blob){const uploaded=await base44.integrations.Core.UploadFile({file:new File([blob],'playlist-cover.'+(blob.type==='image/png'?'png':blob.type==='image/webp'?'webp':'jpg'),{type:blob.type})});if(!uploaded?.file_url)throw Error('Could not upload your cover. The device copy is unchanged.');cover_art_url=uploaded.file_url;}const copy=await createPlaylist(base44,{name:playlist.name,description:playlist.description||'',is_public:false,track_ids:playlist.track_ids,cover_art_url,flow_colors:playlist.flow_colors||[]});nav('/playlist/'+copy.id);toast({title:'Private cloud copy saved',description:'The original remains on this device.'});});
  }
  async function toggleSaved() {
    if(deviceOnly)return;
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
  if(deviceOnly&&!deviceAccountActive(user?.id))return <EmptyState title="Playlist unavailable" description="This private playlist belongs to another account or device." action={<Link to="/library">Back to library</Link>}/>;
  if (playlist && (playlist.id !== id || loadedScope !== savedScope)) return error ? <LoadError onRetry={load} /> : <ReleaseLoading label="Loading playlist…" backTo={user?"/library":"/search"} backLabel={user?"Library":"Search"}/>;
  if (error && !playlist) return <LoadError onRetry={load} />;
  if (loading && !playlist) return <ReleaseLoading label="Loading playlist…" backTo={user?"/library":"/search"} backLabel={user?"Library":"Search"}/>;
  if (!playlist) return <EmptyState title="Playlist unavailable" description="This playlist may be private or no longer available." action={<Link className="pm-recovery" to="/search">Explore music</Link>} />;
  return <div className="track-page track-editorial track-redesigned track-artist-layout release-page playlist-release-page pl-page" data-managing={editMode}>
  <div className="track-detail-content">
  {editMode && <header className="pl-manage-head">
    <div className="pl-manage-bar">
      <button type="button" data-navigation-circle="" className="pl-icon-button" aria-label="Back to playlist" onClick={closeManage} disabled={busy || dragging}><ChevronLeft size={24} /></button>
      <button type="button" className="pl-pill primary" disabled={busy || dragging} onClick={closeManage}>Done</button>
    </div>
    <h1 ref={manageTitle} tabIndex={-1}>Edit songs</h1>
    <p>{playlist.name} · {meta}</p>
  </header>}
  {!editMode && <section className={'release-header release-header-full' + (hasArtwork ? ' has-release-art' : '')}>
   <div className="release-toolbar">
    <button data-navigation-circle="" type="button" disabled={busy} onClick={() => window.history.state?.idx > 0 ? nav(-1) : nav(user ? '/library' : '/search')} className="release-round" aria-label="Back"><ChevronLeft size={26} /></button>
    <div className="release-toolbar-actions">
        <ArtworkViewer title={playlist.name} artist={creatorName} cover={showFlow || useCollage ? null : cover} tracks={tracks} />
      {canEditSongs && <button type="button" disabled={busy} onClick={() => setShowAdd(true)} className="release-round" aria-label="Add songs to playlist"><Plus size={21} /></button>}
      {!isOwn && <button type="button" disabled={busy} onClick={toggleSaved} className="release-round" aria-label={saved ? 'Remove playlist from library' : 'Save playlist to library'} aria-pressed={saved}>{saved ? <Check size={20} /> : <Plus size={20} />}</button>}
      {!deviceOnly&&<button type="button" disabled={busy} onClick={share} className="release-round" aria-label="Share playlist"><Share2 size={21} /></button>}
      <button type="button" disabled={busy} ref={optionsButton} onClick={() => setShowMore(true)} className="release-round" aria-label="More playlist options" aria-haspopup="dialog" aria-expanded={showMore}><MoreHorizontal size={22} /></button>
    </div>
   </div>
   <div className="release-art">
    {showFlow ? (
      <MotionGradient colors={playlist.flow_colors} speed={0.5} pauseWhenCovered className="absolute inset-0" />
    ) : (
      <PlaylistArtwork name={playlist.name} cover={useCollage ? '' : cover} collage={useCollage ? collage : []} />
    )}
   </div>
   <div className="track-hero-shade" aria-hidden="true" />
   <div className="track-release-info">
    <h1>{playlist.name}</h1>
    {creatorName && <div className="release-artist"><Link to={'/profile/' + creator.id}>{creatorName}</Link></div>}
    <p className="release-subtitle">{deviceOnly?'On this device':playlist.is_public ? 'Public playlist' : 'Private playlist'} · {meta}</p>
    <div className="release-play-controls">
      <button type="button" disabled={!tracks.length} onClick={() => playlistActive ? p.togglePlay() : playAll(false)} className="release-play-button" aria-label={(playlistPlaying ? 'Pause ' : playlistActive ? 'Resume ' : 'Play ') + playlist.name}>
       {playlistPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}{playlistPlaying ? 'Pause' : playlistActive ? 'Resume' : 'Play'}
      </button>
      <button type="button" disabled={tracks.length < 2} onClick={() => playAll(true)} className="release-add-button release-shuffle-button" aria-label="Shuffle playlist"><Shuffle size={20} /><span>Shuffle</span></button>
    </div>
   </div>
  </section>}

  <div className={editMode ? "pl-body pl-manage-body" : "pl-body"}>
  {deviceOnly&&localPartial&&!error&&<p className="pl-note" role="status">Some songs couldn’t refresh. Downloaded songs remain available.</p>}
  {error && <div className="pl-refresh"><button type="button" disabled={loading || busy || editing} onClick={load} className="pl-pill">Refresh playlist</button></div>}

  <section className="pl-section" aria-label="Playlist songs">
   {editMode ? <>
    <div className="pl-manage-actions">
      <button type="button" className="pl-pill" disabled={busy || dragging} onClick={() => setShowAdd(true)}><Plus size={18} />Add songs</button>
      {tracks.length > 0 && <button type="button" className="pl-pill" disabled={busy || dragging} aria-pressed={selecting} onClick={toggleSelecting}>{selecting ? 'Cancel selection' : 'Select songs'}</button>}
      {busy && <span className="pl-saving" role="status">Saving…</span>}
    </div>
    {orderError && <p className="pl-edit-error" role="alert">{orderError}</p>}
    {tracks.length > 0 && <>
      <div className="pl-tools">
        <label className="pl-search"><Search size={17} aria-hidden="true" /><input aria-label="Find songs in playlist" type="search" value={query} disabled={dragging} onChange={(e) => setQuery(e.target.value)} placeholder="Find a song" /></label>
        <select aria-label="Sort playlist songs" value={sort} disabled={dragging} onChange={(e) => setSort(e.target.value)} className="pl-sort"><option value="custom">Playlist order</option><option value="title">Song title</option><option value="artist">Artist</option><option value="duration">Longest first</option><option value="shortest">Shortest first</option></select>
      </div>
      {!selecting && tracks.length > 1 && <p className="pl-hint">{filtered || sort !== 'custom' ? 'Clear search and return to Playlist order to reorder.' : 'Drag to reorder. Changes save automatically.'}</p>}
      {selecting && (view.length > 0 || selected.size > 0) && <div className="pl-manage-selection">
        {view.length > 0 && <button type="button" disabled={busy || dragging} aria-pressed={allVisibleSelected} className="pl-pill" onClick={toggleVisible}>{allVisibleSelected ? 'Deselect visible' : 'Select visible'}</button>}
        {selected.size > 0 && <>
          <span className="pl-saving" role="status">{selected.size} selected</span>
          <button type="button" className="pl-clear" disabled={busy || dragging} onClick={() => setSelected(new Set())}>Clear selection</button>
          <button type="button" className="pl-danger-button" disabled={busy || dragging} onClick={(event) => confirmRemoval([...selected], event.currentTarget)}><Trash2 size={16} />Remove selected</button>
        </>}
      </div>}
    </>}
   </> : <div className="pl-section-head"><div className="pl-section-title"><h2 className="track-details-title">Songs</h2></div></div>}
   {!view.length ? <div className="pl-empty">
      <EmptyState icon={ListMusic} title={filtered ? 'No matching songs' : 'No songs yet'} description={filtered ? 'Try a different title or artist.' : canEditSongs ? 'Add songs to make this playlist your own.' : 'Check back when new music is added.'} />
      {filtered ? <button type="button" className="pl-pill" onClick={() => setQuery('')}>Clear search</button> : canEditSongs && !editMode && <button type="button" className="pl-pill primary" disabled={busy} onClick={() => setShowAdd(true)}><Plus size={17} />Add your first songs</button>}
    </div> : editMode ? (
      <DragDropContext onDragStart={() => {setDragging(true);dragSnapshot.current = {rows:view,version:version.current};}} onDragEnd={finishDrag}>
        <Droppable droppableId={'playlist:' + id}>{(drop) => <div ref={drop.innerRef} {...drop.droppableProps} className="pl-edit-list">
          {view.map((track, index) => <Draggable key={track.id} draggableId={'playlist-song:' + track.id} index={index} isDragDisabled={selecting || busy || sort !== 'custom' || filtered || view.length < 2}>
            {(provided, snapshot) => <PlaylistEditRow track={track} provided={provided} isDragging={snapshot.isDragging} selecting={selecting}
              checked={selected.has(track.id)} disabled={busy || dragging} onChange={() => toggleSong(track.id)} onRemove={confirmRemoval} />}
          </Draggable>)}{drop.placeholder}
        </div>}</Droppable>
      </DragDropContext>
    ) : <div className="pl-list">{view.map((track, index) => <div key={track.id} className="pl-row" data-current={p.currentTrack?.id === track.id} aria-current={p.currentTrack?.id === track.id ? 'true' : undefined}>
      <div className="pl-row-main"><TrackRow track={track} index={index} queue={tracks} queueIndex={tracks.findIndex((row) => row.id === track.id)} showArt />{playlist.track_contributors?.[track.id] && <p className="pl-contributor">Added by {playlist.track_contributors[track.id].name || 'a collaborator'}</p>}</div>
    </div>)}</div>}
  </section>
  {showAbout && !editMode && <section className="pl-about" aria-label="About this playlist">
   <h2 className="track-details-title">About this playlist</h2>
   {playlist.description && <p className="pl-desc">{playlist.description}</p>}
   {hasRestrictedSongs && <p className="pl-note">Private or pending songs are only playable by their owner until published.</p>}
   {!playlist.is_public && <p className="pl-note">{deviceOnly?'Saved privately on this device. It isn’t shared or synced; downloaded tracks work offline.':'Only accounts with access can open this private playlist link.'}</p>}
  </section>}
  </div>
  </div>

  {editing && isOwn && <Dialog open onOpenChange={(open) => {if (!open) requestCloseDetails();}}>
    <DialogContent showClose={false} className="playlist-details-dialog" onCloseAutoFocus={(event) => {event.preventDefault();optionsButton.current?.focus();}}>
      <form className="pl-details-form" onSubmit={(event) => {event.preventDefault();saveEdit();}}>
        <header className="pl-details-head">
          <div><DialogTitle>Edit playlist details</DialogTitle><DialogDescription className="sr-only">Change the cover, name, description, or visibility.</DialogDescription></div>
          <button type="button" className="pl-icon-button" aria-label="Close playlist details" disabled={busy} onClick={requestCloseDetails}><X size={20} /></button>
        </header>
        <div className="pl-details-fields" inert={discarding ? '' : undefined}>
          <div className="pl-cover-field">
            <div className="pl-cover-preview">
              {showFlow && !preview ? <MotionGradient colors={playlist.flow_colors} motion="still" className="absolute inset-0" /> :
                <PlaylistArtwork name={playlist.name} cover={preview || (useCollage ? '' : cover)} collage={preview || !useCollage ? [] : collage} />}
            </div>
            <div>
              <label className="pl-pill pl-cover-change"><ImagePlus size={17} />Change cover
                <input aria-label="Playlist cover" disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={chooseCover} />
              </label>
              {coverFile && <button type="button" className="pl-clear pl-reset-cover" disabled={busy} onClick={() => {setCoverFile(null);setPreview('');}}>Undo cover change</button>}
            </div>
          </div>
          <div className="pl-details-copy">
          <label className="pl-field"><span>Playlist name</span><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required maxLength={160} disabled={busy} /></label>
          <label className="pl-field"><span>Description <small>Optional</small></span><textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} maxLength={2000} disabled={busy} /></label>
          </div>
          {deviceOnly?<div className="pl-note"><strong>Private on this device</strong><p>Only this account can open it on this device.</p></div>:<fieldset className="pl-visibility" disabled={busy}>
            <legend>Visibility</legend>
            <label><input type="radio" name="playlist-visibility" checked={form.is_public} onChange={() => setForm({ ...form, is_public: true })} /><span><strong>Public</strong><small>Anyone can find and open this playlist.</small></span></label>
            <label><input type="radio" name="playlist-visibility" checked={!form.is_public} onChange={() => setForm({ ...form, is_public: false })} /><span><strong>Private</strong><small>Only you and people with access can open it.</small></span></label>
          </fieldset>}
          {detailError && <p className="pl-edit-error" role="alert">{detailError}</p>}
          <div className="pl-delete-area">
            {!confirmDelete ? <button type="button" className="pl-danger-button" disabled={busy} onClick={() => setConfirmDelete(true)}><Trash2 size={16} />Delete playlist</button> :
              <><p>Delete this playlist? Its songs will stay on <BrandMark/></p><div className="pl-delete-actions"><button type="button" className="pl-pill" disabled={busy} onClick={() => setConfirmDelete(false)}>Keep playlist</button><button type="button" className="pl-danger-button" disabled={busy} onClick={deletePlaylist}><Trash2 size={16} />Confirm deletion</button></div></>}
          </div>
        </div>
        <footer className="pl-details-footer">
          {discarding ? <>
            <p role="status">Discard unsaved changes?</p>
            <button type="button" className="pl-pill" autoFocus onClick={() => setDiscarding(false)}>Keep editing</button>
            <button type="button" className="pl-pill primary" onClick={closeDetails}>Discard changes</button>
          </> : <>
            <button type="button" className="pl-pill" disabled={busy} onClick={requestCloseDetails}>Cancel</button>
            <button type="submit" className="pl-pill primary" disabled={busy || confirmDelete || !detailsDirty || !form.name.trim()}>{busy && !confirmDelete ? 'Saving…' : 'Save changes'}</button>
          </>}
        </footer>
      </form>
    </DialogContent>
  </Dialog>}
  {pendingRemoval && editMode && <Dialog open onOpenChange={(open) => {if (!open && !writeLock.current) setPendingRemoval(null);}}>
    <DialogContent showClose={false} onCloseAutoFocus={(event) => {
      event.preventDefault();
      const trigger = removalTrigger.current;
      if (trigger?.isConnected) trigger.focus();
      else manageTitle.current?.focus({preventScroll:true});
    }}>
      <DialogTitle>Remove {pendingRemoval.length === 1 ? 'song' : pendingRemoval.length + ' songs'}?</DialogTitle>
      <DialogDescription>The songs will stay on <BrandMark/> This removes them from this playlist.</DialogDescription>
      {removalError && <p className="pl-edit-error" role="alert">{removalError}</p>}
      <div className="pl-delete-actions">
        <button className="pl-pill" type="button" onClick={() => setPendingRemoval(null)} disabled={busy}>Cancel</button>
        <button className="pl-danger-button" type="button" onClick={remove} disabled={busy}>{busy ? 'Removing…' : 'Remove'}</button>
      </div>
    </DialogContent>
  </Dialog>}
  {showMore && <PlaylistActionsSheet name={playlist.name} cover={cover} subtitle={meta + ' · ' + (deviceOnly?'On this device':playlist.is_public ? 'Public playlist' : 'Private playlist')} onClose={() => setShowMore(false)} actions={[
    { label: 'Add to queue', description: 'Play after your current queue', icon: ListMusic, disabled: !tracks.length, onClick: () => {p.addManyToQueue(tracks);toast({ title: 'Playlist added to queue' });} },
    ...(!isOwn && canEditSongs ? [{ label: 'Add songs', icon: Plus, disabled: busy, onClick: () => setShowAdd(true) }, { label: 'Edit songs', icon: ListMusic, disabled: busy, onClick: editSongs }] : []),
    ...(isOwn ? [
    { label: 'Add songs', icon: Plus, disabled: busy, onClick: () => setShowAdd(true) },
    { label: 'Edit songs', description: 'Hold and drag to reorder songs', icon: GripVertical, disabled: busy, onClick: editSongs },
    ...(!deviceOnly?[{ label: playlist.collaboration_enabled?'Manage collaborators':'Invite collaborators', description:'Choose who can edit this playlist', icon: Users, disabled:busy, onClick:()=>setShowCollaborators(true) }]:[]),
    { label: 'Edit playlist details', description: 'Artwork, name and privacy', icon: Pencil, disabled: busy, onClick: openDetails }] :
    [{ label: saved ? 'Remove from library' : 'Save to library', icon: saved ? Check : Plus, disabled: busy, onClick: toggleSaved }]),
    { label: 'Make a copy', description: deviceOnly?'Create another private device playlist':'Create your own private version', icon: Copy, disabled: busy, onClick: duplicate },
     ...(user?.id?[{label:deviceOnly?'Save private cloud copy':'Copy to this device',description:deviceOnly?'Keep the original; sync a separate private copy':'Create a private playlist on this device',icon:Copy,disabled:busy,onClick:deviceOnly?copyToAccount:copyToDevice}]:[])]
    } />}
  {showCollaborators&&isOwn&&!deviceOnly&&<PlaylistCollaborators playlist={playlist} onSaved={setPlaylist} onClose={()=>setShowCollaborators(false)}/>}
  {showAdd && <AddToPlaylistPicker playlist={playlist} onClose={() => setShowAdd(false)} onAdded={load} />}
 </div>;
}