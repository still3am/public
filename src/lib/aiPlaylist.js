import {generateLocalMix} from './localMix.js';
import { base44 } from "@/api/base44Client";

// Mix generation is grounded in the real catalogue: the model only ever sees
// playable PUBLIC releases and may only answer with their ids. Every id that
// comes back is checked against that same set before it reaches the draft.

const STOP = new Set(
  "a an the and or of for with without to in on at by from that this these those some any all more most very just really please make create build playlist mix song songs track tracks music vibe vibes feel feels like want wants need needs no not about into over under it is are be as my me i we you".split(" ")
);

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    track_ids: { type: "array", items: { type: "string" } },
  },
  required: ["title", "description", "track_ids"],
};

const tokensOf = (text) =>
  [...new Set(String(text || "").toLowerCase().split(/[^a-z0-9']+/).filter((word) => word.length > 2 && !STOP.has(word)))];

// Only published releases the player can actually open.
export function playableTracks(rows, { allowExplicit = true, allowPrivateAudio = false } = {}) {
  return (rows || []).filter(
    (track) => track?.id && track.is_published !== false && (allowPrivateAudio || !track._private_audio) && (allowExplicit || !track.explicit)
  );
}

// Match duplicate catalog entries even when their release IDs differ.
export function mixSongKey(track) {
  if (!track?.title || !track?.artist) return "";
  const normalize = (value) => value.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const title = track.title.replace(/\s*\((?:feat\.?|ft\.?|featuring)\s+[^)]+\)\s*$/iu, "");
  return `${normalize(title)}|${normalize(track.artist)}`;
}

const taggedGenres = (track) => Array.isArray(track.catalog_metadata?.genres)
  ? track.catalog_metadata.genres.slice(0, 8).filter(genre => typeof genre === "string" && /^[\p{L}\p{N} &/'’.-]{1,40}$/u.test(genre))
  : [];

function relevance(track, tokens, phrase) {
  const hay = `${track.title || ""} ${track.artist || ""} ${track.genre || ""} ${track.album_name || ""} ${track.description || ""} ${taggedGenres(track).join(" ")}`.toLowerCase();
  let score = 0;
  for (const token of tokens) if (hay.includes(token)) score += token.length > 4 ? 3 : 2;
  if (track.genre && phrase.includes(String(track.genre).toLowerCase())) score += 6;
  score += Math.min(4, (track.play_count || 0) / 250);
  return score;
}

// A relevance-ordered, artist-varied shortlist keeps the prompt small and the
// answer close to what was asked for.
export function shortlist(rows, prompt, limit = 140) {
  const tokens = tokensOf(prompt);
  const phrase = String(prompt || "").toLowerCase();
  const ranked = rows
    .map((track) => ({ track, score: relevance(track, tokens, phrase) }))
    .sort((a, b) => b.score - a.score);
  const picked = [];
  const seen = new Set();
  const perArtist = new Map();
  for (const row of ranked) {
    if (picked.length >= limit) break;
    if (seen.has(row.track.id)) continue;
    const artist = String(row.track.artist || "").toLowerCase();
    if (artist && (perArtist.get(artist) || 0) >= 3 && row.score < 8) continue;
    seen.add(row.track.id);
    picked.push(row.track);
    perArtist.set(artist, (perArtist.get(artist) || 0) + 1);
  }
  return picked;
}

const lineOf = (track) =>
  `${track.id} | ${track.title || "Untitled"} | ${track.artist || "Unknown"} | ${track.genre || "Other"} | ${
    track.release_year || ""
  } | ${Math.round((track.duration_seconds || 0) / 60)}m | ${track.bpm > 0 ? track.bpm : ""} | ${taggedGenres(track).join(", ")}`;

function cleanText(value, max) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function parseResult(result) {
  if (result && typeof result === "object") return result;
  if (typeof result === "string") {
    try {
      return JSON.parse(result);
    } catch {
      return {};
    }
  }
  return {};
}

export async function generateCloudMix({
  prompt,
  rows,
  user,
  size = 16,
  pinned = [],
  constraints = [],
  current = [],
  instruction = "",
  allowPrivateAudio = false,
}) {
  const available = playableTracks(rows, { allowExplicit: user?.show_explicit === true, allowPrivateAudio });
  if (!available.length) throw Object.assign(new Error("catalog"), { code: "catalog" });

  const byId = new Map(available.map((track) => [track.id, track]));
  const pinnedTracks = pinned.map((id) => byId.get(id)).filter(Boolean);
  const base = shortlist(available, `${prompt} ${instruction}`.trim());
  const candidates = [...pinnedTracks, ...base.filter((track) => !pinned.includes(track.id))].slice(0, 160);

  const sections = [
    "You are the music director for PUBLIC, a music platform. Build one playlist using ONLY the songs in the candidate list.",
    `WHAT THE LISTENER ASKED FOR\n"${String(prompt || "").trim()}"`,
  ];
  if (instruction) sections.push(`NEW REFINEMENT\n"${instruction}"\nEvolve the current mix for this request.`);
  if (current.length)
    sections.push(`CURRENT ORDER\n${current.map((id) => byId.get(id)?.title || id).join(" → ")}`);
  if (constraints.length)
    sections.push(`EARLIER CONSTRAINTS THAT STILL APPLY (unless the new refinement overrides them)\n- ${constraints.join("\n- ")}`);
  if (pinnedTracks.length)
    sections.push(`PINNED SONGS (must stay in the result)\n- ${pinnedTracks.map((track) => track.title || "Untitled").join("\n- ")}`);
  sections.push(
    [
      "RULES",
      `- Choose ${size} songs, or every song that fits if fewer match.`,
      "- Use ids copied exactly from the candidate list. Never invent a song or an id.",
      "- Never repeat a song.",
      "- Order the songs so the playlist flows from first track to last.",
      "- Match the genre, era, mood and energy requested. Honour every exclusion.",
      "- Title: Title Case, at most 60 characters, specific to this mix.",
      "- Description: one or two sentences, at most 240 characters, no emoji, no hashtags.",
    ].join("\n")
  );
  sections.push(`CANDIDATES (id | title | artist | genre | year | length | tagged tempo BPM | file genre tags)\n${candidates.map(lineOf).join("\n")}`);
  sections.push("Return only the JSON object.");

  const raw = await base44.integrations.Core.InvokeLLM({
    prompt: sections.join("\n\n"),
    response_json_schema: SCHEMA,
  });
  const result = parseResult(raw);

  const chosen = [];
  const seen = new Set();
  for (const id of Array.isArray(result.track_ids) ? result.track_ids : []) {
    if (typeof id !== "string" || !byId.has(id) || seen.has(id)) continue;
    seen.add(id);
    chosen.push(id);
  }
  for (const track of pinnedTracks) {
    if (seen.has(track.id)) continue;
    seen.add(track.id);
    chosen.push(track.id);
  }
  if (!chosen.length) throw Object.assign(new Error("empty"), { code: "empty" });

  return {
    title: cleanText(result.title, 60),
    description: cleanText(result.description, 240),
    trackIds: chosen.slice(0, Math.max(size, pinnedTracks.length)),
  };
}

export function aiErrorMessage(error) {
  const status = error?.status ?? error?.response?.status;
  const text = String(error?.response?.data?.error || error?.message || "");
  if (error?.code === "local_mix") return error.message;
  if (error?.code === "catalog") return "The PUBLIC catalog couldn’t be read. Check your connection and try again.";
  if (error?.code === "empty") return "No songs matched that. Try a genre, a mood or an era instead.";
  if (status === 402 || /limit of integrations|integration credits/i.test(text))
    return "Mix generation is paused while this workspace’s AI credits are exhausted. Your prompt is saved here.";
  if (status === 429) return "That’s a lot of mixes at once. Wait a moment and try again.";
  if (status === 401) return "Your session expired. Sign in and try again.";
  return "The mix couldn’t be generated. Your prompt is still here, try again.";
}
// Public defaults to its own catalog engine. Cloud generation requires an explicit caller choice.
export async function generateMix(options) {
  return options?.engine === 'cloud' ? generateCloudMix(options) : generateLocalMix(options);
}
