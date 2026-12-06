// Matching a recognised song to the PUBLIC catalog.
// Recognition returns the song as it is printed on the release, while the
// catalog holds the same song under its own spelling, so both sides are folded
// to plain lowercase words before they are compared.

const NOISE = /\b(feat|ft|featuring|remaster|remastered|deluxe|explicit|bonus)\b/g;

export const MATCH_THRESHOLD = 0.62;

export function fold(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(NOISE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const words = (value) => new Set(fold(value).split(" ").filter(Boolean));

function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  a.forEach((word) => { if (b.has(word)) shared += 1; });
  return shared / Math.max(a.size, b.size);
}

function titleScore(candidate, wanted) {
  if (!candidate || !wanted) return 0;
  if (candidate === wanted) return 1;
  if (candidate.includes(wanted) || wanted.includes(candidate)) return 0.84;
  return overlap(words(candidate), words(wanted)) * 0.78;
}

function artistScore(track, artist) {
  const name = fold(artist);
  if (!name) return 0.5;
  const options = [track?.artist, track?.uploader_name, track?.album_artist].map(fold).filter(Boolean);
  if (!options.length) return 0;
  let best = 0;
  options.forEach((option) => {
    if (option === name) best = Math.max(best, 1);
    else if (option.includes(name) || name.includes(option)) best = Math.max(best, 0.86);
    else best = Math.max(best, overlap(words(option), words(name)) * 0.8);
  });
  return best;
}

// The best catalog track for a recognised song, or null when nothing is close
// enough to claim it is the same recording.
const isrcOf = value => {
  const code = String(value || "").toUpperCase().replace(/[- ]/g, "");
  return /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(code) ? code : "";
};

export function findPublicMatch(catalog, song) {
  const wanted = fold(song?.title);
  if (!wanted) return null;
  const wantedIsrc = isrcOf(song?.isrc);
  const duration = Number(song?.duration_seconds);
  let best = null;
  let bestScore = 0;
  (catalog || []).forEach((track) => {
    const title = titleScore(fold(track?.title), wanted);
    const artist = artistScore(track, song?.artist);
    const trackIsrc = isrcOf(track?.catalog_metadata?.isrc);
    const sameCode = wantedIsrc && wantedIsrc === trackIsrc;
    const trackDuration = Number(track?.duration_seconds);
    if (duration > 0 && trackDuration > 0 && Math.abs(duration - trackDuration) > 6) return;
    if (wantedIsrc && trackIsrc && !sameCode) return;
    if (title < 0.65 || (song?.artist && artist < 0.45)) return;
    const score = title * 0.74 + artist * 0.26 + (sameCode ? 0.3 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = track;
    }
  });
  return bestScore >= MATCH_THRESHOLD ? best : null;
}