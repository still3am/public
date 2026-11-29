import { ChevronDown } from "lucide-react";
import { RUNTIMES } from "@/lib/mixFilters";

// Optional filters for the one mix flow. They apply to both the AI and the
// catalog path. From tablet up the panel sits inline with the prompt; on a
// phone it unfolds above the prompt row, opened and closed from the round
// button beside the composer (StudioFiltersToggle), so the chosen values
// survive collapsing and the prompt keeps the room it needs.
export default function StudioMixFilters({
  genres = [],
  eras = [],
  filters,
  onChange,
  onClear,
  active = false,
  disabled = false,
  open = true,
  onClose,
}) {
  const set = (key) => (event) => onChange({ ...filters, [key]: event.target.value });

  return (
    <div
      className="studio-filters"
      id="studio-mix-filters"
      role="group"
      aria-label="Optional mix filters"
      data-collapsed={!open}
      onKeyDown={(event) => {
        // Escape folds the panel without closing the studio.
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        onClose?.();
      }}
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
  );
}