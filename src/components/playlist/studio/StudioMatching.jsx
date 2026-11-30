import { useEffect, useRef } from "react";
import { Loader2, X } from "lucide-react";

// The matching state: what was asked for, kept on screen, with a way back to
// the draft that changes nothing.
export default function StudioMatching({ prompt, onCancel }) {
  const panel = useRef(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = panel.current?.animate?.(
      [{ opacity: 0.55, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }],
      { duration: 220, easing: "ease-out" }
    );
    return () => animation?.cancel();
  }, []);

  return (
    <div ref={panel} className="studio-matching" role="status" aria-live="polite">
      <p className="studio-matching-label">Building your mix</p>
      <blockquote className="studio-matching-prompt">“{prompt}”</blockquote>
      <div className="studio-matching-bar" aria-hidden="true">
        <span />
      </div>
      <p className="studio-matching-step">
        <Loader2 size={14} className="studio-spin" aria-hidden="true" /> Finding songs in the PUBLIC catalog…
      </p>
      <button type="button" className="studio-ghost" onClick={onCancel}>
        <X size={15} aria-hidden="true" /> Cancel and keep my draft
      </button>
    </div>
  );
}