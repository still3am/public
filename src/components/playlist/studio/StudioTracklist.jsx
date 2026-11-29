import { useState } from "react";
import { Image } from "@/components/ui/image";
import { ArrowDown, ArrowUp, MoreHorizontal, Pin, Trash2 } from "lucide-react";
import { formatTime } from "@/lib/audio-utils";

// Compact draft rows: cover, title, artist. Pin stays one tap away and the
// rest of the row's actions open underneath it, so nothing is hidden on a phone.
export default function StudioTracklist({ tracks, pinnedIds = [], onMove, onRemove, onTogglePin, disabled = false }) {
  const [openId, setOpenId] = useState("");
  return (
    <ol className="studio-list" aria-label="Songs in this playlist">
      {tracks.map((track, index) => {
        const pinned = pinnedIds.includes(track.id);
        const open = openId === track.id;
        const name = track.title || "Untitled";
        return (
          <li key={track.id} className={"studio-row" + (pinned ? " is-pinned" : "") + (open ? " is-open" : "")}>
            <div className="studio-row-main">
              <span className="studio-row-art">
                {track.cover_art_url ? <Image src={track.cover_art_url} fittingType="fill" alt="" /> : null}
              </span>
              <span className="studio-row-copy">
                <strong>{name}</strong>
                <span>
                  {track.artist || "Unknown artist"}
                  {track.duration_seconds ? " · " + formatTime(track.duration_seconds) : ""}
                </span>
              </span>
              <span className="studio-row-tools">
                <button
                  type="button"
                  onClick={() => onTogglePin(track.id)}
                  aria-pressed={pinned}
                  aria-label={(pinned ? "Unpin " : "Pin ") + name}
                  className={pinned ? "is-on" : ""}
                  disabled={disabled}
                >
                  <Pin size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpenId(open ? "" : track.id)}
                  aria-expanded={open}
                  aria-controls={"studio-actions-" + track.id}
                  aria-label={(open ? "Hide actions for " : "More actions for ") + name}
                  disabled={disabled}
                >
                  <MoreHorizontal size={18} aria-hidden="true" />
                </button>
              </span>
            </div>
            {open ? (
              <div className="studio-row-actions" id={"studio-actions-" + track.id}>
                <button type="button" onClick={() => onMove(index, -1)} disabled={disabled || index === 0} aria-label={"Move " + name + " up"}>
                  <ArrowUp size={15} aria-hidden="true" />
                  <span>Up</span>
                </button>
                <button
                  type="button"
                  onClick={() => onMove(index, 1)}
                  disabled={disabled || index === tracks.length - 1}
                  aria-label={"Move " + name + " down"}
                >
                  <ArrowDown size={15} aria-hidden="true" />
                  <span>Down</span>
                </button>
                <button type="button" className="is-danger" onClick={() => onRemove(track.id)} aria-label={"Remove " + name} disabled={disabled}>
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Remove</span>
                </button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}