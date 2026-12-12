// MELODY's voice runs on the browser's own speech engine: free, no key, no
// network round trip, and instant. The quality depends entirely on which of the
// installed voices we hand it, so rank them instead of taking the default.

const NATURAL = /natural|neural|enhanced|premium|siri|samantha|allison|ava|serena|karen|moira|tessa|aria|jenny|libby|sonia|michelle|google us english/i;
const SIGNATURE = /samantha|ava|aria|jenny|sonia|serena|allison|karen|moira|tessa|michelle|libby/i;
const ROBOTIC = /compact|espeak|festival|pico|zarvox|bells|trinoids|whisper|bad news|good news|jester|organ|cellos|bubbles|albert|fred/i;

const languageOf = (voice) => (voice.lang || "").toLowerCase().split("-")[0];

// The warmest voice the device already has for this language.
export function pickMelodyVoice(voices, locale = "en-US") {
  if (!voices?.length) return null;
  const language = String(locale).toLowerCase().split("-")[0];
  const same = voices.filter((voice) => languageOf(voice) === language);
  const pool = same.length ? same : voices.filter((voice) => languageOf(voice) === "en");
  if (!pool.length) return null;
  const score = (voice) => {
    let value = 0;
    if (NATURAL.test(voice.name)) value += 6;
    if (SIGNATURE.test(voice.name)) value += 3;
    if (ROBOTIC.test(voice.name)) value -= 8;
    if (voice.localService) value += 2;
    if (voice.default) value += 1;
    if (voice.lang?.toLowerCase() === locale.toLowerCase()) value += 3;
    return value;
  };
  return pool.slice().sort((a, b) => score(b) - score(a) || String(a.voiceURI || a.name).localeCompare(String(b.voiceURI || b.name)))[0];
}

// A touch slower and slightly lifted, which reads warmer than the flat default.
export const MELODY_TONE = { rate: 0.96, pitch: 1.03, volume: 1 };