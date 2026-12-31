import AutoRecover from "@/components/AutoRecover";
import {usePublicationIndex} from "@/hooks/usePublicationIndex";
import EditTrackModal from '@/components/EditTrackModal';
import IncrementalList from "@/components/IncrementalList";
import LoadError from '@/components/LoadError';
import {ContentCards} from "@/components/ContentSkeleton";
import {publicSubmitBlockers} from "@/lib/publicSubmit";
import { useRef } from 'react';
import { useCallback, useEffect, useMemo, useState } from "react";
import { base44, playlistDatabase } from "@/api/base44Client";
import {removeVerifiedLibraryItems} from '@/lib/libraryRows';
import {readOwnUploads} from "@/lib/ownUploads";
import { useAuth } from "@/lib/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { ChevronLeft, Upload as UploadIcon } from "lucide-react";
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

// YOUR UPLOADS — every song this account has posted, on its own page so the
// Library stays for saved music. Bulk select covers playlists, un-saving and
// deleting, the same actions the Library bar offers.
export default function MyUploads(props) {
  const {user}=useAuth();
  return <MyUploadsWorkspace key={`${user?.id||"signed-out"}:${!!props.unfinished}`} {...props}/>;
}
function MyUploadsWorkspace({unfinished=false}) {
  const { user } = useAuth();
  const { ids, refresh } = useLibrary();
  const { playlists,error:playlistError,reload:reloadPlaylists } = useMyPlaylists();
  const { toast } = useToast();

  const [uploadData, setUploadData] = useState({ owner: null, rows: null });
  const owner = user?.id;
  const uploads = uploadData.owner === owner ? uploadData.rows : null;
  const publication=usePublicationIndex(owner,!!uploads?.some(t=>!t.is_published));
  const [editMode, setEditMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [showBulkPlaylist, setShowBulkPlaylist] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editing,setEditing]=useState(null);
  const [query,setQuery]=useState(""),[status,setStatus]=useState("all"),[sort,setSort]=useState("newest");
  const workspaceUploads=useMemo(()=>uploads===null?null:unfinished?uploads.filter(t=>!t.is_published&&publicSubmitBlockers(t).length>0):uploads,[uploads,unfinished]);
  const visibleUploads=useMemo(()=>{
    const term=query.trim().toLowerCase();
    const rows=(workspaceUploads||[]).filter(t=>(status==="all"||(t.is_published?"approved":"private")===status)&&(!term||[t.title,t.artist,t.genre].some(value=>(value||"").toLowerCase().includes(term))));
    if(sort==="title")rows.sort((a,b)=>(a.title||"").localeCompare(b.title||""));
    if(sort==="plays")rows.sort((a,b)=>(b.play_count||0)-(a.play_count||0));
    return rows;
  },[workspaceUploads,query,status,sort]);

  const loadVersion = useRef(0);
  const [loadError, setLoadError] = useState(false);
  const [progress,setProgress]=useState(null);
  const copyLock=useRef(false);
  const mutationLock=useRef(false);
  const [copying,setCopying]=useState(null);
  const account=useRef(owner);
  account.current=owner;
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
      const rows=await readOwnUploads(playlistDatabase,owner,{
        current:()=>request===loadVersion.current&&account.current===owner,
        progress:count=>setProgress({owner,count})
      });
      request === loadVersion.current && setUploadData({ owner, rows });
    } catch {
      request === loadVersion.current && setLoadError(true);
    }
  }, [owner]);

  useEffect(() => {
    setSelected(new Set());setEditMode(false);load();return()=>{loadVersion.current++;};
  }, [load]);

  const selectedIds = visibleUploads.filter(t=>selected.has(t.id)).map(t=>t.id);
  const removableIds = selectedIds.filter((id) => ids.has(id));

  const toggleSelect = (track) => {
    if(mutationLock.current)return;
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

  const finishSelection=(completed)=>{
    setSelected(previous=>new Set([...previous].filter(id=>!completed.includes(id))));
    if(selectedIds.every(id=>completed.includes(id))){setEditMode(false);setSelected(new Set());}
  };
  const removeFromLibrary = async () => {
    if(!removableIds.length||mutationLock.current||!owner) return;
    mutationLock.current=true;setBusy(true);
    const current=()=>account.current===owner;
    try {
      const result=await removeVerifiedLibraryItems(base44.entities.LibraryItem,owner,removableIds,current);
      if(!current())return;
      await refresh();
      if(!current())return;
      finishSelection(result.completed);
      const count=result.completed.length,failed=result.remaining.length+result.unconfirmed.length;
      window.dispatchEvent(new Event('library:changed'));
      toast({title:failed?`${count} removed · ${failed} not confirmed`:`Removed ${count} from your library`,description:failed?"Unconfirmed songs remain selected. Your original uploads are unchanged.":undefined,variant:failed?"destructive":undefined});
    } catch {
      if(current())toast({title:"Couldn’t confirm those removals",variant:"destructive"});
    } finally {
      mutationLock.current=false;if(current())setBusy(false);
    }
  };

  const deleteUploads = async () => {
    if(!selectedIds.length||mutationLock.current||!owner)return;
    if(visibleUploads.some(t=>selected.has(t.id)&&(t.is_published||t.uploader_id!==owner))){toast({title:'Select only your private uploads. Shared releases are managed in Admin.'});return;}
    if(!window.confirm(`Permanently delete ${selectedIds.length} uploads? This withdraws pending requests. Approved catalog copies stay available.`))return;
    const requested=[...selectedIds],current=()=>account.current===owner;
    mutationLock.current=true;setBusy(true);
    try {
      // Use the existing secured lifecycle; it owns publication checks and
      // reference cleanup. Never substitute a raw administrative Track delete.
      let failure;
      try{await base44.entities.Track.deleteMany({id:{$in:requested}});}catch(error){failure=error;}
      if(!current())return;
      ++loadVersion.current;
      const confirmed=await readOwnUploads(playlistDatabase,owner,{current});
      if(!current())return;
      const existing=new Set(confirmed.map(t=>t.id)),completed=requested.filter(id=>!existing.has(id));
      setUploadData({owner,rows:confirmed});
      setLoadError(false);
      await Promise.allSettled([refresh(),publication.refresh()]);
      if(!current())return;
      finishSelection(completed);
      const failed=requested.length-completed.length;
      toast({title:failed?`${completed.length} deleted · ${failed} not deleted`:`Deleted ${completed.length} ${completed.length===1?"upload":"uploads"}`,description:failed?(failure?.status===402||failure?.response?.status===402?"The upload service is unavailable. Remaining files are still selected.":"Remaining files are still in your uploads."):undefined,variant:failed?"destructive":undefined});
    } catch {
      if(current())toast({title:"Couldn’t confirm deletion",description:"Refresh your uploads before trying again.",variant:"destructive"});
    } finally {
      mutationLock.current=false;if(current())setBusy(false);
    }
  };

  const markSubmitted = (row,trackId) => publication.accept(row,trackId);


  return (
    <div className="uploads-page max-w-5xl mx-auto pb-10">
      <header className="page-intro"><h1>{unfinished?"Unfinished uploads":"Your uploads"}</h1><p>{unfinished?"Private files missing details needed for an optional public release. You can still listen privately.":"Play your files privately. Only tracks you submit and an admin approves become public."}</p></header>
      <div className="upload-page-actions"><Link className="chrome-button" to="/upload">Upload files</Link><Link className="playlist-action" to={unfinished?"/my-uploads":"/unfinished-uploads"}>{unfinished?"All uploads":"Unfinished uploads"}</Link></div>
      <Link
        to="/library"
        className="inline-flex min-h-11 items-center gap-1.5 mb-4 text-sm font-semibold text-foreground/60 hover:text-foreground transition">
        
        <ChevronLeft size={18} /> Back to Library
      </Link>

      <LibraryBulkBar
        visible={!!workspaceUploads?.length}
        showStart
        active={editMode}
        count={selectedIds.length}
        canRemove={removableIds.length > 0}
        canDelete={selectedIds.length > 0 && visibleUploads.filter(t=>selected.has(t.id)).every(t=>!t.is_published&&t.uploader_id===owner)}
        busy={busy}
        onStart={() => setEditMode(true)}
        onExit={exitEditMode}
        onAddToPlaylist={() => setShowBulkPlaylist(true)}
        onRemove={removeFromLibrary}
        onDelete={deleteUploads} />
      

      <div className="collection-tools"><input aria-label="Search your uploads" placeholder="Search songs, artists, or genres" disabled={busy} value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")setQuery("");}}/>{query&&<button type="button" className="playlist-action" disabled={busy} onClick={()=>setQuery("")}>Clear search</button>}{!unfinished&&<select aria-label="Upload status" disabled={busy} value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All uploads</option><option value="approved">Published</option><option value="private">Private</option></select>}<select aria-label="Sort uploads" disabled={busy} value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest first</option><option value="title">Title A–Z</option><option value="plays">Most played</option></select></div>
      <PullToRefresh onRefresh={async()=>{await Promise.all([load(),publication.refresh()]);}}>
        {loadError && <LoadError message="Your uploads couldn’t refresh." onRetry={load} />}
        {uploads === null && loadError ? null : uploads === null ?
        <><p role="status" className="text-sm text-muted-foreground mb-4">{progress?.owner===owner && progress?.count ? `Loading your uploads · ${progress.count.toLocaleString()} files so far` : "Loading your uploads…"}</p><ContentCards label="Loading your uploads" className="desktop-card-grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3" count={8}/></> :
        workspaceUploads.length === 0 ?
        <EmptyState
          icon={UploadIcon}
          title={unfinished?"No unfinished files":"Nothing uploaded yet"}
          description={unfinished?"No private files need missing publication details right now.":"Upload audio or video for private listening."} action={<Link to={unfinished?"/my-uploads":"/upload"} className="pm-recovery">{unfinished?"View all uploads":"Upload music"}</Link>} /> :


        <section>
            <BulkPublicSubmitBar />
            {publication.error&&<div role="status" className="mb-4 rounded-xl bg-foreground/[0.04] p-3 text-sm text-muted-foreground">Publication status couldn’t refresh. Your private files remain available.<AutoRecover scope="owned-publication-status" run={publication.refresh}/></div>}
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
              <><button type="button" className="playlist-action text-xs mt-2 min-h-11 max-w-full whitespace-normal" disabled={!!copying} onClick={()=>editFile(t)}>{copying===t.id?"Creating copy…":t.is_published?"Create private working copy":"Edit details"}</button>{unfinished&&<p className="text-xs text-muted-foreground mt-2 break-words">Missing {publicSubmitBlockers(t).join(", ")}</p>}<PublicSubmitButton key={owner+":"+t.id} track={t} owner={owner} row={publication.rows.get(t.id)||null} statusReady={publication.ready&&!publication.error&&!publication.loading} statusError={publication.error} onSubmitted={markSubmitted} onReconcile={publication.refresh} /></>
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