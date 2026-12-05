import { Bookmark, ChevronLeft, Loader2, RotateCcw, X } from "lucide-react";

// Compact studio header: close and the one save action, or the details screen's
// back and Done.
export default function StudioHead({
  details = false,
  saving = false,
  busy = false,
  signedIn = true,
  onClose,
  onSave,
  onRetry,
  retryDisabled = false,
  onBack,
  onDone,
}) {
  return (
    <header className="studio-head !bg-transparent !border-b-0 !shadow-none !backdrop-blur-none">
      <style>{`.playlist-studio-panel .studio-empty-title,
.playlist-studio-panel .studio-empty-copy { display: none; }`}</style>
      {details ? (
        <>
          <button
            type="button"
            className="studio-icon studio-head-back"
            onClick={onBack}
            aria-label="Back to playlist"
            autoFocus
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <p className="studio-head-title">Playlist details</p>
          <button
            type="button"
            className="studio-primary studio-head-done"
            onClick={onDone}
            aria-label="Done editing playlist details"
          >
            Done
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="studio-icon studio-head-close"
            onClick={onClose}
            aria-label="Close playlist studio"
            disabled={saving}
          >
            <X size={19} aria-hidden="true" />
          </button>
          <span aria-hidden="true" />
          <div className="col-start-3 flex items-center justify-self-end gap-2">
            {onRetry ? (
              <button type="button" className="studio-icon" onClick={onRetry} disabled={retryDisabled}
                aria-label="Try again" title="Try again">
                <RotateCcw size={17} aria-hidden="true" />
              </button>
            ) : null}
            <button type="button" className="studio-icon studio-head-save !bg-white !text-black"
              onClick={onSave} disabled={!!busy || !signedIn}
              aria-label={saving ? "Saving playlist" : "Save playlist"} title="Save playlist">
              {saving ? <Loader2 size={18} className="studio-spin" aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />}
            </button>
          </div>
        </>
      )}
    </header>
  );
}