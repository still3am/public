import {ContentCards,ContentRows} from "@/components/ContentSkeleton";
import {displaySearch} from "@/lib/displaySearch";
import AutoRecover from "@/components/AutoRecover";
import {useLocation} from "react-router-dom";
import MusicHeading from "../components/MusicHeading";
import {fuzzySongs} from '@/lib/fuzzySongs';
import IncrementalList from "@/components/IncrementalList";
import LoadError from '@/components/LoadError';
import { useRef } from 'react';
import BulkOrganizeSheet from '@/components/library/BulkOrganizeSheet';
import { readAllPages } from '@/lib/readPages';
import {removeVerifiedLibraryItems} from "@/lib/libraryRows";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { usePlayer } from "@/context/PlayerContext";
import TrackRow from "@/components/TrackRow";
import { base44, readTrackMetadata } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { useOfflineCache } from "@/hooks/useOfflineCache";
import { Library as LibIcon, Loader2, Plus, ListMusic, Disc3, X, Upload, CloudOff, Search, SlidersHorizontal, LayoutGrid, ListPlus, Play, History, ChevronLeft, ChevronRight, Music2 } from "lucide-react";
import TrackCard from "@/components/TrackCard";
import EmptyState from "@/components/EmptyState";
import PullToRefresh from "@/components/PullToRefresh";
import PlaylistCard from "@/components/playlist/PlaylistCard";
import PlaylistStudio from "@/components/playlist/PlaylistStudio";
import MelodyLauncher from "@/components/melody/MelodyLauncher";
import LibraryBulkBar from "@/components/library/LibraryBulkBar";
import BulkAddToPlaylistSheet from "@/components/library/BulkAddToPlaylistSheet";
import { useToast } from "@/components/ui/use-toast";
import { getRecentPlays } from "@/lib/recentPlays";
import { useMyPlaylists } from "@/hooks/useMyPlaylists";

export default function Library() {
  const {user}=useAuth();
  return <LibraryWorkspace key={user?.id||"signed-out"}/>;
}
function LibraryWorkspace() {
  const { user } = useAuth();
  const { ids, refresh, revision } = useLibrary();
  const cache = useOfflineCache();
  const [scopeOwner,setScopeOwner]=useState(user?.id);
  const [rawTracks, setTracks] = useState(null);
  const tracks=scopeOwner===user?.id?rawTracks:null;
  const [rawRecent, setRecentlyPlayed] = useState([]);
  const recentlyPlayed=scopeOwner===user?.id?rawRecent:[];
  const [rawSavedPlaylists, setSavedPlaylists] = useState(null);
  const savedPlaylists=scopeOwner===user?.id?rawSavedPlaylists:null;
  const [savedPlaylistError,setSavedPlaylistError]=useState(false);
  const [unsavingIds, setUnsavingIds] = useState(new Set());
  const unsavingRef = useRef(new Set());
  const savedLoadVersion = useRef(0);
  const [showCreate, setShowCreate] = useState(false);
  const [showOrganize, setShowOrganize] = useState(false);
  const [folders, setFolders] = useState([]);
  const [folder, setFolder] = useState("");
  const [tagQuery, setTagQuery] = useState("");
  const [entryMap, setEntryMap] = useState({});
  const [editMode, setEditMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [showBulkPlaylist, setShowBulkPlaylist] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkLock=useRef(false);
  const account=useRef(user?.id);
  account.current=user?.id;
  useEffect(()=>{account.current=user?.id;return()=>{account.current=null;};},[user?.id]);
  const { toast } = useToast();
  const libraryActive=useLocation().pathname==="/library";
  const { playlists, reload: reloadPlaylists, error:playlistError,loading:playlistsLoading } = useMyPlaylists();

  // Shown on the PUBLIC OFFLINE row so the row states how much is on the device.
  const offlineCount = cache.records.length;
  const offlineKnown=cache.storageAvailable===true&&!cache.loading;

  // Playlists other people made and this user added to their library.
  const loadSavedPlaylists = useCallback(async () => {
    const request = ++savedLoadVersion.current;
    setSavedPlaylistError(false);
    if (!user?.id) {setSavedPlaylists([]);return;}
    try {
      const rows = await readAllPages((opts) => base44.entities.SavedPlaylist.filter({ user_id: user.id }, { sort: "-created_date", ...opts }));
      const ids = [...new Set((rows || []).map((r) => r.playlist_id).filter(Boolean))];
      if (!ids.length) {
        if (request === savedLoadVersion.current) setSavedPlaylists([]);
        return;
      }
      const list=[];
      for(let start=0;start<ids.length;start+=200){list.push(...await readAllPages(opts=>base44.entities.Playlist.filter({id:{$in:ids.slice(start,start+200)}},{sort:"-created_date",...opts})));}
      const order = new Map(ids.map((pid, i) => [pid, i]));
      if (request !== savedLoadVersion.current) return;
      setSavedPlaylists(
        (list || []).
        slice().
        sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
      );
    } catch {
      if(request===savedLoadVersion.current)setSavedPlaylistError(true);
    }
  }, [user?.id]);

  const loadVersion = useRef(0);
  const [loadError, setLoadError] = useState(false);
  const load = useCallback(async () => {
    const request = ++loadVersion.current;request === loadVersion.current && setLoadError(false);
    if (!user?.id) {
      request === loadVersion.current && setTracks([]);
      return;
    }
    try {
      const items = await readAllPages((opts) => base44.entities.LibraryItem.filter({ user_id: user.id }, { sort: "-created_date", ...opts }));
      const trackIds = (items || []).
      map((i) => i.track_id).
      filter(Boolean);
      const uniqueIds=[...new Set(trackIds)],list=[];
      // Saved-song cards need metadata, not pre-signed audio for the entire library.
      // Keep the same account and only include its own or approved public songs.
      for(let start=0;start<uniqueIds.length;start+=200){
        const batch=uniqueIds.slice(start,start+200);
        list.push(...await readAllPages(opts=>{
          if(request!==loadVersion.current)throw Error("Library changed");
          return readTrackMetadata({id:{$in:batch},$or:[{uploader_id:user.id},{is_published:true,approval_status:"approved"}]},{sort:"-created_date",...opts});
        }));
      }
      const order = new Map(trackIds.map((id, i) => [id, i]));
      if (request !== loadVersion.current) return;
      setEntryMap(Object.fromEntries(items.map((r) => [r.track_id, r])));
      setFolders([...new Set(items.map((r) => r.folder).filter(Boolean))]);
      setTracks(
        (list || []).
        slice().
        sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
      );
    } catch {request === loadVersion.current && setLoadError(true);
    }
  }, [user?.id]);

  useEffect(() => {
    loadVersion.current++;savedLoadVersion.current++;
    setScopeOwner(user?.id);setLoadError(false);setRecentlyPlayed([]);setSavedPlaylistError(false);setTracks(null);setSavedPlaylists(null);setEntryMap({});setFolders([]);setFolder("");setTagQuery("");setSelected(new Set());setEditMode(false);
  },[user?.id]);
  useEffect(() => {
    if(!libraryActive)return;
    load();
    loadSavedPlaylists();
  }, [load, loadSavedPlaylists, ids, revision,libraryActive]);

  useEffect(() => {
    const handler = () => setRecentlyPlayed(getRecentPlays());
    handler();
    window.addEventListener("recentplays:change", handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener("recentplays:change", handler);
      window.removeEventListener("storage", handler);
    };
  }, [user?.id]);

  const selectedIds = [...selected];
  const removableIds = selectedIds.filter((id) => ids.has(id));

  const toggleSelect = (track) => {
    if(bulkLock.current)return;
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
    if(!removableIds.length||bulkLock.current||!user?.id)return;
    const uid=user.id,current=()=>account.current===uid;
    bulkLock.current=true;setBulkBusy(true);
    try{
      const result=await removeVerifiedLibraryItems(base44.entities.LibraryItem,uid,removableIds,current);
      if(!current())return;
      const removed=new Set(result.completed);
      ++loadVersion.current;
      setTracks(previous=>(previous||[]).filter(track=>!removed.has(track.id)));
      setSelected(previous=>new Set([...previous].filter(id=>!removed.has(id))));
      if(selectedIds.every(id=>removed.has(id))){setEditMode(false);setSelected(new Set());}
      window.dispatchEvent(new Event('library:changed'));
      await refresh();
      if(!current())return;
      await load();
      if(!current())return;
      const failed=result.remaining.length+result.unconfirmed.length;
      toast({title:failed?removed.size+" removed · "+failed+" not confirmed":"Removed "+removed.size+" from your library",description:failed?"Unconfirmed songs remain selected. Your uploads and playlists are unchanged.":undefined,variant:failed?"destructive":undefined});
    }catch{
      if(current())toast({title:"Couldn’t confirm those removals",variant:"destructive"});
    }finally{
      bulkLock.current=false;if(current())setBulkBusy(false);
    }
  };

  const unsavePlaylist = async (playlistId) => {
    if(!user?.id||unsavingRef.current.has(playlistId))return;
    const uid=user.id,current=()=>account.current===uid;
    const query={user_id:uid,playlist_id:playlistId};
    unsavingRef.current.add(playlistId);setUnsavingIds(new Set(unsavingRef.current));
    savedLoadVersion.current++;
    try{
      let failure;
      try{await base44.entities.SavedPlaylist.deleteMany(query);}catch(error){failure=error;}
      if(!current())return;
      const remaining=await readAllPages(opts=>base44.entities.SavedPlaylist.filter(query,{sort:"-created_date",...opts}));
      if(!current())return;
      if(remaining.length)throw failure||Error("The playlist is still saved.");
      savedLoadVersion.current++;
      setSavedPlaylists(previous=>(previous||[]).filter(pl=>pl.id!==playlistId));
      toast({title:"Removed from your library"});
    }catch{
      if(current())toast({title:"Couldn’t confirm playlist removal",variant:"destructive"});
    }finally{
      unsavingRef.current.delete(playlistId);if(current())setUnsavingIds(new Set(unsavingRef.current));
    }
  };

  const [libraryView, setLibraryView] = useState("overview");
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState("saved");
  const [display, setDisplay] = useState("grid");
  const p = usePlayer();
  const visibleTracks = useMemo(() => {
    const term = displaySearch(search);
    const scoped = (tracks || []).filter((t) => (!folder || entryMap[t.id]?.folder === folder) && (!tagQuery || (entryMap[t.id]?.tags || []).some((tag) => displaySearch(tag).includes(displaySearch(tagQuery)))));
    let list=scoped.filter(t=>!term||[t.title,t.artist,t.uploader_name,t.album,t.genre].some(value=>displaySearch(value).includes(term)));
    if(term&&!list.length)list=fuzzySongs(scoped,term,scoped.length);
    if (sort === "title") list.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    if (sort === "artist") list.sort((a, b) => (a.artist || "").localeCompare(b.artist || ""));
    return list;
  }, [tracks, folder, entryMap, tagQuery, search, sort]);
  const needle=displaySearch(search);
  const matchingPlaylist = (pl) => !search.trim() || [pl.name, pl.description].some((value) => displaySearch(value).includes(needle));
  const ownPlaylists = (playlists || []).filter(matchingPlaylist);
  const otherPlaylists = (savedPlaylists || []).filter(matchingPlaylist);
  const recent = recentlyPlayed.filter((t) => !search.trim() || [t.title, t.artist, t.uploader_name,t.album,t.genre].some((value) => displaySearch(value).includes(needle)));
  const activeFilters = !!folder || !!tagQuery || sort !== "saved";
  const chooseView = (value) => {if(bulkLock.current)return;setLibraryView(value);exitEditMode();setSearch("");};

  return (
    <div className="library-page library-redesigned library-apple max-w-6xl mx-auto pb-10">
      <header className="library-heading">
        <div>{libraryView!=="overview"&&<button className="library-back" onClick={()=>chooseView("overview")}><ChevronLeft size={17}/>Library</button>}<MusicHeading>{({overview:"Library",songs:"Songs",playlists:"Playlists",recent:"Recently played"})[libraryView]}</MusicHeading></div>
        <div className="library-header-actions">
          <button type="button" onClick={() => setShowCreate(true)} className="library-create chrome-button" aria-label="Create playlist">
            <ListPlus size={22} /><span>New playlist</span>
          </button>
          <MelodyLauncher />
        </div>
      </header>
      {libraryView==="overview"&&<nav className="library-collection-rows" aria-label="Your collections">
        <button onClick={()=>chooseView("playlists")}><ListMusic size={26}/><span className="library-collection-label">Playlists{playlists&&savedPlaylists&&!savedPlaylistError&&!playlistError&&!playlistsLoading&&<small>{playlists.length+savedPlaylists.length} {playlists.length+savedPlaylists.length===1?"collection":"collections"}</small>}</span><ChevronRight size={21}/></button>
        <button onClick={()=>chooseView("songs")}><Music2 size={26}/><span className="library-collection-label">Songs{tracks&&!loadError&&<small>{tracks.length} saved</small>}</span><ChevronRight size={21}/></button>
        <Link to="/downloads" aria-label={offlineKnown?`Offline music, ${offlineCount} ${offlineCount===1?"song":"songs"} on this device`:"Offline music"}><CloudOff size={26}/><span className="library-collection-label">Offline music{offlineKnown&&<small>{offlineCount} on this device</small>}</span><ChevronRight size={21}/></Link>
      </nav>}
      {libraryView!=="overview"&&<>
      <div className="library-navigation" role="group" aria-label="Library views">
        {[["songs", "Songs", tracks&&!loadError?tracks.length:null], ["playlists", "Playlists", playlists&&savedPlaylists&&!playlistError&&!savedPlaylistError&&!playlistsLoading?playlists.length+savedPlaylists.length:null], ["recent", "Recent", recentlyPlayed.length]].map(([value, label, count]) =>
        <button key={value} aria-pressed={libraryView === value} onClick={() => chooseView(value)} className={libraryView === value ? "active text-left" : ""}>{label}{count != null && <span>{count}</span>}</button>
        )}
      </div>
      <div className="library-tools">
        {needle && <span className="sr-only" role="status">{libraryView==="songs"?visibleTracks.length:libraryView==="playlists"?ownPlaylists.length+otherPlaylists.length:recent.length} matches</span>}
        <div className="library-search"><Search size={17} aria-hidden="true" /><input aria-label="Search your library" placeholder={libraryView === "playlists" ? "Search playlists" : libraryView === "recent" ? "Search recently played" : "Song, artist, album or genre"} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => {if (e.key === "Escape") setSearch("");}} />{search && <button aria-label="Clear library search" onClick={() => setSearch("")}><X size={16} /></button>}</div>
        {libraryView === "songs" && <>
          <button className={`library-tool ${activeFilters ? "active" : ""}`} aria-label="Library filters" aria-expanded={showFilters} aria-controls="library-filters" onClick={() => setShowFilters((value) => !value)}><SlidersHorizontal size={17} /><span className="hidden sm:inline">Filters</span>{activeFilters && <span className="w-1.5 h-1.5 rounded-full bg-current" />}</button>
          <button className="library-tool" aria-pressed={display==="list"} title={display==="list"?"Switch to cards":"Switch to song list"} aria-label={display === "list" ? "Show music as cards" : "Show music as a list"} onClick={() => {setDisplay((value) => value === "list" ? "grid" : "list");}}>{display === "list" ? <LayoutGrid size={17} /> : <ListMusic size={17} />}</button>
        </>}
      </div>
      {libraryView === "songs" && showFilters && <div id="library-filters" className="library-filters">
        
        
        {folders.length>0&&<label>Folder<select value={folder} onChange={e=>setFolder(e.target.value)}><option value="">All folders</option>{folders.map(name=><option key={name} value={name}>{name}</option>)}</select></label>}
        <label>Tag<input aria-label="Filter saved songs by tag" placeholder="Any tag" value={tagQuery} onChange={e=>setTagQuery(e.target.value)}/></label>
        <label>Sort<select value={sort} onChange={(e) => setSort(e.target.value)}><option value="saved">Recently saved</option><option value="title">Title A–Z</option><option value="artist">Artist A–Z</option></select></label>
        {activeFilters && <button className="text-xs underline underline-offset-4" onClick={() => {setFolder("");setTagQuery("");setSort("saved");}}>Reset filters</button>}
      </div>}
      {!editMode&&((libraryView==="songs"&&!!tracks?.length)||(libraryView==="playlists"&&!!savedPlaylists?.length))&&<div className="flex justify-end mb-3"><button type="button" className="playlist-action min-h-11" onClick={()=>setEditMode(true)} aria-label={libraryView==="songs"?"Select saved songs":"Manage saved playlists"}>{libraryView==="songs"?"Select":"Manage saved"}</button></div>}
      <LibraryBulkBar playlistMode={libraryView==="playlists"} visible={libraryView==="songs"?!!tracks?.length:libraryView==="playlists"&&!!savedPlaylists?.length} active={editMode} count={selected.size} canRemove={removableIds.length > 0} busy={bulkBusy} onOrganize={() => setShowOrganize(true)} onStart={() => {setEditMode(true);}} onExit={exitEditMode} onAddToPlaylist={() => setShowBulkPlaylist(true)} onRemove={removeFromLibrary} />
      </>}
      <PullToRefresh onRefresh={async () => {await refresh();await load();await reloadPlaylists();await loadSavedPlaylists();}}>
        {(libraryView==="overview"||libraryView==="songs")&&loadError&&<LoadError message="Saved songs couldn’t refresh. You can still open playlists and offline music." onRetry={load}/>}
        <>
          {libraryView==="overview"&&<>
            <section className="library-recently-added"><div className="library-section-heading"><h2>Recently Added</h2>{tracks?.length>12&&<button className="library-see-all" onClick={()=>chooseView("songs")}>See all<ChevronRight size={16}/></button>}</div>
              {tracks===null?(loadError?null:<ContentCards label="Loading saved songs…" count={6}/>):tracks?.length?<div className="library-music-grid">{tracks.slice(0,12).map(t=><TrackCard key={t.id} track={t} queue={tracks}/>)}</div>:<EmptyState icon={LibIcon} title="Your music belongs here" description="Save songs and build playlists to make this library yours." action={<Link className="chrome-button" to="/search">Find music</Link>}/>}
            </section>
            <nav className="library-footer-links" aria-label="More from your library">
              <button onClick={()=>chooseView("recent")}><span className="library-footer-icon"><History size={21}/></span><span>Recently played</span><ChevronRight size={18}/></button>

              <Link to="/my-uploads"><span className="library-footer-icon"><Upload size={21}/></span><span>My private uploads</span><ChevronRight size={18}/></Link>
              <Link to="/unfinished-uploads"><span className="library-footer-icon"><ListPlus size={21}/></span><span>Unfinished uploads</span><ChevronRight size={18}/></Link>
              <Link to="/records"><span className="library-footer-icon"><Disc3 size={21}/></span><span>Artists</span><ChevronRight size={18}/></Link>
            </nav>
          </>}
          {libraryView === "songs" && <section>
            <div className="library-section-heading"><h2>{search.trim() ? "Search results" : sort==="saved" ? "Recently saved" : "Songs"}</h2>{visibleTracks.length>0&&!editMode&&<button className="library-play-all" onClick={()=>{p.setShuffle(false);p.playTrackAt(visibleTracks,0);}}><Play size={14} fill="currentColor"/>Play all</button>}</div>
            

            
            {tracks===null?(loadError?null:display==="grid"?<ContentCards label="Loading saved songs…"/>:<ContentRows label="Loading saved songs…"/>):!visibleTracks.length ? <EmptyState icon={LibIcon} title={tracks?.length ? "No matching songs" : "Make this space yours"} description={tracks?.length ? "Try another search or reset your filters." : "Save songs to find them here."} action={tracks?.length ? <button className="playlist-action" onClick={() => {setSearch("");setFolder("");setTagQuery("");setSort("saved");}}>Clear filters</button> : <Link className="chrome-button" to="/search">Find music</Link>} /> :
            display === "grid" ? <IncrementalList resetKey={JSON.stringify([search,folder,tagQuery,sort,display])} items={visibleTracks} className="library-music-grid" renderItem={t=><TrackCard key={t.id} track={t} queue={visibleTracks} selectable={editMode} selected={selected.has(t.id)} onToggleSelect={toggleSelect}/>}/> :
            <IncrementalList resetKey={JSON.stringify([search,folder,tagQuery,sort,display])} items={visibleTracks} className="library-song-list" renderItem={(t,i)=><div key={t.id} className="library-song-item">{editMode&&<input type="checkbox" aria-label={"Select "+t.title} checked={selected.has(t.id)} onChange={()=>toggleSelect(t)}/>}<div className="min-w-0 flex-1"><TrackRow track={t} index={i} queue={visibleTracks} queueIndex={i}/></div></div>}/>}
          </section>}
          {libraryView === "playlists" && <>
            <section className="mb-8"><div className="library-section-heading"><h2>Your playlists {playlists&&!playlistsLoading&&!playlistError&&<span>{ownPlaylists.length}</span>}</h2></div>
              {playlistError&&<div role="status" className="library-refresh-status">Online playlists couldn’t refresh. You can still use playlists stored on this device.<AutoRecover scope="library-playlists" disabled={!libraryActive} run={()=>reloadPlaylists(true)}/></div>}
              {(!playlists||!playlists.length&&playlistsLoading)&&!playlistError ? <ContentCards label="Loading playlists…" className="library-playlist-grid" count={4}/> : ownPlaylists.length ? <div className="library-playlist-grid">{ownPlaylists.map((pl) => <PlaylistCard key={pl.id} playlist={pl} />)}</div> : <EmptyState icon={ListMusic} title={search ? "No matching playlists" : playlistError?"No playlists available right now":"Your next mix starts here"} description={search ? "Try a different playlist name." : playlistError?"Online collections will reappear when the connection returns.":"Collect your favorites and make a playlist for any mood."} action={search ? <button className="playlist-action" onClick={()=>setSearch("")}>Clear search</button> : <button className="chrome-button" onClick={() => setShowCreate(true)}><Plus size={15} />Create playlist</button>} />}
            </section>
            {(otherPlaylists.length > 0||savedPlaylistError||savedPlaylists===null) && <section><div className="library-section-heading"><h2>Saved playlists {savedPlaylists&&<span>{otherPlaylists.length}</span>}</h2></div>{savedPlaylistError&&<LoadError message="Saved playlists couldn’t refresh. Your own playlists are separate." onRetry={loadSavedPlaylists}/>}
            {savedPlaylists===null&&!savedPlaylistError&&<ContentCards label="Loading saved playlists…" className="library-playlist-grid" count={3}/>}<div className="library-playlist-grid">{otherPlaylists.map((pl) => <div key={pl.id} className="relative group/saved-playlist"><PlaylistCard playlist={pl} /><button onClick={(e) => {e.preventDefault();e.stopPropagation();unsavePlaylist(pl.id);}} disabled={unsavingIds.has(pl.id)} className={`absolute z-20 top-1 right-1 w-11 h-11 grid place-items-center rounded-full text-foreground transition disabled:opacity-60 ${editMode ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none group-hover/saved-playlist:opacity-100 group-hover/saved-playlist:pointer-events-auto group-focus-within/saved-playlist:opacity-100 group-focus-within/saved-playlist:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto"}`} aria-label={`Remove ${pl.name} from saved playlists`} title="Remove saved playlist"><span className="w-6 h-6 rounded-full grid place-items-center bg-background/95 border border-border shadow-sm">{unsavingIds.has(pl.id) ? <Loader2 size={12} className="animate-spin" /> : <X size={12} />}</span></button></div>)}</div></section>}
          </>}
          {libraryView === "recent" && <section><div className="library-section-heading"><h2>Recently played <span>{recent.length}</span></h2></div>{recent.length ? <div className="library-song-list">{recent.map((t, i) => <TrackRow key={t.id} track={t} index={i} queue={recent} queueIndex={i} />)}</div> : <EmptyState icon={History} title={search ? "No matching recent music" : "Your listening history starts here"} description={search ? "Try a different song or artist." : "Songs you play on this device will appear here."} action={search ? <button className="playlist-action" onClick={()=>setSearch("")}>Clear search</button> : <Link to="/search" className="chrome-button">Find music</Link>} />}</section>}
        </>
      </PullToRefresh>
      {showOrganize && <BulkOrganizeSheet folders={folders} trackIds={selectedIds} onClose={() => setShowOrganize(false)} onDone={() => {setShowOrganize(false);exitEditMode();load();}} />}
      {showCreate && <PlaylistStudio onClose={() => setShowCreate(false)} onCreated={() => {reloadPlaylists();chooseView("playlists");}} />}
      {showBulkPlaylist && <BulkAddToPlaylistSheet trackIds={selectedIds} playlists={playlists} error={playlistError} onRetry={()=>reloadPlaylists()} onClose={() => setShowBulkPlaylist(false)} onDone={() => {setShowBulkPlaylist(false);exitEditMode();}} />}
    </div>);

}
