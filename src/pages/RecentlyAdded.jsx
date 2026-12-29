import DiscoveryReturn from "@/components/DiscoveryReturn";
import CollectionSpotlight from "@/components/CollectionSpotlight";
import LoadError from '@/components/LoadError';
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { getPublishedTracks } from "@/lib/catalogCache";
import { appearsInReleaseFeeds } from "@/lib/releaseFeedVisibility";
import TrackCard from "@/components/TrackCard";
import IncrementalList from "@/components/IncrementalList";
import { useUnpublishedSync } from "@/hooks/useUnpublishedSync";
import EmptyState from "@/components/EmptyState";
import { Music } from "lucide-react";
import {ContentCards} from "@/components/ContentSkeleton";
import PullToRefresh from "@/components/PullToRefresh";

// The page shows the newest 100 releases, not the whole catalogue.
const RECENT_LIMIT = 100;

export default function RecentlyAdded() {
  const [tracks, setTracks] = useState([]);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const query = "", genre = "";
  const loadVersion = useRef(0);
  const visible = useMemo(() => tracks.filter((track) => (!genre || track.genre === genre) && (!query.trim() || [track.title, track.artist, track.uploader_name].some((value) => (value || "").toLowerCase().includes(query.trim().toLowerCase())))), [tracks, genre, query]);

  const onUnpublished = useCallback((id) => {
    setTracks((prev) => prev.filter((t) => t.id !== id));
  }, []);
  useUnpublishedSync(onUnpublished);

  async function load(fresh = false) {
    const request = ++loadVersion.current;setLoading(true);setLoadError(false);
    try {
      const rows = await getPublishedTracks(fresh === true);if (request === loadVersion.current) setTracks(rows.filter(appearsInReleaseFeeds).slice(0, RECENT_LIMIT));
    } catch {
      if (request === loadVersion.current) setLoadError(true);
    } finally {
      if (request === loadVersion.current) setLoading(false);
    }
  }

  useEffect(() => {
    const refresh=()=>{setTracks([]);load();};
    load();window.addEventListener('catalog:invalidate',refresh);
    return () => {loadVersion.current++;window.removeEventListener('catalog:invalidate',refresh);};
  }, []);

  const initialLoading=loading&&!tracks.length;

  return (
    <PullToRefresh onRefresh={() => load(true)}>
    <div className="collection-page collection-refined recent-refined">
        <DiscoveryReturn/>
        <CollectionSpotlight title="Recently Added" description="The latest music added by the PUBLIC community." tracks={visible} />
        
        {loadError && <LoadError message="The latest songs could not refresh." onRetry={() => load(true)} />}
        {!visible.length && !initialLoading && !loadError && <EmptyState icon={Music} title="No tracks yet" description="New releases will appear here."/>}
      <div className="collection-results-heading"><h2>{query || genre ? "Matching songs" : "Explore the latest"}</h2><span>{initialLoading ? "Loading…" : loadError && !visible.length ? "Unavailable" : `${visible.length} ${visible.length===1?"song":"songs"}`}</span></div>
      {initialLoading ? <ContentCards label="Loading recent releases" className="collection-art-grid" count={10}/> : <IncrementalList
          resetKey={JSON.stringify([query, genre])}
          items={visible}
          className="collection-art-grid"
          renderItem={(track) => <TrackCard key={track.id} track={track} queue={visible} />} />}
        
    </div>
    </PullToRefresh>);

}