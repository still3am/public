import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import MotionGradient from "@/components/MotionGradient";

const MATCHING_COLORS = ["#23132f", "#65489a", "#486db0", "#ac526f", "#c47161"];

export default function StudioMatching({ prompt, colors = [], onCancel }) {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(0);
  const characters = Array.from(prompt || "");

  useEffect(() => {
    setVisible(0);
    if (reducedMotion || !characters.length) return;
    const step = Math.max(1, Math.ceil(characters.length / 40));
    let count = 0;
    const timer = window.setInterval(() => {
      count += step;
      setVisible(count);
      if (count >= characters.length) window.clearInterval(timer);
    }, 24);
    return () => window.clearInterval(timer);
  }, [prompt, characters.length, reducedMotion]);

  const palette = colors.some((color) => /^#[\da-f]{6}$/i.test(color) && !/^#([\da-f]{2})\1\1$/i.test(color))
    ? colors
    : MATCHING_COLORS;

  return (
    <div className="relative isolate flex min-h-[min(68dvh,520px)] flex-1 flex-col justify-between overflow-hidden p-5 pt-[max(20px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))]">
      <MotionGradient colors={palette} speed={0.75} style={{ position: "absolute", inset: 0, zIndex: 0 }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-black/55 via-transparent to-black/35" />
      <div className="relative z-20 flex flex-col items-start gap-4">
        <button type="button" className="studio-icon" onClick={onCancel} aria-label="Cancel and keep my draft">
          <X size={18} aria-hidden="true" />
        </button>
        <p role="status" className="flex items-center gap-2 text-sm font-medium text-white">
          <Loader2 size={16} className="studio-spin" aria-hidden="true" />
          Finding song matches…
        </p>
        <p className="max-h-32 overflow-y-auto break-words text-xl font-semibold leading-snug text-white">
          <span className="sr-only">{prompt}</span>
          <span aria-hidden="true">{reducedMotion ? prompt : characters.slice(0, visible).join("")}</span>
        </p>
      </div>
    </div>
  );
}