import { useEffect, useCallback } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";


import Avatar from "@/components/Avatar";
import MelodyLauncher from "@/components/melody/MelodyLauncher";
import { useAuth } from "@/lib/AuthContext";

export const DESKTOP_PAGES = {
  "music-requests": { label: "Music Requests", section: "Community" },
  "artist-registration": { label: "Artist registration", section: "Create" },
  "": { label: "Home", section: "Discover" }, search: { label: "Search", section: "Discover" }, top: { label: "Top charts", section: "Discover" }, recent: { label: "Recently added", section: "Discover" },
  moments: { label: "Moments", section: "Community" },
  album: { label: "Album", section: "Music" }, recap: { label: "Your recap", section: "Your music" }, track: { label: "Song", section: "Music" }, playlist: { label: "Playlist", section: "Your music" }, mix: { label: "Made for you", section: "Your music" },
  library: { label: "Library", section: "Your music" }, downloads: { label: "Offline music", section: "Your music" }, messages: { label: "Messages", section: "Community" }, profile: { label: "Profile", section: "Community" },
  artist: { label: "Artist", section: "Discover" }, records: { label: "Artists", section: "Discover" }, notifications: { label: "Notifications", section: "Community" },
  suggestions: { label: "Ideas", section: "Community" }, connect: { label: "Connect", section: "Community" }, lounge: { label: "Connect", section: "Community" }, upload: { label: "Upload music", section: "Create" },
  "my-uploads": { label: "Your uploads", section: "Create" }, "unfinished-uploads": { label: "Unfinished uploads", section: "Create" }, "artist-dashboard": { label: "Artist dashboard", section: "Create" },
  admin: { label: "Admin", section: "Manage" }, settings: { label: "Song transitions", section: "Settings" }, support: { label: "Support", section: "PUBLIC" }, privacy: { label: "Privacy", section: "PUBLIC" }, terms: { label: "Community & terms", section: "PUBLIC" }
};
export default function DesktopHeader() {
  const location = useLocation(),navigate = useNavigate();
  const { user } = useAuth();
  const search = useCallback(() => {
    if (location.pathname !== "/search") navigate("/search");
    requestAnimationFrame(() => document.querySelector('[data-desktop-search]')?.focus());
  }, [location.pathname, navigate]);
  useEffect(() => {
    const key = (event) => {if (Array.from(document.querySelectorAll('[role="dialog"]')).some((dialog) => dialog.getClientRects().length)) return;if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && window.matchMedia("(min-width:768px)").matches) {event.preventDefault();search();}};
    window.addEventListener("keydown", key);return () => window.removeEventListener("keydown", key);
  }, [search]);
  if (location.pathname === "/") return null;

  return (
    <div className="melody-desktop-tools hidden">
      <MelodyLauncher />
      <Link className="melody-header-profile" to={user ? "/profile" : "/login"} aria-label={user ? "Your profile" : "Sign in"}>
        <Avatar user={user} size={34} />
      </Link>
    </div>);

}