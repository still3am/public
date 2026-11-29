import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Play, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { usePlayer } from "@/context/PlayerContext";
import { actionError } from "@/lib/actionError";
import { getPublishedTracks } from "@/lib/catalogCache";
import { aiErrorMessage, generateMix, playableTracks } from "@/lib/aiPlaylist";
import { flowColors, makeFlowCover } from "@/lib/flowArtwork";
import { Switch } from "@/components/ui/switch";
import FlowArtwork from "@/components/playlist/studio/FlowArtwork";
import StudioComposer from "@/components/playlist/studio/StudioComposer";
import StudioManual from "@/components/playlist/studio/StudioManual";
import StudioRefine from "@/components/playlist/studio/StudioRefine";
import StudioTracklist from "@/components/playlist/studio/StudioTracklist";
import "./studio/playlist-studio.css";

// One editor for both ways of making a playlist: describe a mix for the AI, or
// build it by hand. Both save through the same moderated playlist create.
export default function PlaylistStudio({ onClose, onCreated }) {
  const { user } = useAuth();
  const player = usePlayer();
  const [mode, setMode] = useState("ai");
  const [stage, setStage] = useState("compose");
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [trackIds, setTrackIds] = useState([]);
  const [pinnedIds, setPinnedIds] = useState([]);
  const [constraints, setConstraints] = useState([]);
  const [refine, setRefine] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [seed, setSeed] = useState("");
  const lock = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(
    () => () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    },
    [coverPreview]
  );

  useEffect(() => {
    let active = true;
    getPublishedTracks()
      .then((rows) => {
        if (active) setCatalog(playableTracks(rows, { allowExplicit: user?.show_explicit === true }));
      })
      .catch(() => {
        if (active) setCatalog([]);
      });
    return () => {
      active = false;
    };
  }, [user?.show_explicit]);

  const byId = useMemo(() => new Map((catalog || []).map((track) => [track.id, track])), [catalog]);
  const draftTracks = useMemo(() => trackIds.map((id) => byId.get(id)).filter(Boolean), [trackIds, byId]);
  const colors = useMemo(() => flowColors(seed || prompt || title || "public"), [seed, prompt, title]);
  const fullscreen = stage === "result" || busy === "generate";
  const saving = busy === "save";
  const needsTracks = stage === "result";
  const canSave = !!user?.id && !!title.trim() && (!needsTracks || trackIds.length > 0);

  async function rowsForMix() {
    if (catalog?.length) return catalog;
    const rows = playableTracks(await getPublishedTracks(), { allowExplicit: user?.show_explicit === true });
    if (alive.current) setCatalog(rows);
    return rows;
  }

  async function buildMix() {
    if (lock.current || !prompt.trim()) return;
    lock.current = true;
    setBusy("generate");
    setError("");
    try {
      const rows = await rowsForMix();
      const mix = await generateMix({ prompt: prompt.trim(), rows, user, size: 16 });
      if (!alive.current) return;
      setTitle(mix.title || "Untitled mix");
      setDescription(mix.description || "");
      setTrackIds(mix.trackIds);
      setPinnedIds([]);
      setConstraints([]);
      setSeed(prompt.trim());
      setStage("result");
    } catch (failure) {
      if (alive.current) setError(aiErrorMessage(failure));
    } finally {
      lock.current = false;
      if (alive.current) setBusy("");
    }
  }

  async function refineMix() {
    const instruction = refine.trim();
    if (lock.current || !instruction) return;
    lock.current = true;
    setBusy("refine");
    setError("");
    try {
      const mix = await generateMix({
        prompt: prompt.trim() || title,
        rows: catalog || [],
        user,
        size: Math.max(8, trackIds.length),
        pinned: pinnedIds,
        constraints,
        current: trackIds,
        instruction,
      });
      if (!alive.current) return;
      if (mix.title) setTitle(mix.title);
      if (mix.description) setDescription(mix.description);
      setTrackIds(mix.trackIds);
      setConstraints((previous) => [...previous, instruction]);
      setRefine("");
    } catch (failure) {
      if (alive.current) setError(aiErrorMessage(failure));
    } finally {
      lock.current = false;
      if (alive.current) setBusy("");
    }
  }

  async function save() {
    if (lock.current || !user?.id) return;
    const name = title.trim();
    if (!name) {
      setError("Give this playlist a name.");
      return;
    }
    if (needsTracks && !trackIds.length) {
      setError("Add at least one song before saving.");
      return;
    }
    lock.current = true;
    setBusy("save");
    setError("");
    try {
      let cover_art_url = "";
      try {
        const file = coverFile || (await makeFlowCover(seed || prompt || name));
        const uploaded = await base44.integrations.Core.UploadFile({ file });
        cover_art_url = uploaded?.file_url || "";
      } catch {
        cover_art_url = "";
      }
      const playlist = await base44.entities.Playlist.create({
        name,
        description: description.trim(),
        creator_id: user.id,
        track_ids: trackIds,
        is_public: isPublic,
        cover_art_url,
      });
      window.dispatchEvent(new Event("playlists:changed"));
      if (alive.current) {
        onCreated?.(playlist);
        onClose();
      }
    } catch (failure) {
      if (alive.current) setError(actionError(failure, "Couldn’t save this playlist. Your draft is still here, try again."));
    } finally {
      lock.current = false;
      if (alive.current) setBusy("");
    }
  }

  const moveTrack = (index, delta) =>
    setTrackIds((previous) => {
      const target = index + delta;
      if (target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  const removeTrack = (id) => {
    setTrackIds((previous) => previous.filter((value) => value !== id));
    setPinnedIds((previous) => previous.filter((value) => value !== id));
  };
  const togglePin = (id) =>
    setPinnedIds((previous) => (previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id]));
  const addTrack = (id) => setTrackIds((previous) => (previous.includes(id) ? previous : [...previous, id]));

  function chooseCover(file) {
    if (!file?.type.startsWith("image/") || file.size > 10 * 1024 * 1024) {
      setError("Choose an image under 10 MB.");
      return;
    }
    setError("");
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  function playDraft() {
    if (draftTracks.length) player.playTrackAt(draftTracks, 0);
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Playlist studio"
      data-public-dialog
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          if (!busy) onClose();
        }
      }}
      className="playlist-studio-overlay"
    >
      <div
        className="playlist-studio-scrim"
        onClick={() => {
          if (!busy) onClose();
        }}
      />
      <section className={"playlist-studio-panel" + (fullscreen ? " is-fullscreen" : "")}>
        <header className="studio-head">
          <div>
            <p className="studio-eyebrow">Playlist studio</p>
            <h2 className="studio-title">{stage === "result" ? "Your mix" : "New playlist"}</h2>
          </div>
          <button
            type="button"
            className="studio-icon"
            onClick={() => {
              if (!busy) onClose();
            }}
            aria-label="Close playlist studio"
            disabled={!!busy}
          >
            <X size={18} />
          </button>
        </header>

        {stage === "compose" ? (
          <div className="studio-switch" role="tablist" aria-label="How to build this playlist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "ai"}
              className={mode === "ai" ? "is-active" : ""}
              onClick={() => setMode("ai")}
            >
              Describe a mix
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "manual"}
              className={mode === "manual" ? "is-active" : ""}
              onClick={() => setMode("manual")}
            >
              Build manually
            </button>
          </div>
        ) : null}

        <div className="studio-body">
          {stage === "compose" && mode === "ai" ? (
            <StudioComposer
              prompt={prompt}
              onPrompt={setPrompt}
              onGenerate={buildMix}
              busy={busy === "generate"}
              error={error}
            />
          ) : null}

          {stage === "compose" && mode === "manual" ? (
            <StudioManual
              name={title}
              onName={setTitle}
              description={description}
              onDescription={setDescription}
              isPublic={isPublic}
              onPublic={setIsPublic}
              coverPreview={coverPreview}
              onCover={chooseCover}
              tracks={draftTracks}
              pinnedIds={pinnedIds}
              colors={colors}
              catalog={catalog || []}
              onAdd={addTrack}
              onMove={moveTrack}
              onRemove={removeTrack}
              onTogglePin={togglePin}
              disabled={!!busy}
            />
          ) : null}

          {stage === "result" ? (
            <div className="studio-result">
              <div className="studio-hero">
                <FlowArtwork seed={seed} className="studio-hero-art" />
                <div className="studio-hero-fields">
                  <input
                    className="studio-input studio-name"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={160}
                    aria-label="Mix name"
                    disabled={!!busy}
                  />
                  <textarea
                    className="studio-input studio-textarea"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    maxLength={2000}
                    rows={2}
                    placeholder="Describe this mix…"
                    aria-label="Mix description"
                    disabled={!!busy}
                  />
                  <p className="studio-meta">
                    {trackIds.length} {trackIds.length === 1 ? "song" : "songs"} · from the PUBLIC catalog
                  </p>
                </div>
              </div>

              <div className="studio-list-head">
                <h3>Tracklist</h3>
                <button type="button" onClick={buildMix} disabled={!!busy}>
                  {busy === "generate" ? <Loader2 size={14} className="animate-spin" /> : "Try again"}
                </button>
              </div>

              <StudioTracklist
                tracks={draftTracks}
                pinnedIds={pinnedIds}
                colors={colors}
                onMove={moveTrack}
                onRemove={removeTrack}
                onTogglePin={togglePin}
                disabled={!!busy}
              />
            </div>
          ) : null}
        </div>

        <footer className="studio-foot">
          {stage === "result" ? (
            <StudioRefine
              value={refine}
              onChange={setRefine}
              onSubmit={refineMix}
              busy={busy === "refine"}
              disabled={!!busy}
            />
          ) : null}
          <div className="studio-foot-row">
            <div className="studio-visibility studio-visibility-compact">
              <Switch
                checked={isPublic}
                onCheckedChange={setIsPublic}
                aria-label="Make playlist public"
                disabled={!!busy}
              />
              <span>{isPublic ? "Public" : "Private"}</span>
            </div>
            {stage === "result" ? (
              <button
                type="button"
                className="studio-button"
                onClick={playDraft}
                disabled={!draftTracks.length || !!busy}
              >
                <Play size={15} fill="currentColor" /> Play
              </button>
            ) : null}
            <button
              type="button"
              className="studio-button studio-button-primary"
              onClick={save}
              disabled={!canSave || !!busy}
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : null}
              {saving ? "Saving…" : "Save playlist"}
            </button>
          </div>
          {(stage === "result" || (stage === "compose" && mode === "manual")) && error ? (
            <p role="alert" className="studio-error">
              {error}
            </p>
          ) : null}
        </footer>
      </section>
    </div>,
    document.body
  );
}