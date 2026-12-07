import { base44 } from "@/api/base44Client";
import { readAllPages } from "@/lib/readPages";
import { entityRows } from "@/lib/entityRows";
import { pendingListening } from "@/lib/listeningHistory";

async function readSessions(userId, command, now, analytics = false) {
  const end = new Date(now);
  const start = new Date(now);
  if (analytics && /(?:this|last) month/.test(command)) {
    start.setHours(0, 0, 0, 0);
    start.setDate(1);
    if (/last month/.test(command)) {
      end.setTime(+start);
      start.setMonth(start.getMonth() - 1);
    }
  } else if (/yesterday|last night/.test(command)) {
    end.setHours(0, 0, 0, 0);
    start.setHours(/last night/.test(command) ? 18 : 0, 0, 0, 0);
    start.setDate(start.getDate() - 1);
    if (/last night/.test(command)) end.setHours(6);
  } else {
    start.setDate(start.getDate() - (analytics && /month|30 days/.test(command) ? 30 : 7));
  }

  const pending = pendingListening(userId);
  const filter = { created_by_id: userId, started_at: { $gte: start.toISOString(), $lt: end.toISOString() } };
  const fetchPage = (options) => base44.entities.ListeningSession.filter(filter, { sort: "-started_at", ...options });
  const remote = await (analytics ? readAllPages(fetchPage) : fetchPage({ limit: 250 }).then(entityRows).catch((error) => {
    if (!pending.length) throw error;
    return [];
  }));
  const sessions = new Map();
  for (const session of [...remote, ...pending]) {
    const time = Date.parse(session.started_at);
    if (time < +start || time >= +end || !Number.isFinite(time) || session.listened_seconds < 5) continue;
    const key = session.session_key || session.id;
    if ((sessions.get(key)?.listened_seconds || 0) < session.listened_seconds) sessions.set(key, session);
  }
  return [...sessions.values()];
}

export async function findListeningTracks(userId, command, catalog, now = new Date()) {
  const sessions = await readSessions(userId, command, now);
  const counts = new Map();
  for (const session of sessions) {
    const previous = counts.get(session.track_id) || { count: 0, latest: 0 };
    counts.set(session.track_id, {
      count: previous.count + 1,
      latest: Math.max(previous.latest, Date.parse(session.started_at)),
    });
  }

  const replay = /replay|most|kept playing|repeat/.test(command);
  const byId = new Map(catalog.map((track) => [track.id, track]));
  return [...counts.entries()]
    .filter(([id]) => byId.has(id))
    .sort(([, a], [, b]) => (replay ? b.count - a.count : 0) || b.latest - a.latest)
    .slice(0, 3).map(([id]) => byId.get(id));
}


export async function melodyListeningStats(userId, command, catalog, now = new Date()) {
  const sessions = await readSessions(userId, command, now, true);
  const counts = new Map();
  const artists = new Map();
  const byId = new Map(catalog.map((song) => [song.id, song]));
  let seconds = 0;
  for (const session of sessions) {
    seconds += session.listened_seconds;
    const song = byId.get(session.track_id);
    if (!song) continue;
    counts.set(song.id, (counts.get(song.id) || 0) + 1);
    const artist = song.artist || song.uploader_name;
    if (artist) artists.set(artist, (artists.get(artist) || 0) + 1);
  }
  const top = (table) => [...table].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return { seconds, sessions: sessions.length, artists: top(artists), tracks: top(counts).map(([id]) => byId.get(id)) };
}
