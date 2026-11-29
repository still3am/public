import { X } from "lucide-react";
import "./studio-filters.css";

// The catalog fallback's filters: only what the published catalog can answer,
// combined into one request with a single action.
export default function StudioCatalogFilters({
  groups = [],
  selected = {},
  onToggle,
  onClear,
  onApply,
  applyLabel = "Build mix",
  busy = false,
  disabled = false,
}) {
  const active = Object.values(selected || {}).filter(Boolean).length;

  return (
    <section className="studio-filters" aria-label="Catalog filters">
      <div className="studio-filters-head">
        <h3>Build from the catalog</h3>
        {active ? (
          <button type="button" className="studio-filters-clear" onClick={onClear} disabled={disabled || busy}>
            Clear
          </button>
        ) : null}
      </div>

      {groups.length ? (
        groups.map((group) => (
          <div className="studio-filter-group" key={group.key}>
            <span className="studio-filter-label" id={`studio-filter-${group.key}`}>
              {group.label}
            </span>
            <div className="studio-filter-chips" role="group" aria-labelledby={`studio-filter-${group.key}`}>
              {group.options.map((option) => {
                const on = selected?.[group.key] === option.value;
                return (
                  <button
                    key={String(option.value)}
                    type="button"
                    className={on ? "studio-chip is-on" : "studio-chip"}
                    aria-pressed={on}
                    aria-label={on ? `Clear ${option.label}` : `${group.label}: ${option.label}`}
                    onClick={() => onToggle?.(group.key, option.value)}
                    disabled={disabled || busy}
                  >
                    <span>{option.label}</span>
                    {on ? <X size={11} aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        ))
      ) : (
        <p className="studio-filters-hint">The catalog has nothing to filter yet.</p>
      )}

      <div className="studio-filters-actions">
        <button
          type="button"
          className="studio-primary"
          onClick={onApply}
          disabled={!active || disabled || busy}
        >
          {applyLabel}
        </button>
        <p className="studio-filters-hint">Only what the catalog holds.</p>
      </div>
    </section>
  );
}