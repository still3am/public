import { useEffect, useRef } from "react";
import { Mic, Volume2, X } from "lucide-react";

const BARS = [10, 15, 27, 34, 20, 40, 28, 14, 8];

export default function MelodyVoice({ listening, speaking, busy, question, reply, onClose, onReplay }) {
  const close = useRef(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  const phase = speaking ? "speaking" : busy ? "thinking" : listening ? "listening" : "ready";
  const label = {
    listening: "I’m listening.",
    speaking: "MELODY is speaking",
    thinking: "Give me a moment.",
    ready: "Talk to MELODY",
  }[phase];
  return (
    <section className="melody-voice-overlay" role="dialog" aria-labelledby="melody-voice-title" data-public-dialog
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}>
      <div className="melody-voice-stage" data-phase={phase}>
        <div className="melody-voice-edge" aria-hidden="true" />
        <header className="melody-voice-header">
          <h2 id="melody-voice-title">MELODY</h2>
          <button type="button" className="melody-voice-icon" ref={close} onClick={onClose} aria-label="End voice session"><X size={21} /></button>
        </header>
        <div className="melody-voice-center">
          <div className="melody-voice-wave" aria-hidden="true">
            {BARS.map((height, index) => <span key={index} style={{ "--bar-height": height + "px", "--bar-delay": index * 55 + "ms" }} />)}
          </div>
          <p className="melody-voice-state" role="status">{listening && <Mic size={15} aria-hidden="true" />}{label}</p>
          {question && <p className="melody-voice-question">{question}</p>}
          {reply && !busy && <p className="melody-voice-reply">{reply}</p>}
        </div>
        <footer className="melody-voice-actions">
          {reply && !busy && !speaking && <button type="button" onClick={onReplay}><Volume2 size={17} aria-hidden="true" /> Hear reply</button>}
          <button type="button" onClick={onClose}>Back to chat</button>
        </footer>
      </div>
    </section>
  );
}
