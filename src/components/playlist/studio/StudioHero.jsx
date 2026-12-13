import { Play } from "lucide-react";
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
  detailsRef = undefined,
  onPlay,
  disabled = false,
  canPlay = false,
}) {
  return (
    <div className="studio-hero max-[639px]:!mt-16 !grid !grid-cols-[minmax(0,1fr)] !justify-items-center !text-center !gap-3">
      <button ref={detailsRef} type="button" className="studio-art !h-auto !w-[clamp(104px,38vw,176px)] aspect-square" onClick={onDetails} aria-label="Edit playlist details" disabled={disabled}>
        <FlowArtwork seed={seed} colors={colors} className="studio-art-flow" label="" />
        {coverPreview ? <img src={coverPreview} alt="" className="studio-art-cover" /> : null}
      </button>
      <div className="studio-hero-copy min-w-0 w-full">
        <input
          ref={titleRef}
          className="studio-title-input !text-xl !leading-tight !text-center focus:!outline-none focus:!ring-0 focus:!shadow-none focus:!border-transparent focus:!bg-white/5"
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
        <div className="studio-hero-actions !flex-wrap !justify-center !gap-1.5">
          <button type="button" className="studio-chip" onClick={onPlay} disabled={!canPlay}>
            <Play size={13} fill="currentColor" aria-hidden="true" /> Play
          </button>
        </div>
      </div>
    </div>
  );
}