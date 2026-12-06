const EMPTY = Object.freeze({ preferences: [], avoided: [] });
const key = (accountId) => "public:melody:memory:" + accountId;

export function readMelodyMemory(accountId, storage = globalThis.localStorage) {
  if (!accountId) return EMPTY;
  try {
    const value = JSON.parse(storage.getItem(key(accountId)) || "{}");
    const preferences = Array.isArray(value?.preferences)
      ? value.preferences.filter((item) => typeof item === "string").slice(-20) : [];
    const avoided = Array.isArray(value?.avoided)
      ? value.avoided.filter((item) => typeof item?.id === "string" && typeof item?.title === "string").slice(-100) : [];
    return { preferences, avoided };
  } catch {
    return EMPTY;
  }
}

export function updateMelodyMemory(accountId, update, storage = globalThis.localStorage) {
  if (!accountId || !storage) throw new Error("Preference storage unavailable");
  const memory = readMelodyMemory(accountId, storage);
  if (update.clear) {
    storage.removeItem(key(accountId));
    return EMPTY;
  }
  if (update.preference) {
    const text = update.preference.replace(/\s+/g, " ").trim().slice(0, 180);
    if (text) memory.preferences = [...memory.preferences.filter((item) => item.toLowerCase() !== text.toLowerCase()), text].slice(-20);
  }
  if (update.avoid?.id) {
    const { id, title, artist } = update.avoid;
    memory.avoided = [...memory.avoided.filter((item) => item.id !== id), { id, title, artist }].slice(-100);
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
  for (const [track, weight] of [...saved.map((song) => [song, 1]), ...listens.map((song, index) => [song, 4 - Math.min(index, 2)])]) {
    bump(genres, track.genre, weight);
    bump(artists, track.artist || track.uploader_name, weight);
  }
  const best = (map) => [...map.values()].sort((a, b) => b.score - a.score).slice(0, 4).map((item) => item.label);
  return { genres: best(genres), artists: best(artists) };
}
