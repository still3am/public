import { ChevronLeft, Loader2, X } from "lucide-react";

// Compact studio header: close and the one save action, or the details screen's
// back and Done.
export default function StudioHead({
  details = false,
  saving = false,
  busy = false,
  signedIn = true,
  onClose,
  onSave,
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
          <button
            type="button"
            className="studio-primary studio-head-save max-[639px]:!px-4"
            onClick={onSave}
            disabled={!!busy || !signedIn}
          >
            {saving ? <Loader2 size={15} className="studio-spin" aria-hidden="true" /> : null}
            <span>{saving ? "Saving…" : "Save"}</span>
          </button>
        </>
      )}
    </header>
  );
}