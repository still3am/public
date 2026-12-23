import EditTrackModal from '@/components/EditTrackModal';
import IncrementalList from "@/components/IncrementalList";
import LoadError from '@/components/LoadError';
import { useRef } from 'react';
import { useCallback, useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { ChevronLeft, Loader2, Upload as UploadIcon } from "lucide-react";
import { Link } from "react-router-dom";
import TrackCard from "@/components/TrackCard";
import PublicSubmitButton from "@/components/upload/PublicSubmitButton";
import BulkPublicSubmitBar from "@/components/upload/BulkPublicSubmitBar";
import EmptyState from "@/components/EmptyState";
import PullToRefresh from "@/components/PullToRefresh";
import LibraryBulkBar from "@/components/library/LibraryBulkBar";
import BulkAddToPlaylistSheet from "@/components/library/BulkAddToPlaylistSheet";
import { useMyPlaylists } from "@/hooks/useMyPlaylists";
import { useToast } from "@/components/ui/use-toast";
import { readAllPages } from "@/lib/readPages";

// YOUR UPLOADS — every song this account has posted, on its own page so the
// Library stays for saved music. Bulk select covers playlists, un-saving and
// deleting, the same actions the Library bar offers.
export default function MyUploads() {
  const { user } = useAuth();
  const { ids, refresh } = useLibrary();
  const { playlists,error:playlistError,reload:reloadPlaylists } = useMyPlaylists();
  const { toast } = useToast();

  const [uploadData, setUploadData] = useState({ owner: null, rows: null });
  const owner = user?.id;
  const uploads = uploadData.owner === owner ? uploadData.rows : null;
  const [editMode, setEditMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [showBulkPlaylist, setShowBulkPlaylist] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing,setEditing]=useState(null);
  const [query,setQuery]=useState(""),[status,setStatus]=useState("all"),[sort,setSort]=useState("newest");
  const visibleUploads=useMemo(()=>{
    const term=query.trim().toLowerCase();
    const rows=(uploads||[]).filter(t=>(status==="all"||(t.is_published?"approved":"private")===status)&&(!term||[t.title,t.artist,t.genre].some(value=>(value||"").toLowerCase().includes(term))));
    if(sort==="title")rows.sort((a,b)=>(a.title||"").localeCompare(b.title||""));
    if(sort==="plays")rows.sort((a,b)=>(b.play_count||0)-(a.play_count||0));
    return rows;
  },[uploads,query,status,sort]);

  const loadVersion = useRef(0);
  const [loadError, setLoadError] = useState(false);
  const [progress,setProgress]=useState(null);
  const copyLock=useRef(false);
  const [copying,setCopying]=useState(null);
  const account=useRef(owner);
  useEffect(()=>{account.current=owner;setEditing(null);setShowBulkPlaylist(false);return()=>{account.current=null;};},[owner]);
  async function editFile(track) {
    if(copyLock.current)return;
    if(!track.is_published){setEditing(track);return;}
    copyLock.current=true;setCopying(track.id);
    try{
      const {data}=await base44.functions.invoke("mediaLibrary",{action:"fork",id:track.id});
      if(account.current!==owner)return;
      if(data?.error||!data?.track?.id)throw Error(data?.error||"Check your uploads before trying again.");
      setEditing(data.track);
      void load();
    }catch(e){
      if(account.current===owner)toast({title:"Couldn’t open the working copy",description:e.message,variant:"destructive"});
    }finally{copyLock.current=false;setCopying(null);}
  }
  const load = useCallback(async () => {
    const request=++loadVersion.current;
    setLoadError(false);setProgress({owner,count:0});
    if (!user?.id) {
      request === loadVersion.current && setUploadData({ owner, rows: [] });
      return;
    }
    try {
      // Follow the server cursor until every upload is in — no fixed row cap.
      let count=0;
      const rows = await readAllPages(async options=>{
        if(request!==loadVersion.current) throw Error("Collection changed");
        const page=await base44.entities.Track.filter({uploader_id:owner},{sort:"-created_date",...options});
        count+=Array.isArray(page)?page.length:(page?.items?.length||0);
        if(request===loadVersion.current && page?.has_more)setProgress({owner,count});
        return page;
      });
      request === loadVersion.current && setUploadData({ owner, rows });
    } catch {
      request === loadVersion.current && setLoadError(true);
    }
  }, [owner]);

  useEffect(() => {
    setSelected(new Set());setEditMode(false);load();return()=>{loadVersion.current++;};
  }, [load]);

  const selectedIds = [...selected];
  const removableIds = selectedIds.filter((id) => ids.has(id));

  const toggleSelect = (track) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(track.id)) next.delete(track.id);else
      next.add(track.id);
      return next;
    });
  };

  const exitEditMode = () => {
    setEditMode(false);
    setSelected(new Set());
  };

  const removeFromLibrary = async () => {
    if (!removableIds.length||busy||!user?.id) return;
    setBusy(true);
    try {
      await base44.entities.LibraryItem.deleteMany({
        user_id: user.id,
        track_id: { $in: removableIds }
      });
      await refresh();
      toast({ title: `Removed ${removableIds.length} from your library` });
      exitEditMode();
    } catch {
      toast({ title: "Couldn't remove those songs", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const deleteUploads = async () => {
    if(uploads.some(t=>selected.has(t.id)&&t.is_published)){toast({title:'Select only private uploads. Shared releases are managed in Admin.'});return;}
    if (!selectedIds.length||busy||!window.confirm(`Permanently delete ${selectedIds.length} uploads? This withdraws pending requests. Approved catalog copies stay available.`)) return;
    setBusy(true);
    try {
      await base44.entities.Track.deleteMany({ id: { $in: selectedIds } });
      // Clear the saved-library rows that pointed at these uploads, so nothing
      // is left favourited but unplayable.
      await base44.entities.LibraryItem.deleteMany({
        user_id: user.id,
        track_id: { $in: selectedIds }
      }).catch(() => {});
      await refresh();
      await load();
      toast({
        title: `Deleted ${selectedIds.length} ${
        selectedIds.length === 1 ? "upload" : "uploads"}`

      });
      exitEditMode();
    } catch {
      toast({ title: "Couldn't delete those uploads", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  // Flip the card in place once a song is offered to the public, so its action
  // swaps to the sent-for-review state without reloading the page.
  const markSubmitted = () => {};


  return (
    <div className="uploads-page max-w-5xl mx-auto pb-10">
      <header className="page-intro"><h1>Your uploads</h1><Link className="playlist-action" to="/upload">Upload files</Link><p>Play your files privately. Only tracks you submit and an admin approves become public.</p></header>
      <Link className="playlist-action mb-4" to="/unfinished-uploads">Unfinished uploads</Link>
      <Link
        to="/library"
        className="inline-flex items-center gap-1.5 mb-4 text-sm font-semibold text-foreground/60 hover:text-foreground transition">
        
        <ChevronLeft size={18} /> Back to Library
      </Link>

      <LibraryBulkBar
        visible={!!uploads?.length}
        active={editMode}
        count={selected.size}
        canRemove={removableIds.length > 0}
        canDelete={selectedIds.length > 0}
        busy={busy}
        onStart={() => setEditMode(true)}
        onExit={exitEditMode}
        onAddToPlaylist={() => setShowBulkPlaylist(true)}
        onRemove={removeFromLibrary}
        onDelete={deleteUploads} />
      

      <div className="collection-tools"><input aria-label="Search your uploads" placeholder="Search songs, artists, or genres" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")setQuery("");}}/>{query&&<button type="button" className="playlist-action" onClick={()=>setQuery("")}>Clear search</button>}<select aria-label="Upload status" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All uploads</option><option value="approved">Published</option><option value="private">Private</option></select><select aria-label="Sort uploads" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest first</option><option value="title">Title A–Z</option><option value="plays">Most played</option></select></div>
      <PullToRefresh onRefresh={load}>
        {loadError && <LoadError message="Your uploads couldn’t refresh." onRetry={load} />}
        {uploads === null && loadError ? null : uploads === null ?
        <div role="status" className="flex items-center justify-center gap-3 text-sm text-muted-foreground py-16">
            <Loader2 size={18} aria-hidden="true" className="motion-safe:animate-spin" />
            {progress?.owner===owner && progress?.count ? `Loading your uploads · ${progress.count.toLocaleString()} files so far` : "Loading your uploads…"}
          </div> :
        uploads.length === 0 ?
        <EmptyState
          icon={UploadIcon}
          title="Nothing uploaded yet"
          description="Upload audio or video for private listening." action={<Link to="/upload" className="pm-recovery">Upload music</Link>} /> :


        <section>
            <BulkPublicSubmitBar tracks={uploads} onSubmitted={markSubmitted} />
            <h2 className="text-sm font-bold text-foreground/70 uppercase tracking-wider mb-3">
              {visibleUploads.length} {visibleUploads.length === 1 ? "File" : "Files"}
            </h2>
            {!visibleUploads.length&&<EmptyState title="No matching uploads" description="Try another search or status." action={<button className="playlist-action" onClick={()=>{setQuery("");setStatus("all");}}>Reset filters</button>}/>}
            <IncrementalList items={visibleUploads} resetKey={JSON.stringify([query,status,sort])} className="desktop-card-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3" renderItem={(t,index) =>
            <div key={t.id} className="flex flex-col">
                  <TrackCard queue={visibleUploads} queueIndex={index}
                track={t}
                selectable={editMode}
                selected={selected.has(t.id)}
                onToggleSelect={toggleSelect} />
              
                  {!editMode &&
              <><button type="button" className="playlist-action text-xs mt-2 min-h-11 max-w-full whitespace-normal" disabled={!!copying} onClick={()=>editFile(t)}>{copying===t.id?"Creating copy…":t.is_published?"Create private working copy":"Edit details"}</button><PublicSubmitButton track={t} onSubmitted={markSubmitted} /></>
              }
                </div>
            }/>
          </section>
        }
      </PullToRefresh>

      {editing&&<EditTrackModal track={editing} onClose={()=>setEditing(null)} onSaved={load} onDeleted={load}/>}
      {showBulkPlaylist &&
      <BulkAddToPlaylistSheet
        trackIds={selectedIds}
        playlists={playlists} error={playlistError} onRetry={()=>reloadPlaylists()}
        onClose={() => setShowBulkPlaylist(false)}
        onDone={() => {
          setShowBulkPlaylist(false);
          exitEditMode();
        }} />

      }
    </div>);

}