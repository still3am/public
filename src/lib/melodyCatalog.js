export function melodyName(value) {
  return String(value || "").normalize("NFKD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function melodyTrackFactsRequest(command) {
  if (/^(?:when (?:did|was) .+ (?:come out|released)|what year (?:did|was) .+ (?:come out|released)|release date (?:of|for) .+)$/.test(command)) return "release";
  if (/^(?:what|which) album (?:is|was) .+ (?:on|from)$/.test(command)) return "album";
  if (/^what genre is (?:this|that|the current)(?: (?:song|track))?$/.test(command)) return "genre";
  if (/^how long is (?:this|that|the current)(?: (?:song|track))?$/.test(command)) return "duration";
  return null;
}

export function exactMelodyTracks(catalog, request) {
  const query = melodyName(request);
  if (!query) return [];
  const separator = query.lastIndexOf(" by ");
  const title = separator < 0 ? query : query.slice(0, separator);
  const artist = separator < 0 ? "" : query.slice(separator + 4);
  return catalog.filter((track) => {
    const name = melodyName(track.title);
    if (name === query) return true;
    if (!artist || name !== title) return false;
    return [track.artist, track.uploader_name, track.album_artist]
      .map(melodyName).includes(artist);
  });
}

export function melodyPlaylist(rows, name) {
  const normalized = melodyName(name);
  return normalized ? rows.filter((row) => melodyName(row.name) === normalized) : [];
}

const MOODS = [
  { words: /\b(?:mellow|chill|relax|calm|slow|slower|quiet)\b/, genres: /soul|jazz|ambient|acoustic|lo fi|r b/, tempo: [50, 105] },
  { words: /\b(?:upbeat|faster|fast|workout|dance|energy)\b/, genres: /dance|house|electronic|funk|disco/, tempo: [108, 190] },
];

export function basicMelodyPicks(catalog, { request, reference = undefined, taste, savedIds, relatedArtists = [], limit = 4 }) {
  const query = melodyName(request);
  const mood = MOODS.find((entry) => entry.words.test(query));
  const similar = /^more like /.test(query) && Boolean(reference?.id);
  const preferredGenres = (taste?.genres || []).map(melodyName).filter(Boolean);
  const preferredArtists = (taste?.artists || []).map(melodyName).filter(Boolean);
  const referenceGenre = melodyName(reference?.genre);
  const referenceArtist = melodyName(reference?.artist || reference?.uploader_name);
  const candidateQuery = query.replace(/^(?:please )?(?:(?:can|could|would) you )?(?:play|find|queue|recommend|suggest|search for|look up) +/, "");
  const wantsDiscovery = Boolean(mood) || /\b(?:something|more like|mix|songs|tracks|music|playlist)\b/.test(query);
  const related = new Set(relatedArtists.map(melodyName).filter(Boolean));
  const ranked = [];
  for (const track of catalog) {
    const title = melodyName(track.title);
    const artist = melodyName(track.artist || track.uploader_name);
    const genre = melodyName(track.genre);
    const tempo = Number(track.bpm);
    const named = candidateQuery.length >= 2 && (title.includes(candidateQuery) || artist.includes(candidateQuery));
    const namedArtist = /\b(?:by|from) +(.+)$/.exec(candidateQuery)?.[1];
    if (namedArtist && !artist.includes(namedArtist)) continue;
    if (!wantsDiscovery && !named) continue;
    const similarGenre = referenceGenre && referenceGenre !== "other" && genre === referenceGenre;
    const similarArtist = referenceArtist && artist === referenceArtist;
    const communityMatch = related.has(artist);
    if (similar && !similarGenre && !similarArtist && !communityMatch) continue;
    const referenceTempo = Number(reference?.bpm);
    const slower = /\bslower\b/.test(query) && referenceTempo > 0;
    const faster = /\bfaster\b/.test(query) && referenceTempo > 0;
    if (tempo > 0 && ((slower && tempo >= referenceTempo) || (faster && tempo <= referenceTempo))) continue;
    const explicitGenre = genre.length >= 3 && (" " + query + " ").includes(" " + genre + " ");
    const score = (named ? 26 : 0) + (explicitGenre ? 18 : 0)
      + (mood?.genres.test(genre) ? 10 : 0)
      + (mood && tempo >= mood.tempo[0] && tempo <= mood.tempo[1] ? 12 : 0)
      + (similarGenre ? (similar ? 22 : 9) : 0)
      + (communityMatch ? 18 : 0)
      + ((slower || faster) && tempo > 0 ? 18 : 0)
      + (similarArtist ? (similar ? 28 : 5) : 0)
      + (preferredGenres.includes(genre) ? 5 : 0)
      + (preferredArtists.includes(artist) ? 5 : 0)
      + (savedIds?.has(track.id) ? 2 : 0)
      + Math.min(3, Math.max(0, Number(track.play_count) || 0) / 250);
    ranked.push({ track, score });
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, limit).map(({ track }) => track);
}

export function melodyPlayIntent(command) {
  if (/^(?:surprise me|your (?:pick|choice)|you (?:choose|pick|decide)|(?:pick|choose)(?: me)? (?:something|a song|a track|one)|play (?:music|whatever(?: you (?:want|like|choose))?|anything|something(?: you (?:like|choose))?|your (?:pick|choice)|(?:a |any |a random |me a )?(?:song|track)|something random))(?: for me)?$/.test(command)) return { choice: true };
  if (!command.startsWith("play ")) return {};
  const query = command.slice(5).replace(/ next$/, "");
  const artist = /^(?:something|anything|music|songs?|tracks?|a song|a track|any song|me something) (?:by|from) (.+)$/.exec(query)?.[1];
  if (artist) return { artist };
  return { query: query.replace(/^(?:me |the song |the track )/, "").replace(/ for me$/, "") };
}

export function melodyChoice(rows, taste, savedIds, random = Math.random) {
  const pool = basicMelodyPicks(rows, { request: "play something", taste, savedIds, limit: 12 });
  if (!pool.length) return [];
  // Vary the opening track while favoring the strongest taste matches.
  const first = pool.splice(Math.floor(random() ** 2 * pool.length), 1);
  return first.concat(pool.slice(0, 3));
}

export const melodyFavorite = {
  title: "Love Me JeJe", artist: "Tems",
  reason: "I love how the beat keeps moving while Tems sounds like she has all the time in the world.",
};

export function favoriteSongIntent(command, previous = "") {
  const ask = melodyName(command).replace(/^what s /, "what is ").replace(/favourite/g, "favorite");
  if (previous.includes(melodyFavorite.title) && /^(?:why|why that one|why do you like it|why is it your favorite)$/.test(ask)) return "why";
  if (/^why do you (?:like|love) your favorite song$/.test(ask)) return "why";
  if (/^(?:what song do you (?:love|like) (?:the )?most|what is (?:your|melody s) (?:all time )?(?:favorite|fav) (?:song|track)(?: of all time| on public)?|(?:tell me |show me )?your favorite (?:song|track)|do you have a favorite (?:song|track))$/.test(ask)) return "ask";
  if (/^(?:play|queue) (?:me )?(?:your|melody s) (?:all time )?(?:favorite|fav)(?: song| track)?(?: for me| next)?$/.test(ask)) return ask.startsWith("queue") || ask.endsWith(" next") ? "queue" : "play";
  return null;
}
