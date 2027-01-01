import AutoRecover from "@/components/AutoRecover";
import WinterSnow from "@/components/home/WinterSnow";
import HomeMomentBubbles from '@/components/moments/HomeMomentBubbles';
import {BrandCopy} from '@/components/Logo';
import MusicHeading from "../components/MusicHeading";
import ListeningRecap from '@/components/home/ListeningRecap';
import FollowingReleases from "@/components/home/FollowingReleases";
import { useDismissedRecommendations } from "@/hooks/useDismissedRecommendations";
import ScrollShelf from "@/components/ScrollShelf";
import MadeForYou from '@/components/home/MadeForYou';
import SharedWithYou from '@/components/home/SharedWithYou';
import HomeSpotlight, {HomeSpotlightSkeleton} from "@/components/HomeSpotlight";
import { readAllPages } from "@/lib/readPages";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { getPublishedTracks, peekPublishedTracks, subscribePublishedTracks } from "@/lib/catalogCache";
import { useUnpublishedSync } from "@/hooks/useUnpublishedSync";
import { useAuth } from "@/lib/AuthContext";
import {
  TrendingUp,
  Sparkles,
  Music,
  Upload,
  ChevronRight } from
"lucide-react";
import TrackCard from "@/components/TrackCard";
import MelodyLauncher from "@/components/melody/MelodyLauncher";
import ReleaseList from "@/components/ReleaseList";
import { usePlayer } from "@/context/PlayerContext";
import LoadError from "@/components/LoadError";
import EmptyState from "@/components/EmptyState";
import { getRecentPlays } from "@/lib/recentPlays";
import { getRecommendationTaste,getUserMusicPreferences } from "@/lib/userGenres";
import { mergeListeningSessions,rememberRecommendationSessions,peekRecommendationSessions } from "@/lib/recommendationSignals";
import { useLibrary } from "@/context/LibraryContext";
import { useSafety } from "@/context/SafetyContext";
import { withReadTimeout } from "@/lib/readTimeout";
import { entityRows } from "@/lib/entityRows";
import { pendingListening } from "@/lib/listeningHistory";
import { buildHomeRecommendations } from "@/lib/homeRecommendations";
import PullToRefresh from "@/components/PullToRefresh";

const greetingByHour = () => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
};

/** @param {any} props */
function Section({ title, icon: Icon, children, seeAllTo }) {
  return (
    <section className="home-section mb-10 md:mb-12">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-xl md:text-2xl font-bold tracking-tight flex items-center gap-2.5">
          
          <span><BrandCopy>{title}</BrandCopy></span>
        </h2>
        {seeAllTo &&
        <Link aria-label={"See all · "+title} to={seeAllTo} className="text-xs font-semibold text-foreground/70 hover:text-foreground transition shrink-0 inline-flex items-center gap-0.5 min-h-11">
            See all <ChevronRight size={13} />
          </Link>
        }
      </div>
      {children}
    </section>);

}

/** @param {any} props */
function CardRow({ tracks,label="Recommended music", onHide = null, hideBusy = false }) {
  if (!tracks?.length) return null;
  return (
    <ScrollShelf label={label} className="home-card-shelf flex gap-3 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory">
      {tracks.map((t) =>
      <div key={t.id} className="home-shelf-card snap-start shrink-0">
          <TrackCard track={t} queue={tracks} />
          {onHide && <button type="button" disabled={hideBusy} className="recommendation-hide" aria-label={"Hide recommendation " + t.title} onClick={() => onHide(t)}>Not for me</button>}
        </div>
      )}
    </ScrollShelf>);

}

function Skeleton() {
  return (
    <div className="space-y-10" aria-hidden="true">
      {[0, 1, 2].map((i) =>
      <div key={i}>
          <div className="h-7 w-32 bg-foreground/[0.05] rounded mb-4" />
          <div className="flex gap-4 overflow-hidden">
            {Array.from({ length: 6 }).map((_, j) =>
          <div
            key={j}
            className="aspect-square w-[180px] md:w-[calc(20%-1rem)] rounded-xl bg-foreground/[0.04] motion-safe:animate-pulse shrink-0" />

          )}
          </div>
        </div>
      )}
    </div>);

}

export default function Home() {
  const { user } = useAuth();
  return <HomeFeed key={user?.id ?? "guest"} user={user} />;
}

function HomeFeed({ user }) {
  const uid = user?.id;
  const p = usePlayer();
  const { ids } = useLibrary();
  const { blocked } = useSafety();
  const dismissed = useDismissedRecommendations(uid);
  const loadVersion=useRef(0),tasteVersion=useRef(0),sessionVersion=useRef(0);
  const [catalog, setCatalog] = useState(peekPublishedTracks);
  const [recent, setRecent] = useState(() => uid ? getRecentPlays() : []);
  const [followedIds, setFollowedIds] = useState(() => new Set());
  const [taste, setTaste] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [day, setDay] = useState(() => Math.floor(Date.now() / 86400000));

  const refreshTaste=useCallback(async()=>{
    if(!uid)return;
    const request=++tasteVersion.current;
    try{
      const value=await getRecommendationTaste(uid);
      if(request===tasteVersion.current)setTaste(value);
    }catch{
      // The preference cache is still useful if the optional Like lookup or
      // network is unavailable. Do not clear previously learned same-account taste.
      try{const fallback=await getUserMusicPreferences(uid);if(request===tasteVersion.current)setTaste(previous=>previous||fallback);}catch{}
    }
  },[uid]);
  const refreshSessions=useCallback(async()=>{
    if(!uid)return;
    const request=++sessionVersion.current;
    try{
      const page=await withReadTimeout(base44.entities.ListeningSession.filter({created_by_id:uid},{sort:"-started_at",limit:120}),8000);
      if(request===sessionVersion.current){const merged=mergeListeningSessions(entityRows(page),pendingListening(uid));rememberRecommendationSessions(uid,merged);setSessions(merged);}
    }catch{
      if(request===sessionVersion.current){const merged=mergeListeningSessions(peekRecommendationSessions(uid),pendingListening(uid));rememberRecommendationSessions(uid,merged);setSessions(merged);}
    }
  },[uid]);

  const load = useCallback(async (fresh = false) => {
    const request = ++loadVersion.current;
    const active = () => request === loadVersion.current;
    setLoading(true);
    setLoadError("");
    setDay(Math.floor(Date.now() / 86400000));

    const music = getPublishedTracks(fresh).then((rows) => {
      if (active()) setCatalog(rows);
    }).catch(() => {
      if (!active()) return;
      const cached = peekPublishedTracks();
      if (cached.length) setCatalog(cached);
      setLoadError(cached.length?"Showing available music while the catalogue refreshes.":"Music is temporarily unavailable. We’ll keep trying.");
    });
    const accountReads = uid ? [
      refreshTaste(),
      refreshSessions(),
      readAllPages((options) => base44.entities.Follow.filter({ follower_id: uid }, { sort: "-created_date", ...options })).then((rows) => {
        if (active()) setFollowedIds(new Set(rows.map((row) => row.following_id)));
      }),
    ] : [];
    await Promise.allSettled([music, ...accountReads]);
    if (active()) {
      setReady(true);
      setLoading(false);
    }
  }, [uid,refreshTaste,refreshSessions]);

  useEffect(() => {
    // The first authorized catalogue page can already render the hero. Do
    // not move the Moments row around while account preferences finish.
    const unsubscribe=subscribePublishedTracks(rows=>{if(rows.length)setCatalog(previous=>previous.length?previous:rows);});
    load();
    let tasteTimer=0,sessionTimer=0;
    const preferencesChanged=event=>{if(event.detail?.uid!==uid)return;clearTimeout(tasteTimer);tasteTimer=setTimeout(refreshTaste,220);};
    const localListening=event=>{if(event.detail?.uid===uid)setSessions(mergeListeningSessions(peekRecommendationSessions(uid),pendingListening(uid)));};
    const listeningChanged=event=>{if(event.detail?.uid!==uid)return;localListening(event);clearTimeout(sessionTimer);sessionTimer=setTimeout(refreshSessions,350);};
    const catalogChanged=()=>load(true);
    window.addEventListener("preferences:changed",preferencesChanged);
    window.addEventListener("likes:changed",preferencesChanged);
    window.addEventListener("listening:local",localListening);
    window.addEventListener("listening:changed",listeningChanged);
    window.addEventListener("catalog:invalidate",catalogChanged);
    return ()=>{
      loadVersion.current++;tasteVersion.current++;sessionVersion.current++;unsubscribe();clearTimeout(tasteTimer);clearTimeout(sessionTimer);
      window.removeEventListener("preferences:changed",preferencesChanged);
      window.removeEventListener("likes:changed",preferencesChanged);
      window.removeEventListener("listening:local",localListening);
      window.removeEventListener("listening:changed",listeningChanged);
      window.removeEventListener("catalog:invalidate",catalogChanged);
    };
  },[load,uid,refreshTaste,refreshSessions]);

  const onUnpublished = useCallback((id) => {
    setRecent((previous) => previous.filter((track) => track.id !== id));
    setCatalog((previous) => previous.filter((track) => track.id !== id));
  }, []);
  useUnpublishedSync(onUnpublished);

  useEffect(() => {
    if (!uid) return;
    const updateFollows = (event) => {
      const change = event.detail;
      if (change?.uid !== uid) return;
      setFollowedIds((previous) => {
        const next = new Set(previous);
        if (change.following) next.add(change.followingId);
        else next.delete(change.followingId);
        return next;
      });
      load();
    };
    const updateRecent = () => {
      setRecent(uid ? getRecentPlays() : []);
      setDay(Math.floor(Date.now() / 86400000));
    };
    updateRecent();
    window.addEventListener("follows:changed", updateFollows);
    window.addEventListener("recentplays:change", updateRecent);
    return () => {
      window.removeEventListener("follows:changed", updateFollows);
      window.removeEventListener("recentplays:change", updateRecent);
    };
  }, [load, uid]);

  const ranked = useMemo(() => buildHomeRecommendations(catalog, {
    uid, taste, recent, sessions, followedIds, day,
    savedIds: ids, blockedIds: blocked, dismissedIds: dismissed.ids,
  }), [catalog, uid, taste, recent, sessions, followedIds, ids, blocked, dismissed.ids, day]);

  // Keep the original ranking, reserving each recommendation for its first shelf.
  const feed=useMemo(()=>{
    const seen=new Set([...ranked.recent,...ranked.releases].map(t=>t.id));
    function distinct(rows){
      const fresh=rows.filter(t=>!seen.has(t.id));
      const keep=fresh.length>=3?fresh:rows;
      keep.forEach(t=>seen.add(t.id));
      return keep;
    }
    return {...ranked,trending:distinct(ranked.trending),discover:distinct(ranked.discover)};
  },[ranked]);

  const showSkeleton = loading && !ready;
  const allEmpty = !feed.catalog.length;

  const greeting = greetingByHour();
  const homeName = String(user?.display_name || user?.full_name?.trim().split(/\s+/)[0] || "").trim().slice(0, 40);
  return (
    <PullToRefresh onRefresh={() => load(true)}>
      <div className="home-page home-redesigned">
        <header className="home-welcome"><div className="home-welcome-copy"><MusicHeading>{greeting}{homeName && <span><span className="home-greeting-comma">, </span>{homeName}</span>}</MusicHeading></div><div className="home-header-actions"><WinterSnow/><MelodyLauncher /></div></header>
        {feed.spotlight.length > 0 ? <HomeSpotlight autoRotate tracks={feed.spotlight} currentTrackId={p.currentTrack?.id} isPlaying={p.isPlaying} onSelect={(queue, index) => {if (p.currentTrack?.id === queue[index]?.id) p.togglePlay();else {p.setShuffle(false);p.playTrackAt(queue, index);}}} /> : loading ? <HomeSpotlightSkeleton/> : null}
        <section className="home-genre-column" aria-label="Browse genres">
          {feed.genreList.length > 0 ? <nav className="home-genre-links" aria-label="Browse genres">{feed.genreList.map((genre) => <Link key={genre} to={`/search?genre=${encodeURIComponent(genre)}`}>{genre}</Link>)}</nav> : loading ? <div className="home-genre-links home-genre-skeleton" aria-hidden="true">{[64,72,56,88,68,80].map((width,index)=><span key={index} style={{width}}/>)}</div> : null}
          <HomeMomentBubbles user={user} />
        </section>
        {loadError && <LoadError message={loadError} onRetry={() => load(true)} />}
        {showSkeleton ? <Skeleton /> : allEmpty ? (!loadError && (
          <EmptyState icon={Music} title="Nothing here yet" description="Upload a song for private listening." action={
            <Link to="/upload" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-foreground text-background text-sm font-semibold active:scale-95 transition">
              <Upload size={15} /> Upload music
            </Link>
          } />
        )) : <>
        {feed.recent.length > 0 && <Section title="Continue Listening"><CardRow label="Continue Listening" tracks={feed.recent} /></Section>}
        {feed.releases.length > 0 && <Section title={uid ? "New for You" : "New on PUBLIC"} icon={Sparkles} seeAllTo="/recent"><ReleaseList tracks={feed.releases} /></Section>}
        {user && <ListeningRecap user={user} />}
        <MadeForYou catalog={feed.recommendationCatalog} genres={taste?.genres || []} taste={taste} sessions={sessions}/>
        <FollowingReleases />
        {feed.trending.length > 0 && <Section title={uid ? "Popular for You" : "Trending"} icon={TrendingUp} seeAllTo="/top">
          <CardRow tracks={feed.trending} />
        </Section>}

        {(feed.discover.length > 0 || dismissed.last || dismissed.error) &&
        <Section title="Discover" icon={Sparkles}>
            <CardRow label="Discover" tracks={feed.discover} onHide={user?.id ? dismissed.hide : null} hideBusy={dismissed.busy} />
            {dismissed.last && <p className="text-sm mt-3" role="status">Recommendation hidden. <button className="underline" disabled={dismissed.busy} onClick={dismissed.undo}>Undo</button></p>}
            {dismissed.error && <p role="alert" className="text-sm mt-3">{dismissed.error} <AutoRecover scope="Home.jsx11482" run={dismissed.retry}/></p>}
          </Section>
        }
        {feed.fromFollowing.length > 0 &&
        <Section title="From People You Follow">
            <CardRow tracks={feed.fromFollowing} />
          </Section>
        }
        {feed.byGenre.
        filter((sg) => sg.tracks.length > 0).
        map((sg) =>
        <Section key={sg.genre} title={sg.genre} seeAllTo={`/search?genre=${encodeURIComponent(sg.genre)}`}>
              <CardRow label={sg.genre} tracks={sg.tracks} />
            </Section>
        )}
        <SharedWithYou catalog={feed.catalog} catalogReady={ready} />
        </>}
      </div>
    </PullToRefresh>);

}