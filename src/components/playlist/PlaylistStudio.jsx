import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { usePlayer } from "@/context/PlayerContext";
import { getPublishedTracks } from "@/lib/catalogCache";
import { aiErrorMessage, generateMix, mixSongKey, playableTracks, shortlist } from "@/lib/aiPlaylist";
import { buildCatalogMix, isQuotaError } from "@/lib/catalogMix";
import { EMPTY_FILTERS, composeMixPrompt, filterCount, filterGenres, filtersActive } from "@/lib/mixFilters";
import { createMixRunner, createPlaylist, resolveCoverArt, saveErrorMessage } from "@/lib/playlistStudio";
import { flowColors, makeFlowCover } from "@/lib/flowArtwork";
import QueueLibraryPicker from "@/components/QueueLibraryPicker";
import { useMixArtworkColors } from "@/lib/useMixArtworkColors";
import StudioComposer from "@/components/playlist/studio/StudioComposer";
import StudioFiltersToggle from "@/components/playlist/studio/StudioFiltersToggle";
import StudioMixFilters from "@/components/playlist/studio/StudioMixFilters";
import StudioDetails from "@/components/playlist/studio/StudioDetails";
import StudioHead from "@/components/playlist/studio/StudioHead";
import StudioHero from "@/components/playlist/studio/StudioHero";
import StudioMatching from "@/components/playlist/studio/StudioMatching";
import StudioTracklist from "@/components/playlist/studio/StudioTracklist";
import "./studio/playlist-studio.css";
import "./studio/studio-composer.css";
import "./studio/studio-phone.css";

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
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [songPickerOpen, setSongPickerOpen] = useState(false);
  const [catalog, setCatalog] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [coverError, setCoverError] = useState("");
  const [seed, setSeed] = useState("");
  const [details, setDetails] = useState(false);

  const alive = useRef(true);
  const pending = useRef(false);
  const attempt = useRef(0);
  const matchingReturnStage = useRef("draft");
  const heardMixIds = useRef(new Set());
  const runner = useRef(null);
  const titleRef = useRef(null);
  const detailsTrigger = useRef(null);
  const filtersToggle = useRef(null);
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
  const draftTracks = useMemo(() => trackIds.map((id) => byId.get(id)).filter(Boolean), [trackIds, byId]);
  const genreOptions = useMemo(() => filterGenres(catalog || []), [catalog]);
  const hasFilters = filtersActive(filters);
  const neutralColors = useMemo(() => flowColors(seed || prompt || title || "public"), [seed, prompt, title]);
  const colors = useMixArtworkColors(stage === "result" ? draftTracks : [], neutralColors);
  const selectedCount = Number(filters.count) || 0;
  const saving = busy === "save";

  async function rowsForMix() {
    if (catalog?.length) return catalog;
    const rows = playableTracks(await getPublishedTracks(), { allowExplicit: user?.show_explicit === true });
    if (alive.current) setCatalog(rows);
    return rows;
  }

  // Quota exhaustion only: the mix is built locally from the published catalog,
  // with no integration call. Every other failure keeps its existing AI error.
  // Returns "ready", "picks" or "conflict" — anything but ready leaves the draft
  // in place and explains what to change.
  function runFallback({ rows, size, text, instruction = "", constraints: rules = [], current = [], pinned = [], previousIds }) {
    let outcome = buildCatalogMix({ prompt: text, rows, user, size, pinned, constraints: rules, current, instruction });
    if (outcome.status !== "ready" && !instruction && !filters.genre && /request needs a genre/i.test(outcome.message || "")) {
      const ranked = shortlist(rows, text);
      const pinSet = new Set(pinned);
      const trackIds = [...pinned, ...ranked.filter((track) => !pinSet.has(track.id)).map((track) => track.id)]
        .slice(0, Math.max(size, pinned.length));
      if (trackIds.length) {
        outcome = { status: "ready", mix: { title: text.slice(0, 60), description: "", trackIds }, note: "Closest matches from Public." };
      }
    }
    if (outcome.status !== "ready") {
      setError(outcome.message || "");
      return outcome.status;
    }
    if (previousIds?.size && !outcome.mix.trackIds.some((id) => !previousIds.has(id))) {
      setError("No different songs match this mix. Try changing your filters.");
      return "picks";
    }
    setError(outcome.note || (selectedCount && outcome.mix.trackIds.length < selectedCount ? `Found ${outcome.mix.trackIds.length} matching songs.` : ""));
    setTitle(outcome.mix.title || "New mix");
    setDescription(outcome.mix.description || "");
    outcome.mix.trackIds.forEach((id) => heardMixIds.current.add(id));
    setTrackIds(outcome.mix.trackIds);
    setSeed(text || prompt);
    return "ready";
  }

  async function buildMix(override) {
    const text = composeMixPrompt(override ?? prompt, filters);
    if (!text || pending.current) return;
    const previousStage = stage === "result" ? "result" : "draft";
    matchingReturnStage.current = previousStage;
    const mixOptions = previousStage === "result" ? { pinned: pinnedIds, constraints } : {};
    const previousIds = new Set(previousStage === "result" ? [...heardMixIds.current, ...trackIds] : []);
    const pins = new Set(pinnedIds);
    const alternateRows = (rows) => {
      if (!previousIds.size) return rows;
      const previousSongs = new Set(rows.filter((track) => previousIds.has(track.id)).map(mixSongKey).filter(Boolean));
      return rows.filter((track) => pins.has(track.id) || (!previousIds.has(track.id) && !previousSongs.has(mixSongKey(track))));
    };
    const retryMessage = "No different songs match this mix. Try changing your filters.";
    const ticket = ++attempt.current;
    pending.current = true;
    setBusy("generate");
    setError("");
    setSubmitted(text);
    setStage("matching");
    try {
      const rows = alternateRows(await rowsForMix());
      if (!alive.current || ticket !== attempt.current) return;
      if (previousIds.size && !rows.some((track) => !previousIds.has(track.id))) {
        setError(retryMessage);
        setStage(previousStage);
        return;
      }
      const result = await runner.current.run({ prompt: text, rows, user, size: selectedCount || 16, ...mixOptions });
      if (!alive.current || ticket !== attempt.current || result.status === "cancelled") return;
      if (result.status === "failed") {
        if (isQuotaError(result.error)) {
          const outcome = runFallback({ rows, size: selectedCount || 16, text, ...mixOptions, previousIds });
          if (outcome === "ready") {
            setStage("result");
          } else if (outcome) {
            setStage(previousStage);
          }
          return;
        }
        setError(aiErrorMessage(result.error));
        setStage(previousStage);
        return;
      }
      if (previousIds.size && !result.mix.trackIds.some((id) => !previousIds.has(id))) {
        setError(retryMessage);
        setStage(previousStage);
        return;
      }
      if (selectedCount && result.mix.trackIds.length < selectedCount) setError(`Found ${result.mix.trackIds.length} matching songs.`);
      setTitle(result.mix.title || "Untitled mix");
      setDescription(result.mix.description || "");
      result.mix.trackIds.forEach((id) => heardMixIds.current.add(id));
      setTrackIds(result.mix.trackIds);
      setSeed(text);
      setStage("result");
    } catch (failure) {
      if (!alive.current || ticket !== attempt.current) return;
      if (isQuotaError(failure)) {
        const outcome = runFallback({ rows: alternateRows(catalog || []), size: selectedCount || 16, text, ...mixOptions, previousIds });
        if (outcome === "ready") {
          setStage("result");
        } else if (outcome) {
          setStage(previousStage);
        }
        return;
      }
      setError(aiErrorMessage(failure));
      setStage(previousStage);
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
    setStage(matchingReturnStage.current);
  }

  async function refineMix(override) {
    const instruction = (override ?? refine).trim();
    if (!instruction || pending.current) return;
    const base = composeMixPrompt(prompt.trim() || title, filters);
    const ticket = ++attempt.current;
    pending.current = true;
    setBusy("refine");
    setError("");
    try {
      const result = await runner.current.run({
        prompt: base,
        rows: catalog || [],
        user,
        size: selectedCount || Math.max(8, trackIds.length),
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
            size: selectedCount || Math.max(8, trackIds.length),
            text: base,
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
        return;
      }
      if (result.mix.title) setTitle(result.mix.title);
      if (result.mix.description) setDescription(result.mix.description);
      result.mix.trackIds.forEach((id) => heardMixIds.current.add(id));
      setTrackIds(result.mix.trackIds);
      setConstraints((previous) => [...previous, instruction]);
      setRefine("");
    } catch (failure) {
      if (!alive.current || ticket !== attempt.current) return;
      if (isQuotaError(failure)) {
        const outcome = runFallback({
          rows: catalog || [],
          size: selectedCount || Math.max(8, trackIds.length),
          text: base,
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
      // The app's authorised save path, so an ordinary listener can save a
      // draft made of published songs by any artist.
      const playlist = await createPlaylist(base44, {
        name,
        description: description.trim(),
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
      if (alive.current) setError(saveErrorMessage(failure, "Couldn’t save this playlist. Your draft is still here, try again."));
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

  // Folding the filters hands focus back to the round button that opened them,
  // so the keyboard never lands on a hidden select.
  function closeFilters() {
    setFiltersOpen(false);
    filtersToggle.current?.focus();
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
        className={"playlist-studio-panel" + (details ? "" : " min-[1024px]:!w-[min(920px,calc(100vw-64px))] min-[1024px]:!max-w-none")}
        data-stage={stage}
        data-details={details}
        aria-busy={!!busy}
      >
        {songPickerOpen ? (
          <QueueLibraryPicker open catalog={catalog} chosenIds={trackIds} onAddTrack={(track) => addTrack(track.id)} onClose={() => setSongPickerOpen(false)} />
        ) : null}
        <div className="studio-glow" aria-hidden="true" />
        <StudioHead
          details={details}
          saving={saving}
          busy={!!busy}
          signedIn={!!user?.id}
          onClose={requestClose}
          onSave={save}
          onDetails={openDetails}
          detailsRef={detailsTrigger}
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
              <div className="grid min-w-0 content-start gap-3 max-[639px]:min-h-full max-[639px]:grid-rows-[auto_minmax(min-content,1fr)] max-[639px]:content-stretch min-[1024px]:grid-cols-[220px_minmax(0,1fr)] min-[1024px]:gap-7">
                <div className="min-w-0 min-[1024px]:[&_.studio-art]:!h-auto min-[1024px]:[&_.studio-art]:!w-full min-[1024px]:[&_.studio-art]:aspect-square min-[1024px]:[&_.studio-hero]:!grid min-[1024px]:[&_.studio-hero]:!grid-cols-1 min-[1024px]:[&_.studio-hero]:!gap-4">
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
                    disabled={saving}
                    canPlay={!!draftTracks.length && !busy}
                  />
                </div>
                <div className={"min-w-0 " + (!draftTracks.length && stage === "draft" ? "max-[639px]:flex max-[639px]:flex-col max-[639px]:justify-end " : "") + "min-[1024px]:border-l min-[1024px]:border-white/10 min-[1024px]:pl-7"}>
                  {stage === "matching" ? (
                    <StudioMatching prompt={submitted} onCancel={cancelMatching} />
                  ) : (
                    <>
                      {draftTracks.length ? (
                        <>
                          {stage === "result" ? (
                            <div className="studio-list-head max-[639px]:!mb-2 max-[639px]:!justify-end">
                              <h3 className="max-[639px]:sr-only">Your mix</h3>
                              <button
                                type="button"
                                className="studio-chip max-[639px]:!w-11 max-[639px]:!min-w-11 max-[639px]:!px-0 max-[639px]:!justify-center"
                                aria-label="Try again"
                                title="Try again"
                                onClick={() => buildMix()}
                                disabled={!!busy || (!prompt.trim() && !filtersActive(filters))}
                              >
                                <RotateCcw size={16} aria-hidden="true" />
                                <span className="max-[639px]:hidden">Try again</span>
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
                        <div className="studio-empty max-[639px]:!mt-0 max-[639px]:!text-center max-[639px]:!items-center max-[639px]:!pb-2">
                          <p className="studio-empty-title">No songs yet</p>
                          <p className="studio-empty-copy">Tap + to add songs, or choose a mix idea.</p>
                          <div className="studio-empty-examples max-[639px]:!flex max-[639px]:!justify-center max-[639px]:!gap-1.5" role="group" aria-label="Example mix ideas">
                            {EXAMPLES.map((example) => (
                              <button
                                key={example}
                                type="button"
                                className="studio-example"
                                aria-pressed={prompt === example}
                                aria-label={"Use this example mix: " + example}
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
                </div>
              </div>
            </>
          )}
        </div>

        {details ? null : (
          <footer className="studio-foot min-[1024px]:!pl-[calc(247px+var(--studio-footer-inset,20px))]">
            {error ? (
              <div role="alert" className="studio-error">
                <p>{error}</p>
              </div>
            ) : null}
            {filtersOpen && stage !== "matching" ? (
              <button type="button" className="studio-add-row" disabled={!!busy} onClick={() => setSongPickerOpen(true)}>
                Add songs
              </button>
            ) : null}
            <StudioMixFilters
              genres={genreOptions}
              filters={filters}
              onChange={setFilters}
              onClear={() => setFilters(EMPTY_FILTERS)}
              active={hasFilters}
              disabled={!!busy}
              open={filtersOpen}
              onClose={closeFilters}
            />
            {/* The filters control and the prompt bar are siblings in one row,
                the round button bottom aligned beside the field as it grows. */}
            <div className="studio-mix-row">
              <StudioFiltersToggle
                open={filtersOpen}
                count={filterCount(filters)}
                onToggle={() => (filtersOpen ? closeFilters() : setFiltersOpen(true))}
                disabled={!!busy}
                buttonRef={filtersToggle}
              />
              {stage === "result" ? (
                <StudioComposer
                  value={refine}
                  onChange={setRefine}
                  onSubmit={refineMix}
                  busy={busy === "refine"}
                  disabled={!!busy}
                  placeholder="Refine this mix…"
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
                  allowEmpty={hasFilters}
                  placeholder="Describe a mix…"
                  ariaLabel="Describe your mix"
                  sendLabel="Build mix"
                />
              )}
            </div>
          </footer>
        )}
      </section>
    </div>,
    document.body
  );
}