import { Loader2 } from "lucide-react";

// Pinned above the safe area so refining stays reachable while the draft scrolls.
export default function StudioRefine({ value, onChange, onSubmit, busy, disabled }) {
  return (
    <form
      className="studio-refine"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <input
        className="studio-input studio-refine-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={280}
        placeholder="Refine: more energy, drop the sad ones…"
        aria-label="Refine this mix"
        disabled={disabled}
      />
      <button type="submit" className="studio-refine-submit" disabled={disabled || !value.trim()}>
        {busy ? <Loader2 size={15} className="animate-spin" /> : "Refine"}
      </button>
    </form>
  );
}