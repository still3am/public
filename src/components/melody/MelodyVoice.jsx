import { useEffect, useRef } from "react";
import { Volume2, X } from "lucide-react";
import MelodyFlow, { melodyColors } from "./MelodyFlow";

const FLOW_SPEED = { ready: 0.48, listening: 0.80, hearing: 1.28, thinking: 0.49, speaking: 1.42 };
const PHASE_COLOR = {
  ready: melodyColors.violet,
  listening: melodyColors.violet,
  hearing: melodyColors.cyan,
  thinking: melodyColors.violet,
  speaking: melodyColors.magenta,
};

export default function MelodyVoice({ listening, hearing, speaking, busy, question, reply, onClose, onReplay }) {
  const close = useRef(null);
  const replay = useRef(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const phase = speaking ? "speaking" : busy ? "thinking" : listening ? (hearing ? "hearing" : "listening") : "ready";
  const label = { listening: "Listening", hearing: "Listening", speaking: "Speaking", thinking: "Thinking", ready: "Ready" }[phase];

  return (
    <section className="melody-voice-overlay" role="dialog" aria-modal="true" aria-label="MELODY voice" data-public-dialog
      data-phase={phase} style={{
        "--voice-accent": PHASE_COLOR[phase],
        "--voice-split-cyan": melodyColors.cyan,
        "--voice-split-magenta": melodyColors.magenta,
      }} onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
        if (event.key === "Tab") {
          event.preventDefault();
          const other = document.activeElement === close.current ? replay.current : close.current;
          (other || close.current)?.focus();
        }
      }}>
      <div className="melody-voice-edge" aria-hidden="true">
        <MelodyFlow className="melody-voice-flow" speed={FLOW_SPEED[phase]} />
        <span className="melody-voice-split" />
      </div>
      <button type="button" className="melody-voice-icon" ref={close} onClick={onClose}
        aria-label="End voice session and return to chat" title="Back to chat">
        <X size={18} aria-hidden="true" />
      </button>
      <div className="melody-voice-caption">
        {(question || reply) && <div className="melody-voice-transcript">
          {question && <p className="melody-voice-question">{question}</p>}
          {reply && !busy && <p className="melody-voice-reply">{reply}</p>}
        </div>}
        <div className="melody-voice-controls">
          <span className="melody-voice-state" role="status"><span aria-hidden="true" />{label}</span>
          {reply && !busy && !speaking && <button type="button" className="melody-voice-replay" ref={replay} onClick={onReplay}
            aria-label="Hear reply" title="Hear reply"><Volume2 size={17} aria-hidden="true" /></button>}
        </div>
      </div>
    </section>
  );
}
