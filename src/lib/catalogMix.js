// A local mix builder that respects verified catalog metadata. It reads nothing but the published catalog the studio already
// holds: no integration calls, no invented moods or metadata. It only honours
// what the catalog really records — genre, release year, track length, total
// runtime and the explicit flag — and says so honestly when a request asks for
// more than that.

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

// Spellings the catalog stores differently from how people type them.
const ALIASES = {
  "hip hop": "hip-hop",
  hiphop: "hip-hop",
  "r and b": "r&b",
  "r n b": "r&b",
  rnb: "r&b",
  "drum and bass": "drum & bass",
  "drum n bass": "drum & bass",
  dnb: "drum & bass",
  "lo fi": "lo-fi",
  lofi: "lo-fi",
  kpop: "k-pop",
  "k pop": "k-pop",
  jpop: "j-pop",
  "j pop": "j-pop",
  "afro beats": "afrobeats",
  "afro beat": "afrobeats",
  "dance hall": "dancehall",
  "alt rock": "alternative rock",
  "alt r&b": "alternative r&b",
  "singer songwriter": "singer/songwriter",
  "r&b soul": "r&b",
};

const playable = (rows, allowExplicit) =>
  (rows || []).filter(
    (track) => track?.id && track.is_published !== false && !track._private_audio && (allowExplicit || !track.explicit)
  );

const mentions = (haystack, needle) => !!needle && ` ${haystack} `.includes(` ${needle} `);

function trackGenres(track) {
  const tags = Array.isArray(track?.catalog_metadata?.genres) ? track.catalog_metadata.genres.slice(0, 8) : [];
  return [...new Set([track?.genre, ...tags]
    .filter(value => typeof value === "string")
    .map(value => value.trim())
    .filter(value => value && value !== "Other"))];
}

// A track can carry one display genre and several genres from its file tags.
export function catalogGenres(rows) {
  const names = new Map();
  for (const track of rows || []) {
    for (const genre of trackGenres(track)) {
      names.set(genre, (names.get(genre) || 0) + 1);
    }
  }
  return [...names.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count }));
}

// Artists and genres the catalog really carries, keyed by normalized name.
const artistIndex = (rows) => {
  const names = new Map();
  for (const track of rows || []) {
    const artist = String(track?.artist || "").trim();
    if (!artist) continue;
    names.set(norm(artist), artist);
  }
  return names;
};

const genreIndex = (rows) => new Map(catalogGenres(rows).map((entry) => [norm(entry.name), entry.name]));

const dedupe = (values) => [...new Set(values)];

// Words that only decorate a clause, never part of an artist's own name.
const FILLER = new Set([
  "a", "an", "the", "please", "music", "song", "songs", "track", "tracks", "mix", "playlist",
  "only", "too", "now", "for", "me", "some", "any", "as", "well", "and", "or", "by", "more",
]);

const trimClause = (value) => {
  const words = String(value || "").split(/\s+/).filter(Boolean);
  while (words.length > 1 && FILLER.has(words[words.length - 1].toLowerCase())) words.pop();
  return words.join(" ").trim();
};

// A clause names something exactly, or — when the words around it are only
// decoration — a catalog name it clearly contains. Partial spellings never match.
const resolveNames = (part, index) => {
  const key = norm(part);
  if (!key) return [];
  if (index.has(key)) return [index.get(key)];
  return [...index.keys()].filter((name) => mentions(key, name)).map((name) => index.get(name));
};

const splitParts = (chunk) =>
  String(chunk || "")
    .split(/\s*(?:,|&|\band\b|\bor\b|\bwith\b|\bplus\b)\s*/i)
    .map((part) => trimClause(part))
    .filter(Boolean);

// Negative clauses ("no pop", "without Mira", "R&B, no pop") are cut out of the
// request before anything positive is read, so an excluded genre can never come
// back as a request for it.
const NEGATIVE_CLAUSE = /\b(?:no|without|not|except|excluding|exclude|minus|skip)\b[^,.;!?]*/gi;

function splitExclusions(text) {
  const chunks = [];
  const positive = String(text || "").replace(NEGATIVE_CLAUSE, (whole) => {
    chunks.push(whole.replace(/^\s*(?:no|without|not|except|excluding|exclude|minus|skip)\b/i, ""));
    return " ";
  });
  return { positive, chunks };
}

const BY_CLAUSE = /\bby\s+([^,.;!?]+)/gi;
const MORE_CLAUSE = /\bmore\s+([^,.;!?]+)/gi;

export const eraLabel = (start) => (start >= 2000 ? `${start}s` : `${String(start).slice(2)}s`);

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

// Per-track length: how long each song is, never the length of the whole mix.
const UNDER = /\b(?:under|below|less than|shorter than|no more than|at most|up to)\s*(\d{1,2})\s*(?:min|mins|minute|minutes)\b/;
const OVER = /\b(?:over|above|more than|longer than|at least)\s*(\d{1,2})\s*(?:min|mins|minute|minutes)\b/;
const PER_TRACK_MINUTES = /\b(\d{1,2})\s*(?:min|mins|minute|minutes)\s*(?:songs?|tracks?)\b/;

const PER_TRACK_PHRASES = [
  /\b(?:under|below|less than|shorter than|no more than|at most|up to|over|above|more than|longer than|at least)\s*\d{1,2}\s*(?:min|mins|minute|minutes)\b/g,
  /\b\d{1,2}\s*(?:min|mins|minute|minutes)\s*(?:songs?|tracks?)\b/g,
  /\b(?:short|long)(?:er)?\s*(?:songs?|tracks?)\b/g,
];

export function parseLength(text) {
  let match = text.match(UNDER);
  if (match) return { max: Number(match[1]) * 60, label: `under ${match[1]} min` };
  match = text.match(OVER);
  if (match) return { min: Number(match[1]) * 60, label: `over ${match[1]} min` };
  match = text.match(PER_TRACK_MINUTES);
  if (match) return { max: Number(match[1]) * 60, label: `under ${match[1]} min` };
  if (/\bshort(?:er)?\s*(?:songs?|tracks?)?\b/.test(text)) return { max: 180, label: "short songs" };
  if (/\blong(?:er)?\s*(?:songs?|tracks?)?\b/.test(text)) return { min: 300, label: "long songs" };
  return null;
}

// Total runtime: "45 minutes of 90s R&B", "1 hour", "30-minute mix", "make it
// 20 minutes". Per-track phrases are removed first so they never read as a
// target runtime.
export function parseRuntime(text) {
  let cleaned = text;
  for (const pattern of PER_TRACK_PHRASES) cleaned = cleaned.replace(pattern, " ");
  let match = cleaned.match(/\b(\d{1,2})\s*[- ]?\s*(?:hour|hours|hr|hrs)\b/);
  if (match && Number(match[1])) return { seconds: Number(match[1]) * 3600, label: `${Number(match[1])} hr` };
  if (/\b(?:half an hour|half hour)\b/.test(cleaned)) return { seconds: 1800, label: "30 min" };
  match = cleaned.match(/\b(\d{1,3})\s*[- ]?\s*(?:min|mins|minute|minutes)\b/);
  if (match) {
    const minutes = Number(match[1]);
    if (minutes >= 5 && minutes <= 600) return { seconds: minutes * 60, label: `${minutes} min` };
  }
  return null;
}

// What the catalog can actually answer: genres it carries, a decade, a total
// runtime, a per-track length and a clean-only request. Anything else is left
// for the quick picks.
export function parseMixRequest(text, rows) {
  const raw = String(text || "");
  const phrase = norm(raw);
  const genres = catalogGenres(rows);
  const byKey = new Map();
  for (const { name } of genres) byKey.set(norm(name), name);
  for (const [alias, target] of Object.entries(ALIASES)) {
    const genre = genres.find((entry) => norm(entry.name) === norm(target));
    if (genre) byKey.set(norm(alias), genre.name);
  }

  const { positive, chunks } = splitExclusions(raw);
  const positivePhrase = norm(positive);

  const matched = [];
  for (const [key, name] of byKey) {
    if (mentions(positivePhrase, key) && !matched.includes(name)) matched.push(name);
  }

  const artists = artistIndex(rows);
  const genresByName = genreIndex(rows);

  // "songs by Mira", "more Mira" — an artist is only ever an exact catalog name.
  const named = [];
  const unknown = [];
  for (const match of positive.matchAll(BY_CLAUSE)) {
    for (const part of splitParts(match[1])) {
      const found = resolveNames(part, artists);
      if (found.length) named.push(...found);
      else if (norm(part).split(" ").length <= 4) unknown.push(part);
    }
  }
  for (const match of positive.matchAll(MORE_CLAUSE)) {
    for (const part of splitParts(match[1])) named.push(...resolveNames(part, artists));
  }

  // Exclusions resolve to real genres and artists; anything else is nothing to
  // exclude, so it is quietly ignored.
  const excludeGenres = [];
  const excludeArtists = [];
  for (const chunk of chunks) {
    for (const part of splitParts(chunk.split(/[,.;!?]/)[0])) {
      excludeGenres.push(...resolveNames(part, genresByName));
      excludeArtists.push(...resolveNames(part, artists));
    }
  }

  return {
    genres: matched,
    artists: dedupe(named),
    excludeGenres: dedupe(excludeGenres),
    excludeArtists: dedupe(excludeArtists),
    unknownArtists: dedupe(unknown),
    era: parseEra(positivePhrase),
    length: parseLength(positivePhrase),
    runtime: parseRuntime(positivePhrase),
    clean: /\bclean\b|\bno explicit\b|\bfamily friendly\b/.test(phrase),
    moods: ['mellow','dreamy','smooth','chill','upbeat','instrumental','acoustic','energetic','danceable'].filter(cue=>mentions(positivePhrase,cue)),
    pace: /\b(fast|uptempo|up tempo)\b/.test(positivePhrase) ? 1 : /\b(slow|downtempo|down tempo)\b/.test(positivePhrase) ? -1 : 0,
  };
}

const EMPTY_CRITERIA = () => ({
  genres: [],
  artists: [],
  excludeGenres: [],
  excludeArtists: [],
  unknownArtists: [],
  era: null,
  length: null,
  runtime: null,
  clean: false, moods: [], pace: 0,
});

const hasCriteria = (criteria) =>
  !!(
    criteria &&
    (criteria.genres.length ||
      criteria.artists.length ||
      criteria.excludeGenres.length ||
      criteria.excludeArtists.length ||
      criteria.era ||
      criteria.length ||
      criteria.runtime ||
      criteria.clean || criteria.moods?.length || criteria.pace)
  );

// A request arrives as a sequence — the original prompt, then every refinement
// in order. Each step overrides only the dimension it names, so a new era,
// genre, artist or runtime replaces the old value while everything else carries
// over. A name can never be both asked for and excluded: the latest mention wins.
export function foldMixRequest(steps, rows) {
  const criteria = EMPTY_CRITERIA();
  for (const step of steps || []) {
    if (!step) continue;
    const parsed = parseMixRequest(step, rows);

    if (parsed.genres.length) {
      criteria.excludeGenres = criteria.excludeGenres.filter((name) => !parsed.genres.includes(name));
      criteria.genres = parsed.genres.filter((name) => !parsed.excludeGenres.includes(name));
    }
    if (parsed.excludeGenres.length) {
      criteria.excludeGenres = parsed.excludeGenres;
      criteria.genres = criteria.genres.filter((name) => !parsed.excludeGenres.includes(name));
    }
    if (parsed.artists.length) {
      criteria.excludeArtists = criteria.excludeArtists.filter((name) => !parsed.artists.includes(name));
      criteria.artists = parsed.artists.filter((name) => !parsed.excludeArtists.includes(name));
      criteria.unknownArtists = parsed.unknownArtists;
    } else if (parsed.unknownArtists.length) {
      criteria.unknownArtists = parsed.unknownArtists;
    }
    if (parsed.excludeArtists.length) {
      criteria.excludeArtists = parsed.excludeArtists;
      criteria.artists = criteria.artists.filter((name) => !parsed.excludeArtists.includes(name));
    }

    if (parsed.era) criteria.era = parsed.era;
    if (parsed.length) criteria.length = parsed.length;
    if (parsed.runtime) criteria.runtime = parsed.runtime;
    if (parsed.clean) criteria.clean = true;
    if (parsed.moods.length) criteria.moods = parsed.moods;
    if (parsed.pace) criteria.pace = parsed.pace;
  }
  return criteria;
}

const decadeOf = (year) => Math.floor(year / 10) * 10;

export function formatRuntime(seconds) {
  const total = Math.max(0, Math.round((Number(seconds) || 0) / 60));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return minutes ? `${hours} hr ${minutes} min` : `${hours} hr`;
}

// Concise picks built from what is really in the catalog.
export function quickPicks(rows) {
  const list = rows || [];
  const genres = catalogGenres(list).slice(0, 2).map((entry) => entry.name);
  const decades = new Map();
  for (const track of list) {
    const year = Number(track?.release_year);
    if (!year) continue;
    const decade = decadeOf(year);
    decades.set(decade, (decades.get(decade) || 0) + 1);
  }
  const eras = [...decades.entries()]
    .sort((a, b) => b[1] - a[1] || b[0] - a[0])
    .slice(0, 1)
    .map(([decade]) => eraLabel(decade));
  // Runtime picks only when the catalog really has durations to work with.
  const totalSeconds = list.reduce((sum, track) => sum + (Number(track?.duration_seconds) || 0), 0);
  const runtimes = [];
  if (totalSeconds >= 3600) runtimes.push("1-hour mix");
  if (totalSeconds >= 1800) runtimes.push("30-minute mix");
  const lengths = [];
  if (list.some((track) => track.duration_seconds > 0 && track.duration_seconds < 180)) lengths.push("Short songs");
  else if (list.some((track) => track.duration_seconds >= 300)) lengths.push("Long songs");
  return [...genres, ...eras, ...runtimes, ...lengths].slice(0, 6);
}

const titleCase = (value) =>
  value
    .split(" ")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const secondsOf = (track) => Number(track?.duration_seconds) || 0;

function describe(criteria, tracks) {
  const bits = [];
  if (criteria.era) bits.push(criteria.era.label);
  if (criteria.genres.length) bits.push(criteria.genres.join(" & "));
  if (criteria.clean) bits.push("clean");
  if (criteria.moods?.length) bits.push(criteria.moods.join(" & "));
  if (criteria.pace) bits.push(criteria.pace>0?"uptempo":"downtempo");
  if (criteria.length) bits.push(criteria.length.label);
  const artistPart = criteria.artists.length ? `by ${criteria.artists.join(" & ")}` : "";
  const head = titleCase(bits.join(" "));
  const title = head
    ? [head, artistPart].filter(Boolean).join(" ")
    : criteria.artists.join(" & ") || "New mix";
  const total = tracks.reduce((sum, track) => sum + secondsOf(track), 0);
  const runtime = criteria.runtime
    ? ` · ${formatRuntime(total)} of ${formatRuntime(criteria.runtime.seconds)}`
    : total
      ? ` · ${formatRuntime(total)}`
      : "";
  const excluded = [
    ...criteria.excludeGenres.map((name) => `no ${name}`),
    ...criteria.excludeArtists.map((name) => `no ${name}`),
  ];
  const summaryBits = [...bits, artistPart, ...excluded].filter(Boolean);
  const count = tracks.length;
  const summary =
    `${count} ${count === 1 ? "song" : "songs"}${runtime}` +
    (summaryBits.length ? ` · ${summaryBits.join(" · ")}` : "");
  return { title: title.slice(0, 60), description: `${summary}.`.slice(0, 240) };
}

const inEra = (track, era) => {
  const year = Number(track.release_year);
  return !!year && year >= era.start && year <= era.end;
};

const inLength = (track, length) => {
  const seconds = secondsOf(track);
  if (!seconds) return false;
  if (length.max && seconds >= length.max) return false;
  if (length.min && seconds < length.min) return false;
  return true;
};

const scopeLabel = (criteria) => {
  const bits = [];
  if (criteria.era) bits.push(criteria.era.label);
  if (criteria.genres.length) bits.push(criteria.genres.join(" or "));
  if (criteria.artists.length) bits.push(`by ${criteria.artists.join(" or ")}`);
  return bits.join(" ") || "catalog music";
};

const scopePrefix = (criteria) => {
  const bits = [];
  if (criteria.era) bits.push(criteria.era.label);
  if (criteria.genres.length) bits.push(criteria.genres.join(" or "));
  return bits.length ? `${bits.join(" ")} ` : "";
};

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
  allowAny = false,
  rankScore = () => 0,
  allowPrivateAudio = false,
}) {
  const available = allowPrivateAudio ? (rows||[]).filter(track=>track?.id&&track.is_published!==false&&(user?.show_explicit===true||!track.explicit)) : playable(rows, user?.show_explicit === true);
  const suggestions = quickPicks(available);

  if (!available.length) {
    return { status: "picks", message: "The catalog has nothing to build from yet.", suggestions: [] };
  }

  const criteria = foldMixRequest([prompt, ...(constraints || []), instruction], available);
  const instructionStep = instruction ? parseMixRequest(instruction, available) : null;

  // A refinement the catalog cannot act on leaves the mix exactly as it is.
  if (instruction && !hasCriteria(instructionStep) && !instructionStep.unknownArtists.length) {
    return {
      status: "picks",
      message: current.length
        ? "The catalog can only filter genre, artist, era, runtime and song length, so this mix is unchanged."
        : "That request needs a genre, an artist, an era, a runtime or a song length the catalog can match.",
      suggestions,
    };
  }

  // An artist the catalog has never carried is named, never turned into a guess.
  if (!criteria.artists.length && criteria.unknownArtists.length) {
    return {
      status: "picks",
      message: `The catalog has no artist called “${criteria.unknownArtists[0]}” yet. Try a genre, an era or a runtime instead.`,
      suggestions,
    };
  }

  if (!hasCriteria(criteria) && !allowAny) {
    return {
      status: "picks",
      message: current.length
        ? "The catalog can only filter genre, artist, era, runtime and song length, so this mix is unchanged."
        : "That request needs a genre, an artist, an era, a runtime or a song length the catalog can match.",
      suggestions,
    };
  }

  const byId = new Map(available.map((track) => [track.id, track]));
  const pinnedTracks = (pinned || []).map((id) => byId.get(id)).filter(Boolean);
  const artistNames = criteria.artists.map(norm);
  const excludedGenreKeys = new Set(criteria.excludeGenres.map(norm));
  const excludedArtistKeys = new Set(criteria.excludeArtists.map(norm));

  // A pinned song the request rules out can never be dropped silently, and
  // nothing else may be bent to make it work: the draft stays and the conflict
  // is explained.
  if (criteria.clean) {
    const offender = pinnedTracks.find((track) => track.explicit);
    if (offender) {
      return {
        status: "conflict",
        message: `“${offender.title}” is explicit, so it can’t sit in a clean mix. Unpin it, or ask for a mix without clean.`,
        suggestions: [],
      };
    }
  }
  const excludedGenre = (track) => trackGenres(track).find(genre => excludedGenreKeys.has(norm(genre)));
  const requestedGenreKeys = new Set(criteria.genres.map(norm));
  const hasRequestedGenre = (track) => trackGenres(track).some(genre => requestedGenreKeys.has(norm(genre)));
  const bannedPin = pinnedTracks.find(track => excludedGenre(track) || excludedArtistKeys.has(norm(track.artist)));
  if (bannedPin) {
    const reason = excludedArtistKeys.has(norm(bannedPin.artist)) ? `by ${bannedPin.artist}` : excludedGenre(bannedPin);
    return {
      status: "conflict",
      message: `“${bannedPin.title}” is ${reason}, which this mix leaves out. Unpin it, or drop the exclusion.`,
      suggestions: [],
    };
  }

  const hasSound = track => {
    const tags=norm([track.description,...trackGenres(track)].filter(Boolean).join(' '));
    if(criteria.moods?.length&&!criteria.moods.every(cue=>mentions(tags,cue)))return false;
    const bpm=Number(track.bpm);
    if(criteria.pace&&!(bpm>0&&(criteria.pace>0?bpm>=120:bpm<=95)))return false;
    return true;
  };
  const matches = (track) => {
    if(!hasSound(track))return false;
    if (criteria.genres.length && !hasRequestedGenre(track)) return false;
    if (artistNames.length && !artistNames.includes(norm(track.artist))) return false;
    if (excludedGenre(track)) return false;
    if (excludedArtistKeys.has(norm(track.artist))) return false;
    if (criteria.clean && track.explicit) return false;
    if (criteria.era && !inEra(track, criteria.era)) return false;
    if (criteria.length && !inLength(track, criteria.length)) return false;
    return true;
  };

  // Hard filters, checked one dimension at a time so nothing requested is ever
  // quietly widened away to fill the mix.
  let pool = available.filter(hasSound);
  if(!pool.length)return {status:'picks',message:'No songs have verified metadata matching that sound yet. Try a genre or artist.',suggestions};
  if (criteria.genres.length) {
    pool = pool.filter((track) => hasRequestedGenre(track));
    if (!pool.length) {
      return { status: "picks", message: `The catalog has no ${criteria.genres.join(" or ")} tracks yet.`, suggestions };
    }
  }
  if (criteria.era) {
    pool = pool.filter((track) => inEra(track, criteria.era));
    if (!pool.length) {
      return {
        status: "picks",
        message: `The catalog has no ${criteria.era.label} ${criteria.genres.join(" or ")} tracks yet.`.replace(/\s+/g, " "),
        suggestions,
      };
    }
  }
  if (criteria.length) {
    pool = pool.filter((track) => inLength(track, criteria.length));
    if (!pool.length) {
      return {
        status: "picks",
        message: `The catalog has no ${criteria.length.label} ${scopeLabel(criteria)} songs yet.`.replace(/\s+/g, " "),
        suggestions,
      };
    }
  }
  if (criteria.clean) {
    pool = pool.filter((track) => !track.explicit);
    if (!pool.length) {
      return {
        status: "picks",
        message: `Every ${scopeLabel(criteria)} song in the catalog is explicit, so there is no clean mix.`.replace(/\s+/g, " "),
        suggestions,
      };
    }
  }
  if (artistNames.length) {
    pool = pool.filter((track) => artistNames.includes(norm(track.artist)));
    if (!pool.length) {
      return {
        status: "picks",
        message: `The catalog has no ${scopePrefix(criteria)}music by ${criteria.artists.join(" or ")} yet.`.replace(/\s+/g, " "),
        suggestions,
      };
    }
  }
  // Exclusions are strict for every candidate the engine picks itself.
  if (excludedGenreKeys.size) {
    pool = pool.filter((track) => !excludedGenre(track));
    if (!pool.length) {
      return {
        status: "picks",
        message: `Everything matching that is ${criteria.excludeGenres.join(" or ")}, which this mix leaves out.`.replace(/\s+/g, " "),
        suggestions,
      };
    }
  }
  if (excludedArtistKeys.size) {
    pool = pool.filter((track) => !excludedArtistKeys.has(norm(track.artist)));
    if (!pool.length) {
      return {
        status: "picks",
        message: `Every song matching that is by ${criteria.excludeArtists.join(" or ")}, which this mix leaves out.`.replace(/\s+/g, " "),
        suggestions,
      };
    }
  }

  const chosen = [];
  const chosenTracks = [];
  const seenIds = new Set();
  const seenNames = new Set();
  const artistCounts = new Map();
  const notes = [];
  // A mix aimed at named artists is allowed to repeat them; anything else keeps
  // the usual two-per-artist variety.
  const artistCap = criteria.artists.length ? Number.POSITIVE_INFINITY : 2;

  const nameKey = (track) => `${norm(track.title)}|${norm(track.artist)}`;

  // Pinned and current songs are the listener's own choice, so they are added
  // without the duplicate-title check; new picks below must respect it.
  const take = (track, strictNames) => {
    if (!track || seenIds.has(track.id)) return false;
    const key = nameKey(track);
    if (strictNames && key !== "|" && seenNames.has(key)) return false;
    seenIds.add(track.id);
    if (key !== "|") seenNames.add(key);
    chosen.push(track.id);
    chosenTracks.push(track);
    const artist = norm(track.artist);
    if (artist) artistCounts.set(artist, (artistCounts.get(artist) || 0) + 1);
    return true;
  };

  const totalSeconds = () => chosenTracks.reduce((sum, track) => sum + secondsOf(track), 0);

  pinnedTracks.forEach((track) => take(track, false));

  // Current songs stay only while they still match the request, and — when a
  // runtime is set — while there is room for them inside it.
  const keptCurrent = [];
  const droppedForFilter = [];
  const droppedForRoom = [];
  for (const id of current || []) {
    const track = byId.get(id);
    if (!track || seenIds.has(track.id)) continue;
    if (!matches(track)) {
      droppedForFilter.push(id);
      continue;
    }
    if (criteria.runtime && secondsOf(track) && totalSeconds() + secondsOf(track) > criteria.runtime.seconds + 60) {
      droppedForRoom.push(id);
      continue;
    }
    if (take(track, false)) keptCurrent.push(track.id);
  }

  // Rank verified descriptive metadata before popularity. Tempo is a pacing
  // signal only, so it does not stand in for mood or energy.
  const preference = norm(splitExclusions(instruction || prompt).positive);
  const cues = ["mellow", "dreamy", "smooth", "chill", "upbeat", "instrumental", "acoustic", "energetic", "danceable"];
  const requestedCues = cues.filter((cue) => mentions(preference, cue));
  const pace = /\b(fast|uptempo|up tempo)\b/.test(preference) ? 1
    : /\b(slow|downtempo|down tempo)\b/.test(preference) ? -1 : 0;
  const score = (track) => {
    const tags = norm([track.description, ...trackGenres(track)].filter(Boolean).join(" "));
    const bpm = Number(track.bpm);
    const tempoMatch = bpm > 0 && ((pace === 1 && bpm >= 120) || (pace === -1 && bpm <= 95));
    return requestedCues.filter((cue) => mentions(tags, cue)).length * 2 + Number(tempoMatch);
  };
  const scores = new Map(pool.map((track) => [track.id, score(track)]));
  const ranked = pool
    .filter((track) => !seenIds.has(track.id))
    .sort(
      (a, b) =>
        scores.get(b.id) - scores.get(a.id) ||
        rankScore(b) - rankScore(a) ||
        (Number(b.play_count) || 0) - (Number(a.play_count) || 0) ||
        String(a.title || "").localeCompare(String(b.title || "")) ||
        String(a.id).localeCompare(String(b.id))
    );

  if (criteria.runtime) {
    const target = criteria.runtime.seconds;
    // A song's own tail is the only slack allowed, so the mix lands close to
    // the target instead of overshooting it.
    const tolerance = 90;
    let total = totalSeconds();

    const fill = (ignoreArtistCap) => {
      for (const track of ranked) {
        if (chosen.length >= 60) return;
        if (seenIds.has(track.id)) continue;
        const seconds = secondsOf(track);
        // Without a known duration a song cannot be counted towards a runtime.
        if (!seconds) continue;
        if (total + seconds > target + tolerance) continue;
        const artist = norm(track.artist);
        if (!ignoreArtistCap && artist && (artistCounts.get(artist) || 0) >= artistCap) continue;
        if (take(track, true)) total += seconds;
      }
    };
    fill(false);
    if (total < target - tolerance) fill(true);

    const built = totalSeconds();
    if (built > target + tolerance) {
      notes.push(`The pinned songs already run ${formatRuntime(built)}, past the ${formatRuntime(target)} asked for.`);
    } else if (target - built > tolerance) {
      notes.push(
        `The catalog only holds ${formatRuntime(built)} of ${scopeLabel(criteria)}, so this mix is ${formatRuntime(
          target - built
        )} short of ${formatRuntime(target)}.`
      );
    }
  } else {
    const target = Math.max(1, Math.min(size, pool.length + pinnedTracks.length));
    const fill = (ignoreArtistCap) => {
      for (const track of ranked) {
        if (chosen.length >= target) return;
        if (seenIds.has(track.id)) continue;
        const artist = norm(track.artist);
        if (!ignoreArtistCap && artist && (artistCounts.get(artist) || 0) >= artistCap) continue;
        take(track, true);
      }
    };
    fill(false);
    // Only when the catalog is too thin for two songs per artist does variety give way.
    fill(true);
  }

  if (chosen.length === 0) {
    return { status: "picks", message: "Nothing in the catalog matches all of that yet.", suggestions };
  }

  // Pinned songs the request would otherwise exclude stay, and say so.
  const outside = pinnedTracks.filter((track) => !matches(track));
  if (outside.length) {
    const names = outside.map((track) => `“${track.title}”`).join(", ");
    notes.push(`${names} ${outside.length === 1 ? "is" : "are"} pinned, so ${outside.length === 1 ? "it stays" : "they stay"} outside the request.`);
  }
  if (criteria.unknownArtists.length && criteria.artists.length) {
    notes.push(
      `The catalog has no artist called “${criteria.unknownArtists[0]}”, so only ${criteria.artists.join(" or ")} was used.`
    );
  }
  if (droppedForFilter.length) notes.push("Earlier songs that didn’t match the new request were left out.");
  if (droppedForRoom.length) notes.push("Earlier songs that didn’t fit the new runtime were left out.");

  const { title, description } = describe(criteria, chosenTracks);
  return {
    status: "ready",
    mix: { title, description, trackIds: chosen },
    coverage: notes.length ? "partial" : "full",
    note: notes.join(" "),
    runtimeSeconds: totalSeconds(),
    targetSeconds: criteria.runtime ? criteria.runtime.seconds : 0,
    keptCurrent,
  };
}