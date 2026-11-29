// A local, no-AI mix builder used only when Base44's AI integration credits are
// exhausted. It reads nothing but the published catalog the studio already
// holds: no integration calls, no invented moods or metadata. It only honours
// what the catalog really records — genre, release year, length and explicit
// flag — and says so honestly when a request asks for more than that.

const norm = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9&/]+/g, " ")
    .trim();

// Recognised Base44 AI quota exhaustion, nothing else.
export function isQuotaError(error) {
  const status = error?.status ?? error?.response?.status;
  const text = String(error?.response?.data?.error || error?.message || "");
  return status === 402 || /limit of integrations|integration credits/i.test(text);
}

const STOP = new Set(
  "a an the and or of for with without to in on at by from that this these those some any all more most very just really please make create build playlist mix song songs track tracks music vibe vibes feel feels like want wants need needs no not about into over under it is are be as my me i we you something nothing".split(
    " "
  )
);

// Spellings the catalog stores differently from how people type them.
const ALIASES = {
  "hip hop": "hip-hop",
  hiphop: "hip-hop",
  "r and b": "r&b",
  "r n b": "r&b",
  rnb: "r&b",
  "drum and bass": "drum & bass",
  dnb: "drum & bass",
  "lo fi": "lo-fi",
  lofi: "lo-fi",
  kpop: "k-pop",
  jpop: "j-pop",
  "afro beats": "afrobeats",
  "afro beat": "afrobeats",
  "dance hall": "dancehall",
};

const playable = (rows, allowExplicit) =>
  (rows || []).filter(
    (track) => track?.id && track.is_published !== false && !track._private_audio && (allowExplicit || !track.explicit)
  );

const mentions = (haystack, needle) => !!needle && ` ${haystack} `.includes(` ${needle} `);

// Every genre the catalog actually carries, so a match can never be invented.
export function catalogGenres(rows) {
  const names = new Map();
  for (const track of rows || []) {
    const genre = String(track?.genre || "").trim();
    if (!genre || genre === "Other") continue;
    names.set(genre, (names.get(genre) || 0) + 1);
  }
  return [...names.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count }));
}

const eraLabel = (start) => (start >= 2000 ? `${start}s` : `${String(start).slice(2)}s`);

export function parseEra(text) {
  let match = text.match(/\b(19)?([6-9]0)s\b/);
  if (match) {
    const start = 1900 + Number(match[2]);
    return { start, end: start + 9, label: `${match[2]}s` };
  }
  match = text.match(/\b(20[0-2]0)s\b/);
  if (match) {
    const start = Number(match[1]);
    return { start, end: start + 9, label: `${start}s` };
  }
  match = text.match(/\b(00|10|20)s\b/);
  if (match) {
    const start = 2000 + Number(match[1]);
    return { start, end: start + 9, label: `${start}s` };
  }
  return null;
}

export function parseLength(text) {
  let match = text.match(/\bunder (\d{1,2}) ?(?:min|mins|minutes)\b/);
  if (match) return { max: Number(match[1]) * 60, label: `under ${match[1]} min` };
  match = text.match(/\bover (\d{1,2}) ?(?:min|mins|minutes)\b/);
  if (match) return { min: Number(match[1]) * 60, label: `over ${match[1]} min` };
  if (/\bshort(?:er)?(?: songs| tracks)?\b/.test(text)) return { max: 180, label: "short songs" };
  if (/\blong(?:er)?(?: songs| tracks)?\b/.test(text)) return { min: 300, label: "long songs" };
  return null;
}

// What the catalog can actually answer: genres it carries, a decade, a length
// and a clean-only request. Anything else is left for the quick picks.
export function parseMixRequest(text, rows) {
  const phrase = norm(text);
  const genres = catalogGenres(rows);
  const byKey = new Map();
  for (const { name } of genres) byKey.set(norm(name), name);
  for (const [alias, target] of Object.entries(ALIASES)) {
    const genre = genres.find((entry) => norm(entry.name) === norm(target));
    if (genre) byKey.set(norm(alias), genre.name);
  }
  const matched = [];
  for (const [key, name] of byKey) {
    if (mentions(phrase, key) && !matched.includes(name)) matched.push(name);
  }
  return {
    genres: matched,
    era: parseEra(phrase),
    length: parseLength(phrase),
    clean: /\bclean\b|\bno explicit\b|\bfamily friendly\b/.test(phrase),
  };
}

const decadeOf = (year) => Math.floor(year / 10) * 10;

// Concise picks built from what is really in the catalog.
export function quickPicks(rows) {
  const genres = catalogGenres(rows).slice(0, 3).map((entry) => entry.name);
  const decades = new Map();
  for (const track of rows || []) {
    const year = Number(track?.release_year);
    if (!year) continue;
    const decade = decadeOf(year);
    decades.set(decade, (decades.get(decade) || 0) + 1);
  }
  const eras = [...decades.entries()]
    .sort((a, b) => b[1] - a[1] || b[0] - a[0])
    .slice(0, 2)
    .map(([decade]) => eraLabel(decade));
  const lengths = [];
  if ((rows || []).some((track) => track.duration_seconds > 0 && track.duration_seconds < 180)) lengths.push("Short songs");
  if ((rows || []).some((track) => track.duration_seconds >= 300)) lengths.push("Long songs");
  return [...genres, ...eras, ...lengths].slice(0, 6);
}

const titleCase = (value) =>
  value
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

function describe(criteria, count, missing) {
  const bits = [];
  if (criteria.era) bits.push(criteria.era.label);
  if (criteria.genres.length) bits.push(criteria.genres.join(" & "));
  if (criteria.clean) bits.push("clean");
  if (criteria.length) bits.push(criteria.length.label);
  const title = titleCase(bits.join(" ")) || "Catalog Mix";
  const summary = `Catalog mix: ${count} ${count === 1 ? "song" : "songs"}` + (bits.length ? ` · ${bits.join(" · ")}` : "");
  const note = missing.length ? ` The catalog has no ${missing.join(" or ")} matches yet, so these are the closest.` : "";
  return { title: title.slice(0, 60), description: (summary + "." + note).slice(0, 240) };
}

const inEra = (track, era) => {
  const year = Number(track.release_year);
  return !!year && year >= era.start && year <= era.end;
};

const inLength = (track, length) => {
  const seconds = Number(track.duration_seconds) || 0;
  if (!seconds) return false;
  if (length.max && seconds >= length.max) return false;
  if (length.min && seconds < length.min) return false;
  return true;
};

const tokensOf = (text) =>
  [...new Set(norm(text).split(" ").filter((word) => word.length > 2 && !STOP.has(word)))];

// Builds one mix from the catalog alone. Pinned songs always stay, the current
// mix is kept where it still fits, and a request the catalog cannot answer
// returns quick picks instead of an arbitrary playlist.
export function buildCatalogMix({
  prompt = "",
  rows = [],
  user,
  size = 16,
  pinned = [],
  constraints = [],
  current = [],
  instruction = "",
}) {
  const available = playable(rows, user?.show_explicit === true);
  const suggestions = quickPicks(available);
  const text = [prompt, ...constraints, instruction].filter(Boolean).join(" ");
  const criteria = parseMixRequest(text, available);
  const requested = criteria.genres.length || criteria.era || criteria.length || criteria.clean;

  if (!available.length) {
    return { status: "picks", message: "The catalog has nothing to build from yet.", suggestions: [] };
  }
  // A refinement the catalog cannot act on leaves the mix exactly as it is.
  if (instruction) {
    const step = parseMixRequest(instruction, available);
    if (!step.genres.length && !step.era && !step.length && !step.clean) {
      return {
        status: "picks",
        message: current.length
          ? "The catalog can only filter genre, era and length, so this mix is unchanged."
          : "That request needs a genre, an era or a length the catalog can match.",
        suggestions,
      };
    }
  }
  if (!requested) {
    return {
      status: "picks",
      message: current.length
        ? "The catalog can only filter genre, era and length, so this mix is unchanged."
        : "That request needs a genre, an era or a length the catalog can match.",
      suggestions,
    };
  }

  const byId = new Map(available.map((track) => [track.id, track]));
  const pinnedTracks = pinned.map((id) => byId.get(id)).filter(Boolean);
  const missing = [];
  let pool = available;

  if (criteria.genres.length) {
    const wanted = new Set(criteria.genres.map(norm));
    const genrePool = pool.filter((track) => wanted.has(norm(track.genre)));
    if (!genrePool.length) {
      return {
        status: "picks",
        message: `The catalog has no ${criteria.genres.join(" or ")} tracks yet.`,
        suggestions,
      };
    }
    pool = genrePool;
  }
  if (criteria.clean) pool = pool.filter((track) => !track.explicit);
  if (criteria.era) {
    const eraPool = pool.filter((track) => inEra(track, criteria.era));
    if (eraPool.length) pool = eraPool;
    else missing.push(criteria.era.label);
  }
  if (criteria.length) {
    const lengthPool = pool.filter((track) => inLength(track, criteria.length));
    if (lengthPool.length) pool = lengthPool;
    else missing.push(criteria.length.label);
  }
  if (!pool.length) {
    return {
      status: "picks",
      message: "Nothing in the catalog matches all of that yet.",
      suggestions,
    };
  }

  const tokens = tokensOf(text);
  const scoreOf = (track) => {
    const hay = norm(`${track.title || ""} ${track.artist || ""} ${track.album_name || ""}`);
    let score = Math.min(20, (Number(track.play_count) || 0) / 250);
    for (const token of tokens) if (mentions(hay, token)) score += 6;
    return score;
  };

  const chosen = [];
  const seen = new Set();
  const add = (track) => {
    if (!track || seen.has(track.id)) return;
    seen.add(track.id);
    chosen.push(track.id);
  };
  pinnedTracks.forEach(add);
  current
    .map((id) => byId.get(id))
    .filter((track) => track && pool.some((entry) => entry.id === track.id))
    .forEach(add);

  const ranked = pool
    .filter((track) => !seen.has(track.id))
    .map((track) => ({ track, score: scoreOf(track) }))
    .sort((a, b) => b.score - a.score);

  const target = Math.max(1, Math.min(size, pool.length + pinnedTracks.length));
  const perArtist = new Map();
  for (const { track } of ranked) {
    if (chosen.length >= target) break;
    const artist = norm(track.artist);
    const used = perArtist.get(artist) || 0;
    if (artist && used >= 2) continue;
    perArtist.set(artist, used + 1);
    add(track);
  }
  // Only when the catalog is too thin for two songs per artist does variety give way.
  for (const { track } of ranked) {
    if (chosen.length >= target) break;
    add(track);
  }

  const { title, description } = describe(criteria, chosen.length, missing);
  return {
    status: "ready",
    mix: { title, description, trackIds: chosen },
    coverage: missing.length ? "partial" : "full",
    missing,
    label: "Catalog mix",
  };
}