import { base44 } from "@/api/base44Client";
import { entityRows } from "@/lib/entityRows";
import { pendingListening } from "@/lib/listeningHistory";

export async function findListeningTracks(userId, command, catalog, now = new Date()) {
  const end = new Date(now);
  const start = new Date(now);
  if (/yesterday|last night/.test(command)) {
    end.setHours(0, 0, 0, 0);
    start.setHours(/last night/.test(command) ? 18 : 0, 0, 0, 0);
    start.setDate(start.getDate() - 1);
    if (/last night/.test(command)) end.setHours(6);
  } else {
    start.setDate(start.getDate() - 7);
  }

  const pending = pendingListening(userId);
  const remote = await base44.entities.ListeningSession.filter({
    created_by_id: userId,
    started_at: { $gte: start.toISOString(), $lt: end.toISOString() },
  }, { sort: "-started_at", limit: 250 }).then(entityRows).catch((error) => {
    if (!pending.length) throw error;
    return [];
  });
  const sessions = new Map();
  for (const session of [...remote, ...pending]) {
    const time = Date.parse(session.started_at);
    if (time < +start || time >= +end || !Number.isFinite(time) || session.listened_seconds < 5) continue;
    sessions.set(session.session_key || session.id, session);
  }
  const counts = new Map();
  for (const session of sessions.values()) {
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
