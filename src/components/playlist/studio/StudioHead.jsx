import { ChevronLeft, Loader2, SlidersHorizontal, X } from "lucide-react";

// Compact studio header: close and the one save action, or the details screen's
// back and Done.
export default function StudioHead({
  details = false,
  saving = false,
  busy = false,
  signedIn = true,
  onClose,
  onSave,
  onDetails,
  detailsRef,
  onBack,
  onDone,
}) {
  return (
    <header className={details ? "studio-head" : "studio-head !grid-cols-[auto_minmax(0,1fr)_auto]"}>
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
          <p className="studio-head-title max-[639px]:!text-sm max-[639px]:!normal-case max-[639px]:!tracking-normal">New playlist</p>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              className="studio-icon"
              ref={detailsRef}
              onClick={onDetails}
              aria-label="Playlist details"
              title="Playlist details"
              disabled={saving}
            >
              <SlidersHorizontal size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="studio-primary studio-head-save max-[639px]:!px-4"
              onClick={onSave}
              disabled={!!busy || !signedIn}
            >
              {saving ? <Loader2 size={15} className="studio-spin" aria-hidden="true" /> : null}
              <span>{saving ? "Saving…" : "Save"}</span>
            </button>
          </div>
        </>
      )}
    </header>
  );
}