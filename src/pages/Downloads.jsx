import AutoRecover from "@/components/AutoRecover";
import {ContentRows} from "@/components/ContentSkeleton";
import {BrandMark} from '@/components/Logo';
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CloudOff, Play, Pause, Shuffle, Trash2, GripVertical, Search, X, ArrowDownUp, Check } from "lucide-react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { usePlayer } from "@/context/PlayerContext";
import { useOfflineCache } from "@/hooks/useOfflineCache";
import {getOfflineAccount} from "@/lib/offlineCache";
import {offlineDropOrder,offlineStorageSummary,offlineView,knownOfflineDuration} from "@/lib/offlinePresentation";
import {playlistQueueMatches} from "@/lib/playlistPresentation";
import { formatTime, bytesToReadable } from "@/lib/audio-utils";
import { shufflePlaylist } from "@/lib/playlistActions";
import DownloadCover from "@/components/DownloadCover";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/lib/AuthContext";

export default function Downloads(){
 const {user}=useAuth();return <DownloadsWorkspace key={user?.id||"guest"} user={user}/>;
}
function DownloadsWorkspace({user}) {
  const p=usePlayer(),cache=useOfflineCache(),{toast}=useToast(),uid=user?.id;
  const [query, setQuery] = useState(""),[sort, setSort] = useState("saved"),[editing, setEditing] = useState(false),[confirming, setConfirming] = useState(null),[clearing, setClearing] = useState(false),[removing, setRemoving] = useState(new Set()),[online, setOnline] = useState(() => navigator.onLine);
  const removeLocks=useRef(new Set()),clearLock=useRef(false),reorderLock=useRef(false),dragStart=useRef(null),alive=useRef(true);
  const [reordering,setReordering]=useState(false),[dragActive,setDragActive]=useState(false);
  const current=()=>alive.current&&!!uid&&getOfflineAccount()===uid;
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;dragStart.current=null;};},[]);
  useEffect(() => {const update = () => setOnline(navigator.onLine);window.addEventListener("online", update);window.addEventListener("offline", update);return () => {window.removeEventListener("online", update);window.removeEventListener("offline", update);};}, []);
  const tracks = useMemo(() => cache.records.map(({ _blob, ...row }) => ({ ...row, _offline: true })), [cache.records]);
  const view=useMemo(()=>offlineView(tracks,query,sort),[tracks,query,sort]);
  const {bytes:totalBytes,duration}=useMemo(()=>offlineStorageSummary(cache.records),[cache.records]);
  const downloading=Object.values(cache.downloading).filter(Boolean).length;
  const activeQueue=playlistQueueMatches(view,p.queue)&&view.some(t=>t.id===p.currentTrack?.id);
  const playing=activeQueue&&p.isPlaying;
  const canReorder=editing&&!query.trim()&&sort==="saved"&&tracks.length>1&&!reordering&&!clearing&&!removing.size;
  function play(track) {
    if(!current()||!view.some(row=>row.id===track.id))return;
    if (p.currentTrack?.id === track.id) {p.togglePlay();return;}
    p.setShuffle(false);p.playTrackAt(view, view.findIndex((t) => t.id === track.id));
  }
  function playAll(shuffle = false) {
    if (!current()||!view.length) return;
    if (!shuffle && activeQueue) {p.togglePlay();return;}
    p.setShuffle(false);p.playTrackAt(shuffle ? shufflePlaylist(view) : view, 0);
  }
  async function remove(id){
    if(!current()||!tracks.some(row=>row.id===id)||removeLocks.current.has(id)||clearLock.current||reorderLock.current||dragStart.current)return;
    removeLocks.current.add(id);setRemoving(new Set(removeLocks.current));
    try{const ok=await cache.removeTrack(id);if(current())toast(ok?{title:"Removed from this device"}:{title:"Couldn’t remove this download.",variant:"destructive"});}
    catch{if(current())toast({title:"Couldn’t remove this download.",variant:"destructive"});}
    finally{removeLocks.current.delete(id);if(current())setRemoving(new Set(removeLocks.current));}
  }
  async function clear(){
    if(!current()||confirming!==uid||clearLock.current||removeLocks.current.size||reorderLock.current||dragStart.current)return;
    clearLock.current=true;setClearing(true);
    try{const ok=await cache.clearAllCache();if(!current())return;if(ok){setConfirming(null);setEditing(false);}toast(ok?{title:"Downloads removed from this device"}:{title:"Couldn’t clear offline music.",variant:"destructive"});}
    catch{if(current())toast({title:"Couldn’t clear offline music.",variant:"destructive"});}
    finally{clearLock.current=false;if(current())setClearing(false);}
  }
  function beginReorder(){
    if(!current()||!canReorder||reorderLock.current)return;
    dragStart.current={uid,ids:tracks.map(t=>t.id)};setDragActive(true);
  }
  async function reorder(result){
    const snapshot=dragStart.current;dragStart.current=null;setDragActive(false);
    if(!snapshot||!current()||snapshot.uid!==uid||!canReorder||reorderLock.current||!result.destination||result.destination.index===result.source.index)return;
    const next=offlineDropOrder(snapshot.ids,tracks.map(t=>t.id),result);
    if(!next){toast({title:"Downloads changed while you moved a song. Order unchanged."});return;}
    reorderLock.current=true;setReordering(true);
    try{const saved=await cache.reorder(next,snapshot.ids);if(current()&&!saved)toast({title:"Downloads changed or the order could not save.",variant:"destructive"});}
    catch{if(current())toast({title:"Couldn’t save the song order.",variant:"destructive"});}
    finally{reorderLock.current=false;if(current())setReordering(false);}
  }
  return <div className="downloads-page max-w-4xl mx-auto pb-8">
  <Link to="/library" className="inline-flex items-center gap-1.5 min-h-11 text-sm text-muted-foreground hover:text-foreground mb-3"><ArrowLeft size={18} />Library</Link>
  <header className="page-intro">
   <h1>Offline</h1>
   <p className="text-sm text-muted-foreground mt-3 leading-relaxed">Your offline library follows your account. Connect each device to download its own copy.</p>
  </header>
  





    
  {downloading > 0 && <div role="status" className="flex items-center gap-3 rounded-2xl bg-foreground/[0.04] border px-4 py-3 mb-5 text-sm"><CloudOff size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" /><span>Saving {downloading} {downloading === 1 ? "song" : "songs"} to this device…</span></div>}
  
  {cache.pendingCount > 0 && !downloading && !cache.syncing && <div role="status" className="border rounded-2xl p-4 mb-5 text-sm"><p>{cache.pendingCount} {cache.pendingCount === 1 ? "song is" : "songs are"} waiting to download on this device.</p>{!online&&<p className="text-xs text-muted-foreground mt-1">Downloads resume when you reconnect.</p>}<AutoRecover scope="Downloads.jsx5635" run={() => cache.syncFromCloud()} disabled={!online}/></div>}
  {cache.syncError && !cache.pendingCount && !cache.syncing&&!downloading && <div role="alert" className="border rounded-2xl p-4 mb-5 text-sm"><p>Offline music couldn’t finish syncing. A sync error does not remove saved files.</p><AutoRecover scope="Downloads.jsx6010" run={() => cache.syncFromCloud()} disabled={!online}/></div>}
  {cache.storageAvailable === false && <div role="alert" className="border rounded-2xl p-4 mb-5"><p className="text-sm font-semibold">Couldn’t access offline storage</p><p className="text-xs text-muted-foreground mt-1">Checking storage automatically. No files have been removed.</p><AutoRecover scope="Downloads.jsx6427" run={() => cache.refresh()}/></div>}
  {!cache.loading && tracks.length>0 && <section className="offline-overview" aria-label="Offline playback"><p><strong>{tracks.length} {tracks.length===1?"song":"songs"} on this device</strong><span>{duration} · {bytesToReadable(totalBytes)}</span></p><div className="offline-actions"><button type="button" className="chrome-button" disabled={!view.length} onClick={()=>playAll(false)}>{playing?<Pause size={17} fill="currentColor"/>:<Play size={17} fill="currentColor"/>}{playing?"Pause":activeQueue?"Resume":"Play"}</button><button type="button" className="playlist-action" disabled={!view.length} onClick={()=>playAll(true)}><Shuffle size={17}/>Shuffle</button></div></section>}
  {(tracks.length > 0 || query) && <>
   <div className="relative mb-4"><Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={query} disabled={editing||dragActive||reordering} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {if (e.key === "Escape") setQuery("");}} aria-label="Search offline music" placeholder="Search your downloads" className="w-full h-12 rounded-2xl bg-foreground/[0.04] border pl-11 pr-12 text-sm" />{query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 grid place-items-center"><X size={17} /></button>}</div>
   <div className="offline-list-tools flex flex-wrap items-center justify-between gap-3 mb-3"><h2 className="font-semibold">{query ? view.length + (view.length===1?" result":" results") : "Songs"}</h2><div className="flex items-center gap-1"><label className="relative flex items-center"><ArrowDownUp size={14} className="absolute left-2.5 pointer-events-none text-muted-foreground" /><select aria-label="Sort offline music" value={sort} disabled={editing||reordering||dragActive} onChange={(e) => setSort(e.target.value)} className="h-11 pl-8 pr-2 bg-transparent border-0 text-xs font-medium max-w-[135px]"><option value="saved">Your order</option><option value="title">Song title</option><option value="artist">Artist</option></select></label><button type="button" disabled={clearing||reordering||dragActive||(!editing&&tracks.length<2)} onClick={() => {setEditing(!editing);setSort("saved");setQuery("");}} className="min-h-11 px-3 rounded-full text-xs font-semibold border">{editing ? <span className="inline-flex items-center gap-1"><Check size={14} />Done</span> : "Reorder"}</button></div></div>
  </>}
  {reordering&&<p role="status" className="mb-3 text-xs text-muted-foreground">Saving song order…</p>}
  {cache.loading ? <ContentRows label="Loading offline music" count={5}/> : !tracks.length ? <div className="text-center py-12 px-5 border border-dashed rounded-3xl"><CloudOff size={32} strokeWidth={1.4} className="text-muted-foreground mx-auto mb-4" /><h2 className="text-lg font-semibold">{downloading ? "Your music is on its way" : "Take your music with you"}</h2><p className="text-sm text-muted-foreground max-w-xs mx-auto mt-2 leading-relaxed">Add songs to your library and <BrandMark/> automatically saves them here for offline listening while you’re connected.</p><Link to="/search" className="min-h-11 mt-5 px-5 inline-flex items-center rounded-full bg-foreground text-background font-semibold text-sm">Find music</Link></div> : !view.length ? <div className="text-center py-12 text-sm text-muted-foreground">No matching songs. Try another title or artist.</div> : <DragDropContext onDragStart={beginReorder} onDragEnd={reorder}><Droppable droppableId="offline-songs">{(drop) => <div ref={drop.innerRef} {...drop.droppableProps} className="divide-y divide-border/60">{view.map((track, index) => <Draggable key={track.id} draggableId={track.id} index={index} isDragDisabled={!canReorder}>{(drag, snapshot) => <div ref={drag.innerRef} {...drag.draggableProps} style={drag.draggableProps.style} className={"flex items-center gap-3 py-3 px-1 rounded-xl " + (snapshot.isDragging ? "bg-card shadow-xl border" : "")}>
   {canReorder && <button type="button" {...drag.dragHandleProps} aria-label={"Move " + track.title} className="w-11 min-h-11 shrink-0 grid place-items-center touch-none text-muted-foreground"><GripVertical size={17} /></button>}
   <button type="button" onClick={() => play(track)} aria-label={(p.currentTrack?.id === track.id && p.isPlaying ? "Pause " : "Play ") + track.title} className="relative w-12 h-12 md:w-14 md:h-14 rounded-xl overflow-hidden shrink-0 bg-muted grid place-items-center"><DownloadCover record={track} size={18} />{p.currentTrack?.id === track.id && p.isPlaying && <span className="absolute inset-0 bg-black/35 grid place-items-center"><Pause size={18} fill="white" className="text-white" /></span>}</button>
   <button type="button" onClick={() => play(track)} className="min-w-0 flex-1 text-left min-h-11"><span className={"block truncate text-sm font-semibold " + (p.currentTrack?.id === track.id ? "text-foreground" : "")}>{track.title}</span><span className="block truncate text-xs text-muted-foreground mt-1">{track.artist || track.uploader_name || "Unknown artist"}{track.explicit ? " · E" : ""}</span></button>
   <span className="text-[11px] text-muted-foreground hidden sm:block tabular-nums">{knownOfflineDuration(track.duration_seconds)?formatTime(track.duration_seconds):"—"}</span><button type="button" disabled={removing.has(track.id)||clearing||dragActive||reordering} onClick={()=>remove(track.id)} aria-busy={removing.has(track.id)} aria-label={(removing.has(track.id)?"Removing ":"Remove ")+track.title+" from this device"} className="w-11 h-11 shrink-0 rounded-full grid place-items-center text-muted-foreground hover:text-red-500 hover:bg-red-500/5 disabled:opacity-40"><Trash2 size={16} aria-hidden="true" /></button>
  </div>}</Draggable>)}{drop.placeholder}</div>}</Droppable></DragDropContext>}
  {tracks.length > 0 && <footer className="mt-7 pt-5 border-t"><button type="button" disabled={clearing||removing.size>0||dragActive||reordering} onClick={() => setConfirming(user?.id||null)} className="min-h-11 inline-flex items-center gap-2 mt-3 text-xs text-red-500 font-semibold"><Trash2 size={14} />Remove all downloads</button></footer>}
  {confirming && confirming===user?.id && <div role="dialog" aria-modal="true" aria-label="Remove offline downloads" data-public-dialog tabIndex={-1} onKeyDown={(e) => {if (e.key === "Escape" && !clearing) {e.stopPropagation();setConfirming(null);}}} className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-5" onClick={() => {if (!clearing) setConfirming(null);}}><div onClick={(e) => e.stopPropagation()} className="w-full max-w-md bg-card border rounded-t-3xl sm:rounded-3xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"><h2 className="text-xl font-bold tracking-tight">Remove downloads?</h2><p className="text-sm text-muted-foreground leading-relaxed mt-3">Remove {tracks.length} downloaded {tracks.length === 1 ? "song" : "songs"} ({bytesToReadable(totalBytes)}) from this device. Your library and other devices stay unchanged.</p><div className="grid grid-cols-2 gap-3 mt-6"><button type="button" disabled={clearing} onClick={() => setConfirming(null)} className="min-h-12 rounded-full border font-semibold text-sm">Keep music</button><button type="button" disabled={clearing} onClick={clear} className="min-h-12 rounded-full bg-red-600 text-white font-semibold text-sm disabled:opacity-50">{clearing ? "Removing…" : "Remove"}</button></div></div></div>}
 </div>;
}