import AutoRecover from "@/components/AutoRecover";
import IncrementalList from "@/components/IncrementalList";
import { readAllPages } from "@/lib/readPages";
import { Image } from "@/components/ui/image";
import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { usePlayer } from "@/context/PlayerContext";
import { X, Plus, Check, Loader2, Search } from "lucide-react";

/** @param {any} props */
export default function QueueLibraryPicker({ open, onClose, catalog, onAddTrack, chosenIds }) {
  const { user } = useAuth();
  const { ids } = useLibrary();
  const p = usePlayer();
  const playlist = typeof onAddTrack === "function";
  const [tracks, setTracks] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const searchInput = useRef(null);
  const [addedIds, setAddedIds] = useState(new Set());
  const addedRef = useRef(new Set()),loadVersion = useRef(0);

  const load = useCallback(async () => {
    const request = ++loadVersion.current;setLoadError(false);
    if (!user?.id) {
      setTracks([]);setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const items = await readAllPages((options) => base44.entities.LibraryItem.filter({ user_id: user.id }, { sort: "-created_date", ...options }));
      const trackIds = (items || []).map((i) => i.track_id).filter(Boolean);
      if (!trackIds.length) {
        if (request === loadVersion.current) setTracks([]);
        return;
      }
      const list = [];for (let start = 0; start < trackIds.length; start += 200) list.push(...(await readAllPages((options) => base44.entities.Track.filter({ id: { $in: trackIds.slice(start, start + 200) } }, { ...options }))));
      const order = new Map(trackIds.map((id, i) => [id, i]));
      const sorted = (list || []).
      slice().
      sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      if (request === loadVersion.current) setTracks(sorted);
    } catch {
      if (request === loadVersion.current) setLoadError(true);
    } finally {
      if (request === loadVersion.current) setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {addedRef.current = new Set();setAddedIds(new Set());setQuery("");}, [open, user?.id]);
  useEffect(() => {
    if (!open) return;
    const queued = new Set(playlist ? chosenIds : [...(p.queue || []).map((track) => track?.id),p.currentTrack?.id].filter(Boolean));
    queued.forEach((id) => addedRef.current.add(id));
    setAddedIds((previous) => {
      const next = new Set(previous);
      queued.forEach((id) => next.add(id));
      return next;
    });
  }, [open, p.queue, p.currentTrack?.id, playlist, chosenIds]);
  useEffect(() => {setTracks(null);loadVersion.current++;}, [user?.id]);
  useEffect(() => {if (open && !playlist) load();return () => {loadVersion.current++;};}, [open, load, ids, playlist]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = (playlist ? catalog : tracks) || [];
    if (!q) return rows;
    if (playlist) {
      const normalize = (value) => String(value || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
      const words = normalize(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      if (!words.length) return [];
      return rows.filter((track) => {
        const searchable = normalize([track.title, track.artist, track.album_name].filter(Boolean).join(" "));
        return words.every((word) => searchable.includes(word));
      });
    }
    return rows.filter(
      (t) =>
      t.title?.toLowerCase().includes(q) ||
      t.artist?.toLowerCase().includes(q) ||
      t.uploader_name?.toLowerCase().includes(q)
    );
  }, [tracks, query, catalog, playlist]);

  if (!open) return null;

  const addOne = (track) => {
    if (addedRef.current.has(track.id)) return;
    addedRef.current.add(track.id);
    if (playlist) onAddTrack(track);
    else p.addToQueue(track);
    setAddedIds((prev) => new Set(prev).add(track.id));
  };

  const addAll = () => {const remaining = filtered.filter((track) => !addedRef.current.has(track.id));if (!remaining.length) return;remaining.forEach((track) => addedRef.current.add(track.id));p.addManyToQueue(remaining);setAddedIds(new Set(addedRef.current));};

  return (
    <div role="dialog" aria-modal="true" aria-label={playlist ? "Add songs to playlist" : "Add music from your library"} onKeyDown={(e) => {if (e.key === "Escape") {e.stopPropagation();onClose();}}} data-public-dialog tabIndex={-1} className="queue-library-picker absolute inset-0 z-[60] text-white flex flex-col animate-[fadeIn_.2s_ease-out]">
      <div className="flex items-center justify-between px-5 pt-8 pb-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          
          <h2 className="text-lg font-bold truncate">{playlist ? "Add songs" : "Add to queue"}</h2>
        </div>
        <button
          onClick={onClose}
          className="queue-library-close -mr-2 active:scale-90 transition"
          aria-label="Close">
          
          <X size={22} />
        </button>
      </div>

      <div className="px-5 pb-3 shrink-0">
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
          
          <input
            ref={searchInput}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus onKeyDown={(e) => {if (e.key === "Escape") {e.stopPropagation();onClose();}}}
            aria-label={playlist ? "Search songs to add to playlist" : "Search songs to add to queue"} placeholder={playlist ? "Search songs or artists" : "Search your library"}
            className={"queue-library-search w-full pl-10 py-2.5 rounded-full border placeholder:text-white/55 focus:outline-none transition " + (playlist ? "pr-12 text-base" : "pr-3 text-sm")} />
          
          {playlist && query ? (
            <button
              type="button"
              className="absolute inset-y-0 right-0 grid min-w-11 place-items-center"
              aria-label="Clear song search"
              onClick={() => {
                setQuery("");
                searchInput.current?.focus();
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {!playlist && filtered.some(track=>!addedIds.has(track.id)) &&
        <button
          type="button"
          onClick={addAll} disabled={filtered.every((track) => addedIds.has(track.id))}
          className="queue-library-add-all mt-2 text-xs font-semibold px-3 py-1.5 rounded-full active:scale-95 transition">
          
            Add remaining ({filtered.filter((track) => !addedIds.has(track.id)).length})
          </button>
        }
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-10">
        {loadError && <div role="alert" className="px-3 py-4 text-sm"><p>Couldn’t load your library. Your saved music is still there.</p><AutoRecover scope="QueueLibraryPicker.jsx7152" run={load} disabled={loading}/></div>}
        {(playlist ? catalog === null : loading && tracks === null) ?
        <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-muted-foreground" />
          </div> :
        loadError && tracks === null ? null : !filtered.length ?
        <div className="text-center py-16 px-6">
            <p className="text-sm text-muted-foreground">
              {query ? "No matches." : playlist ? "No songs available." : "Your library is empty."}
            </p>
          </div> :

        <IncrementalList items={filtered} resetKey={query} className="space-y-0.5" renderItem={(t) => {
          const added = addedIds.has(t.id),current=!playlist&&p.currentTrack?.id===t.id;
          return (
            <div
              key={t.id}
              className="queue-library-track-row flex items-center gap-3 px-2 py-2 rounded-lg transition">
              
                  <div className="w-10 h-10 rounded overflow-hidden bg-muted shrink-0">
                    {t.cover_art_url &&
                <Image src={t.cover_art_url} alt="" className="w-full h-full" fittingType="fill" />
                }
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{t.title}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {t.artist || t.uploader_name || "Unknown"}{current?' · Current song':''}
                    </div>
                  </div>
                  <button
                type="button"
                onClick={() => addOne(t)}
                disabled={added}
                className={`queue-library-add-song shrink-0 w-11 h-11 min-w-11 min-h-11 rounded-full grid place-items-center active:scale-90 transition ${
                added ?
                "bg-foreground text-background" :
                "bg-muted hover:bg-accent"}`
                }
                data-pm-queue-item={added ? "added" : "ready"} aria-pressed={added}
                aria-label={current ? `${t.title} is the current song` : added ? `${t.title} is already added` : `Add ${t.title} to ${playlist ? "playlist" : "queue"}`}>
                
                    {added ? <Check size={16} /> : <Plus size={16} />}
                  </button>
                </div>);

        }} />
        }
      </div>
    </div>);

}