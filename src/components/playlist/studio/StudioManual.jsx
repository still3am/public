import { useState } from "react";
import { Image } from "@/components/ui/image";
import { ImagePlus, Plus, Search, X } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import StudioTracklist from "./StudioTracklist";

// Manual creation keeps the existing fields and the familiar add-songs flow.
export default function StudioManual({
  name,
  onName,
  description,
  onDescription,
  isPublic,
  onPublic,
  coverPreview,
  onCover,
  tracks,
  pinnedIds,
  colors,
  catalog,
  onAdd,
  onMove,
  onRemove,
  onTogglePin,
  disabled,
}) {
  const [query, setQuery] = useState("");
  const chosen = new Set(tracks.map((track) => track.id));
  const search = query.trim().toLowerCase();
  const results =
    search.length > 1
      ? (catalog || [])
          .filter((track) => !chosen.has(track.id))
          .filter((track) => `${track.title || ""} ${track.artist || ""}`.toLowerCase().includes(search))
          .slice(0, 8)
      : [];

  return (
    <div className="studio-manual">
      <div className="studio-manual-top">
        <label className="studio-cover">
          {coverPreview ? <img src={coverPreview} alt="" /> : <ImagePlus size={22} />}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Choose playlist cover"
            disabled={disabled}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onCover(file);
            }}
          />
        </label>
        <div className="studio-manual-fields">
          <input
            className="studio-input studio-name"
            value={name}
            onChange={(event) => onName(event.target.value)}
            maxLength={160}
            placeholder="Playlist name"
            aria-label="Playlist name"
            disabled={disabled}
          />
          <p className="studio-hint">Cover artwork: an image up to 10 MB.</p>
        </div>
      </div>

      <textarea
        className="studio-input studio-textarea"
        value={description}
        onChange={(event) => onDescription(event.target.value)}
        maxLength={2000}
        rows={2}
        placeholder="Add a description…"
        aria-label="Playlist description"
        disabled={disabled}
      />

      <div className="studio-visibility">
        <div>
          <strong>Public</strong>
          <span>Anyone can find and listen</span>
        </div>
        <Switch checked={isPublic} onCheckedChange={onPublic} aria-label="Make playlist public" disabled={disabled} />
      </div>

      <div className="studio-search">
        <Search size={16} aria-hidden="true" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search PUBLIC for songs"
          aria-label="Search the catalog for songs"
          disabled={disabled}
        />
        {query ? (
          <button type="button" onClick={() => setQuery("")} aria-label="Clear song search">
            <X size={15} />
          </button>
        ) : null}
      </div>

      {results.length > 0 ? (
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
                <Plus size={15} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {tracks.length ? (
        <StudioTracklist
          tracks={tracks}
          pinnedIds={pinnedIds}
          colors={colors}
          onMove={onMove}
          onRemove={onRemove}
          onTogglePin={onTogglePin}
          disabled={disabled}
        />
      ) : (
        <p className="studio-empty">
          {search.length > 1 ? "No songs matched that search." : "Add songs, or switch to Describe a mix."}
        </p>
      )}
    </div>
  );
}