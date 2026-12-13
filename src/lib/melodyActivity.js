const PAGES = {
  "": "Home", search: "Search", track: "Song page", album: "Album",
  records: "Artists", artist: "Artist page", top: "Top charts", recent: "Recently added",
  library: "Library", playlist: "Playlist", mix: "Mix", downloads: "Downloads",
  profile: "Profile", moments: "Moments", notifications: "Notifications",
  studio: "Public Studio",
  upload: "Upload music", "my-uploads": "Your uploads", "artist-dashboard": "Artist dashboard",
  "music-requests": "Music requests", connect: "Connect", lounge: "Connect", support: "Support",
  settings: "Settings", "unfinished-uploads": "Unfinished uploads", "artist-registration": "Artist registration",
  suggestions: "Ideas & suggestions", privacy: "Privacy", terms: "Community & terms", admin: "Admin", recap: "Recap",
};
const RETENTION = 30 * 24 * 60 * 60 * 1000;
const keyOf = (accountId) => "public:melody:activity:" + accountId;
const DEFAULT = { enabled: false, events: [] };
const KNOWN_PAGES = new Set([...Object.values(PAGES), "Song transitions", "Review uploads", "Publish uploads"]);

export function melodyPage(pathname, search = "") {
  const [, section = "", id, rest] = String(pathname || "/").split("/");
  if (!Object.hasOwn(PAGES, section)) return null;
  const artistId = section === "records" && !rest && /^[\w-]{1,100}$/.test(id || "") ? id : null;
  const artistName = section === "artist" ? new URLSearchParams(search).get("name")?.trim().slice(0, 180) || null : null;
  const name = artistId ? "Artist page" : section === "settings" && id === "transitions" ? "Song transitions"
    : section === "upload" && id === "review" ? "Review uploads"
    : section === "upload" && id === "publish" ? "Publish uploads" : PAGES[section];
  return { name, artistId, artistName, trackId: section === "track" && !rest && /^[\w-]{1,100}$/.test(id || "") ? id : null };
}

const SESSION_LIMIT = 12;
const SESSION_WINDOW = 30 * 60 * 1000;
let sessionOwner;
let sessionEvents = [];

export function recordMelodySession(accountId, event, now = Date.now()) {
  if (sessionOwner !== accountId) {
    sessionOwner = accountId;
    sessionEvents = [];
  }
  const { kind, page, subject } = event;
  if (!["view", "play", "pause", "save", "remove"].includes(kind)) return;
  const cleanSubject = typeof subject === "string" ? subject.trim().slice(0, 120) : "";
  const cleanPage = typeof page === "string" ? page.slice(0, 64) : "";
  if (kind === "view" ? !cleanPage : !cleanSubject) return;
  const last = sessionEvents.at(-1);
  if (last?.kind === kind && last.page === cleanPage && last.subject === cleanSubject && now - last.at < 3000) return;
  sessionEvents = [...sessionEvents, { kind, page: cleanPage, subject: cleanSubject, at: now }].slice(-SESSION_LIMIT);
}

export function clearMelodySession() {
  sessionEvents = [];
  sessionOwner = undefined;
}

export function readMelodySession(accountId, now = Date.now()) {
  return sessionOwner === accountId ? sessionEvents.filter(event => event.at > now - SESSION_WINDOW) : [];
}

export function describeMelodySessionEvent(event) {
  if (event.kind === "view") return "Opened " + event.page;
  const verb = { play: "Played", pause: "Paused", save: "Saved", remove: "Removed from your library" }[event.kind];
  return verb + " “" + event.subject + "”";
}

export function readMelodyActivity(accountId, storage, now = Date.now()) {
  if (!accountId) return DEFAULT;
  try {
    storage ??= globalThis.localStorage;
    const value = JSON.parse(storage.getItem(keyOf(accountId)) || "{}");
    if (value.enabled !== true) return DEFAULT;
    const events = Array.isArray(value.events) ? value.events.filter((event) => event?.at > now - RETENTION && event.at <= now
      && (event.kind === "save" || event.kind === "view") && (event.trackId || KNOWN_PAGES.has(event.page))).slice(-120) : [];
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
  const page = event.kind === "view" && KNOWN_PAGES.has(event.page) ? event.page : null;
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
  if (/^(?:where am i|what (?:page|screen) am i on|what am i looking at|what can i do (?:here|on this page))$/.test(command) && page) {
    const tips = {
      "Song page": "You can play the song from its page. Ask me to save it, send it, or find something similar.",
      Library: "You can find saved songs, playlists and recent listens here. Ask me to play a playlist by name.",
      Profile: "You can edit your profile here. Ask me to make the current song your profile song or add it to My Rotation.",
      Search: "Search for music and people here. You can also ask me to find a song by title and artist.",
      Moments: "Browse music and posts shared in Public.",
      Album: "Explore this album’s tracks, or play them from the album page.",
      Playlist: "Play the playlist or pick a track from its song list.",
      Mix: "Play this mix, or save it if you’d like to keep it.",
      "Public Studio": "Describe a sound or choose Custom to set a tempo. Open a saved take to download its WAV.",
      "Upload music": "Add your audio files and review their song details before publishing.",
      "Review uploads": "Review the track details and check what’s ready before publishing.",
      "Song transitions": "Adjust how Public moves between tracks.",
      Downloads: "Find music you’ve saved for offline listening.",
      Home: "Browse what Public picked for you, or ask me to play something you’d like.",
    };
    return "You’re on " + page.name + " in Public." + (tips[page.name] ? " " + tips[page.name] : "");
  }
  if (/^how (?:do|can) i (?:send|share) (?:a |this )?song/.test(command)) return "Ask me to send the song you’re playing to someone. I’ll open the song-sharing panel so you can choose their account and tap Send.";
  if (/^how (?:do|can) i (?:change|set|pick) (?:my |a )?profile song/.test(command)) return "Play or find a song, then say “Make this my profile song.” I’ll show a preview for you to apply.";
  if (/^how (?:do|can) i (?:find|identify) (?:this |a )?song/.test(command)) return "For a song playing nearby, tap Identify a song. If you know the title, say “Find” followed by the song and artist.";
  return "";
}

export function melodyDestination(command) {
  const match = /^(?:open|take me to|go to|show me) (?:my |the )?(home|library|search|profile|moments|notifications|downloads|top charts|public studio|studio|support)$/.exec(command);
  if (!match) return null;
  const name = match[1];
  const routes = { studio: "/studio", "public studio": "/studio", home: "/", library: "/library", search: "/search", profile: "/profile", moments: "/moments", notifications: "/notifications", downloads: "/downloads", "top charts": "/top", support: "/support" };
  return { path: routes[name], requiresAuth: ["studio", "public studio", "library", "profile", "notifications", "downloads"].includes(name) };
}
