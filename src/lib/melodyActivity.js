const PAGES = {
  "": "Home", search: "Search", track: "Song page", album: "Album",
  records: "Artists", artist: "Artist page", top: "Top charts", recent: "Recently added",
  library: "Library", playlist: "Playlist", mix: "Mix", downloads: "Downloads",
  profile: "Profile", moments: "Moments", notifications: "Notifications",
  upload: "Upload music", "my-uploads": "Your uploads", "artist-dashboard": "Artist dashboard",
  "music-requests": "Music requests", connect: "Connect", support: "Support",
};
const RETENTION = 30 * 24 * 60 * 60 * 1000;
const keyOf = (accountId) => "public:melody:activity:" + accountId;
const DEFAULT = { enabled: false, events: [] };

export function melodyPage(pathname) {
  const [, section = "", id, rest] = String(pathname || "/").split("/");
  if (!Object.hasOwn(PAGES, section)) return null;
  return { name: PAGES[section], trackId: section === "track" && !rest && /^[\w-]{1,100}$/.test(id || "") ? id : null };
}

export function readMelodyActivity(accountId, storage, now = Date.now()) {
  if (!accountId) return DEFAULT;
  try {
    storage ??= globalThis.localStorage;
    const value = JSON.parse(storage.getItem(keyOf(accountId)) || "{}");
    if (value.enabled !== true) return DEFAULT;
    const events = Array.isArray(value.events) ? value.events.filter((event) => event?.at > now - RETENTION && event.at <= now
      && (event.kind === "save" || event.kind === "view") && (event.trackId || Object.values(PAGES).includes(event.page))).slice(-120) : [];
    return { enabled: true, events };
  } catch {
    return DEFAULT;
  }
}

export function setMelodyActivity(accountId, enabled, storage) {
  storage ??= globalThis.localStorage;
  if (!accountId || !storage) throw new Error("Activity settings unavailable.");
  const before = readMelodyActivity(accountId, storage);
  if (enabled) storage.setItem(keyOf(accountId), JSON.stringify({ enabled: true, events: before.events }));
  else storage.removeItem(keyOf(accountId));
}

export function recordMelodyActivity(accountId, event, storage, now = Date.now()) {
  const state = readMelodyActivity(accountId, storage, now);
  if (!state.enabled) return;
  const trackId = typeof event.trackId === "string" && /^[\w-]{1,100}$/.test(event.trackId) ? event.trackId : null;
  const page = event.kind === "view" && Object.values(PAGES).includes(event.page) ? event.page : null;
  if ((!page && event.kind !== "save") || (event.kind === "save" && !trackId)) return;
  const last = state.events.at(-1);
  if (last?.kind === event.kind && last.page === page && last.trackId === trackId && now - last.at < 10000) return;
  try {
    storage ??= globalThis.localStorage;
    storage.setItem(keyOf(accountId), JSON.stringify({
      enabled: true,
      events: [...state.events, { kind: event.kind, trackId, page, at: now }].slice(-120),
    }));
  } catch { /* Activity is optional when storage is unavailable. */ }
}

export function melodyActivityTracks(activity, catalog) {
  const byId = new Map(catalog.map((track) => [track.id, track]));
  const counts = new Map();
  for (const event of activity.events) {
    const track = byId.get(event.trackId);
    if (track) counts.set(track.id, (counts.get(track.id) || 0) + (event.kind === "save" ? 3 : 1));
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => byId.get(id));
}

export function publicHelp(command, page) {
  if (/^(?:what can you do|help(?: me)?(?: with public)?|how do i use public)$/.test(command)) {
    return "I can help you find and play music, manage your queue, work with playlists, send songs, update your profile music, or find your way around Public. What are you trying to do?";
  }
  if (/^(?:where am i|what page am i on|what can i do (?:here|on this page))$/.test(command) && page) {
    const tips = {
      "Song page": "You can play the song from its page. Ask me to save it, send it, or find something similar.",
      Library: "You can find saved songs, playlists and recent listens here. Ask me to play a playlist by name.",
      Profile: "You can edit your profile here. Ask me to make the current song your profile song or add it to My Rotation.",
      Search: "Search for music and people here. You can also ask me to find a song by title and artist.",
      Moments: "This is where you browse Public’s Moments. Ask me to identify music playing nearby or find a song in Public.",
    };
    return "You’re on " + page.name + " in Public." + (tips[page.name] ? " " + tips[page.name] : "");
  }
  if (/^how (?:do|can) i (?:send|share) (?:a |this )?song/.test(command)) return "Ask me to send the song you’re playing to someone. I’ll open the song-sharing panel so you can choose their account and tap Send.";
  if (/^how (?:do|can) i (?:change|set|pick) (?:my |a )?profile song/.test(command)) return "Play or find a song, then say “Make this my profile song.” I’ll show a preview for you to apply.";
  if (/^how (?:do|can) i (?:find|identify) (?:this |a )?song/.test(command)) return "For a song playing nearby, tap Identify a song. If you know the title, say “Find” followed by the song and artist.";
  return "";
}

export function melodyDestination(command) {
  const match = /^(?:open|take me to|go to|show me) (?:my |the )?(home|library|search|profile|moments|notifications|downloads|top charts|support)$/.exec(command);
  if (!match) return null;
  const name = match[1];
  const routes = { home: "/", library: "/library", search: "/search", profile: "/profile", moments: "/moments", notifications: "/notifications", downloads: "/downloads", "top charts": "/top", support: "/support" };
  return { path: routes[name], requiresAuth: ["library", "profile", "notifications", "downloads"].includes(name) };
}
