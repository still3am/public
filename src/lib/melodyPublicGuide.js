export const PUBLIC_ONLY_REPLY = "I’m here for Public. Ask me about the app, a song in Public, or what you can do with your music here.";
export const PUBLIC_REPLY_SCHEMA = {
  type: "object",
  properties: {
    scope: { type: "string", enum: ["public", "outside"] },
    reply: { type: "string" },
  },
  required: ["scope", "reply"],
};

const GUIDE = [
  { name: "Playlists", terms: /\bplaylist|\bmix\b/, answer: "Open Library to find your playlists. You can ask MELODY to play a named playlist or add the current song to it. Public’s Mix tools help build a playlist idea from a description." },
  { name: "Queue and playback", terms: /\bqueue|\bup next\b|\bshuffle|\bautoplay|\brepeat|\bskip/, answer: "Open Now Playing and tap Queue to see what’s coming up. You can ask MELODY to pause, resume, skip, or queue a track. Use a song’s options to add it to the queue." },
  { name: "Lyrics", terms: /\blyrics?\b/, answer: "Open Now Playing and tap the lyrics control. A song needs lyrics available in Public for them to appear." },
  { name: "Saving songs and Library", terms: /\blibrary\b|\bsave(?:d|s|ing)?\b/, answer: "Use a song’s Save action, or ask MELODY to save the current song. Library brings together saved songs, playlists, and recent listening." },
  { name: "Sending songs and notifications", terms: /\bsend\b|\bshare\b|\bnotifications?\b/, answer: "Use Send to a friend in a song’s options, or ask MELODY to send the current song. Choose the listener, add an optional note, then tap Send. The song appears in that listener’s Public notifications." },
  { name: "Profile song", terms: /\bprofile song\b/, answer: "Play or find a song, then say “Make this my profile song.” MELODY shows a preview for you to apply. You can also change the song while editing your profile." },
  { name: "My Rotation", terms: /\brotations?\b/, answer: "My Rotation is a set of up to eight songs on your Public profile. You can edit the list on your profile or ask MELODY to add a song or move it to the top. Review the preview before applying it." },
  { name: "Profile FLOW", terms: /\bflow\b|\bprofile (?:colors?|background)\b/, answer: "FLOW is the moving color background on Public profiles. Open your profile’s color picker to customize and reorder up to five colors or use colors from your profile song’s cover." },
  { name: "Look and settings", terms: /\bappearance\b|\b(?:light|dark) mode\b|\bsettings\b/, answer: "Open Settings from your profile to find Appearance, PURE, song transitions, and profile privacy. The Appearance control changes how the app looks." },
  { name: "Equalizer", terms: /\bequalizer\b|\breduce vocals\b|\blouder\b/, answer: "Open the playing song’s options and choose Equalizer & sound. You can adjust ten frequency bands, choose a preset, lift quieter passages with Louder, or reduce centered vocals. Vocal reduction varies by recording." },
  { name: "PURE and song transitions", terms: /\bpure\b|\bcrossfade\b|\bgapless\b|\btransitions?\b/, answer: "PURE is Public’s automatic sound tuning. Find it in Settings under Listening & appearance. Crossfade and gapless options are on the Song transitions page." },
  { name: "Moments", terms: /\bmoments?\b/, answer: "Open Moments to browse posts and join the conversation in comments. When a post has a song attached, you can open or play the track from the post." },
  { name: "Identify a song", terms: /\bidentif\w*\b|\bshazam\b|\bnearby music\b/, answer: "Tap Identify a song in MELODY and allow microphone access. She listens to nearby music, then checks if the recording is available in Public. Keep the music audible while she listens." },
  { name: "Downloads", terms: /\bdownloads?\b|\boffline\b/, answer: "Use a song’s download action where available. Open Downloads to see what’s stored for offline listening on this device." },
  { name: "Search and catalog", terms: /\bsearch\b|\bfind\b|\bcatalog\b|\bavailable\b/, answer: "Search can find music and people in Public. For an exact song, tell MELODY its title and artist or search them together. Some recordings or versions may be unavailable." },
  { name: "Uploading and creator access", terms: /\bupload\w*\b|\bcreator\b|\bartist dashboard\b/, answer: "Eligible creators can open Upload music and choose their songs. Public reads available file details and shows one progress screen while preparing the batch. Your uploads shows the status. If you need creator access, check the Creator section in profile Settings." },
  { name: "Accounts and privacy", terms: /\baccounts?\b|\bprivacy\b|\bprivate profile\b|\bblock\w*\b/, answer: "Open profile Settings to manage privacy or add and switch accounts. MELODY uses the account currently active in Public. You can also open Support or Privacy from Settings." },
  { name: "MELODY’s memory", terms: /\bmemory\b|\bpreferences?\b|\bactivity learning\b/, answer: "MELODY uses saves and listening history to guide picks. Say “Remember I like live versions” to keep a preference on this device, or “What do you remember about me?” to review it. You can turn additional activity learning on or off." },
  { name: "Support", terms: /\bcopyright\b|\bsupport\b|\breport\b/, answer: "Open Support & copyright from profile Settings to get help or send a copyright request. You can also ask MELODY to open Support." },
];

export function publicGuideFor(question, page) {
  const text = String(question || "").toLowerCase();
  const selected = GUIDE.filter((topic) => topic.terms.test(text));
  const nearby = GUIDE.filter((topic) => !selected.includes(topic) && topic.terms.test((page?.name || "").toLowerCase()));
  return [...selected, ...nearby, ...GUIDE.filter((topic) => !selected.includes(topic) && !nearby.includes(topic))]
    .slice(0, 8).map(({ name, answer }) => name + " — " + answer);
}

export function localPublicGuide(command) {
  if (!/^(?:what|where|how)\b/.test(command)) return "";
  if (/\b(?:broken|not working|gone|missing|error|won.t|doesn.t|can.t)\b/i.test(command)) return "";
  const matches = GUIDE.filter((topic) => topic.terms.test(command));
  return matches.length === 1 ? matches[0].answer : "";
}

export function clearlyOutsidePublic(command) {
  if (/\b(?:public|music|song|artist|album|playlist|profile|library|melody|lyrics|track|moments?)\b/i.test(command)) return false;
  return /\b(?:weather forecast|what.s the weather|what is the weather|stock price|solve this equation|capital of|write (?:me )?(?:a recipe|an essay)|sports scores?)\b/i.test(command);
}
