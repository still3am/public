import { Plus, X } from "lucide-react";

// The one round control that sits to the left of the studio's prompt bar, in
// the same row and bottom aligned as the field grows. It unfolds the optional
// mix filters above the row and folds them back from the same spot, so the "+"
// never moves: it becomes a close mark instead. Hidden from tablet up, where
// the filters sit inline.
export default function StudioFiltersToggle({ open = false, count = 0, onToggle, disabled = false, buttonRef }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="studio-filters-toggle"
      aria-expanded={open}
      aria-controls="studio-mix-filters"
      aria-label={open ? "Close filters" : count ? `Filters, ${count} active` : "Filters"}
      onClick={onToggle}
      onKeyDown={(event) => {
        // Escape folds the filters without closing the studio.
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        onToggle();
      }}
      disabled={disabled}
    >
      {open ? <X size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
      {count && !open ? <span className="studio-filters-count">{count}</span> : null}
    </button>
  );
}