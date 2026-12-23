import AutoRecover from "@/components/AutoRecover";
import {useSafety} from "@/context/SafetyContext";
import {useAuth} from "@/lib/AuthContext";
import {useArtistReleases} from "@/hooks/useArtistReleases";
import TrackCard from "@/components/TrackCard";
import ScrollShelf from "@/components/ScrollShelf";
import {ChevronRight} from "lucide-react";
import {appearsInReleaseFeeds} from "@/lib/releaseFeedVisibility";
import {Link} from "react-router-dom";
export default function FollowingReleases(){
 const {blocked}=useSafety(),{user}=useAuth();
 const {feed,error,refresh}=useArtistReleases();
 const tracks=[...new Map(feed.filter(item=>item.track&&appearsInReleaseFeeds(item.track)&&!blocked.has(item.track.uploader_id)).map(item=>[item.track_id,item.track])).values()].slice(0,24);
 if(!user?.id||!tracks.length&&!error)return null;
 return <section className="home-section mb-10" aria-label="New from artists you follow"><div className="flex justify-between gap-3 items-center mb-4"><h2 className="text-xl md:text-2xl font-bold tracking-tight">From artists you follow</h2><Link to="/notifications?view=music" className="text-xs font-semibold text-foreground/50 hover:text-foreground transition shrink-0 inline-flex items-center gap-0.5 min-h-11">See all <ChevronRight size={13} /></Link></div>{error&&<p role="status" className="text-sm mb-3">Releases could not refresh. <AutoRecover scope="FollowingReleases.jsx1326" run={refresh}/></p>}{tracks.length > 0 && <ScrollShelf label="Followed artist releases" className="home-card-shelf flex gap-3 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory">{tracks.map(track=><div key={track.id} className="home-shelf-card snap-start shrink-0"><TrackCard track={track} queue={tracks}/></div>)}</ScrollShelf>}</section>;
}
