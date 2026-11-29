import { useRef, useState } from "react";
import { ChevronDown, Plus, X } from "lucide-react";
import { RUNTIMES, filterCount } from "@/lib/mixFilters";

// Optional filters for the one mix flow. They sit with the prompt and apply to
// both the AI and the catalog path. On a phone they fold behind a single round
// "+" button: the active count stays visible while folded, the chosen values
// survive collapsing, and the prompt keeps the room it needs. Tapping the
// button again (now a close mark) or pressing Escape folds them back.
export default function StudioMixFilters({
  genres = [],
  eras = [],
  filters,
  onChange,
  onClear,
  active = false,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef(null);
  const count = filterCount(filters);
  const set = (key) => (event) => onChange({ ...filters, [key]: event.target.value });

  // Folding always hands focus back to the button that opened the panel, so the
  // keyboard lands somewhere sensible instead of on a hidden select.
  function close() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  return (
    <div
      className="studio-filter-bar"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        close();
      }}
    >
      <button
        ref={toggleRef}
        type="button"
        className="studio-filters-toggle"
        aria-expanded={open}
        aria-controls="studio-mix-filters"
        aria-label={open ? "Close filters" : count ? `Filters, ${count} active` : "Filters"}
        onClick={() => (open ? close() : setOpen(true))}
        disabled={disabled}
      >
        {open ? <X size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
        {count && !open ? <span className="studio-filters-count">{count}</span> : null}
      </button>

      <div
        className="studio-filters"
        id="studio-mix-filters"
        role="group"
        aria-label="Optional mix filters"
        data-collapsed={!open}
      >
        <span className="studio-filter" data-set={!!filters.genre}>
          <select value={filters.genre} onChange={set("genre")} aria-label="Genre filter" disabled={disabled}>
            <option value="">Genre</option>
            {genres.map((genre) => (
              <option key={genre} value={genre}>
                {genre}
              </option>
            ))}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </span>

        <span className="studio-filter" data-set={!!filters.era}>
          <select value={filters.era} onChange={set("era")} aria-label="Era filter" disabled={disabled}>
            <option value="">Era</option>
            {eras.map((decade) => (
              <option key={decade} value={decade}>
                {decade}s
              </option>
            ))}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </span>

        <span className="studio-filter" data-set={!!filters.runtime}>
          <select value={filters.runtime} onChange={set("runtime")} aria-label="Runtime filter" disabled={disabled}>
            <option value="">Runtime</option>
            {RUNTIMES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </span>

        {active ? (
          <button type="button" className="studio-filter-clear" onClick={onClear} disabled={disabled}>
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}