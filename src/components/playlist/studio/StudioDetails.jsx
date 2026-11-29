import { ImagePlus } from "lucide-react";
import { Switch } from "@/components/ui/switch";

// Artwork, name, description and privacy live behind one clearly labelled
// action, so the playlist screen itself stays about the songs.
export default function StudioDetails({
  name,
  onName,
  description,
  onDescription,
  isPublic,
  onPublic,
  coverPreview,
  onCover,
  nameRef,
  disabled = false,
}) {
  return (
    <div className="studio-details">
      <label className="studio-cover">
        {coverPreview ? <img src={coverPreview} alt="" /> : <ImagePlus size={22} aria-hidden="true" />}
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
        <span className="studio-cover-hint">{coverPreview ? "Change cover" : "Add cover"}</span>
      </label>

      <label className="studio-field">
        <span>Name</span>
        <input
          ref={nameRef}
          className="studio-input"
          value={name}
          onChange={(event) => onName(event.target.value)}
          maxLength={160}
          placeholder="Playlist name"
          aria-label="Playlist name"
          disabled={disabled}
        />
      </label>

      <label className="studio-field">
        <span>Description</span>
        <textarea
          className="studio-input studio-textarea"
          value={description}
          onChange={(event) => onDescription(event.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="Say what this playlist is for…"
          aria-label="Playlist description"
          disabled={disabled}
        />
      </label>

      <div className="studio-visibility">
        <div>
          <strong>Public</strong>
          <span>Anyone can find and listen</span>
        </div>
        <Switch checked={isPublic} onCheckedChange={onPublic} aria-label="Make playlist public" disabled={disabled} />
      </div>

      <p className="studio-hint">Cover artwork: an image up to 10 MB.</p>
    </div>
  );
}