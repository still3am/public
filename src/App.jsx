import PublicOpening from '@/components/PublicOpening';
import AutoRecover from "@/components/AutoRecover";
import PlayerTips from '@/components/PlayerTips';
import {ConnectEntry} from "@/components/ConnectMenu";
import TV,{TVProvider} from "@/components/TV"
import {releasedRecapYear} from '@/lib/recapRelease';
import {useRecapNotification} from '@/hooks/useRecapNotification';
import {useEffect,lazy,Suspense} from "react";

import MusicRequestSync from '@/components/MusicRequestSync';

import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation, useParams } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ProtectedRoute from '@/components/ProtectedRoute';
import { PlayerProvider } from '@/context/PlayerContext';
import { LoungeHostProvider } from '@/hooks/useLoungeHost';
import { LibraryProvider } from '@/context/LibraryContext';
import { UploadProvider } from '@/context/UploadContext';
import Layout from '@/components/Layout';
import DialogFocusManager from '@/components/DialogFocusManager';
import GlobalStatus from '@/components/GlobalStatus';
import MomentsDock from '@/components/moments/MomentsDock';
import OfflineSyncManager from '@/components/OfflineSyncManager';


import ErrorBoundary from '@/components/ErrorBoundary';
import {SafetyProvider} from '@/context/SafetyContext';
import OAuthConsent from '@/pages/OAuthConsent';
import Mfa from '@/pages/Mfa';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import Home from '@/pages/Home';




import Search from '@/pages/Search';


import Profile from '@/pages/Profile';
import TrackDetail from '@/pages/TrackDetail';






import Library from '@/pages/Library';
import Downloads from '@/pages/Downloads';



import PlaylistDetail from '@/pages/PlaylistDetail';





// Load secondary routes when visited. The player, Library, Downloads and
// private playlist editor stay in the initial shell for offline listening.
const MusicRequests=lazy(()=>import('@/pages/MusicRequests'));
const ArtistRegistration=lazy(()=>import('@/pages/ArtistRegistration'));
const Support=lazy(()=>import('@/pages/Support'));
const Policies=lazy(()=>import('@/pages/Policies'));
const Moments=lazy(()=>import('@/pages/Moments'));
const PersonalMix=lazy(()=>import('@/pages/PersonalMix'));
const RecapPlaylist=lazy(()=>import('@/pages/RecapPlaylist'));
const RecapPage=lazy(()=>import('@/pages/RecapPage'));
const TopCharts=lazy(()=>import('@/pages/TopCharts'));
const RecentlyAdded=lazy(()=>import('@/pages/RecentlyAdded'));
const AlbumDetail=lazy(()=>import('@/pages/AlbumDetail'));
const PublicRecords=lazy(()=>import('@/pages/PublicRecords'));
const PublicRecordsIndex=lazy(()=>import('@/pages/PublicRecordsIndex'));
const ArtistByName=lazy(()=>import('@/pages/ArtistByName'));
const Suggestions=lazy(()=>import('@/pages/Suggestions'));
const Upload=lazy(()=>import('@/pages/Upload'));
const Admin=lazy(()=>import('@/pages/Admin'));
const SongTransitions=lazy(()=>import('@/pages/SongTransitions'));
const Notifications=lazy(()=>import('@/pages/Notifications'));
const Ownership=lazy(()=>import('@/pages/Ownership'));
const MyUploads=lazy(()=>import('@/pages/MyUploads'));
const UnfinishedUploads=lazy(()=>import('@/pages/UnfinishedUploads'));
const Lounge=lazy(()=>import('@/pages/Lounge'));

function MomentsRoute(){return <><Moments/><MomentsDock/></>;}

function LegacyUpdatesRoute(){
  const {personId}=useParams();
  return <Navigate replace to={'/moments?'+new URLSearchParams({author:personId,recent:'1',updates:'1'}).toString()}/>;
}

const AuthenticatedApp = () => {
  const { user, isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin, checkAppState } = useAuth();
  useRecapNotification(user);

  useEffect(()=>{if(authError?.type==="auth_required")navigateToLogin();},[authError?.type,navigateToLogin]);

  // A branded, accessible opening state; no spinning icon or invented percentage.
  if (isLoadingPublicSettings || isLoadingAuth) return <PublicOpening/>;

  // Handle authentication errors
  if (authError) {
    if(['connection','unknown'].includes(authError.type))return <div className="p-8 text-center space-y-4"><p>{authError.message}</p><AutoRecover scope="App.jsx4144" run={checkAppState}/></div>;
    if(authError.type==='suspended' && !['/support','/privacy','/terms','/login'].includes(window.location.pathname)) return <div className="p-8 text-center space-y-4"><p>{authError.message}</p><a className="underline" href="/support">Contact support</a><button className="block mx-auto underline" onClick={()=>window.location.href='/login'}>Return to login</button></div>;
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      return null;
    }
  }

  const recapAvailable = releasedRecapYear() !== null;

  // Render the main app
  return (
    <Routes>
      <Route path="/oauth-consent" element={<OAuthConsent />} />
      <Route path="/mfa" element={<Mfa />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/recap/:year?" element={recapAvailable ? <RecapPage /> : <Navigate to="/" replace />} />
      </Route>
      {/* The shared layout keeps mobile tabs mounted when
          moving between public and personal sections */}
      <Route element={<Layout />}>
        {/* Public browsing — no login required */}
        <Route path="/" element={<Home />} />
        <Route path="/updates/:personId" element={<LegacyUpdatesRoute />} />
        <Route path="/search" element={<Search />} />
        <Route path="/moments" element={<MomentsRoute />} />
        <Route path="/moments/:id" element={<MomentsRoute />} />
        <Route path="/top" element={<TopCharts />} />
        <Route path="/recent" element={<RecentlyAdded />} />
        <Route path="/track/:id" element={<TrackDetail />} />
        <Route path="/album/:key" element={<AlbumDetail />} />
        <Route path="/records/:id" element={<PublicRecords />} />
        <Route path="/records" element={<PublicRecordsIndex />} />
        <Route path="/artist" element={<ArtistByName />} />
        <Route path="/support" element={<Support />} />
        <Route path="/privacy" element={<Policies />} />
        <Route path="/terms" element={<Policies />} />
        <Route path="/playlist/:id" element={<PlaylistDetail />} />
        <Route path="/suggestions" element={<Suggestions />} />

        {/* Personal features — login required */}
        <Route element={<ProtectedRoute />}>
          <Route path="/mix/:id" element={<PersonalMix />} />
          <Route path="/recap/month/:value" element={recapAvailable ? <RecapPlaylist period="month" /> : <Navigate to="/" replace />} />
          <Route path="/recap/all" element={recapAvailable ? <RecapPlaylist period="all" /> : <Navigate to="/" replace />} />
          <Route path="/recap/year/:value" element={recapAvailable ? <RecapPlaylist period="year" /> : <Navigate to="/" replace />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/profile/:id" element={<Profile />} />
          <Route path="/music-requests" element={<MusicRequests />} />
          <Route path="/artist-registration" element={<ArtistRegistration />} />
          <Route path="/upload" element={<Upload />} />
          <Route path="/upload/review" element={<Upload />} />
          <Route path="/upload/publish" element={<Upload />} />

          <Route path="/library" element={<Library />} />
          <Route path="/downloads" element={<Downloads />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/settings/transitions" element={<SongTransitions />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/artist-dashboard" element={<Navigate replace to="/my-uploads" />} />
          <Route path="/ownership" element={<Ownership />} />
          <Route path="/my-uploads" element={<MyUploads />} />
          <Route path="/unfinished-uploads" element={<UnfinishedUploads />} />
          <Route path="/connect/:code" element={<Lounge />} />
          <Route path="/lounge/:code" element={<Lounge />} />
        </Route>
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


const pageNames = {
  "": "Home",
  "records": "Artists",
  "top": "Top charts",
  "recent": "Recently added",
  "downloads": "Offline music",
  "suggestions": "Ideas",
  "support": "Help & support",
  "upload": "Upload music",
  "my-uploads": "Your uploads",
  "artist": "Artist",
  "settings": "Song transitions",
  "mix": "Your mix",
  "lounge": "Lounge",
  "connect": "Connect",
  "login": "Sign in",
  "register": "Create account",
  "mfa": "Verification",
  "oauth-consent": "Authorize access",
  "ownership": "Ownership"
};
function RouteTitle() {
  const {pathname} = useLocation();
  useEffect(() => {
    const [,section,detail] = pathname.toLowerCase().split('/');
    const name = section === 'records' && detail ? 'Artist' :
      pageNames[section] ?? section.replace(/-/g,' ').replace(/^./, c=>c.toUpperCase());
    document.title = name + ' | PUBLIC';
  }, [pathname]);
  return null;
}

function App() {
  if (window.location.pathname.replace(/\/$/, "") === "/tv") return <AuthProvider><SafetyProvider><PlayerProvider><TV/></PlayerProvider></SafetyProvider></AuthProvider>

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <RouteTitle />
          <ErrorBoundary><GlobalStatus/><DialogFocusManager/><SafetyProvider><PlayerProvider><TVProvider><LoungeHostProvider><PlayerTips/><ConnectEntry/><OfflineSyncManager/><MusicRequestSync/>
            <LibraryProvider>
              <UploadProvider>
                <Suspense fallback={<PublicOpening message="Opening PUBLIC…"/>}><AuthenticatedApp /></Suspense>
              </UploadProvider>
            </LibraryProvider>
          </LoungeHostProvider></TVProvider></PlayerProvider></SafetyProvider></ErrorBoundary>
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App