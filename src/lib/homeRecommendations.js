const normalize = (value) => String(value || '').trim().toLowerCase().replace(/[-‐‑–—]+/g, ' ').replace(/\s+/g, ' ');

function stableRank(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return (hash ^ (hash >>> 16)) >>> 0;
}

function addTaste(weights, key, points) {
  if (key) weights.set(key, Math.min(32, (weights.get(key) || 0) + points));
}

function diverseTracks(ordered, limit) {
  const counts = new Map();
  const result = [];
  const remaining = [];
  for (const { track, artist } of ordered) {
    if ((counts.get(artist) || 0) >= 2) remaining.push(track);
    else {
      counts.set(artist, (counts.get(artist) || 0) + 1);
      result.push(track);
      if (result.length === limit) return result;
    }
  }
  return result.concat(remaining).slice(0, limit);
}

export function buildHomeRecommendations(catalog, {
  uid, taste, recent = [], sessions = [], savedIds = new Set(), followedIds = new Set(),
  dismissedIds = new Set(), blockedIds = new Set(), day = Math.floor(Date.now() / 86400000),
} = {}) {
  const byId = new Map();
  for (const track of catalog) {
    if (!track?.id || track.is_published === false || blockedIds.has(track.uploader_id)) continue;
    if (!byId.has(track.id)) byId.set(track.id, track);
  }

  const genreWeights = new Map();
  const artistWeights = new Map();
  const addTrackTaste = (track, points) => {
    if (!track) return;
    addTaste(genreWeights, normalize(track.genre), points);
    addTaste(artistWeights, normalize(track.artist), points);
  };
  const continueListening = new Map();
  const pushRecent = (id) => {
    if (byId.has(id) && !continueListening.has(id)) continueListening.set(id, byId.get(id));
  };
  const favoriteIds = new Set(taste?.favorite_track_ids || []);
  if (uid) {
    for (const genre of taste?.genres || []) addTaste(genreWeights, normalize(genre), 18);
    for (const artist of taste?.favorite_artists || []) addTaste(artistWeights, normalize(artist), 18);
    for (const id of favoriteIds) addTrackTaste(byId.get(id), 12);
    for (const id of savedIds) addTrackTaste(byId.get(id), 4);

    recent.forEach(({ id }, index) => {
      pushRecent(id);
      addTrackTaste(byId.get(id), Math.max(2, 7 - Math.floor(index / 3)));
    });
    const perTrackSessions = new Map();
    const counted = new Set();
    const orderedSessions = [...sessions].sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
    for (const session of orderedSessions) {
      if (!(session.listened_seconds >= 5)) continue;
      const key = session.session_key || session.id;
      if (key && counted.has(key)) continue;
      if (key) counted.add(key);
      const id = session.track_id;
      pushRecent(id);
      const count = perTrackSessions.get(id) || 0;
      if (count === 4) continue;
      perTrackSessions.set(id, count + 1);
      addTrackTaste(byId.get(id), session.listened_seconds >= 30 ? 3 : 1);
    }
  }

  const ranked = [...byId.values()].filter((track) => !dismissedIds.has(track.id)).map((track, newestIndex) => {
    const artist = normalize(track.artist);
    const genre = normalize(track.genre);
    const score = (genreWeights.get(genre) || 0) + (artistWeights.get(artist) || 0) * 1.5
      + (followedIds.has(track.uploader_id) ? 11 : 0) + (favoriteIds.has(track.id) ? 16 : 0);
    return { track, artist: artist || track.id, genre, score, newestIndex,
      popularity: Math.max(0, Number(track.play_count) || 0),
      variation: uid ? stableRank(uid + ':' + day + ':' + track.id) : newestIndex };
  });
  const matches = uid ? ranked.filter((row) => row.score > 0) : [];
  const personalized = matches.length > 0;
  const nearby = personalized ? matches : ranked;
  const relevance = (a, b) => b.score - a.score || a.variation - b.variation;
  const rankedPersonal = [...nearby].sort(relevance);
  const isUnheard = ({ track }) => !continueListening.has(track.id) && !savedIds.has(track.id) && !favoriteIds.has(track.id);
  const discovery = rankedPersonal.filter(isUnheard);

  const genres = new Map();
  for (const row of rankedPersonal) {
    if (!row.genre) continue;
    if (!genres.has(row.genre)) genres.set(row.genre, { name: row.track.genre, rows: [] });
    genres.get(row.genre).rows.push(row);
  }
  const genreList = [...genres.entries()].sort(([a, first], [b, second]) =>
    (genreWeights.get(b) || 0) - (genreWeights.get(a) || 0)
    || (uid ? relevance(first.rows[0], second.rows[0]) : 0)
    || first.name.localeCompare(second.name)
  ).slice(0, 8).map(([, value]) => value);

  const releasePool = nearby.slice(0, 36);
  const releases = uid ? [...releasePool].sort(relevance) : releasePool;
  const popular = [...nearby].sort((a, b) => uid && personalized
    ? Math.log1p(b.popularity) - Math.log1p(a.popularity) + (b.score - a.score) / 6 || a.variation - b.variation
    : b.popularity - a.popularity || a.variation - b.variation);
  // A new account starts with its own discovery selection; global charts stay on the charts page.
  const trending = uid && !personalized ? rankedPersonal : popular;

  return {
    catalog: [...byId.values()],
    recent: [...continueListening.values()].slice(0, 8),
    genreList: genreList.map(({ name }) => name),
    byGenre: genreList.slice(0, 6).map(({ name, rows }) => ({
      genre: name, tracks: diverseTracks(rows, 8),
    })),
    releases: releases.map(({ track }) => track),
    trending: diverseTracks(trending, 10),
    discover: diverseTracks(discovery, 12),
    spotlight: diverseTracks(discovery.length ? discovery : rankedPersonal, 12),
    fromFollowing: ranked.filter(({ track }) => followedIds.has(track.uploader_id)).slice(0, 12).map(({ track }) => track),
  };
}
