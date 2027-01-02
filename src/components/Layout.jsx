import "./browse-surfaces.css";
import {isGenreMixArtworkRoute} from "@/lib/genreMixArtworkRoute";
import {RouteLoading} from "@/components/ContentSkeleton";
import {useGlassLens} from "@/components/glassLens";
import {glassStyle,useNavigationGlass,useGlassReflections} from "@/components/NavigationGlass";
import MelodyPanelProvider from "@/components/melody/MelodyPanelProvider";
import {useContentClearance} from "@/hooks/useContentClearance";
import {usePlayer} from "@/context/PlayerContext";
import { useEffect, useRef, Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import ErrorBoundary from "@/components/ErrorBoundary";
import DesktopHeader from "@/components/DesktopHeader";
import MomentsChrome from "@/components/moments/MomentsChrome";
import FriendsFamilyProfileBadge from "@/components/profile/FriendsFamilyProfileBadge";

import Sidebar from "@/components/Sidebar";
import PetCompanion from "@/components/pet/PetCompanion";
import MobileTabBar from "@/components/MobileTabBar";
import ScrollingBanner from "@/components/ScrollingBanner";
import PlayerBar from "@/components/PlayerBar";
import ResumePlaybackBanner from "@/components/ResumePlaybackBanner";
import { useScrollRestore } from "@/hooks/useScrollRestore";
import { useAuth } from "@/lib/AuthContext";
import Home from "@/pages/Home";
import Search from "@/pages/Search";
import Library from "@/pages/Library";
import Profile from "@/pages/Profile";
import { getCachedUser, getUsersByIds } from "@/lib/userLookup";
import { preloadProfileSummary } from "@/lib/profileSummary";
import NewMemberOnboarding from "@/components/NewMemberOnboarding";
import { clearMelodySession, melodyPage, recordMelodyActivity, recordMelodySession } from "@/lib/melodyActivity";

/**
 * The mobile tab destinations. Each is mounted the first time it is opened and
 * then kept mounted: switching tabs only toggles `hidden`, so loaded lists,
 * in-page state and scroll position survive the switch.
 */
const TABS = [
  { path: "/", Page: Home, requiresAuth: false },
  { path: "/search", Page: Search, requiresAuth: false },
  { path: "/library", Page: Library, requiresAuth: true },
  { path: "/profile", Page: Profile, requiresAuth: true },
];

export default function Layout() {
  const location = useLocation();
  const reducedMotion=useReducedMotion();
  const genreMixPage=isGenreMixArtworkRoute(location);
  const artworkPage = genreMixPage || /^\/(?:track\/[^/]+|album\/[^/]+|playlist\/[^/]+|mix\/[^/]+|recap\/[^/]+(?:\/[^/]+)?|records\/[^/]+|artist|profile(?:\/[^/]+)?)\/?$/.test(location.pathname);
  const { user } = useAuth();
  const glass=useNavigationGlass();
  useGlassReflections();
  useGlassLens(glass.enabled);
  useEffect(() => {
    if (user?.id) preloadProfileSummary(user.id, user);
  }, [user]);

  const { currentTrack, isPlaying } = usePlayer();
  const previousPlayback = useRef(null);
  useEffect(() => {
    window.addEventListener("account:cleared", clearMelodySession);
    return () => {
      window.removeEventListener("account:cleared", clearMelodySession);
      clearMelodySession();
    };
  }, []);
  useEffect(() => {
    const page = melodyPage(location.pathname);
    if (!page) return;
    recordMelodySession(user?.id, { kind: "view", page: page.name });
    if (user?.id) recordMelodyActivity(user.id, { kind: "view", page: page.name, trackId: page.trackId });
  }, [location.pathname, user?.id]);

  useEffect(() => {
    const before = previousPlayback.current;
    const id = currentTrack?.id;
    previousPlayback.current = { owner: user?.id, id, isPlaying };
    if (!id) return;
    const sameTrack = before?.owner === user?.id && before?.id === id;
    if (isPlaying && (!sameTrack || !before.isPlaying)) {
      recordMelodySession(user?.id, { kind: "play", subject: currentTrack.title });
    } else if (!isPlaying && sameTrack && before.isPlaying) {
      recordMelodySession(user?.id, { kind: "pause", subject: currentTrack.title });
    }
  }, [currentTrack?.id, currentTrack?.title, isPlaying, user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const onLibraryAction = ({ detail, type }) => {
      if (detail?.uid !== user.id) return;
      const kind = type === "library:added" ? "save" : "remove";
      recordMelodySession(user.id, { kind, subject: detail.title });
      if (kind === "save") recordMelodyActivity(user.id, { kind: "save", trackId: detail.id });
    };
    window.addEventListener("library:added", onLibraryAction);
    window.addEventListener("library:removed", onLibraryAction);
    return () => {
      window.removeEventListener("library:added", onLibraryAction);
      window.removeEventListener("library:removed", onLibraryAction);
    };
  }, [user?.id]);

  function preloadLinkedProfile(event) {
    if (!user?.id || user.disabled || user.is_blocked) return;
    const link = event.target instanceof Element && event.target.closest('a[href]');
    if (!link || link.origin !== window.location.origin) return;
    const match = /^\/profile\/([^/]+)\/?$/.exec(link.pathname);
    if (!match) return;
    const targetId = match[1];
    if (targetId === user.id) return;
    const cached = getCachedUser(targetId);
    if (cached) {
      preloadProfileSummary(user.id, cached);
    } else if (event.type !== 'pointerover') {
      void getUsersByIds([targetId], { fresh: true }).then(([profile]) => {
        preloadProfileSummary(user.id, profile);
      }).catch(() => {});
    }
  }

  const momentsRoute = !user?.disabled && !user?.is_blocked && /^\/moments(?:\/[^/]+)?\/?$/.test(location.pathname);
  useScrollRestore();
  useContentClearance(currentTrack?.id,location.pathname);

  const match = TABS.find((t) => t.path === location.pathname);
  const activeTab = match && (!match.requiresAuth || user) ? match : null;

  // Tabs opened at least once stay in the tree from here on.
  const mountedTabs = useRef(new Set());
  if (activeTab) mountedTabs.current.add(activeTab.path);

  return (
    <MelodyPanelProvider>
    <div data-nav-glass={glass.enabled?"on":"off"} style={glassStyle(glass.strength)} onPointerOver={preloadLinkedProfile} onPointerDown={preloadLinkedProfile} onFocus={preloadLinkedProfile} className={`public-app flex min-h-screen bg-background text-foreground ${currentTrack?"has-player":""} ${momentsRoute?"moments-route":""}`}>
      <div aria-hidden="true" className="public-status-bar-shield" />
      <a href="#main-content" className="public-skip-link">Skip to content</a>
      <Sidebar />
      <div className="desktop-workspace flex-1 flex flex-col min-w-0">
        <ScrollingBanner />
        <DesktopHeader />
        <main id="main-content" tabIndex={-1} className={`flex-1 w-full mx-auto main-content app-content ${artworkPage ? "artwork-content" : ""} ${genreMixPage ? "genre-mix-content" : ""} ${/^\/(?:mix\/[^/]+|recap\/[^/]+(?:\/[^/]+)?)\/?$/.test(location.pathname) ? "mix-content" : ""}`}>

          {TABS.map(({ path, Page, requiresAuth }) =>
          mountedTabs.current.has(path) && (!requiresAuth || user) ?
          <div key={`${path}:${requiresAuth?user?.id:"public"}`} data-page={path === "/" ? "home" : path.slice(1)} className={activeTab?.path === path ? "page-surface block public-page-enter" : "page-surface hidden"}>
              <ErrorBoundary scope="page" resetKey={`${user?.id||"guest"}:${activeTab?.path===path?location.key:"inactive"}`}><Page ownProfileTab={path === "/profile"} /></ErrorBoundary>
            </div> :
          null
          )}

          {!activeTab && <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${location.pathname}:${user?.id||"guest"}`}
              className="page-surface"
              data-page={location.pathname.split("/")[1] || "home"}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion?0:0.18, ease: "easeInOut" }}>

                <ErrorBoundary scope="page" resetKey={`${location.pathname}:${location.search}:${user?.id||"guest"}`}><Suspense fallback={<RouteLoading moments={momentsRoute}/>}><Outlet /></Suspense></ErrorBoundary>
              </motion.div>
          </AnimatePresence>}
        </main>
      </div>
      {momentsRoute && <MomentsChrome key={location.pathname} />}
      {/^\/profile(?:\/[^/]+)?\/?$/.test(location.pathname) && <FriendsFamilyProfileBadge key={location.pathname} />}
      <ResumePlaybackBanner />
      <PlayerBar />
      {!momentsRoute && <MobileTabBar />}
      {user?.id&&!user.disabled&&!user.is_blocked&&<PetCompanion key={user.id} uid={user.id} route={location.pathname} hidden={momentsRoute} listening={isPlaying} trackId={currentTrack?.id}/>}
      <NewMemberOnboarding/>
    </div>
    </MelodyPanelProvider>
  );
}