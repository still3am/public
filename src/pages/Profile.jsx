import {ReleaseLoading} from "@/components/ContentSkeleton";
import { viewedProfilePalette } from "@/lib/themePalettes.js";
import { useViewedProfilePalette } from "@/lib/useTheme.js";
import usePlaybackAppearance from '@/hooks/usePlaybackAppearance';
import {BrandMark} from '@/components/Logo';
import RestrictedProfile from "@/components/profile/RestrictedProfile";
import {useSafety} from "@/context/SafetyContext";
import "@/components/profile/profile-card.css";
import "@/components/profile/profile-page-layout.css";
import "@/components/profile/profile-mobile.css";
import DiscoverPeople from "@/components/profile/DiscoverPeople";
import { entityRows } from "@/lib/entityRows";
import ProfileMedia from "@/components/ProfileMedia";
import { validateMotionFile, validateMotionDuration } from "@/lib/profileMotion";
import ProfileBannerEditor from '@/components/profile/ProfileBannerEditor';
import ProfileDetailsEditor from '@/components/profile/ProfileDetailsEditor';
import { normalizeProfileDraft } from '@/lib/profileEditing';
import { saveProfileGroups, profileGroupError, readPendingProfileName, rememberPendingProfileName, clearPendingProfileName } from '@/lib/profileSavePlan';
import '@/components/profile/profile-upgrades.css';
import { requestFollowState as setFollowState, followError } from '@/lib/followActions';
import { usePendingFollows } from '@/hooks/usePendingFollows';
import AutoRecover from '@/components/AutoRecover';
import { shareLink } from '@/lib/shareLink';
import { actionError, reportActionError } from '@/lib/actionError';
import LoadError from '@/components/LoadError';
import { useRef } from 'react';
import { withReadTimeout } from '@/lib/readTimeout';
import {
  cachedProfileSummary, readProfileFollowCount, readProfileRelationship,
  readProfileTotals, readProfileTracks,
} from '@/lib/profileSummary';
import { useEffect, useState } from "react";
import { useParams, useLocation, Link } from "react-router-dom";
import { base44, readPublishedProfileTracks } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { getCachedUser, getUsersByIds } from "@/lib/userLookup";
import SafetyControls from '@/components/SafetyControls';
import { clearPersonalData } from '@/lib/clearPersonalData';
import { forgetAccounts } from '@/lib/accountSessions';
import EmptyState from "@/components/EmptyState";
import TrackCard from "@/components/TrackCard";
import ProfileAvatar from "@/components/profile/ProfileAvatar";
import {PetEggButton} from "@/components/pet/PetCompanion";
import ProfileMediaViewer from "@/components/profile/ProfileMediaViewer";
import PullToRefresh from "@/components/PullToRefresh";
import ProfileQRModal from "@/components/ProfileQRModal";
import { formatNumber } from "@/lib/audio-utils";
import {
  Loader2,
  UserPlus,
  UserCheck,
  Pencil,
  Save,
  Music,
  MapPin,
  Globe,
  AtSign,
  Share2,
  QrCode,
  BarChart2,
  Palette,
  Settings } from
"lucide-react";
import SettingsSheet from "@/components/profile/SettingsSheet";
import ProfilePlaylists from "@/components/profile/ProfilePlaylists";
import ProfileSong from "@/components/profile/ProfileSong";
import PublicNotes from "@/components/profile/PublicNotes";
import TopTracks from "@/components/profile/TopTracks";
import FollowListModal from "@/components/profile/FollowListModal";
import { useCoverPalette, profileGradient } from "@/hooks/useCoverPalette";
import ProfileColorPicker from "@/components/profile/ProfileColorPicker";
import ProfileBadge from "@/components/profile/AdminProfileBadge";
import MotionGradient from "@/components/MotionGradient";
import { useCoverUrl } from "@/hooks/useCoverUrl";

function safeUrl(u) {
  if (!u) return undefined;
  try {
    const p = new URL(u);
    return p.protocol === "http:" || p.protocol === "https:" ? p.href : undefined;
  } catch {
    return undefined;
  }
}

// One mapping from a stored profile to the editable form, shared by the first
// load and by Cancel so discarded edits can never resurface on a later save.
function formFromProfile(prof) {
  return {
    display_name: prof.display_name || prof.full_name || "",
    bio: prof.bio || "",
    avatar_url: prof.avatar_url || "",
    avatar_video_url: prof.avatar_video_url || "",
    avatar_gif_url: prof.avatar_gif_url || "",
    banner_video_url: prof.banner_video_url || "",
    banner_gif_url: prof.banner_gif_url || "",
    banner_use_default: prof.banner_use_default === true,
    banner_url: prof.banner_url || "",
    banner_mobile_url: prof.banner_mobile_url || "",
    top_tracks_label: prof.top_tracks_label || "",
    location: prof.location || "",
    website: prof.website || "",
    instagram: prof.instagram || "",
    twitter: prof.twitter || "",
    soundcloud: prof.soundcloud || "",
    featured_track_id: prof.featured_track_id || "",
    top_track_ids: prof.top_track_ids || []
  };
}

export default function Profile({ ownProfileTab = false }) {
  const { id: routeId } = useParams();
  const id = ownProfileTab ? undefined : routeId;
  const { user: me, checkUserAuth } = useAuth();
  const isOwn = !id || id === me?.id;
  const targetId = isOwn ? me?.id : id;
  const {blocked}=useSafety();
  const { pathname } = useLocation();
  const blockedVisit=!isOwn&&blocked.has(targetId);
  useViewedProfilePalette(me?.id, viewedProfilePalette(null,{viewerId:me?.id,targetId,active:blockedVisit&&pathname===`/profile/${id}`}));
  if(blockedVisit)return <RestrictedProfile blocked />;
  return <ProfilePage key={JSON.stringify([me?.id, targetId])} {...{ id, me, checkUserAuth, isOwn, targetId }} />;
}

function ProfilePage({ id, me, checkUserAuth, isOwn, targetId }) {
  const flowAppearance=usePlaybackAppearance();
  const { pathname } = useLocation();

  // This page can stay mounted in the background as a kept-alive tab.
  const isCurrentPage = pathname === (id ? `/profile/${id}` : "/profile");
  const [profile, setProfile] = useState(() => isOwn ? me : getCachedUser(targetId));
  useViewedProfilePalette(me?.id, viewedProfilePalette(profile,{viewerId:me?.id,targetId,active:!isOwn&&isCurrentPage}));
  const [loading, setLoading] = useState(true);
  const [tracks, setTracks] = useState([]);
  const [topTracks, setTopTracks] = useState([]);
  const [initialSummary] = useState(() => cachedProfileSummary(me?.id, targetId));
  const [following, setFollowing] = useState(initialSummary.relationship === true);
  const [followReady, setFollowReady] = useState(initialSummary.relationship !== null);
  const pendingFollows=usePendingFollows(me?.id);
  const followPending=!following&&pendingFollows.isPending(targetId);
  const identity = useRef("");identity.current = [me?.id, targetId].join(":");
  const [stats, setStats] = useState(initialSummary);
  useEffect(()=>{let active=true;const changed=event=>{const change=event.detail;if(!me?.id||change?.uid!==me.id||change?.targetId!==targetId)return;const expected=identity.current;if(Number.isSafeInteger(change.totals?.plays)&&Number.isSafeInteger(change.totals?.likes))setStats(old=>({...old,...change.totals}));readProfileTracks(me.id,targetId).then(rows=>{if(active&&identity.current===expected){setTracks(rows);setTopTracks([...rows].sort((a,b)=>(b.play_count||0)-(a.play_count||0)).slice(0,5));}}).catch(()=>{});};window.addEventListener('profile-engagement:changed',changed);return()=>{active=false;window.removeEventListener('profile-engagement:changed',changed);};},[me?.id,targetId]);
  const [editMode, setEditMode] = useState(false);
  const [gallery, setGallery] = useState(null);
  useEffect(() => {if (!editMode) setGallery(null);}, [editMode]);
  const [copied, setCopied] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const avatarTrigger = useRef(null);
  useEffect(() => {setShowMedia(false);}, [targetId, isCurrentPage, editMode]);
  const [showDelete, setShowDelete] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showColors, setShowColors] = useState(false);
  const [backgroundDraft, setBackgroundDraft] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deleteLock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const bannerVersion = useRef(0),bannerBusy = useRef(false),saveLock = useRef(false);
  const avatarVersion = useRef(0),avatarBusy = useRef(false);
  useEffect(() => {avatarVersion.current++;avatarBusy.current = false;setUploadingAvatar(false);return () => {avatarVersion.current++;};}, [targetId]);
  const [followList, setFollowList] = useState(null);

  const [form, setForm] = useState(() => formFromProfile({}));

  const [featuredCoverUrl, setFeaturedCoverUrl] = useState("");
  const chosenProfileSong = useRef(null);

  useEffect(() => {
    const tid = editMode ? form.featured_track_id : profile?.featured_track_id;
    if (!tid) {setFeaturedCoverUrl("");return;}
    if (chosenProfileSong.current?.id === tid) {setFeaturedCoverUrl(chosenProfileSong.current.cover_art_url || "");return;}
    setFeaturedCoverUrl("");
    let cancelled = false;
    readPublishedProfileTracks([tid],me?.id).then((rows) => {
      if (!cancelled) setFeaturedCoverUrl(rows[0]?.cover_art_url || "");
    }).catch(() => {if (!cancelled) setFeaturedCoverUrl("");});
    return () => {cancelled = true;};
  }, [profile?.featured_track_id, form.featured_track_id, editMode,me?.id]);

  const coverUrl = useCoverUrl(featuredCoverUrl);
  const useDefaultBanner = editMode ? form.banner_use_default : profile?.banner_use_default;
  const bannerUrl = useCoverUrl(useDefaultBanner ? "" : editMode ? form.banner_url : profile?.banner_url);
  const bannerMobileUrl = useCoverUrl(useDefaultBanner ? "" : editMode ? form.banner_mobile_url : profile?.banner_mobile_url);
  const { colors: coverColors, loading: colorsLoading } = useCoverPalette(coverUrl);

  const loadVersion = useRef(0);
  const [loadError, setLoadError] = useState(false);
  const [sectionError, setSectionError] = useState(false);
  const [followMessage, setFollowMessage] = useState("");
  const [followingBusy, setFollowingBusy] = useState(false);
  const followBusyRef = useRef(false),followRevision = useRef(0);
  async function load(fresh = false) {
    if (!targetId || !me?.id) return;
    const revision = followRevision.current;
    const request = ++loadVersion.current;
    const active = () => request === loadVersion.current;
    setLoadError(false);
    setSectionError(false);
    setLoading(true);

    async function loadSections() {
      const trackList = readProfileTracks(me.id, targetId, fresh);
      const reads = [
        trackList.then((rows) => {
          if (!active()) return;
          setTracks(rows);
          setTopTracks([...rows].sort((a, b) => (b.play_count || 0) - (a.play_count || 0)).slice(0, 5));
        }),
        readProfileTotals(me.id, targetId, () => trackList, fresh).then((totals) => {
          if (active()) setStats((old) => ({ ...old, ...totals }));
        }),
        ...['followers', 'following'].map((field) =>
          readProfileFollowCount(me.id, targetId, field, fresh).then((count) => {
            if (active() && revision === followRevision.current) {
              setStats((old) => ({ ...old, [field]: count }));
            }
          }).catch((error) => {
            if (revision === followRevision.current) throw error;
          })
        ),
      ];
      if (!isOwn) {
        reads.push(readProfileRelationship(me.id, targetId, fresh).then((relation) => {
          if (active() && revision === followRevision.current) {
            setFollowing(relation);
            setFollowReady(true);
          }
        }).catch((error) => {
          if (revision === followRevision.current) throw error;
        }));
      }
      const results = await Promise.allSettled(reads);
      if (active()) setSectionError(results.some((result) => result.status === 'rejected'));
    }

    try {
      if (isOwn) {
        // The signed-in profile already arrived with the session. The public
        // poster record can add a GIF or video that the account record omits.
        const sections = loadSections();
        const publicMedia = withReadTimeout(base44.entities.PublicProfile.filter(
          { user_id: targetId, visible: true }, '-updated_date', 1
        )).then((result) => entityRows(result)[0]).catch(() => null);
        const account = fresh ? await withReadTimeout(base44.auth.me()) : me;
        if (active() && account?.id === targetId && fresh) setProfile(account);
        const publicProfile = await publicMedia;
        if (active() && publicProfile?.avatar_url) {
          setProfile((previous) => previous?.avatar_url === publicProfile.avatar_url ? {
            ...previous,
            avatar_gif_url: previous.avatar_gif_url || publicProfile.avatar_gif_url || '',
            avatar_video_url: previous.avatar_video_url || publicProfile.avatar_video_url || '',
          } : previous);
        }
        await sections;
      } else {
        const [next] = await withReadTimeout(getUsersByIds([targetId], { fresh: true }));
        if (!active()) return;
        setProfile(next ?? null);
        setLoading(false);
        if (next && next.profile_private !== true) await loadSections();
      }
    } catch {
      if (active()) setLoadError(true);
    } finally {
      if (active()) setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    return () => { loadVersion.current++; };
    // The keyed page remounts when the account or target changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kept-alive visitor pages must refresh across devices as well as on navigation.
  useEffect(() => {
    if (isOwn || !targetId || !isCurrentPage) return;
    let active = true,busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState === "hidden") return;
      busy = true;
      try {
        const next = (await getUsersByIds([targetId], { fresh: true }))[0] || null;
        if (active) setProfile(next);
      } catch {/* Keep the last confirmed profile during a temporary outage. */} finally
      {busy = false;}
    };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    let unsubscribe;
    try {
      unsubscribe = base44.entities.PublicProfile.subscribe((event) => {
        if (event?.data?.user_id === targetId) void refresh();
      });
    } catch {/* Focus and periodic refresh also cover unavailable realtime. */}
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      if (typeof unsubscribe === "function") unsubscribe();
    };
  }, [targetId, isOwn, isCurrentPage]);

  // Other entry points (song menus/onboarding) refresh mounted profile counts.
  useEffect(() => {
    let alive = true,request = 0;
    const refresh = async (event) => {
      const change = event.detail;
      if (!targetId || !me?.id || (change && (change.uid !== me.id || ![change.uid, change.followingId].includes(targetId)))) return;
      const seq = ++request,key = identity.current;followRevision.current++;
      const current = () => alive && request === seq && identity.current === key;
      const reads = ['followers', 'following'].map(async (field) => {
        const count = await readProfileFollowCount(me.id, targetId, field, true);
        if (current()) setStats((old) => ({ ...old, [field]: count }));
      });
      if (!isOwn && change?.followingId === targetId && typeof change.following === 'boolean') {
        setFollowing(change.following);
        setFollowReady(true);
        setFollowMessage("");
      } else if (!isOwn && !change) {
        reads.push(readProfileRelationship(me.id, targetId, true).then((relation) => {
          if (current()) { setFollowing(relation); setFollowReady(true); }
        }));
      }
      await Promise.allSettled(reads);
    };
    window.addEventListener('follows:changed', refresh);
    return () => {alive = false;window.removeEventListener('follows:changed', refresh);};
  }, [me?.id, targetId, isOwn]);

  // Hide the mobile tab bar when any modal/sheet is open so it doesn't overlap
  // the bottom of the sheet content (z-index alone can't fix this because the
  // framer-motion opacity wrapper creates a stacking context that traps the
  // modal's z-index inside it).
  useEffect(() => {
    // This page stays mounted in the background, so only hold the class while
    // it is the page on screen.
    const anyModal = (editMode || showSettings || showDelete || showQR || showColors || !!followList) && isCurrentPage;
    if (anyModal) document.documentElement.classList.add("modal-open");
    return () => document.documentElement.classList.remove("modal-open");
  }, [editMode, showSettings, showDelete, showQR, showColors, followList, isCurrentPage]);
  useEffect(() => {
    if (!editMode || !isCurrentPage) return;
    const viewport = window.visualViewport;
    const update = () => document.documentElement.style.setProperty('--profile-keyboard-offset', Math.max(0, window.innerHeight - (viewport?.height || window.innerHeight) - (viewport?.offsetTop || 0)) + 'px');
    update();viewport?.addEventListener('resize', update);viewport?.addEventListener('scroll', update);
    return () => {viewport?.removeEventListener('resize', update);viewport?.removeEventListener('scroll', update);document.documentElement.style.removeProperty('--profile-keyboard-offset');};
  }, [editMode, isCurrentPage]);

  useEffect(() => {
    if (isOwn && me?.id === targetId) setProfile((previous) => previous ? { ...previous, is_artist: !!me.is_artist, creator_role: me.creator_role, role: me.role } : previous);
  }, [isOwn, targetId, me?.id, me?.is_artist, me?.creator_role, me?.role]);

  async function toggleFollow() {
    if (!profile || !me?.id || !followReady || followBusyRef.current) return;
    followBusyRef.current = true;setFollowingBusy(true);const started = identity.current;
    const wasFollowing = following;followRevision.current++;setFollowMessage("");
    try {
      const result = await setFollowState(base44, me.id, profile.id, !wasFollowing);
      if (identity.current !== started) return;
      followRevision.current++;setFollowing(result.following);
      if (result.changed) setStats((s) => ({ ...s, followers: s.followers === null ? null : Math.max(0, s.followers + (result.following ? 1 : -1)) }));
      if (result.changed && result.following) base44.entities.Notification.create({ user_id: profile.id, type: "new_follower", actor_id: me.id }).catch(() => {});
      if (identity.current === started) window.dispatchEvent(new CustomEvent('follows:changed', { detail: { uid: me.id, followingId: profile.id, following: result.following } }));
    } catch (error) {
      if (identity.current !== started) return;
      followRevision.current++;setFollowMessage(followError(error));
    } finally {followBusyRef.current = false;setFollowingBusy(false);}
  }

  async function uploadAvatar(file) {
    if (avatarBusy.current || saving || !isOwn || !file) return false;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {reportActionError(null, "Choose an image under 10 MB.");return;}
    avatarBusy.current = true;const version = ++avatarVersion.current;
    setUploadingAvatar(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      if (!file_url) throw new Error("Your profile image did not upload. Please retry.");
      if (version !== avatarVersion.current) return false;
      setForm((f) => ({ ...f, avatar_url: file_url, avatar_video_url: "", avatar_gif_url: "" }));return true;
    } catch (error) {
      if (version === avatarVersion.current) reportActionError(error, "Your profile image could not upload. Please retry.");return false;
    } finally {if (version === avatarVersion.current) {avatarBusy.current = false;setUploadingAvatar(false);}}
  }

  async function uploadBanner(files) {
    if (bannerBusy.current || saving || !isOwn || !editMode) return false;
    const version = ++bannerVersion.current,key = identity.current;bannerBusy.current = true;setUploadingBanner(true);
    try {
      const [desktop, mobile] = await Promise.all([base44.integrations.Core.UploadFile({ file: files.desktop }), base44.integrations.Core.UploadFile({ file: files.mobile })]);
      if (!desktop.file_url || !mobile.file_url) throw Error('Your banner did not upload.');
      if (version !== bannerVersion.current || identity.current !== key) return false;
      setForm((old) => ({ ...old, banner_url: desktop.file_url, banner_mobile_url: mobile.file_url, banner_use_default: false, banner_video_url: "", banner_gif_url: "" }));return true;
    } catch (error) {if (version === bannerVersion.current) reportActionError(error, 'Your banner could not upload. Please retry.');return false;} finally
    {if (version === bannerVersion.current) {bannerBusy.current = false;setUploadingBanner(false);}}
  }
  async function uploadProfileMotion(kind, media) {
    const avatar = kind === "avatar",lock = avatar ? avatarBusy : bannerBusy,versionRef = avatar ? avatarVersion : bannerVersion;
    if (!isOwn || !editMode || saving || lock.current) return false;
    const version = ++versionRef.current,key = identity.current;lock.current = true;
    const setBusy = avatar ? setUploadingAvatar : setUploadingBanner;setBusy(true);
    try {
      const type = validateMotionFile(media.file);
      if (type !== media.type || !media.poster) throw Error("Choose a valid video or GIF with a preview.");
      validateMotionDuration(media.duration, kind);
      const [source, poster] = await Promise.all([base44.integrations.Core.UploadFile({ file: media.file }), base44.integrations.Core.UploadFile({ file: media.poster })]);
      if (!source.file_url || !poster.file_url) throw Error("Your media did not upload. Please retry.");
      if (version !== versionRef.current || identity.current !== key) return false;
      setForm((previous) => ({ ...previous, ...(avatar ?
        { avatar_url: poster.file_url, avatar_video_url: type === "video" ? source.file_url : "", avatar_gif_url: type === "gif" ? source.file_url : "" } :
        { banner_url: poster.file_url, banner_mobile_url: poster.file_url, banner_use_default: false, banner_video_url: type === "video" ? source.file_url : "", banner_gif_url: type === "gif" ? source.file_url : "" }) }));
      return true;
    } catch (error) {if (version === versionRef.current && identity.current === key) reportActionError(error, error.message || "Your media could not upload. Please retry.");return false;} finally
    {if (version === versionRef.current) {lock.current = false;setBusy(false);}}
  }
  async function saveProfileSong(id, chosen) {
    if (!isOwn || !editMode || saving) return false;
    chosenProfileSong.current = chosen?.id === id ? chosen : null;
    setForm((previous) => ({ ...previous, featured_track_id: id }));
    return true;
  }
  async function saveProfile() {
    if (saveLock.current || saving || avatarBusy.current || bannerBusy.current || uploadingAvatar || uploadingBanner || !isOwn || me?.id !== targetId) return;
    const baseline = formFromProfile(profile);
    let draft;try {draft = normalizeProfileDraft(form, baseline);} catch (error) {reportActionError(error, error.message);return;}
    const changes = Object.fromEntries(Object.entries(draft).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(baseline[key])));
    if (!Object.keys(changes).length) {setEditMode(false);return;}
    const key = identity.current;saveLock.current = true;setSaving(true);setSaveError("");
    try {
      const {completed,failures,account:confirmed}=await saveProfileGroups(base44,targetId,changes,formFromProfile);
      if(identity.current!==key||confirmed.id!==targetId)return;
      const saved=formFromProfile(confirmed);
      if(Object.hasOwn(completed,"display_name"))clearPendingProfileName(targetId);
      else if(Object.hasOwn(changes,"display_name")&&failures.length)rememberPendingProfileName(targetId,changes.display_name);
      if(failures.length){
        // Keep only confirmed groups in the baseline. A rejected moderation
        // request must not discard the reader’s draft or report a false save.
        const applied=Object.fromEntries(Object.keys(completed).map(field=>[field,saved[field]]));
        if(Object.hasOwn(applied,'avatar_url'))applied.avatar_preset=confirmed.avatar_preset;
        if(Object.hasOwn(applied,'banner_url')||Object.hasOwn(applied,'banner_use_default'))applied.banner_preset=confirmed.banner_preset;
        setProfile(previous=>({...previous,...applied}));
        setForm(previous=>({...previous,...Object.fromEntries(Object.keys(completed).map(field=>[field,saved[field]]))}));
        setSaveError(profileGroupError(failures,completed,actionError));
        return;
      }
      setProfile(confirmed);setForm(saved);setBackgroundDraft(null);setEditMode(false);
      window.dispatchEvent(new Event('profiles:changed'));await checkUserAuth({ silent: true });
    } catch (error) {if (identity.current === key) setSaveError(actionError(error, 'Your profile changes could not save.') + ' Your draft is still here. Retry Save changes.');} finally
    {saveLock.current = false;if (identity.current === key) setSaving(false);}
  }
  function cancelEdit() {
    setSaveError("");
    avatarVersion.current++;avatarBusy.current = false;setUploadingAvatar(false);
    bannerVersion.current++;bannerBusy.current = false;setUploadingBanner(false);chosenProfileSong.current = null;setBackgroundDraft(null);
    clearPendingProfileName(targetId);
    if (profile) setForm(formFromProfile(profile));setEditMode(false);
  }

  async function shareProfile() {
    try {
      const result = await shareLink({ title: displayName, url: window.location.origin + '/profile/' + encodeURIComponent(targetId) });
      if (result === 'copied') {setCopied(true);setTimeout(() => setCopied(false), 1500);}
    } catch (error) {reportActionError(error, "Your profile link could not be shared or copied. Please retry.");}
  }

  const officialAccount=me?.id==='6a5676aa61ea8a51237aa4ef';
  const deletionPhrase=officialAccount?'DELETE KEEP MUSIC':'DELETE';
  async function confirmDelete() {
    if (deleteLock.current || deleteConfirm.trim().toUpperCase() !== deletionPhrase) return;
    deleteLock.current = true;setDeleting(true);setDeleteError("");
    try {
      const result = await base44.functions.invoke("deleteMyAccount", { confirmation: deletionPhrase });
      if (result.data?.deleted !== true) throw Error("Deletion was not confirmed");
      forgetAccounts();
      await clearPersonalData({ deleteOffline: true, userId: me?.id }).catch(() => {});
      base44.auth.logout(window.location.origin + "/login");
    } catch (error) {
      const status = error?.status ?? error?.response?.status;
      setDeleteError(officialAccount&&status===409 ? error?.response?.data?.error||"Check music protection and administrator access first." : status === 402 ? "Account deletion is temporarily unavailable. Please contact PUBLIC support." : status === 401 ? "Your session expired. Sign in again before deleting your account." : "Deletion didn’t finish. Please retry to complete it, or contact support.");
      deleteLock.current = false;setDeleting(false);
    }
  }

  const refreshProfile = () => load(true);
  if (loadError && !profile) return <LoadError message="This profile couldn’t open." onRetry={refreshProfile} />;
  if (loading && !profile) {
    return <ReleaseLoading label="Opening profile…" backTo="/" backLabel="Home" portrait/>;
  }

  if (!profile) return <EmptyState title="User not found" />;
  if (!isOwn && profile.profile_private === true) return <RestrictedProfile profile={profile} />;

  const isAdminProfile = isOwn ? me?.role === "admin" : profile.is_public_admin === true;
  const showPlays = isAdminProfile || ["artist", "uploader"].includes(profile.creator_role);
  const hasStats = stats.followers !== null || stats.following !== null || stats.likes !== null || (showPlays && stats.plays !== null);
  const beginEdit = () => {
    setSaveError("");
    const saved=formFromProfile(profile),pending=readPendingProfileName(targetId);
    setForm(pending&&pending!==saved.display_name?{...saved,display_name:pending}:saved);
    setEditMode(true);
  };
  const displayName = profile.display_name || profile.full_name || "Unnamed";
  const avatarUrl = editMode ? form.avatar_url : profile.avatar_url;
  const backgroundValue = { mode: profile.profile_background_mode || "auto", motion: profile.profile_background_motion === "still" ? "still" : "flow", speed: Math.max(.35, Math.min(1.6, Number(profile.profile_background_speed) || 1)), colors: (profile.profile_background_colors || []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 5) };
  const currentBackground = backgroundDraft || backgroundValue;
  const gradientActive = isCurrentPage && !showColors && !showSettings && !showQR && !showDelete && !followList;
  const backgroundColors = currentBackground.mode === "off" ? [] : currentBackground.mode === "custom" ? currentBackground.colors : coverColors.slice(0, 5);
  const closeColors = () => {setShowColors(false);setBackgroundDraft(null);};
  const saveColors = async (value) => {
    if (!isOwn) return;
    const update = { profile_background_mode: value.mode, profile_background_colors: value.colors, profile_background_motion: value.motion, profile_background_speed: value.speed };
    await base44.auth.updateMe(update);
    const confirmed = await base44.auth.me();
    const actualColors = confirmed.profile_background_colors || [];
    if (confirmed.profile_background_mode !== value.mode || actualColors.join(",").toLowerCase() !== value.colors.join(",").toLowerCase() || confirmed.profile_background_motion !== value.motion || Number(confirmed.profile_background_speed) !== value.speed) throw new Error("Colors have not saved yet");
    setProfile((previous) => ({ ...previous, ...update, profile_background_colors: actualColors }));
    window.dispatchEvent(new Event("profiles:changed"));
    await checkUserAuth({ silent: true });
  };




  return (
    <PullToRefresh onRefresh={refreshProfile} disabled={followingBusy || editMode || showMedia || saving || uploadingAvatar || uploadingBanner || showSettings || showDelete || showQR || showColors || !!followList}>

    {backgroundColors.length > 0 && <MotionGradient colors={backgroundColors} motion={flowAppearance.enabled?currentBackground.motion:"still"} speed={currentBackground.speed} active={gradientActive&&flowAppearance.enabled} pauseWhenCovered className="profile-artwork-background fixed inset-0 pointer-events-none z-0" style={{ opacity: 1 }} />}
    {!backgroundColors.length && currentBackground.mode === "auto" && coverUrl && <div aria-hidden="true" className="profile-artwork-background fixed inset-0 pointer-events-none z-0" style={{ backgroundImage: `url(${JSON.stringify(coverUrl)})`, backgroundSize: "cover", backgroundPosition: "center", filter: "blur(45px) saturate(1.35)", transform: "scale(1.12)", opacity: 1 }} />}
    <div className={`profile-page profile-redesigned max-w-6xl mx-auto relative z-10 ${editMode ? "profile-is-editing" : ""}`}>
      {!editMode && loadError && <LoadError message="This profile couldn’t refresh." onRetry={refreshProfile} />}
      {editMode && saveError && <p role="alert" className="rounded-2xl border border-red-400/30 bg-card px-4 py-3 text-sm mb-3">{saveError}</p>}
      {editMode && <div className="profile-edit-toolbar" role="region" aria-label="Profile editing"><div><strong>Edit profile</strong><p>Changes apply when you save.</p></div><div><button type="button" className="playlist-action" disabled={saving} onClick={cancelEdit}>Cancel</button><button type="button" className="chrome-button" disabled={saving || uploadingAvatar || uploadingBanner} onClick={saveProfile}>{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} {saving ? 'Saving…' : 'Save changes'}</button></div></div>}

      <div className="profile-overview flex flex-col md:flex-row gap-4 md:gap-6 mb-8">
      <div className="profile-identity relative rounded-2xl overflow-hidden ring-1 ring-inset ring-foreground/10 bg-card flex-1 min-w-0">
        <div className="profile-cover-stage" aria-hidden="true" style={backgroundColors.length ? { backgroundImage: profileGradient(backgroundColors) } : undefined}>
          {(bannerUrl || currentBackground.mode === "auto" && coverUrl) && <ProfileMedia key={bannerUrl || coverUrl} src={bannerUrl || coverUrl} mobileSrc={bannerMobileUrl} videoSrc={!useDefaultBanner ? editMode ? form.banner_video_url : profile?.banner_video_url : ""} gifSrc={!useDefaultBanner ? editMode ? form.banner_gif_url : profile?.banner_gif_url : ""} active={isCurrentPage} style={{ width: "100%", height: "100%" }} />}
          <div className="profile-cover-fade" />
        </div>
        {editMode && <ProfileBannerEditor gallery={gallery} setGallery={setGallery} busy={uploadingAvatar || uploadingBanner || saving} hasBanner={!!form.banner_url && !form.banner_use_default} onSelect={(banner) => {if (uploadingBanner || saving) return;bannerVersion.current++;setForm((old) => ({ ...old, banner_url: banner.url, banner_mobile_url: banner.url, banner_use_default: false, banner_video_url: banner.videoUrl || "", banner_gif_url: banner.gifUrl || "" }));}} onApply={uploadBanner} onMotionApply={(media) => uploadProfileMotion("banner", media)} onRemove={() => setForm((old) => ({ ...old, banner_use_default: true }))} />}
        {!editMode && isAdminProfile && <ProfileBadge variant="admin" colors={backgroundColors} motion={flowAppearance.enabled?currentBackground.motion:"still"} speed={currentBackground.speed} active={gradientActive&&flowAppearance.enabled} />}
        {!editMode && !isAdminProfile && profile.creator_role === "artist" && <ProfileBadge variant="artist" />}
        {!editMode && !isAdminProfile && profile.creator_role === "uploader" && <ProfileBadge variant="uploader" />}
        
        {/* Identity, stats, actions */}
        <div className="profile-details relative z-10 px-5 md:px-10 pb-5 md:pb-8 pt-5 md:pt-8">
          <div className="profile-identity-row flex flex-col items-center md:flex-row md:items-center md:justify-center gap-4 md:gap-8">
            <div className="profile-avatar-notes">
              {!editMode && <PublicNotes key={[targetId, me?.id].join(":")} profileId={targetId} isOwn={isOwn} active={isCurrentPage} userTracks={tracks} />}
              <ProfileAvatar gallery={gallery} setGallery={setGallery} user={{ ...profile, ...(editMode ? { avatar_video_url: form.avatar_video_url, avatar_gif_url: form.avatar_gif_url } : {}), avatar_url: avatarUrl, avatar_preset: editMode ? "" : profile.avatar_preset }} active={isCurrentPage && !showMedia} onView={(event) => {avatarTrigger.current = event.currentTarget;setShowMedia(true);}} editing={editMode} busy={uploadingAvatar || uploadingBanner || saving} onUpload={uploadAvatar} onMotionUpload={(media) => uploadProfileMotion("avatar", media)} onSelect={(value) => {if (!isOwn || uploadingAvatar || saving) return;const url = typeof value === "string" ? value : value?.url || "";avatarVersion.current++;setForm((previous) => ({ ...previous, avatar_url: url, ...(value?.source === "giphy" ? { avatar_video_url: "", avatar_gif_url: value.gifUrl } : { ...(url !== previous.avatar_url || !url ? { avatar_video_url: "", avatar_gif_url: "" } : {}) }) }));}} onSelectBanner={(banner) => {if (uploadingBanner || saving) return;bannerVersion.current++;setForm((old) => ({ ...old, banner_url: banner.url, banner_mobile_url: banner.url, banner_use_default: false, banner_video_url: banner.videoUrl || "", banner_gif_url: banner.gifUrl || "" }));}} />
              {!editMode && <span className="profile-avatar-display-name">{displayName}</span>}
            </div>

            <div className="profile-info flex-1 min-w-0 w-full md:w-auto text-center md:text-left">
              <div className="profile-name-row flex items-baseline gap-2 flex-wrap justify-center md:justify-start">
                {editMode ?
                    <input
                      disabled={saving}
                      aria-label="Display name"
                      value={form.display_name}
                      onChange={(e) => setForm((f) => ({ ...f, display_name: e.target.value }))}
                      className="text-2xl md:text-4xl font-extrabold tracking-tight w-full max-w-2xl bg-transparent border-b border-border focus:outline-none pb-1"
                      placeholder="Display name" /> :


                    <h1 className="profile-inline-display-name text-xl md:text-3xl lg:text-4xl font-extrabold tracking-tight">
                    {displayName}
                  </h1>
                    }

              </div>

              {!editMode &&
                  <div className="profile-metadata flex flex-wrap items-center justify-center md:justify-start gap-x-3 gap-y-1 text-xs text-foreground/40 mt-1.5">
                  {profile.username && <span>@{profile.username}</span>}
                  {profile.location &&
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} /> {profile.location}
                    </span>
                    }
                  







                    
                </div>
                  }

              {hasStats && <div data-creator={showPlays ? "true" : "false"} className="profile-stats flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1 mt-2.5 text-sm md:text-base">
                {stats.followers !== null && <button onClick={() => setFollowList("followers")} className="hover:underline transition">
                  <span className="font-bold">{formatNumber(stats.followers)}</span> <span className="text-foreground/50">followers</span>
                </button>}
                {stats.following !== null && <button onClick={() => setFollowList("following")} className="hover:underline transition">
                  <span className="font-bold">{formatNumber(stats.following)}</span> <span className="text-foreground/50">following</span>
                </button>}
                {showPlays && stats.plays !== null && <span><span className="font-bold">{formatNumber(stats.plays)}</span> <span className="text-foreground/50 text-center">song plays</span></span>}
                {stats.likes !== null && <span className={stats.likes > 0 ? "" : "profile-zero-stat"}><span className="font-bold">{formatNumber(stats.likes)}</span> <span className="text-foreground/50">likes</span></span>}
              </div>}
              {!editMode && sectionError && <p role="status" className="mt-2 text-sm text-muted-foreground">
                Some profile information is temporarily unavailable. <AutoRecover scope="profile-sections" run={refreshProfile} disabled={!isCurrentPage||loading||followingBusy||editMode||saving}/>
              </p>}

              {editMode ?
                  <textarea
                    disabled={saving}
                    maxLength={1000}
                    aria-label="Profile bio"
                    value={form.bio}
                    onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                    placeholder="Add a bio"
                    className="mt-3 w-full max-w-2xl px-3 py-2 rounded-lg border border-border bg-background text-sm"
                    rows={2} /> :


                  profile.bio &&
                  <p className="selectable-content text-sm md:text-base text-foreground/70 max-w-2xl mt-2.5 leading-relaxed mx-auto md:mx-0">
                    {profile.bio}
                  </p>

                  }

              {!editMode && (
                  profile.website || profile.instagram || profile.twitter || profile.soundcloud) &&

                  <div className="flex flex-wrap gap-2 mt-2.5 justify-center md:justify-start">
                  {profile.website &&
                    <a href={safeUrl(profile.website)} target="_blank" rel="noreferrer" className="chip">
                      <Globe size={12} /> Website
                    </a>
                    }
                  {profile.instagram &&
                    <a
                      href={`https://instagram.com/${profile.instagram.replace(/^@/, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="chip">
                    
                      <AtSign size={12} /> {profile.instagram}
                    </a>
                    }
                  {profile.twitter &&
                    <a
                      href={`https://twitter.com/${profile.twitter.replace(/^@/, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="chip">
                    
                      <AtSign size={12} /> {profile.twitter}
                    </a>
                    }
                  {profile.soundcloud &&
                    <a href={safeUrl(profile.soundcloud)} target="_blank" rel="noreferrer" className="chip">
                      <Music size={12} /> SoundCloud
                    </a>
                    }
                </div>
                  }

              {editMode && <ProfileDetailsEditor form={form} disabled={saving} onChange={(key, value) => setForm((old) => ({ ...old, [key]: value }))} />}
              <div className="profile-actions flex items-center gap-2 md:gap-3 mt-3 flex-wrap justify-center md:justify-start">
                {isOwn ?
                    editMode ? null :
                    <button
                      onClick={beginEdit}
                      title="Edit profile"
                      aria-label="Edit profile"
                      className="profile-primary-action playlist-action">
                    <Pencil size={16} /><span>Edit profile</span>
                  </button> :
                    (followReady||followPending) && <button
                      disabled={followingBusy} onClick={followPending?()=>setFollowMessage(pendingFollows.cancel(targetId)?"Pending follow cancelled.":"Follow is syncing. Please wait."):toggleFollow}
                      title={followPending ? "Cancel pending follow" : following ? "Following (click to unfollow)" : "Follow"}
                      aria-describedby={followMessage ? "profile-follow-message" : undefined}
                      aria-label={followPending ? "Cancel pending follow" : following ? "Unfollow" : "Follow"}
                      className={`profile-primary-action playlist-action transition ${
                      following ? "border border-border" : "bg-foreground text-background"}`}>
                    {followingBusy ? <Loader2 size={16} className="animate-spin" /> : following ? <UserCheck size={16} /> : <UserPlus size={16} />}<span>{followingBusy ? "Saving…" : followPending ? "Pending · cancel" : following ? "Following" : "Follow"}</span>
                  </button>
                    }

                {!isOwn && followMessage && <p id="profile-follow-message" role="status" className="basis-full text-xs text-muted-foreground leading-relaxed text-center">{followMessage} <button type="button" onClick={() => setFollowMessage("")} className="underline underline-offset-2" aria-label="Dismiss follow message">Dismiss</button></p>}
                {!editMode &&
                    <button
                      onClick={shareProfile}
                      title={copied ? "Copied!" : "Share"}
                      aria-label="Share profile"
                      className="w-10 h-10 md:w-12 md:h-12 rounded-full border border-border grid place-items-center">
                    <Share2 size={16} />
                  </button>
                    }
                {!editMode &&
                    <button
                      onClick={() => setShowQR(true)}
                      title="QR code"
                      aria-label="Show QR code"
                      className="w-10 h-10 md:w-12 md:h-12 rounded-full border border-border grid place-items-center">
                    <QrCode size={16} />
                  </button>
                    }
                  {isOwn && !editMode &&
                    <button
                      onClick={() => setShowSettings(true)}
                      title="Settings"
                      aria-label="Settings"
                      className="w-10 h-10 md:w-12 md:h-12 rounded-full border border-border grid place-items-center">
                    <Settings size={16} />
                  </button>
                    }
                  {isOwn && !editMode && isCurrentPage && !showMedia && me?.id && <PetEggButton key={me.id} uid={me.id}/>}
                  {isOwn && !editMode && <button onClick={() => setShowColors(true)} aria-label="Customize profile colors" title="Profile colors" className="w-10 h-10 rounded-full border border-border grid place-items-center"><Palette size={16} /></button>}
                  {isOwn && !editMode && profile.is_artist &&
                    <Link
                      to="/artist-dashboard"
                      title="Artist Dashboard"
                      aria-label="Artist Dashboard"
                      className="w-10 h-10 md:w-12 md:h-12 rounded-full border border-border grid place-items-center">
                    <BarChart2 size={16} />
                  </Link>
                    }
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>
      
      <div className="profile-content"><section id="profile-music" className="profile-music" aria-label="Profile music">
      
      <div className="profile-song-spotlight">
      <ProfileSong
                trackId={editMode ? form.featured_track_id : profile?.featured_track_id}
                editMode={editMode}
                userTracks={tracks}
                active={isCurrentPage}
                disabled={saving}
                onChange={saveProfileSong} />
          
      </div>

      <TopTracks
              onEdit={isOwn ? beginEdit : undefined}
              disabled={saving}
              label={editMode ? form.top_tracks_label : profile?.top_tracks_label}
              onLabelChange={(value) => setForm((old) => ({ ...old, top_tracks_label: value }))}
              trackIds={editMode ? form.top_track_ids : profile?.top_track_ids || []}
              editMode={editMode}
              userTracks={tracks}
              onChange={(ids) => setForm((f) => ({ ...f, top_track_ids: ids }))} />
        

      {!editMode && !isOwn && topTracks.length > 0 && !(profile?.top_track_ids?.length > 0) &&
            <div className="mb-8">
          <h2 className="text-lg font-extrabold tracking-tight mb-3 flex items-center gap-2">
            <BarChart2 size={18} /> Top Tracks
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {topTracks.map((t) =>
                <TrackCard key={t.id} track={t} />
                )}
          </div>
        </div>
            }

      </section><div id="profile-community" className="profile-community-column">
      {!editMode && <div id="profile-discover" className="profile-discover-section"><DiscoverPeople profileId={targetId} active={isCurrentPage} layout="shelf" /></div>}
      <ProfilePlaylists userId={targetId} active={isCurrentPage} />
      </div></div>

      <SafetyControls type="user" id={targetId} userId={targetId} label="profile" />

      {showColors && isOwn && <ProfileColorPicker coverUrl={coverUrl} colors={coverColors} loading={colorsLoading} value={backgroundValue} onPreview={setBackgroundDraft} onSave={saveColors} onClose={closeColors} />}

      {showSettings && isOwn &&
        <SettingsSheet
          onClose={() => setShowSettings(false)}
          onDeleteAccount={() => setShowDelete(true)} />

        }

      {showDelete &&
        <div role="dialog" aria-modal="true" aria-label="Delete your account" data-public-dialog className="fixed inset-0 z-[90] bg-black/50 backdrop-blur-sm grid place-items-center p-4">
          <div className="bg-card rounded-2xl w-full max-w-md p-5 shadow-2xl">
            <h3 className="text-lg font-extrabold mb-1">Delete your account</h3>
            <p className="text-sm text-foreground/60 mb-4">
              {officialAccount?<>Protect all uploads in <Link className="underline" to="/ownership" onClick={()=>setShowDelete(false)}>Music protection</Link> first. Your profile and personal data will be deleted. Protected music stays on <BrandMark/> Keep another administrator active. </>:"This will permanently remove your profile and uploads. "}To confirm, type{" "}
              <strong>{deletionPhrase}</strong> below.
            </p>
            <input
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              placeholder={deletionPhrase}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm mb-3 font-mono uppercase tracking-widest" />
          
            {deleteError && <p role="alert" className="text-sm text-destructive mb-4">{deleteError} <Link to="/support" onClick={() => setShowDelete(false)} className="underline">Support</Link></p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                onClick={() => {
                  setShowDelete(false);
                  setDeleteConfirm("");
                }}
                className="px-4 py-2 rounded-full border border-border text-sm font-semibold"
                disabled={deleting}>
              
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting || deleteConfirm.trim().toUpperCase() !== deletionPhrase}
                className="px-4 py-2 rounded-full bg-red-600 text-white text-sm font-semibold disabled:opacity-40 flex items-center gap-2">
              
                {deleting && <Loader2 size={14} className="animate-spin" />}
                {deleting ? "Deleting…" : "Permanently delete"}
              </button>
            </div>
          </div>
        </div>
        }

      {showMedia && isCurrentPage && !editMode && <ProfileMediaViewer key={targetId} profile={profile} profileId={targetId} isOwn={isOwn} onClose={() => setShowMedia(false)} onReturnFocus={() => avatarTrigger.current?.focus()} />}

      {showQR &&
        <ProfileQRModal
          url={`${window.location.origin}/profile/${targetId}`}
          name={displayName}
          username={profile.username}
          colors={backgroundColors}
          motion={flowAppearance.enabled?currentBackground.motion:"still"}
          speed={currentBackground.speed}
          avatar={profile.avatar_url}
          onClose={() => setShowQR(false)} />

        }

      {followList &&
        <FollowListModal
          userId={targetId}
          type={followList}
          onClose={() => setFollowList(null)} />
        }
    </div>
    </PullToRefresh>);

}