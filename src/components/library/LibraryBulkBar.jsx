import { ListPlus, Trash2, FolderMinus } from "lucide-react";

// Bulk edit toolbar for the library: toggles selection mode, then acts on
// everything currently selected.
/** @param {any} props */
export default function LibraryBulkBar({
  visible,
  playlistMode = false,
  showStart = false,
  active,
  count,
  canRemove,
  canDelete,
  busy,
  onStart,
  onExit,
  onAddToPlaylist,
  onRemove,
  onDelete,
  onOrganize
}) {
  if (!visible) return null;

  if (!active) {
    return (
      <div className="flex justify-end mb-3">
        {showStart&&<button type="button" onClick={onStart} className="playlist-action min-h-11" aria-label="Select uploads">Select</button>}
      </div>);

  }

  if (playlistMode) return <div className="flex items-center justify-between gap-3 mb-4 p-3 border rounded-xl"><p className="text-xs text-muted-foreground">Use the × on a saved playlist to remove its shortcut.</p><button className="playlist-action" onClick={onExit}>Done</button></div>;

  const actionClass =
  "inline-flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-full text-xs font-bold border border-border hover:bg-accent transition disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <div className="bulk-toolbar sticky top-2 z-30 mb-4 rounded-2xl border border-border bg-card/95 backdrop-blur px-3 py-2.5 shadow-sm">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-bold mr-auto tabular-nums">
          {count} selected
        </span>
        {busy && <span role="status" className="text-xs text-muted-foreground">Working…</span>}
        <button onClick={onAddToPlaylist} disabled={!count || busy} className={actionClass}>
          <ListPlus size={14} /> Add to playlist
        </button>
        {onOrganize && <button onClick={onOrganize} disabled={!count || busy} className={actionClass}>Move / tag</button>}
        {canRemove &&
        <button onClick={onRemove} disabled={busy} className={actionClass}>
            <FolderMinus size={14} /> Remove from library
          </button>
        }
        {canDelete &&
        <button
          onClick={onDelete}
          disabled={busy}
          className="inline-flex items-center gap-1.5 min-h-11 px-3 py-2 rounded-full text-xs font-bold border border-destructive/40 text-destructive hover:bg-destructive/10 transition disabled:opacity-40">
          
            <Trash2 size={14} /> Delete uploads
          </button>
        }
        <button
          onClick={onExit}
          disabled={busy}
          className="inline-flex items-center gap-1.5 min-h-11 px-3.5 py-2 rounded-full text-xs font-bold bg-foreground text-background">
          
          Done
        </button>
      </div>
    </div>);

}