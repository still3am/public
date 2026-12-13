import { useEffect } from "react";
import { flowColors } from "@/lib/flowArtwork";
import { Loader2, X } from "lucide-react";
import MotionGradient from "@/components/MotionGradient";
import { useWordReveal } from "@/hooks/useWordReveal";

const MESSAGE_READING_TIME = 2500;

export default function StudioMatching({ prompt, colors = [], onRead, onCancel }) {
  const request = prompt?.trim();
  const story = request
    ? `You asked for “${request}”. I’m looking through Public for songs that fit.`
    : "I’m looking through Public for songs to build your mix.";
  const { visibleText, finishedTyping } = useWordReveal(story);

  useEffect(() => {
    if (!finishedTyping || !onRead) return;
    const timer = window.setTimeout(onRead, MESSAGE_READING_TIME);
    return () => window.clearTimeout(timer);
  }, [finishedTyping, onRead]);

  const palette = colors.some(color => /^#[\da-f]{6}$/i.test(color))
    ? colors
    : flowColors(request || "public");

  return (
    <div className="relative isolate flex min-h-[min(68dvh,520px)] flex-1 flex-col justify-between overflow-hidden p-5 pt-[max(20px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))]">
      <MotionGradient colors={palette} speed={0.75} style={{ position: "absolute", inset: 0, zIndex: 0 }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-black/55 via-transparent to-black/35" />
      <div className="relative z-20 flex flex-col items-start gap-4">
        <div className="flex w-full items-center justify-between">
          <button type="button" className="studio-icon" onClick={onCancel} aria-label="Cancel and keep my draft">
            <X size={18} aria-hidden="true" />
          </button>
          <Loader2 size={16} className="studio-spin text-white" aria-hidden="true" />
        </div>
        <p role="status" className="max-h-[40dvh] max-w-md overflow-y-auto break-words text-[clamp(1.35rem,4vw,2.35rem)] font-bold leading-tight tracking-tight text-white">
          <span className="sr-only">{story}</span>
          <span aria-hidden="true">{visibleText}</span>
        </p>
      </div>
    </div>
  );
}