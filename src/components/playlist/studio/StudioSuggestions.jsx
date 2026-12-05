import { Music2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const IDEAS = [
  ["Late-night drill for a rainy drive", "Sunlit soul and funk, nothing sad", "Afrobeats for a backyard party"],
  ["Mellow R&B after midnight", "Feel-good house for a long drive", "Indie rock for a slow morning"],
  ["Throwback hip-hop for the gym", "Reggae for a sunny afternoon", "Soft jazz for winding down"],
  ["Pop songs for a road trip", "Smooth soul for a quiet evening", "High-energy dance for getting ready"],
  ["Deep house for a night drive", "Classic rock for a weekend", "Afrobeats for a summer cookout"],
  ["Neo-soul for a Sunday morning", "Upbeat funk for a workout", "Alternative R&B for late nights"],
];
const EXTRA_IDEAS = [
  ["Gospel for a peaceful morning", "Bass-heavy drum and bass for a workout", "Bright K-pop for the commute"],
  ["Latin pop for a sunset drive", "Dancehall for a weekend party", "Ambient music for deep focus"],
  ["Country for a backroad drive", "Blues for a rainy evening", "Disco for a kitchen dance party"],
  ["Amapiano for a rooftop hang", "Dream pop for a quiet night", "Punk rock for a burst of energy"],
];
const PROMPTS = [...IDEAS, ...EXTRA_IDEAS].flat();
const GENRES = [
  ["drill"], ["soul", "funk"], ["afrobeats"], ["r&b"], ["house"], ["indie rock", "alternative rock"],
  ["hip-hop", "rap"], ["reggae"], ["jazz"], ["pop"], ["soul"], ["dance", "edm"],
  ["house"], ["rock"], ["afrobeats"], ["soul", "r&b"], ["funk"], ["r&b"],
  ["gospel", "christian"], ["drum and bass"], ["k-pop"], ["latin"], ["dancehall"], ["ambient"],
  ["country"], ["blues"], ["disco"], ["amapiano"], ["dream pop", "indie pop"], ["punk", "rock"],
];

function genreKey(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^(rhythmandblues|randb)$/, "rb");
}

function rankIdeas(catalog, recent, savedIds) {
  const weights = new Map();
  const add = (track, weight) => {
    const key = genreKey(track.genre);
    if (key && key !== "other") weights.set(key, (weights.get(key) || 0) + weight);
  };
  recent.forEach((track, index) => add(track, 4 / (1 + index / 5)));
  for (const track of catalog) {
    if (savedIds.has(track.id)) add(track, 1);
  }
  return PROMPTS.map((prompt, index) => ({
    prompt,
    score: Math.max(...GENRES[index].map((genre) => {
      const key = genreKey(genre);
      let score = 0;
      for (const [tag, weight] of weights) {
        if (tag === key) score += weight;
        else if (key.length >= 4 && tag.includes(key)) score += weight * 0.55;
      }
      return score;
    })),
  })).sort((a, b) => b.score - a.score).map(({ prompt }) => prompt);
}

let nextGroup = 0;

export default function StudioSuggestions({ prompt, onSelect, disabled, paused, catalog, recent, savedIds }) {
  const ideas = useMemo(() => rankIdeas(catalog || [], recent, savedIds), [catalog, recent, savedIds]);
  const groupCount = ideas.length / 3;
  const [group, setGroup] = useState(() => nextGroup % groupCount);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const claimed = useRef(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (claimed.current) return;
    claimed.current = true;
    nextGroup = (nextGroup + 1) % 3;
  }, []);

  useEffect(() => {
    if (prompt.trim() || disabled || paused || hovered || focused) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setGroup((current) => (current + 1) % groupCount);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [prompt, disabled, paused, hovered, focused, groupCount]);

  return (
    <div role="group" aria-label="Example mix ideas"
      className="grid w-full divide-y divide-white/10 overflow-hidden rounded-2xl bg-white/[0.06]"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      {ideas.slice(group * 3, group * 3 + 3).map((example, slot) => (
        <button key={slot} type="button" className="studio-example !grid !grid-cols-[auto_minmax(0,1fr)] !items-center !min-h-14 !gap-3 !rounded-none !border-0 !bg-transparent !px-3 !py-2 !text-left !text-[13px] hover:!bg-white/10" disabled={disabled}
          aria-pressed={prompt === example} aria-label={"Use this example mix: " + example}
          onClick={() => onSelect(example)}>
          <span className="grid size-9 place-items-center rounded-lg bg-white/[0.08] text-white/70" aria-hidden="true"><Music2 size={16} /></span>
          {reduceMotion ? <span>{example}</span> : (
            <AnimatePresence initial={false}>
              <motion.span key={example} aria-hidden="true" className="col-start-2 row-start-1"
                initial={{ opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.42, delay: slot * 0.035, ease: "easeInOut" } }}
                exit={{ opacity: 0, y: -2, transition: { duration: 0.42, delay: slot * 0.035, ease: "easeInOut" } }}>
                {example}
              </motion.span>
            </AnimatePresence>
          )}
        </button>
      ))}
    </div>
  );
}
