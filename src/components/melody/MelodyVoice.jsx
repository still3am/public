import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import MotionGradient from "@/components/MotionGradient";
import { melodyFlowStyle, usePublicMelodyColors } from "./MelodyFlow";

export default function MelodyVoice({ listening, hearing, expression, busy, question, reply, onClose }) {
  const colors = usePublicMelodyColors();
  const close = useRef(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const phase = busy ? "thinking" : expression || (listening ? (hearing ? "hearing" : "listening") : reply ? "warm" : "ready");
  const { colors: flowColors, speed } = melodyFlowStyle(colors, phase);
  const label = busy ? "Thinking" : expression || reply ? "Reply ready" : listening ? "Listening" : "Ready";

  return (
    <section className="melody-voice-overlay" role="dialog" aria-modal="true" aria-label="MELODY voice" data-public-dialog
      data-phase={phase} style={{
        "--voice-accent": flowColors[0],
        "--voice-split-light": flowColors[0],
        "--voice-split-dark": flowColors[1],
      }} onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
        if (event.key === "Tab") {
          event.preventDefault();
          close.current?.focus();
        }
      }}>
      <div className="melody-voice-edge" aria-hidden="true">
        <MotionGradient className="melody-voice-flow" colors={flowColors} speed={speed} />
        <span className="melody-voice-split" />
      </div>
      <button type="button" className="melody-voice-icon" ref={close} onClick={onClose}
        aria-label="End voice session and return to chat" title="Back to chat">
        <X size={18} aria-hidden="true" />
      </button>
      <div className="melody-voice-caption">
        {(question || reply) && <div className="melody-voice-transcript">
          {question && <p className="melody-voice-question">{question}</p>}
          {reply && !busy && <p className="melody-voice-reply" aria-live="polite">{reply}</p>}
        </div>}
        <div className="melody-voice-controls">
          <span className="melody-voice-state" role="status"><span aria-hidden="true" />{label}</span>

        </div>
      </div>
    </section>
  );
}
