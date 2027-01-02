import {ContentCards,ContentRows} from "@/components/ContentSkeleton";
import AutoRecover from "@/components/AutoRecover";
import {Link as DiscoveryLink} from "react-router-dom";
import {ChartNoAxesColumn,Disc3,ChevronRight} from "lucide-react";
import MusicHeading from "../components/MusicHeading";
import {useLibrary} from '@/context/LibraryContext';
import {getRecentPlays} from '@/lib/recentPlays';
import { useAuth } from "@/lib/AuthContext";
import { removeSearch, readSearchHistory, rememberSearch, clearSearchHistory } from "@/lib/searchHistory";
import { createSearchHistoryGuard, historyRowsFor } from "@/lib/searchHistoryScope";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search as SearchIcon,
  X } from
"lucide-react";
import { useSearchParams, useLocation,useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { getPublishedTracks, peekPublishedTracks, subscribePublishedTracks } from "@/lib/catalogCache";
import { genreInventory, genreTracksFor } from "@/lib/genreCatalogue";
import { browseSnapshot, browseFailure } from "@/lib/searchBrowseState";
import { useSafety } from "@/context/SafetyContext";
import { useGlobalSearch } from "@/hooks/useGlobalSearch";
import { useUnpublishedSync } from "@/hooks/useUnpublishedSync";
import { PersonalMixContent } from "@/components/home/MadeForYou";
import {useGenreTaste} from "@/hooks/useGenreTaste";
import { buildGenreMixes } from "@/lib/genreMixes";
import GenreBrowse, { GenreHeader, GenreAllSongs } from "@/components/search/GenreBrowse";
import VinylCrate from "@/components/search/VinylCrate";
import SearchResults from "@/components/search/SearchResults";
import PullToRefresh from "@/components/PullToRefresh";
import LoadError from "@/components/LoadError";
import EmptyState from "@/components/EmptyState";

export default function Search() {
  const { user } = useAuth();
  const { blocked } = useSafety();
  const {ids:savedIds}=useLibrary();
  const [recentMusic,setRecentMusic]=useState(()=>getRecentPlays());
  useEffect(()=>{const update=()=>setRecentMusic(getRecentPlays());update();window.addEventListener('recentplays:change',update);return()=>window.removeEventListener('recentplays:change',update);},[user?.id]);
  const location=useLocation(),navigate=useNavigate(),active=location.pathname==="/search";
  const owner=user?.id||"guest";
  const historyGuard=useRef(null);
  if(!historyGuard.current)historyGuard.current=createSearchHistoryGuard(owner);
  historyGuard.current.sync(owner);
  const [historyState, setHistoryState] = useState(() => ({owner,rows:readSearchHistory(user?.id)}));
  const history=historyRowsFor(historyState,owner);
  const setHistory=rows=>setHistoryState({owner,rows});
  useEffect(() => {
    if(historyGuard.current.valid(historyGuard.current.capture()))setHistoryState({owner,rows:readSearchHistory(user?.id)});
  }, [owner,user?.id]);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = searchParams.get("q") || "";
  const [q, setQ] = useState(urlQ);
  const desktopInputRef = useRef(null);
  useEffect(()=>{
    const clear=()=>{
      historyGuard.current.revoke();
      setHistoryState({owner:null,rows:[]});
      setQ("");
      // Account changes must not pass the previous listener’s search to a new
      // session. Do not navigate if this cached page is currently hidden.
      if(active&&window.location.pathname==="/search")setSearchParams(previous=>{const next=new URLSearchParams(previous);next.delete("q");next.delete("type");return next;},{replace:true});
    };
    window.addEventListener("account:cleared",clear);
    return()=>window.removeEventListener("account:cleared",clear);
  },[active,setSearchParams]);
  const [genre, setGenre] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("genre") || null;
  });

  // The desktop sidebar field drives this page through the same ?q= parameter,
  // so results follow it as the user types there.
  useEffect(() => {
    if (active) setQ(urlQ);
  }, [urlQ, active]);
  useEffect(() => {if (active) setGenre(searchParams.get("genre") || null);}, [searchParams, active]);

  const updateQuery = (next) => {
    setQ(next);
    const params = new URLSearchParams(searchParams);
    params.delete("genre");params.delete("mix");params.delete("songs");setGenre(null);
    if (next) params.set("q", next);
    else {params.delete("q");params.delete("type");}
    setSearchParams(params, { replace: true });
  };
  const chooseGenre=next=>{
    // Return to the existing browse/detail entry when the page was opened
    // from its own UI. Direct deep links safely replace the URL instead.
    const fromBrowse=next===null&&genre&&location.state?.genreBrowseEntry===true;
    const fromMix=next===genre&&searchParams.has("mix")&&location.state?.genreMixEntry===true;
    const fromSongs=next===genre&&searchParams.get("songs")==="all"&&location.state?.genreSongsEntry===true;
    if((fromBrowse||fromMix||fromSongs)&&window.history.state?.idx>0){navigate(-1);return;}
    const params=new URLSearchParams(searchParams);
    params.delete("q");params.delete("type");params.delete("mix");params.delete("songs");
    if(next)params.set("genre",next);else params.delete("genre");
    setQ("");setGenre(next);
    const opening=!!next&&!genre;
    setSearchParams(params,{replace:!opening,state:opening?{genreBrowseEntry:true}:null});window.scrollTo(0,0);
  };
  const [browseError, setBrowseError] = useState(null);
  const [allTracks, setAllTracks] = useState(peekPublishedTracks);
  const [loadingAll, setLoadingAll] = useState(true);

  const {
    tracks: trackResults,
    lyricMatchIds,
    artists: artistResults,
    people,
    playlists,
    searching,
    failed,
    peopleFailed,
    hasQuery,
    refresh } =
  useGlobalSearch(active?q:"");

  useEffect(() => {
    if (!active || !hasQuery || searching || failed || peopleFailed) return;
    const stamp=historyGuard.current.capture();
    if(!historyGuard.current.valid(stamp))return;
    const timer = setTimeout(() => {
      if(historyGuard.current.valid(stamp))setHistoryState({owner,rows:rememberSearch(user?.id,q)});
    }, 1400);
    return () => clearTimeout(timer);
  }, [q, hasQuery, searching, failed, peopleFailed, user?.id, owner, active]);
  // Keep the browse crate honest if an admin unpublishes a track mid-session.
  useUnpublishedSync((id) => {
    setAllTracks((prev) => prev.filter((t) => t.id !== id));
  });

  const catalogueRequest = useRef(0);
  const completeCatalogue = useRef(false);
  async function loadCatalogue(fresh = false) {
    const request = ++catalogueRequest.current;
    setLoadingAll(true);setBrowseError(null);
    try {
      const tracks = await getPublishedTracks(fresh);
      if (request === catalogueRequest.current) {completeCatalogue.current=true;setAllTracks(Array.isArray(tracks) ? tracks : []);}
    } catch(error) {
      if (request === catalogueRequest.current) {
        const failure=browseFailure(error);
        if(failure.clear){completeCatalogue.current=false;setAllTracks([]);}
        setBrowseError(failure);
      }
    } finally {
      if (request === catalogueRequest.current) setLoadingAll(false);
    }
  }

  // Defer full catalog reads until the browse screen is visible.
  const catalogueLoaded = useRef(false);
  const [catalogueRevision, setCatalogueRevision] = useState(0);
  useEffect(() => {
    const invalidate = () => {
      catalogueRequest.current += 1;
      catalogueLoaded.current = false;
      completeCatalogue.current = false;
      setAllTracks([]);
      setBrowseError(null);
      setLoadingAll(true);
      setCatalogueRevision((revision) => revision + 1);
    };
    // The shared snapshot contains only pages authorized by the catalog audience.
    // Paint the first available page while the complete read continues. Never
    // replace a complete view with a smaller intermediate refresh snapshot.
    const unsubscribe=subscribePublishedTracks(rows=>{
      if(!Array.isArray(rows))return;
      // The shared cache explicitly publishes an empty snapshot on audience
      // revocation. Unlike smaller partial pages it must never be ignored.
      if(rows.length===0)completeCatalogue.current=false;
      const complete=completeCatalogue.current;
      setAllTracks(previous=>browseSnapshot(previous,rows,complete));
    });
    window.addEventListener("catalog:invalidate", invalidate);
    window.addEventListener("account:cleared", invalidate);
    return () => {
      catalogueRequest.current += 1;
      catalogueLoaded.current = false;
      completeCatalogue.current = false;
      unsubscribe();
      window.removeEventListener("catalog:invalidate", invalidate);
      window.removeEventListener("account:cleared", invalidate);
    };
  }, []);

  useEffect(() => {
    if (!active || hasQuery || catalogueLoaded.current) return;
    catalogueLoaded.current = true;
    loadCatalogue();
  }, [active, hasQuery, catalogueRevision]);

  // Pulling down re-runs whatever the page is currently showing: the live
  // search when a term is typed, otherwise the genre crate.
  async function handleRefresh() {
    if (hasQuery) {
      refresh();
      return;
    }
    await loadCatalogue(true);
  }

  const visibleTracks=useMemo(()=>allTracks.filter(t=>!blocked.has(t.uploader_id)),[allTracks,blocked]);
  const genreList=useMemo(()=>genreInventory(visibleTracks),[visibleTracks]);
  const genreTracks=useMemo(()=>genreTracksFor(visibleTracks,genre),[visibleTracks,genre]);
  const partial=!completeCatalogue.current&&(loadingAll||Boolean(browseError));
  const retryBrowse=active&&!hasQuery&&browseError?.retry?()=>loadCatalogue(true):undefined;
  // Do not expose transient playlist IDs or order while the first catalog scan
  // is incomplete. Genre browsing can paint immediately from authorized pages.
  const genreTaste=useGenreTaste(user?.id,active&&!!genre&&!hasQuery);
  const genreMixes=useMemo(()=>genre&&!partial&&(!user?.id||genreTaste.taste)?buildGenreMixes(genre,genreTracks,{uid:user?.id,recent:recentMusic,savedIds,favoriteTrackIds:genreTaste.taste?.favorite_track_ids||[],favoriteArtists:genreTaste.taste?.favorite_artists||[],dislikedTrackIds:genreTaste.taste?.disliked_track_ids||[],recentSkipIds:genreTaste.taste?.recent_skip_ids||[],sessions:genreTaste.sessions}):[],[genre,genreTracks,partial,user?.id,recentMusic,savedIds,genreTaste.taste,genreTaste.sessions]);
  const mixId = searchParams.get("mix");
  const genreSongs=!!genre&&!hasQuery&&!mixId&&searchParams.get("songs")==="all";
  const genreMix = genreMixes.find(mix => mix.id === mixId);
  useEffect(() => {
    if (active && (mixId||genreSongs)) window.scrollTo(0, 0);
  }, [active, mixId,genreSongs]);

  const anyResults =
  trackResults.length + artistResults.length + people.length + playlists.length;
  const firstSearchInFlight = hasQuery && searching && anyResults === 0;

  const loader = hasQuery ? <ContentRows label="Searching PUBLIC…"/> : <ContentCards label="Loading music…" className="genre-browse-grid pm-genre-skeleton grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3" count={8}/>;


  return (
    <PullToRefresh onRefresh={handleRefresh} showRefreshIndicator={false}>
      <div className={genreMix && !hasQuery ? "search-page search-genre-mix artwork-content" : "search-page"}>
        <span className="sr-only" role="status">{hasQuery && !searching && !failed ? anyResults+(anyResults===1?" result for ":" results for ")+q+(peopleFailed?". People results unavailable.":"") : ""}</span>
        {(hasQuery || !genre) && <div className="page-intro"><MusicHeading>Search</MusicHeading><p>Search songs, artists, lyrics, playlists, and people.</p></div>}
        
        


        
        {/* Mobile uses the expanding bottom field. */}
        {(!genreSongs&&(!genreMix || hasQuery)) && <div className="desktop-page-search relative mb-6 max-w-2xl hidden md:block">
          <SearchIcon size={18} className="absolute inset-y-0 left-4 my-auto text-foreground/40 pointer-events-none" />
          <input
            ref={desktopInputRef}
            data-desktop-search
            autoComplete="off" enterKeyHint="search"
            onKeyDown={e=>{if(e.key==="Escape" && q && !e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();updateQuery("");}}}
            value={q}
            onChange={(e) => updateQuery(e.target.value)}
            aria-label="Search songs, artists, lyrics, playlists, and people" placeholder="Songs, artists, lyrics…"
            className="w-full pl-11 pr-24 py-3.5 rounded-full border border-border bg-background text-sm font-medium focus:outline-none focus:ring-2 focus:ring-foreground/10 transition shadow-sm" />

          {searching && !firstSearchInFlight &&
            <span role="status" className="absolute inset-y-0 right-14 my-auto h-fit text-[11px] text-muted-foreground pointer-events-none">Updating…</span>
          }

          {q &&
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                updateQuery("");
                desktopInputRef.current?.focus({ preventScroll: true });
              }}
              className="absolute inset-y-0 right-1.5 my-auto grid size-11 place-items-center rounded-full p-0 text-muted-foreground hover:bg-foreground/5 hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px]"
              aria-label="Clear search">
              <X size={18} aria-hidden="true" />
            </button>
          }
        </div>}

        {hasQuery && anyResults > 0 && (failed || peopleFailed) && !searching && <p role="status" className="mb-4 text-sm text-muted-foreground">Some results couldn’t refresh. <AutoRecover scope="Search.jsx9666" run={refresh}/></p>}
        {!hasQuery && !genre && <nav className="pm-discovery-links" aria-label="Explore music">
          <DiscoveryLink to="/top" state={{fromDiscovery:true}}><ChartNoAxesColumn size={19} aria-hidden="true"/>Top Charts<ChevronRight size={16} aria-hidden="true"/></DiscoveryLink>
          <DiscoveryLink to="/recent" state={{fromDiscovery:true}}><Disc3 size={19} aria-hidden="true"/>New releases<ChevronRight size={16} aria-hidden="true"/></DiscoveryLink>
        </nav>}
        {!hasQuery && !genre && history.length > 0 && (
          <section className="search-history mb-6" aria-label="Recent searches">
            <div className="flex justify-between items-center mb-2">
              <h2 className="font-semibold">Recent searches</h2>
              <button type="button" className="min-h-11 px-2 text-sm font-medium text-muted-foreground hover:text-foreground" aria-label="Clear all recent searches" onClick={() => {clearSearchHistory(user?.id);setHistory([]);}}>Clear all</button>
            </div>
            <ul className="flex flex-wrap gap-2">
              {history.map(term => (
                <li key={term} className="flex max-w-full min-w-0 items-center rounded-full bg-foreground/[0.055]">
                  <button className="min-w-0 min-h-11 truncate rounded-full pl-4 pr-1 text-sm font-medium hover:underline" type="button" dir="auto" onClick={() => updateQuery(term)}>{term}</button>
                  <button type="button" aria-label={`Remove ${term} from recent searches`} className="grid place-items-center size-11 shrink-0 rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground" onClick={event=>{
                    const item=event.currentTarget.closest("li");
                    const adjacent=item.nextElementSibling||item.previousElementSibling;
                    if(event.detail===0)(adjacent?.lastElementChild||desktopInputRef.current)?.focus({preventScroll:true});
                    setHistory(removeSearch(user?.id,term));
                  }}><X size={15} aria-hidden="true"/></button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {/* Body */}
        {hasQuery ?
        firstSearchInFlight ? loader :
        anyResults === 0 ?
        failed || peopleFailed ?
        <div className="py-10 text-center space-y-3"><p className="text-sm text-muted-foreground">Search will resume automatically.</p><AutoRecover scope="Search.jsx12179" run={refresh}/></div> :
        <EmptyState
          icon={SearchIcon}
          title="No matches found"
          action={<Button variant="outline" onClick={()=>{updateQuery("");desktopInputRef.current?.focus({preventScroll:true});}}>Clear search</Button>}
          description="Try an artist, song title, or a few words you remember from the lyrics." /> :

        <SearchResults key={JSON.stringify([user?.id,q.trim()])}
          tracks={trackResults}
          lyricMatchIds={lyricMatchIds}
          artists={artistResults}
          people={people}
          playlists={playlists}
          dimmed={searching} /> :


        genre && mixId && !genreMix ?
        loadingAll || genreTaste.loading ? loader :
        browseError ? <LoadError message={browseError.message} onRetry={retryBrowse} /> :
        <div className="space-y-4">
          <EmptyState title="This playlist is unavailable" description={genreTaste.failed?"Your listening preferences couldn’t load. Browse the genre while the connection recovers.":"Browse the other playlists in this genre."} />
          <Button variant="outline" onClick={() => chooseGenre(genre)}>Back to genre</Button>
        </div> :
        genreMix ?
        <PersonalMixContent key={(user?.id||"guest")+":"+genre+":"+genreMix.id} mix={genreMix} uid={user?.id}
          onBack={() => chooseGenre(genre)} backLabel="Back to genre" /> :
        genre ?
        <section aria-label={genre} className="min-w-0">
          <GenreHeader genre={genre} tracks={genreTracks} partial={partial} incompleteError={!!browseError} onBack={() => chooseGenre(genreSongs?genre:null)} backLabel={genreSongs?"Back to genre":"Back to all genres"} />
          {genreTracks.length ? <>{browseError&&<LoadError message={browseError.message} onRetry={retryBrowse}/>}{genreSongs?<GenreAllSongs key={genre} genre={genre} tracks={genreTracks} partial={partial}/>:<GenreBrowse key={genre} genre={genre} tracks={genreTracks} mixes={genreMixes} partial={partial}/>}</> :
            browseError ? <LoadError message={browseError.message} onRetry={retryBrowse} /> :
            loadingAll ? loader :
            <EmptyState title="Nothing here yet" description="No published tracks in this genre." />}
        </section> :
        genreList.length ?
        <>{browseError&&<LoadError message={browseError.message} onRetry={retryBrowse}/>}<VinylCrate genres={genreList} onPick={chooseGenre} partial={partial} incompleteError={!!browseError}/></> :
        browseError ? <LoadError message={browseError.message} onRetry={retryBrowse} /> : loadingAll ? loader :

        <EmptyState
          title="Nothing published yet"
          description="No tracks have been published to the catalogue, so there are no genres to browse." />
        }
      </div>
    </PullToRefresh>);

}