import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { usePlayer } from "@/context/PlayerContext";
import { actionError } from "@/lib/actionError";
import { getPublishedTracks } from "@/lib/catalogCache";
import { aiErrorMessage, generateMix, playableTracks } from "@/lib/aiPlaylist";
import { buildCatalogMix, isQuotaError } from "@/lib/catalogMix";
import { catalogFilterGroups, composeFilterPrompt, filtersFromCriteria } from "@/lib/catalogFilters";
import { createMixRunner, resolveCoverArt } from "@/lib/playlistStudio";
import { flowColors, makeFlowCover } from "@/lib/flowArtwork";
import StudioAddSongs from "@/components/playlist/studio/StudioAddSongs";
import StudioCatalogFilters from "@/components/playlist/studio/StudioCatalogFilters";
import StudioComposer from "@/components/playlist/studio/StudioComposer";
import StudioDetails from "@/components/playlist/studio/StudioDetails";
import StudioHead from "@/components/playlist/studio/StudioHead";
import StudioHero from "@/components/playlist/studio/StudioHero";
import StudioMatching from "@/components/playlist/studio/StudioMatching";
import StudioTracklist from "@/components/playlist/studio/StudioTracklist";
import "./studio/playlist-studio.css";

const EXAMPLES = ["Late-night drill for a rainy drive", "Sunlit soul and funk, nothing sad", "Afrobeats for a backyard party"];

// One screen for making a playlist: name it and add songs by hand, or describe
// a mix in the fixed composer below. The same composer refines the result.
export default function PlaylistStudio({ onClose, onCreated }) {
  const { user } = useAuth();
  const player = usePlayer();
  const [stage, setStage] = useState("draft");
  const [prompt, setPrompt] = useState("");
  const [refine, setRefine] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [trackIds, setTrackIds] = useState([]);
  const [pinnedIds, setPinnedIds] = useState([]);
  const [constraints, setConstraints] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [quota, setQuota] = useState(false);
  const [catalog, setCatalog] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [coverError, setCoverError] = useState("");
  const [seed, setSeed] = useState("");
  const [details, setDetails] = useState(false);
  const [catalogMode, setCatalogMode] = useState(false);
  const [filters, setFilters] = useState({});
  const [fallback, setFallback] = useState(false);

  const alive = useRef(true);
  const pending = useRef(false);
  const attempt = useRef(0);
  const runner = useRef(null);
  const titleRef = useRef(null);
  const detailsTrigger = useRef(null);
  const restoreFocus = useRef(false);
  const bodyRef = useRef(null);
  const wantsName = useRef(false);
  if (!runner.current) runner.current = createMixRunner(generateMix);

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

  // Keep the fixed composer above the phone keyboard.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      document.documentElement.style.setProperty("--studio-keyboard-inset", inset + "px");
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      document.documentElement.style.removeProperty("--studio-keyboard-inset");
    };
  }, []);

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

  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const timer = setTimeout(() => titleRef.current?.focus(), 90);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!details || !wantsName.current) return;
    wantsName.current = false;
    const timer = setTimeout(() => titleRef.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, [details]);

  // Leaving details puts focus back on the control that opened it, once the
  // draft is on screen again.
  useEffect(() => {
    if (details || !restoreFocus.current) return;
    restoreFocus.current = false;
    detailsTrigger.current?.focus();
  }, [details]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [stage, details]);

  const byId = useMemo(() => new Map((catalog || []).map((track) => [track.id, track])), [catalog]);
  const filterGroups = useMemo(() => catalogFilterGroups(catalog || [], filters), [catalog, filters]);
  const draftTracks = useMemo(() => trackIds.map((id) => byId.get(id)).filter(Boolean), [trackIds, byId]);
  const colors = useMemo(() => flowColors(seed || prompt || title || "public"), [seed, prompt, title]);
  const saving = busy === "save";

  async function rowsForMix() {
    if (catalog?.length) return catalog;
    const rows = playableTracks(await getPublishedTracks(), { allowExplicit: user?.show_explicit === true });
    if (alive.current) setCatalog(rows);
    return rows;
  }

  // Quota exhaustion only: the mix is built locally from the published catalog,
  // with no integration call. Every other failure keeps its existing AI error.
  // Returns "ready", "picks" (leave the draft, show the catalog filters) or
  // "conflict" (leave the draft, explain what to unpin or change).
  function runFallback({ rows, size, text, instruction = "", constraints: rules = [], current = [], pinned = [] }) {
    const outcome = buildCatalogMix({ prompt: text, rows, user, size, pinned, constraints: rules, current, instruction });
    setCatalogMode(true);
    setQuota(false);
    if (outcome.status !== "ready") {
      setFallback(false);
      setError(outcome.message || "");
      return outcome.status;
    }
    setFallback(true);
    setError(outcome.note || "");
    setTitle(outcome.mix.title || "Catalog mix");
    setDescription(outcome.mix.description || "");
    setTrackIds(outcome.mix.trackIds);
    setSeed(text || prompt);
    setFilters(filtersFromCriteria(outcome.criteria));
    return "ready";
  }

  async function buildMix(override) {
    const text = (override ?? prompt).trim();
    if (!text || pending.current) return;
    const ticket = ++attempt.current;
    pending.current = true;
    setBusy("generate");
    setError("");
    setQuota(false);
    setSubmitted(text);
    setStage("matching");
    try {
      const rows = await rowsForMix();
      const result = await runner.current.run({ prompt: text, rows, user, size: 16 });
      if (!alive.current || ticket !== attempt.current || result.status === "cancelled") return;
      if (result.status === "failed") {
        if (isQuotaError(result.error)) {
          const outcome = runFallback({ rows, size: 16, text });
          if (outcome === "ready") {
            setPinnedIds([]);
            setConstraints([]);
            setStage("result");
          } else if (outcome) {
            setStage("draft");
          }
          return;
        }
        setError(aiErrorMessage(result.error));
        setQuota(false);
        setStage("draft");
        return;
      }
      setFallback(false);
      setTitle(result.mix.title || "Untitled mix");
      setDescription(result.mix.description || "");
      setTrackIds(result.mix.trackIds);
      setPinnedIds([]);
      setConstraints([]);
      setSeed(text);
      setStage("result");
    } catch (failure) {
      if (!alive.current || ticket !== attempt.current) return;
      if (isQuotaError(failure)) {
        const outcome = runFallback({ rows: catalog || [], size: 16, text });
        if (outcome === "ready") {
          setPinnedIds([]);
          setConstraints([]);
          setStage("result");
        } else if (outcome) {
          setStage("draft");
        }
        return;
      }
      setError(aiErrorMessage(failure));
      setQuota(false);
      setStage("draft");
    } finally {
      if (alive.current && ticket === attempt.current) {
        pending.current = false;
        setBusy("");
      }
    }
  }

  function cancelMatching() {
    runner.current.cancel();
    attempt.current += 1;
    pending.current = false;
    setBusy("");
    setError("");
    setStage("draft");
  }

  async function refineMix(override) {
    const instruction = (override ?? refine).trim();
    if (!instruction || pending.current) return;
    const ticket = ++attempt.current;
    pending.current = true;
    setBusy("refine");
    setError("");
    setQuota(false);
    try {
      const result = await runner.current.run({
        prompt: prompt.trim() || title,
        rows: catalog || [],
        user,
        size: Math.max(8, trackIds.length),
        pinned: pinnedIds,
        constraints,
        current: trackIds,
        instruction,
      });
      if (!alive.current || ticket !== attempt.current || result.status === "cancelled") return;
      if (result.status === "failed") {
        if (isQuotaError(result.error)) {
          const outcome = runFallback({
            rows: catalog || [],
            size: Math.max(8, trackIds.length),
            text: prompt.trim() || title,
            instruction,
            constraints,
            current: trackIds,
            pinned: pinnedIds,
          });
          if (outcome === "ready") {
            setConstraints((previous) => [...previous, instruction]);
            setRefine("");
          }
          return;
        }
        setError(aiErrorMessage(result.error));
        setQuota(false);
        return;
      }
      setFallback(false);
      if (result.mix.title) setTitle(result.mix.title);
      if (result.mix.description) setDescription(result.mix.description);
      setTrackIds(result.mix.trackIds);
      setConstraints((previous) => [...previous, instruction]);
      setRefine("");
    } catch (failure) {
      if (!alive.current || ticket !== attempt.current) return;
      if (isQuotaError(failure)) {
        const outcome = runFallback({
          rows: catalog || [],
          size: Math.max(8, trackIds.length),
          text: prompt.trim() || title,
          instruction,
          constraints,
          current: trackIds,
          pinned: pinnedIds,
        });
        if (outcome === "ready") {
          setConstraints((previous) => [...previous, instruction]);
          setRefine("");
        }
        return;
      }
      setError(aiErrorMessage(failure));
    } finally {
      if (alive.current && ticket === attempt.current) {
        pending.current = false;
        setBusy("");
      }
    }
  }

  // The chips compose one catalog request. The same local engine builds it, and
  // the draft's pinned and still-matching songs stay where they fit.
  function applyFilters() {
    if (pending.current) return;
    const text = composeFilterPrompt(filters);
    if (!text) return;
    setPrompt(text);
    setRefine("");
    setError("");
    const outcome = runFallback({
      rows: catalog || [],
      size: Math.max(8, trackIds.length),
      text,
      current: trackIds,
      pinned: pinnedIds,
    });
    setConstraints(outcome === "ready" ? [text] : []);
    if (outcome === "ready") setStage("result");
  }

  // Tapping a selected chip clears just that filter.
  function toggleFilter(key, value) {
    setFilters((previous) => {
      const next = { ...previous };
      if (previous[key] === value) delete next[key];
      else next[key] = value;
      return next;
    });
  }

  async function save() {
    if (pending.current) return;
    if (!user?.id) {
      setError("Sign in to save a playlist.");
      return;
    }
    const name = title.trim();
    if (!name) {
      setError("Give this playlist a name before saving.");
      wantsName.current = true;
      setDetails(true);
      return;
    }
    pending.current = true;
    setBusy("save");
    setError("");
    try {
      let cover_art_url = "";
      try {
        cover_art_url = await resolveCoverArt({
          coverFile,
          upload: (file) => base44.integrations.Core.UploadFile({ file }),
          makeFlowCover,
          seed: seed || prompt || name,
        });
      } catch {
        // A chosen cover has to land, so nothing is created without it.
        if (alive.current) {
          setError("Your cover couldn’t upload. Your draft and cover are still here, so try saving again.");
        }
        return;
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
      pending.current = false;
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
    if (!file?.type.startsWith("image/")) {
      setCoverError("Choose an image file, like a JPG or PNG.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCoverError("That image is over 10 MB. Choose a smaller file.");
      return;
    }
    setCoverError("");
    setError("");
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  }

  // Dropping a chosen cover returns the playlist to the generated FLOW artwork;
  // the preview's object URL is released by the effect that owns it.
  function clearCover() {
    setCoverFile(null);
    setCoverPreview("");
    setCoverError("");
    setError("");
  }

  function openDetails() {
    setDetails(true);
  }

  function closeDetails() {
    restoreFocus.current = true;
    setDetails(false);
  }

  function requestClose() {
    if (busy === "save") return;
    onClose();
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
        if (event.key !== "Escape") return;
        event.stopPropagation();
        if (details) closeDetails();
        else if (stage === "matching") cancelMatching();
        else if (!busy) onClose();
      }}
      className="playlist-studio-overlay"
    >
      <div
        className="playlist-studio-scrim"
        onClick={() => {
          if (!details && !busy) onClose();
        }}
      />
      <section
        className="playlist-studio-panel"
        data-stage={stage}
        data-details={details}
        aria-busy={!!busy}
      >
        <div className="studio-glow" aria-hidden="true" />
        <StudioHead
          details={details}
          saving={saving}
          busy={!!busy}
          signedIn={!!user?.id}
          onClose={requestClose}
          onSave={save}
          onBack={closeDetails}
          onDone={closeDetails}
        />

        <div className="studio-body" ref={bodyRef}>
          {details ? (
            <>
              {error ? (
                <div role="alert" className="studio-error">
                  <p>{error}</p>
                </div>
              ) : null}
              <StudioDetails
                name={title}
                onName={setTitle}
                description={description}
                onDescription={setDescription}
                isPublic={isPublic}
                onPublic={setIsPublic}
                coverPreview={coverPreview}
                onCover={chooseCover}
                onRemoveCover={clearCover}
                coverError={coverError}
                nameRef={titleRef}
                disabled={saving}
              />
            </>
          ) : (
            <>
              <StudioHero
                title={title}
                onTitle={setTitle}
                titleRef={titleRef}
                count={draftTracks.length}
                isPublic={isPublic}
                colors={colors}
                seed={seed || prompt || title || "public"}
                coverPreview={coverPreview}
                onDetails={openDetails}
                onPlay={playDraft}
                detailsRef={detailsTrigger}
                disabled={saving}
                canPlay={!!draftTracks.length && !busy}
              />

              {catalogMode ? (
                <StudioCatalogFilters
                  groups={filterGroups}
                  selected={filters}
                  onToggle={toggleFilter}
                  onClear={() => setFilters({})}
                  onApply={applyFilters}
                  applyLabel={stage === "result" ? "Apply" : "Build mix"}
                  busy={!!busy}
                  disabled={catalog === null}
                />
              ) : null}

              {stage === "matching" ? (
                <StudioMatching prompt={submitted} onCancel={cancelMatching} />
              ) : (
                <>
                  <StudioAddSongs
                    catalog={catalog}
                    chosenIds={trackIds}
                    onAdd={addTrack}
                    loading={catalog === null}
                    disabled={!!busy}
                  />

                  {draftTracks.length ? (
                    <>
                      {stage === "result" ? (
                        <div className="studio-list-head">
                          <h3>
                            Your mix
                            {fallback ? <span className="studio-mix-badge">Catalog mix</span> : null}
                          </h3>
                          <button
                            type="button"
                            className="studio-chip"
                            onClick={() => buildMix()}
                            disabled={!!busy || !prompt.trim()}
                          >
                            <RotateCcw size={13} aria-hidden="true" /> Try again
                          </button>
                        </div>
                      ) : null}
                      <StudioTracklist
                        tracks={draftTracks}
                        pinnedIds={pinnedIds}
                        onMove={moveTrack}
                        onRemove={removeTrack}
                        onTogglePin={togglePin}
                        disabled={!!busy}
                      />
                    </>
                  ) : (
                    <div className="studio-empty">
                      <p className="studio-empty-title">No songs yet</p>
                      <p className="studio-empty-copy">Add songs above, or start from one of these:</p>
                      <div className="studio-empty-examples">
                        {EXAMPLES.map((example) => (
                          <button
                            key={example}
                            type="button"
                            className="studio-example"
                            onClick={() => setPrompt(example)}
                            disabled={!!busy}
                          >
                            {example}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {details ? null : (
          <footer className="studio-foot">
            {error ? (
              <div role="alert" className="studio-error">
                <p>{quota ? "Mix generation is unavailable right now." : error}</p>
              </div>
            ) : null}
            {stage === "result" ? (
              <StudioComposer
                value={refine}
                onChange={setRefine}
                onSubmit={refineMix}
                busy={busy === "refine"}
                disabled={!!busy}
                placeholder="Refine this mix: more energy, drop the sad ones…"
                ariaLabel="Refine this mix"
                sendLabel="Refine this mix"
              />
            ) : (
              <StudioComposer
                value={prompt}
                onChange={setPrompt}
                onSubmit={buildMix}
                busy={busy === "generate"}
                disabled={!!busy}
                placeholder="Describe a mix: a mood, a genre, an era…"
                ariaLabel="Describe your mix"
                sendLabel="Generate mix"
              />
            )}
          </footer>
        )}
      </section>
    </div>,
    document.body
  );
}