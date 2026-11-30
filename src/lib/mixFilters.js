import { catalogGenres } from "./catalogMix.js";

// Optional mix filters shared by both mix paths. They are only ever written
// into the request text, so the AI path and the local catalog path read the
// same thing and behave the same way. Nothing here is a mode switch.

export const EMPTY_FILTERS = { genre: "", count: "", clean: false };

export const SONG_COUNTS = [5, 10, 15, 20, 25, 30, 50];

// Genres the catalog really carries, so a filter can never be invented.
export function filterGenres(rows) {
  return catalogGenres(rows).map((entry) => entry.name);
}

// Decades the catalog really has release years for.
export function filterEras(rows) {
  const decades = new Map();
  for (const track of rows || []) {
    const year = Number(track?.release_year);
    if (!year) continue;
    const decade = Math.floor(year / 10) * 10;
    decades.set(decade, (decades.get(decade) || 0) + 1);
  }
  return [...decades.entries()]
    .sort((a, b) => b[1] - a[1] || b[0] - a[0])
    .map(([decade]) => decade);
}

export function filtersActive(filters) {
  return !!(filters?.genre || filters?.count || filters?.clean);
}

// How many optional filters are set — the phone disclosure shows this while
// collapsed, so a folded filter is never invisible.
export function filterCount(filters) {
  if (!filters) return 0;
  return [filters.genre, filters.count, filters.clean].filter(Boolean).length;
}

// A plain sentence fragment both readers understand: "R&B, 1990s, 1-hour mix, clean".
export function filterPhrase(filters) {
  if (!filters) return "";
  const bits = [];
  if (filters.genre) bits.push(filters.genre);
  if (filters.count) bits.push(`${filters.count} songs`);
  if (filters.clean) bits.push("clean");
  return bits.join(", ");
}

export function composeMixPrompt(text, filters) {
  const phrase = filterPhrase(filters);
  const body = String(text || "").trim();
  if (!phrase) return body;
  return body ? `${body}, ${phrase}` : phrase;
}