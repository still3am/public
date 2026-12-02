import { useAuth } from "@/lib/AuthContext";
import { readSearchHistory, rememberSearch, clearSearchHistory } from "@/lib/searchHistory";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search as SearchIcon,
  Loader2,
  X,
  ArrowLeft } from
"lucide-react";
import { useSearchParams, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { getPublishedTracks, peekPublishedTracks } from "@/lib/catalogCache";
import { useGlobalSearch } from "@/hooks/useGlobalSearch";
import { useUnpublishedSync } from "@/hooks/useUnpublishedSync";
import TrackCard from "@/components/TrackCard";
import VinylCrate from "@/components/search/VinylCrate";
import SearchResults from "@/components/search/SearchResults";
import PullToRefresh from "@/components/PullToRefresh";
import LoadError from "@/components/LoadError";
import EmptyState from "@/components/EmptyState";

export default function Search() {
  const { user } = useAuth();
  const location = useLocation(),active = location.pathname === "/search";
  const [history, setHistory] = useState(() => readSearchHistory(user?.id));
  useEffect(() => setHistory(readSearchHistory(user?.id)), [user?.id]);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQ = searchParams.get("q") || "";
  const lastScope = useRef("all");
  const scope = active ? searchParams.get("type") === "people" ? "people" : "all" : lastScope.current;
  if (active) lastScope.current = scope;
  const peopleMode = scope === "people";
  function chooseScope(next) {const params = new URLSearchParams(searchParams);params.delete("genre");if (next === "people") params.set("type", "people");else params.delete("type");setSearchParams(params, { replace: true });setGenre(null);}
  const [q, setQ] = useState(urlQ);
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
    params.delete("genre");setGenre(null);
    if (next) params.set("q", next);else
    params.delete("q");
    setSearchParams(params, { replace: true });
  };
  const chooseGenre = (next) => {const params = new URLSearchParams(searchParams);params.delete("q");params.delete("type");if (next) params.set("genre", next);else params.delete("genre");setQ("");setGenre(next);setSearchParams(params, { replace: true });};
  const [browseError, setBrowseError] = useState("");
  const [allTracks, setAllTracks] = useState(peekPublishedTracks);
  const [loadingAll, setLoadingAll] = useState(true);

  const {
    tracks: trackResults,
    artists: artistResults,
    people,
    playlists,
    searching,
    failed,
    peopleFailed,
    hasQuery,
    refresh } =
  useGlobalSearch(q, scope);

  useEffect(() => {
    if (!active || !hasQuery || searching || failed || peopleFailed) return;
    const timer = setTimeout(() => setHistory(rememberSearch(user?.id, q)), 1400);
    return () => clearTimeout(timer);
  }, [q, hasQuery, searching, failed, peopleFailed, user?.id, active]);
  // Keep the browse crate honest if an admin unpublishes a track mid-session.
  useUnpublishedSync((id) => {
    setAllTracks((prev) => prev.filter((t) => t.id !== id));
  });

  const catalogueRequest = useRef(0);
  async function loadCatalogue(fresh = false) {
    const request = ++catalogueRequest.current;
    setLoadingAll(true);setBrowseError("");
    try {
      const tracks = await getPublishedTracks(fresh);
      if (request === catalogueRequest.current) setAllTracks(Array.isArray(tracks) ? tracks : []);
    } catch {if (request === catalogueRequest.current) setBrowseError("The catalog is unavailable. Retry after checking your connection.");} finally {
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
      setAllTracks([]);
      setBrowseError("");
      setLoadingAll(true);
      setCatalogueRevision((revision) => revision + 1);
    };
    window.addEventListener("catalog:invalidate", invalidate);
    window.addEventListener("account:cleared", invalidate);
    return () => {
      catalogueRequest.current += 1;
      catalogueLoaded.current = false;
      window.removeEventListener("catalog:invalidate", invalidate);
      window.removeEventListener("account:cleared", invalidate);
    };
  }, []);

  useEffect(() => {
    if (!active || peopleMode || hasQuery || catalogueLoaded.current) return;
    catalogueLoaded.current = true;
    loadCatalogue();
  }, [active, hasQuery, peopleMode, catalogueRevision]);

  // Pulling down re-runs whatever the page is currently showing: the live
  // search when a term is typed, otherwise the genre crate.
  async function handleRefresh() {
    if (hasQuery) {
      refresh();
      return;
    }
    await loadCatalogue(true);
  }

  const genreList = useMemo(() => {
    const map = {};
    for (const t of allTracks) {
      const g = t.genre;
      if (!g) continue;
      if (!map[g]) map[g] = { genre: g, count: 0, cover: "" };
      map[g].count += 1;
      if (!map[g].cover && t.cover_art_url) map[g].cover = t.cover_art_url;
    }
    return Object.values(map).sort(
      (a, b) => b.count - a.count || a.genre.localeCompare(b.genre)
    );
  }, [allTracks]);

  const genreTracks = useMemo(() => {
    if (!genre) return [];
    return allTracks.filter((t) => t.genre === genre);
  }, [genre, allTracks]);

  const anyResults =
  trackResults.length || artistResults.length || people.length || playlists.length;
  const firstSearchInFlight = hasQuery && searching && anyResults === 0;

  const loader =
  <div className="py-16 text-center" role="status" aria-label="Loading search content">
      <Loader2 className="animate-spin inline text-foreground/40" size={22} />
    </div>;


  return (
    <PullToRefresh onRefresh={handleRefresh} disabled={peopleMode && !hasQuery} showRefreshIndicator={false}>
      <div className="search-page">
        <div className="page-intro"><h1>Search</h1><p>Explore music, artists, playlists, and people.</p></div>
        
        


        
        {/* Desktop people search; mobile uses the expanding bottom field. */}
        <div className="desktop-page-search relative mb-6 max-w-2xl hidden md:block">
          <SearchIcon size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/40 pointer-events-none" />
          <input
            data-desktop-search
            value={q}
            onChange={(e) => {updateQuery(e.target.value);setGenre(null);}}
            aria-label={peopleMode ? "Search people by name" : "Search tracks, artists, people"} placeholder={peopleMode ? "Search people by name…" : "Search tracks, artists, people…"}
            className="w-full pl-11 pr-20 py-3.5 rounded-full border border-border bg-background text-sm font-medium focus:outline-none focus:ring-2 focus:ring-foreground/10 transition shadow-sm" />

          {searching && !firstSearchInFlight &&
          <Loader2
            size={15}
            className="hidden md:block animate-spin absolute right-11 top-1/2 -translate-y-1/2 text-foreground/40 pointer-events-none" />

          }

          {q.trim() &&
          <button
            onClick={() => updateQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full hover:bg-foreground/5 text-foreground/40"
            aria-label="Clear search">
            <X size={16} />
          </button>
          }
        </div>

        
        {hasQuery && <div className="flex gap-2 mb-5" role="group" aria-label="Search category">
          {[["all", "All"], ["people", "People"]].map(([value, label]) => <button key={value} type="button" aria-pressed={scope === value} onClick={() => chooseScope(value)} className={`px-4 py-2 rounded-full border text-sm font-semibold transition ${scope === value ? "bg-foreground text-background border-foreground" : "border-border hover:bg-foreground/5"}`}>{label}</button>)}
        </div>}
        {hasQuery && anyResults > 0 && (failed || peopleFailed) && !searching && <p role="status" className="mb-4 text-sm text-muted-foreground">Some results couldn’t refresh. <button type="button" className="underline" onClick={refresh}>Retry</button></p>}
        {!hasQuery && !genre && !peopleMode && <div className="desktop-browse-label hidden md:flex"><h2>Browse by genre</h2><span>{genreList.length} genres to explore</span></div>}
        {!hasQuery && !genre && history.length > 0 && <section className="search-history mb-6" aria-label="Recent searches"><div className="flex justify-between items-center mb-3"><h2 className="font-semibold">Recent searches</h2><button className="playlist-action" onClick={() => {clearSearchHistory(user?.id);setHistory([]);}}>Clear</button></div><div className="flex gap-2 flex-wrap">{history.map((term) => <button key={term} className="playlist-action" onClick={() => updateQuery(term)}>{term}</button>)}</div></section>}
        {/* Body */}
        {hasQuery ?
        firstSearchInFlight ? loader :
        anyResults === 0 ?
        failed || peopleFailed ?
        <div className="py-10 text-center space-y-3"><p className="text-sm text-muted-foreground">Search couldn’t connect. Please try again.</p><Button variant="outline" onClick={refresh}>Retry search</Button></div> :
        <EmptyState
          icon={SearchIcon}
          title={`No results for "${q}"`}
          description="Try a different spelling or search term." /> :

        <SearchResults
          tracks={trackResults}
          artists={artistResults}
          people={people}
          playlists={playlists}
          dimmed={searching} /> :


        peopleMode ? <EmptyState icon={SearchIcon} title="Find people on PUBLIC" description="Search by display name or full name to open their profile and follow them." /> :
        genre ?
        <div>
            <div className="flex items-center gap-3 mb-3">
              <button data-navigation-circle=""
              onClick={() => chooseGenre(null)}
              className="tap-target rounded-full hover:bg-foreground/[0.06]"
              aria-label="Back to genres">
                <ArrowLeft size={20} />
              </button>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-extrabold tracking-tight truncate">{genre}</h2>
                

              
              </div>
            </div>
            {genreTracks.length ?
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
                {genreTracks.map((t) =>
            <TrackCard key={t.id} track={t} queue={genreTracks} />
            )}
              </div> :

          browseError ? <LoadError message={browseError} onRetry={() => loadCatalogue(true)} /> : loadingAll ? loader :
          <EmptyState
            title="Nothing here yet"
            description="No published tracks in this genre." />
          }
          </div> :
        browseError ? <LoadError message={browseError} onRetry={() => loadCatalogue(true)} /> : loadingAll ? loader :
        genreList.length ?
        <VinylCrate genres={genreList} onPick={chooseGenre} /> :

        <EmptyState
          title="Nothing published yet"
          description="No tracks have been published to the catalogue, so there are no genres to browse." />
        }
      </div>
    </PullToRefresh>);

}