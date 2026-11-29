import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { RUNTIMES, filterCount } from "@/lib/mixFilters";

// Optional filters for the one mix flow. They sit with the prompt and apply to
// both the AI and the catalog path. On a phone they fold into a compact
// disclosure: the active count stays visible, the chosen values survive
// collapsing, and the prompt keeps the room it needs.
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
  const count = filterCount(filters);
  const set = (key) => (event) => onChange({ ...filters, [key]: event.target.value });
  return (
    <div className="studio-filter-bar">
      <button
        type="button"
        className="studio-filters-toggle"
        aria-expanded={open}
        aria-controls="studio-mix-filters"
        aria-label={count ? `Filters, ${count} active` : "Filters"}
        onClick={() => setOpen((value) => !value)}
        disabled={disabled}
      >
        <SlidersHorizontal size={14} aria-hidden="true" />
        <span>Filters</span>
        {count ? <span className="studio-filters-count">{count}</span> : null}
        <ChevronDown size={13} className="studio-filters-chev" aria-hidden="true" />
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