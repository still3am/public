import { useRef, useState } from "react";
import { Image } from "@/components/ui/image";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { ADD_SONGS_PAGE, pageOfMatches, songMatches } from "@/lib/studioSongSearch";

// "Add songs" sits near the top of the playlist, exactly where Apple Music puts
// it, and opens a search straight into the real PUBLIC catalog. Results keep
// their places while songs are added, so repeated taps never shift the list.
export default function StudioAddSongs({ catalog, chosenIds = [], onAdd, loading = false, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(ADD_SONGS_PAGE);
  const [announcement, setAnnouncement] = useState("");
  const inputRef = useRef(null);
  const chosen = new Set(chosenIds);
  const matches = songMatches(catalog, query);
  const results = pageOfMatches(matches, visible);
  const term = query.trim();

  function clearSearch() {
    setQuery("");
    setVisible(ADD_SONGS_PAGE);
    inputRef.current?.focus();
  }

  function add(track) {
    if (chosen.has(track.id)) return;
    onAdd(track.id);
    setAnnouncement(`Added ${track.title || "song"} to this playlist`);
  }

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
        </span>
        <ChevronDown size={18} className="studio-chev" aria-hidden="true" />
      </button>

      {open ? (
        <div className="studio-search-panel" id="studio-song-search">
          <div className="studio-search">
            <Search size={16} aria-hidden="true" />
            <input
              autoFocus
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setVisible(ADD_SONGS_PAGE);
              }}
              placeholder="Search songs or artists"
              aria-label="Search the catalog for songs"
              enterKeyHint="search"
              disabled={disabled}
            />
            {query ? (
              <button type="button" onClick={clearSearch} aria-label="Clear song search">
                <X size={15} aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {loading ? (
            <p className="studio-search-note">Loading the catalog…</p>
          ) : term.length > 1 ? (
            matches.length ? (
              <>
                <ul className="studio-results">
                  {results.map((track) => {
                    const isAdded = chosen.has(track.id);
                    return (
                      <li key={track.id} className={isAdded ? "is-added" : undefined}>
                        <span className="studio-row-art">
                          {track.cover_art_url ? <Image src={track.cover_art_url} fittingType="fill" alt="" /> : null}
                        </span>
                        <span className="studio-row-copy">
                          <strong>{track.title || "Untitled"}</strong>
                          <span>{track.artist || "Unknown artist"}</span>
                        </span>
                        {isAdded ? <span className="studio-added-mark">Added</span> : null}
                        <button
                          type="button"
                          className={"studio-add" + (isAdded ? " is-added" : "")}
                          onClick={() => add(track)}
                          aria-label={
                            isAdded
                              ? `${track.title || "Song"} is already in this playlist`
                              : `Add ${track.title || "song"}`
                          }
                          disabled={isAdded || disabled}
                        >
                          {isAdded ? (
                            <Check size={16} aria-hidden="true" />
                          ) : (
                            <Plus size={16} aria-hidden="true" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {matches.length > results.length ? (
                  <button
                    type="button"
                    className="studio-more"
                    onClick={() => setVisible((value) => value + ADD_SONGS_PAGE)}
                    disabled={disabled}
                  >
                    Show {Math.min(ADD_SONGS_PAGE, matches.length - results.length)} more matches
                  </button>
                ) : null}
              </>
            ) : (
              <p className="studio-search-note">No songs matched “{term}”.</p>
            )
          ) : (
            <p className="studio-search-note">Type at least two letters to search.</p>
          )}
        </div>
      ) : null}

      <p className="studio-search-live" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}