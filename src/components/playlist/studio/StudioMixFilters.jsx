import { ChevronDown } from "lucide-react";
import { RUNTIMES } from "@/lib/mixFilters";

// Optional filters for the one mix flow. They sit with the prompt, apply to
// both the AI and the catalog path, and never change what the studio is doing.
export default function StudioMixFilters({
  genres = [],
  eras = [],
  filters,
  onChange,
  onClear,
  active = false,
  disabled = false,
}) {
  const set = (key) => (event) => onChange({ ...filters, [key]: event.target.value });
  return (
    <div className="studio-filters" role="group" aria-label="Optional mix filters">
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

      <button
        type="button"
        className="studio-filter-clean"
        aria-pressed={!!filters.clean}
        aria-label="Clean lyrics only"
        onClick={() => onChange({ ...filters, clean: !filters.clean })}
        disabled={disabled}
      >
        Clean
      </button>

      {active ? (
        <button type="button" className="studio-filter-clear" onClick={onClear} disabled={disabled}>
          Clear
        </button>
      ) : null}
    </div>
  );
}