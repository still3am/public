import { useId, useRef } from "react";
import { ImagePlus, X } from "lucide-react";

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
  onRemoveCover,
  coverError = "",
  nameRef,
  disabled = false,
}) {
  const fileRef = useRef(null);
  const privacyId = useId();

  return (
    <div className="studio-details">
      <div className="studio-cover-block">
        <button
          type="button"
          className={coverPreview ? "studio-cover has-art" : "studio-cover"}
          aria-label={coverPreview ? "Change playlist cover" : "Add playlist cover"}
          onClick={() => fileRef.current?.click()}
          disabled={disabled}
        >
          {coverPreview ? (
            <img className="studio-cover-art" src={coverPreview} alt="" />
          ) : (
            <ImagePlus className="studio-cover-icon" size={20} aria-hidden="true" />
          )}
          <span className="studio-cover-label" aria-hidden="true">
            {coverPreview ? "Change cover" : "Add cover"}
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="studio-file"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onCover(file);
          }}
        />
        {coverPreview && onRemoveCover ? (
          <button
            type="button"
            className="studio-cover-remove"
            onClick={onRemoveCover}
            aria-label="Remove playlist cover"
            disabled={disabled}
          >
            <X size={13} aria-hidden="true" />
            <span aria-hidden="true">Remove cover</span>
          </button>
        ) : null}
        {coverError ? (
          <p className="studio-cover-error" role="alert">
            {coverError}
          </p>
        ) : null}
      </div>

      <label className="studio-field">
        <span>Name</span>
        <input
          ref={nameRef}
          className="studio-input"
          value={name}
          onChange={(event) => onName(event.target.value)}
          maxLength={160}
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
        <div className="studio-visibility-copy">
          <strong>{isPublic ? "Public" : "Private"}</strong>
          <span id={privacyId}>{isPublic ? "Anyone can find and listen" : "Only you can find and listen"}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isPublic}
          aria-label="Make playlist public"
          aria-describedby={privacyId}
          className="studio-switch"
          onClick={() => onPublic(!isPublic)}
          disabled={disabled}
        >
          <span className="studio-switch-track" aria-hidden="true">
            <span className="studio-switch-thumb" />
          </span>
        </button>
      </div>
    </div>
  );
}