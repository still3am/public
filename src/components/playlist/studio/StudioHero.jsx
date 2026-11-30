import { Play, SlidersHorizontal } from "lucide-react";
import FlowArtwork from "@/components/playlist/studio/FlowArtwork";

// Artwork, editable name and the two things you do here: play the draft, or
// open its details. Nothing else competes with the songs below.
export default function StudioHero({
  title,
  onTitle,
  titleRef,
  count,
  isPublic,
  colors,
  seed,
  coverPreview,
  onDetails,
  onPlay,
  detailsRef,
  disabled = false,
  canPlay = false,
}) {
  return (
    <div className="studio-hero max-[639px]:!grid max-[639px]:!grid-cols-[64px_minmax(0,1fr)] max-[639px]:!items-start max-[639px]:!gap-3">
      <button type="button" className="studio-art max-[639px]:!h-16 max-[639px]:!w-16" onClick={onDetails} aria-label="Edit playlist details" disabled={disabled}>
        <FlowArtwork seed={seed} colors={colors} className="studio-art-flow" label="" />
        {coverPreview ? <img src={coverPreview} alt="" className="studio-art-cover" /> : null}
      </button>
      <div className="studio-hero-copy min-w-0">
        <input
          ref={titleRef}
          className="studio-title-input max-[639px]:!text-xl max-[639px]:!leading-tight"
          value={title}
          onChange={(event) => onTitle(event.target.value)}
          maxLength={160}
          placeholder="New playlist"
          aria-label="Playlist name"
          disabled={disabled}
        />
        <p className="studio-meta">
          {count} {count === 1 ? "song" : "songs"} · {isPublic ? "Public" : "Private"}
        </p>
        <div className="studio-hero-actions max-[639px]:!flex-wrap max-[639px]:!gap-1.5">
          <button type="button" className="studio-chip" onClick={onPlay} disabled={!canPlay}>
            <Play size={13} fill="currentColor" aria-hidden="true" /> Play
          </button>
          <button
            type="button"
            className="studio-chip"
            onClick={onDetails}
            ref={detailsRef}
            aria-label="Playlist details"
            disabled={disabled}
          >
            <SlidersHorizontal size={13} aria-hidden="true" /> Details
          </button>
        </div>
      </div>
    </div>
  );
}