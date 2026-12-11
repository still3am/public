import {fuzzySongs} from './fuzzySongs.js';
// Song search for the playlist studio's Add songs panel.
// Matches come from the catalog alone — never from what is already chosen — so
// a row keeps its place while songs are added, and the same track can never be
// added twice.
export const ADD_SONGS_PAGE = 8;

export function songMatches(catalog, query) {
  const term = String(query || "").trim().toLowerCase();
  if (term.length < 2) return [];
  const exact = (catalog || []).filter((track) =>
    `${track?.title || ""} ${track?.artist || ""}`.toLowerCase().includes(term)
  );
  return exact.length ? exact : fuzzySongs(catalog, term);
}

// The first page of matches, growing by one page each time the list is extended.
export function pageOfMatches(matches, visible) {
  const size = Math.max(ADD_SONGS_PAGE, visible || 0);
  return (matches || []).slice(0, size);
}