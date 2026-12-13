// Keep playable records (including audio URLs) out of the model payload.
const catalog = new WeakMap();
export function rememberArtistSongs(context, songs) {
  catalog.set(context, songs);
  return context;
}

export function artistQuestion(command) {
  if (/^(?:who(?: is|'s) (?:this(?: artist)?|she|he|this person)|tell me about (?:this artist|them|her|him))$/.test(command)) return "intro";
  if (/^(?:where (?:should|do) i start(?: with (?:them|her|him|this artist))?|(?:what are |show me |recommend )?(?:(?:their|her|his|this artist's) )?(?:top|best|most popular) (?:songs|tracks)|what should i listen to first)$/.test(command)) return "top";
  if (/^(?:(?:show me |what are )?(?:their |his |her )?(?:features|guest appearances)|what songs (?:are they|is she|is he) featured on)$/.test(command)) return "features";
  return null;
}

export function artistAnswer(context, intent) {
  if (!context || !intent) return null;
  const songs = catalog.get(context) || [];
  if (intent === "intro") {
    const bio = String(context.biography || context.history || "").trim();
    const intro = bio.match(/^.{1,360}?[.!?](?=\s|$)/s)?.[0] || (bio.length <= 360 ? bio : "");
    if (intro) return { text: intro, tracks: [] };
    return null;
  }
  const features = intent === "features";
  const candidates = features ? songs.filter(item => item.role === "appearance") : songs;
  if (!candidates.length) return null;
  const tracks = candidates.slice(0, 3).map(item => item.track);
  const titles = tracks.map(track => "“" + track.title + "”").join(", ");
  const ranked = context.catalogComplete && Number(tracks[0].play_count) > 0;
  const lead = features ? "You can hear " + context.name + " as a guest on "
    : ranked ? "By plays on Public, " + context.name + "’s top " + (tracks.length === 1 ? "track is " : "tracks are ")
    : "To get into " + context.name + ", try ";
  return { text: lead + titles + ".", tracks };
}
