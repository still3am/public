import { Loader2, X } from "lucide-react";

// The matching state: what was asked for, kept on screen, with a way back to
// the draft that changes nothing.
export default function StudioMatching({ prompt, onCancel }) {
  return (
    <div className="studio-matching" role="status" aria-live="polite">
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