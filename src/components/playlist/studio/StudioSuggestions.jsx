import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

const IDEAS = [
  ["Late-night drill for a rainy drive", "Sunlit soul and funk, nothing sad", "Afrobeats for a backyard party"],
  ["Mellow R&B after midnight", "Feel-good house for a long drive", "Indie rock for a slow morning"],
  ["Throwback hip-hop for the gym", "Reggae for a sunny afternoon", "Soft jazz for winding down"],
  ["Pop songs for a road trip", "Smooth soul for a quiet evening", "High-energy dance for getting ready"],
  ["Deep house for a night drive", "Classic rock for a weekend", "Afrobeats for a summer cookout"],
  ["Neo-soul for a Sunday morning", "Upbeat funk for a workout", "Alternative R&B for late nights"],
];
let nextGroup = 0;

export default function StudioSuggestions({ prompt, onSelect, disabled, paused }) {
  const [group, setGroup] = useState(() => nextGroup);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const claimed = useRef(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (claimed.current) return;
    claimed.current = true;
    nextGroup = (nextGroup + 1) % IDEAS.length;
  }, []);

  useEffect(() => {
    if (prompt.trim() || disabled || paused || hovered || focused) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setGroup((current) => (current + 1) % IDEAS.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [prompt, disabled, paused, hovered, focused]);

  return (
    <div role="group" aria-label="Example mix ideas"
      className="grid w-full justify-items-center gap-1.5"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
      {IDEAS[group].map((example, slot) => (
        <button key={slot} type="button" className="studio-example !grid !w-full max-w-[260px] !min-h-11 !place-items-center !text-center" disabled={disabled}
          aria-pressed={prompt === example} aria-label={"Use this example mix: " + example}
          onClick={() => onSelect(example)}>
          {reduceMotion ? example : (
            <AnimatePresence initial={false}>
              <motion.span key={example} aria-hidden="true" className="col-start-1 row-start-1"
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
