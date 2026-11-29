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
    <header className="studio-head">
      {details ? (
        <>
          <button type="button" className="studio-icon" onClick={onBack} aria-label="Back to playlist" autoFocus>
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <p className="studio-head-title">Playlist details</p>
          <button type="button" className="studio-primary" onClick={onDone}>
            Done
          </button>
        </>
      ) : (
        <>
          <button type="button" className="studio-icon" onClick={onClose} aria-label="Close playlist studio" disabled={saving}>
            <X size={19} aria-hidden="true" />
          </button>
          <p className="studio-head-title">New playlist</p>
          <button type="button" className="studio-primary" onClick={onSave} disabled={!!busy || !signedIn}>
            {saving ? <Loader2 size={15} className="studio-spin" aria-hidden="true" /> : null}
            <span>{saving ? "Saving…" : "Save"}</span>
          </button>
        </>
      )}
    </header>
  );
}