import { useState } from "react";
import { Loader2, Play, Search, Video, X } from "lucide-react";
import { isYoutubeVideoId, parseYoutubeVideoUrl } from "@/lib/youtubeVideo";
import { findTrackYoutubeVideo } from "@/lib/youtubeVideoLookup";
import YoutubePreview from "@/components/upload/YoutubePreview";

/**
 * Optional YouTube music video for a track: a MusicBrainz lookup from the
 * recording's own title, artist and duration, with a pasted link as fallback.
 */
export default function MusicVideoSearch({ value = "", onChange, title = "", artist = "", durationSeconds = 0, disabled = false }) {
  const selected = isYoutubeVideoId(value) ? value : "";
  const [searching, setSearching] = useState(false);
  const [candidate, setCandidate] = useState(null);
  const [link, setLink] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState("");

  const canSearch = !disabled && !!String(title).trim() && !!String(artist).trim();
  const buttonClass = "inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40";

  async function find() {
    if (!canSearch || searching) return;
    setSearching(true); setNotice(""); setCandidate(null); setPreview("");
    try {
      const result = await findTrackYoutubeVideo({ title, artist, duration_seconds: durationSeconds });
      if (result?.id) { setCandidate(result); setPreview(result.id); }
      else setNotice("No music video was found for this recording. Paste a YouTube link instead.");
    } catch {
      setNotice("The video lookup didn't finish. Try again or paste a YouTube link.");
    } finally {
      setSearching(false);
    }
  }

  function readLink() {
    const id = parseYoutubeVideoUrl(link);
    if (!id) { setCandidate(null); setPreview(""); setNotice("That isn't a YouTube video link."); return; }
    setNotice(""); setCandidate({ id, title: String(title || "YouTube video"), source: "Pasted link" }); setPreview(id);
  }

  function choose(id) {
    onChange?.(id);
    setCandidate(null);
    setPreview(id);
  }

  return (
    <div className="rounded-xl border border-border p-3">
      <div className="mb-1 flex items-center gap-2">
        <Video size={16} />
        <span className="text-sm font-semibold">Music video</span>
        <span className="text-xs text-muted-foreground">Optional</span>
      </div>

      {selected ? (
        <>
          <p className="mb-3 text-xs text-muted-foreground">YouTube video selected.</p>
          {preview === selected
            ? <YoutubePreview id={selected} title={title} />
            : <button type="button" disabled={disabled} onClick={() => setPreview(selected)} className={buttonClass}><Play size={14} />Play preview</button>}
          <div className="mt-2">
            <button type="button" disabled={disabled} onClick={() => { onChange?.(""); setPreview(""); setCandidate(null); setNotice(""); }} className={buttonClass}>
              <X size={14} />Remove video
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-3 text-xs text-muted-foreground">Find the official video, or paste a YouTube link.</p>
          <button type="button" disabled={!canSearch || searching} onClick={find} className={buttonClass}>
            {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
            {searching ? "Looking for the video…" : "Find music video"}
          </button>

          {candidate && (
            <div className="mt-3 rounded-lg border border-border p-3">
              <p className="text-xs font-semibold">{candidate.title}</p>
              <p className="mb-2 text-xs text-muted-foreground">{candidate.source}</p>
              {preview === candidate.id && <YoutubePreview id={candidate.id} title={candidate.title} />}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={disabled} onClick={() => choose(candidate.id)} className={buttonClass}>Use this video</button>
                {preview !== candidate.id && <button type="button" disabled={disabled} onClick={() => setPreview(candidate.id)} className={buttonClass}><Play size={14} />Preview</button>}
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              aria-label="YouTube video link"
              value={link}
              disabled={disabled}
              onChange={event => setLink(event.target.value)}
              placeholder="Paste a YouTube video link"
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
            <button type="button" disabled={disabled || !link.trim()} onClick={readLink} className={buttonClass}>Preview link</button>
          </div>

          {notice && <p role="status" className="mt-2 text-xs text-muted-foreground">{notice}</p>}
        </>
      )}
    </div>
  );
}