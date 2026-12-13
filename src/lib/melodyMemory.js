const emptyMemory = () => ({ preferences: [], avoided: [], liked: [] });
const key = (accountId) => "public:melody:memory:" + accountId;

export function readMelodyMemory(accountId, storage) {
  if (!accountId) return emptyMemory();
  try {
    storage ??= globalThis.localStorage;
    return parseMemory(storage.getItem(key(accountId)));
  } catch {
    return emptyMemory();
  }
}

function parseMemory(raw) {
  try {
    const value = JSON.parse(raw || "{}");
    const preferences = Array.isArray(value?.preferences)
      ? value.preferences.filter((item) => typeof item === "string").slice(-20) : [];
    const avoided = Array.isArray(value?.avoided)
      ? value.avoided.filter((item) => typeof item?.id === "string" && typeof item?.title === "string").slice(-100) : [];
    const liked = Array.isArray(value?.liked)
      ? value.liked.filter((item) => typeof item?.id === "string" && typeof item?.title === "string").slice(-40) : [];
    return { preferences, avoided, liked };
  } catch {
    return emptyMemory();
  }
}

export function updateMelodyMemory(accountId, update, storage = globalThis.localStorage) {
  if (!accountId || !storage) throw new Error("Preference storage unavailable");
  // A failed read must not replace stored data with an empty snapshot.
  const memory = parseMemory(storage.getItem(key(accountId)));
  if (update.clear) {
    storage.removeItem(key(accountId));
    return emptyMemory();
  }
  if (update.preference) {
    const text = update.preference.replace(/\s+/g, " ").trim().slice(0, 180);
    if (text) memory.preferences = [...memory.preferences.filter((item) => item.toLowerCase() !== text.toLowerCase()), text].slice(-20);
  }
  if (update.unlike) memory.liked = memory.liked.filter((item) => item.id !== update.unlike);
  if (update.unavoid) memory.avoided = memory.avoided.filter((item) => item.id !== update.unavoid);
  if (update.like?.id) {
    const { id, title, artist, uploader_name, genre } = update.like;
    memory.avoided = memory.avoided.filter((item) => item.id !== id);
    memory.liked = [...memory.liked.filter((item) => item.id !== id), { id, title, artist: artist || uploader_name, genre }].slice(-40);
  }
  if (update.avoid?.id) {
    const { id, title, artist, uploader_name } = update.avoid;
    memory.liked = memory.liked.filter((item) => item.id !== id);
    memory.avoided = [...memory.avoided.filter((item) => item.id !== id), { id, title, artist: artist || uploader_name }].slice(-100);
  }
  storage.setItem(key(accountId), JSON.stringify(memory));
  return memory;
}

export function describeMelodyTaste(tracks, savedIds) {
  const genres = new Map();
  const artists = new Map();
  const listens = tracks.listens || [];
  const saved = tracks.catalog.filter((track) => savedIds.has(track.id)).slice(0, 60);
  const genreIgnored = /^(?:other|unknown|unspecified|various)$/i;
  const bump = (map, key, weight) => {
    const label = key?.trim();
    if (!label || genreIgnored.test(label)) return;
    const normalized = label.toLowerCase();
    const old = map.get(normalized);
    map.set(normalized, { label: old?.label || label, score: (old?.score || 0) + weight });
  };
  const samples = [
    ...saved.map((song) => [song, 1]),
    ...listens.map((song, index) => [song, 4 - Math.min(index, 2)]),
    ...(tracks.liked || []).slice(-12).map((song) => [song, 6]),
    ...(tracks.activity || []).map((song) => [song, 2]),
  ];
  for (const [track, weight] of samples) {
    bump(genres, track.genre, weight);
    bump(artists, track.artist || track.uploader_name, weight);
  }
  const best = (map) => [...map.values()].sort((a, b) => b.score - a.score).slice(0, 4).map((item) => item.label);
  return { genres: best(genres), artists: best(artists) };
}
