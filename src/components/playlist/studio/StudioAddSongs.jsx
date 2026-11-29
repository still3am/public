import { useState } from "react";
import { Image } from "@/components/ui/image";
import { ChevronDown, Plus, Search, X } from "lucide-react";

// "Add songs" sits near the top of the playlist, exactly where Apple Music puts
// it, and opens a search straight into the real PUBLIC catalog.
export default function StudioAddSongs({ catalog, chosenIds = [], onAdd, loading = false, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const chosen = new Set(chosenIds);
  const term = query.trim().toLowerCase();
  const results =
    term.length > 1
      ? (catalog || [])
          .filter((track) => !chosen.has(track.id))
          .filter((track) => `${track.title || ""} ${track.artist || ""}`.toLowerCase().includes(term))
          .slice(0, 8)
      : [];

  return (
    <div className="studio-add-songs">
      <button
        type="button"
        className={"studio-add-row" + (open ? " is-open" : "")}
        aria-expanded={open}
        aria-controls="studio-song-search"
        onClick={() => setOpen((value) => !value)}
        disabled={disabled}
      >
        <span className="studio-add-icon" aria-hidden="true">
          <Plus size={18} />
        </span>
        <span className="studio-add-copy">
          <strong>Add songs</strong>
          <span>Search the PUBLIC catalog</span>
        </span>
        <ChevronDown size={18} className="studio-chev" aria-hidden="true" />
      </button>

      {open ? (
        <div className="studio-search-panel" id="studio-song-search">
          <div className="studio-search">
            <Search size={16} aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search songs or artists"
              aria-label="Search the catalog for songs"
              enterKeyHint="search"
              disabled={disabled}
            />
            {query ? (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear song search">
                <X size={15} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {loading ? (
            <p className="studio-search-note">Loading the catalog…</p>
          ) : term.length > 1 ? (
            results.length ? (
              <ul className="studio-results">
                {results.map((track) => (
                  <li key={track.id}>
                    <span className="studio-row-art">
                      {track.cover_art_url ? <Image src={track.cover_art_url} fittingType="fill" alt="" /> : null}
                    </span>
                    <span className="studio-row-copy">
                      <strong>{track.title || "Untitled"}</strong>
                      <span>{track.artist || "Unknown artist"}</span>
                    </span>
                    <button
                      type="button"
                      className="studio-add"
                      onClick={() => onAdd(track.id)}
                      aria-label={"Add " + (track.title || "song")}
                    >
                      <Plus size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="studio-search-note">No songs matched “{query.trim()}”.</p>
            )
          ) : (
            <p className="studio-search-note">Type at least two letters to search.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}