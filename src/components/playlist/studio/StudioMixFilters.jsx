import { ChevronDown } from "lucide-react";
import { SONG_COUNTS } from "@/lib/mixFilters";

// Optional filters for the one mix flow. They apply to both the AI and the
// catalog path. From tablet up the panel sits inline with the prompt; on a
// phone it unfolds above the prompt row, opened and closed from the round
// button beside the composer (StudioFiltersToggle), so the chosen values
// survive collapsing and the prompt keeps the room it needs.
export default function StudioMixFilters({
  genres = [],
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
      className="studio-filters !m-0 !grid !grid-cols-2 !gap-2 !overflow-visible !p-0"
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
        <select className="!h-11 !w-full !max-w-none" value={filters.genre} onChange={set("genre")} aria-label="Genre filter" disabled={disabled}>
          <option value="">Genre</option>
          {genres.map((genre) => (
            <option key={genre} value={genre}>
              {genre}
            </option>
          ))}
        </select>
        <ChevronDown size={13} aria-hidden="true" />
      </span>

      <span className="studio-filter" data-set={!!filters.count}>
        <select className="!h-11 !w-full !max-w-none" value={filters.count} onChange={set("count")} aria-label="How many songs" disabled={disabled}>
          <option value="">How many songs</option>
          {SONG_COUNTS.map((count) => <option key={count} value={count}>{count} songs</option>)}
        </select>
        <ChevronDown size={13} aria-hidden="true" />
      </span>

      {active ? (
        <button type="button" className="studio-filter-clear col-span-2 !h-11 justify-self-end" onClick={onClear} disabled={disabled}>
          Clear
        </button>
      ) : null}
    </div>
  );
}