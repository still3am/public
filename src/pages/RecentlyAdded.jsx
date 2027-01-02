import DiscoveryReturn from "@/components/DiscoveryReturn";
import CollectionSpotlight from "@/components/CollectionSpotlight";
import LoadError from '@/components/LoadError';
import { useCallback, useMemo } from "react";
import {useAuth} from "@/lib/AuthContext";
import {usePublicCollection} from "@/hooks/usePublicCollection";
import { getPublishedTracks } from "@/lib/catalogCache";
import { appearsInReleaseFeeds } from "@/lib/releaseFeedVisibility";
import TrackCard from "@/components/TrackCard";
import IncrementalList from "@/components/IncrementalList";
import EmptyState from "@/components/EmptyState";
import { Music } from "lucide-react";
import {ContentCards} from "@/components/ContentSkeleton";
import PullToRefresh from "@/components/PullToRefresh";

// The page shows the newest 100 releases, not the whole catalogue.
const RECENT_LIMIT = 100;

export default function RecentlyAdded() {
  const {user,authChecked}=useAuth();
  const scope=JSON.stringify([user?.id||"guest",user?.show_explicit,user?.adult_confirmed]);
  const fetchRows=useCallback(async fresh=>({tracks:(await getPublishedTracks(fresh)).filter(appearsInReleaseFeeds).slice(0,RECENT_LIMIT),positions:[]}),[]);
  const {tracks,error:loadError,loading,reload:load}=usePublicCollection(scope,authChecked,fetchRows);
  const query="",genre="";
  const visible=useMemo(()=>tracks.filter(track=>(!genre||track.genre===genre)&&(!query.trim()||[track.title,track.artist,track.uploader_name].some(value=>(value||"").toLowerCase().includes(query.trim().toLowerCase())))),[tracks,genre,query]);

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