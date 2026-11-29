import { Image } from "@/components/ui/image";
import { ArrowDown, ArrowUp, Pin, PinOff, X } from "lucide-react";
import { formatTime } from "@/lib/audio-utils";

// The draft tracklist: order, pin and remove, before anything is saved.
export default function StudioTracklist({
  tracks,
  pinnedIds = [],
  colors = [],
  onMove,
  onRemove,
  onTogglePin,
  disabled = false,
}) {
  return (
    <ol className="studio-list">
      {tracks.map((track, index) => {
        const pinned = pinnedIds.includes(track.id);
        return (
          <li key={track.id} className={"studio-row" + (pinned ? " is-pinned" : "")}>
            <span
              className="studio-row-mark"
              style={{ background: colors.length ? colors[index % colors.length] : "#ffffff40" }}
              aria-hidden="true"
            />
            <span className="studio-row-index" aria-hidden="true">{index + 1}</span>
            <span className="studio-row-art">
              {track.cover_art_url ? <Image src={track.cover_art_url} fittingType="fill" alt="" /> : null}
            </span>
            <span className="studio-row-copy">
              <strong>{track.title || "Untitled"}</strong>
              <span>
                {track.artist || "Unknown artist"}
                {track.duration_seconds ? " · " + formatTime(track.duration_seconds) : ""}
              </span>
            </span>
            <span className="studio-row-actions">
              <button
                type="button"
                onClick={() => onTogglePin(track.id)}
                aria-pressed={pinned}
                aria-label={(pinned ? "Unpin " : "Pin ") + (track.title || "song")}
                className={pinned ? "is-on" : ""}
                disabled={disabled}
              >
                {pinned ? <Pin size={15} /> : <PinOff size={15} />}
              </button>
              <button
                type="button"
                onClick={() => onMove(index, -1)}
                disabled={disabled || index === 0}
                aria-label={"Move " + (track.title || "song") + " up"}
              >
                <ArrowUp size={15} />
              </button>
              <button
                type="button"
                onClick={() => onMove(index, 1)}
                disabled={disabled || index === tracks.length - 1}
                aria-label={"Move " + (track.title || "song") + " down"}
              >
                <ArrowDown size={15} />
              </button>
              <button
                type="button"
                onClick={() => onRemove(track.id)}
                aria-label={"Remove " + (track.title || "song")}
                disabled={disabled}
              >
                <X size={15} />
              </button>
            </span>
          </li>
        );
      })}
    </ol>
  );
}