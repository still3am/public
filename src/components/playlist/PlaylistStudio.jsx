import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, Music2, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { usePlayer } from "@/context/PlayerContext";
import { useLibrary } from "@/context/LibraryContext";
import { getRecentPlays } from "@/lib/recentPlays";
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
import StudioSuggestions from "@/components/playlist/studio/StudioSuggestions";
import "./studio/playlist-studio.css";
import "./studio/studio-composer.css";
import "./studio/studio-phone.css";

// One screen for making a playlist: name it and add songs by hand, or describe
// a mix in the fixed composer below. The same composer refines the result.
export default function PlaylistStudio({ onClose, onCreated }) {
  const { user } = useAuth();
  const player = usePlayer();
  const { ids: savedIds } = useLibrary();
  const recentPlays = useMemo(() => user?.id ? getRecentPlays() : [], [user?.id]);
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
  const finishMatchingMessage = useRef(null);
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
      finishMatchingMessage.current?.();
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
    getPublishedTracks().
    then((rows) => {
      if (active) setCatalog(playableTracks(rows, { allowExplicit: user?.show_explicit === true }));
    }).
    catch(() => {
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
  const colors = useMixArtworkColors(draftTracks, neutralColors);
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
  async function runFallback({ rows, size, text, instruction = "", constraints: rules = [], current = [], pinned = [], previousIds, beforeApply }) {
    let outcome = buildCatalogMix({ prompt: text, rows, user, size, pinned, constraints: rules, current, instruction });
    if (outcome.status !== "ready" && !instruction && !filters.genre && /request needs a genre/i.test(outcome.message || "")) {
      const ranked = shortlist(rows, text);
      const pinSet = new Set(pinned);
      const trackIds = [...pinned, ...ranked.filter((track) => !pinSet.has(track.id)).map((track) => track.id)].
      slice(0, Math.max(size, pinned.length));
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
    if (beforeApply && !await beforeApply()) return "cancelled";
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
      return rows.filter((track) => pins.has(track.id) || !previousIds.has(track.id) && !previousSongs.has(mixSongKey(track)));
    };
    const retryMessage = "No different songs match this mix. Try changing your filters.";
    const ticket = ++attempt.current;
    const isCurrent = () => alive.current && ticket === attempt.current;
    const messageRead = new Promise((resolve) => {
      finishMatchingMessage.current = resolve;
    });
    async function waitForMessage() {
      await messageRead;
      return isCurrent();
    }
    async function completeFallback(rows) {
      const outcome = await runFallback({
        rows, size: selectedCount || 16, text, ...mixOptions, previousIds, beforeApply: waitForMessage
      });
      if (isCurrent()) setStage(outcome === "ready" ? "result" : previousStage);
    }
    pending.current = true;
    setBusy("generate");
    setError("");
    setSubmitted(text);
    setStage("matching");
    try {
      const rows = alternateRows(await rowsForMix());
      if (!isCurrent()) return;
      if (previousIds.size && !rows.some((track) => !previousIds.has(track.id))) {
        setError(retryMessage);
        setStage(previousStage);
        return;
      }
      const result = await runner.current.run({ prompt: text, rows, user, size: selectedCount || 16, ...mixOptions });
      if (!isCurrent() || result.status === "cancelled") return;
      if (result.status === "failed") {
        if (isQuotaError(result.error)) {
          await completeFallback(rows);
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
      if (!await waitForMessage()) return;
      if (selectedCount && result.mix.trackIds.length < selectedCount) setError(`Found ${result.mix.trackIds.length} matching songs.`);
      setTitle(result.mix.title || "Untitled mix");
      setDescription(result.mix.description || "");
      result.mix.trackIds.forEach((id) => heardMixIds.current.add(id));
      setTrackIds(result.mix.trackIds);
      setSeed(text);
      setStage("result");
    } catch (failure) {
      if (!isCurrent()) return;
      if (isQuotaError(failure)) {
        await completeFallback(alternateRows(catalog || []));
        return;
      }
      setError(aiErrorMessage(failure));
      setStage(previousStage);
    } finally {
      if (isCurrent()) {
        finishMatchingMessage.current = null;
        pending.current = false;
        setBusy("");
      }
    }
  }

  function cancelMatching() {
    runner.current.cancel();
    attempt.current += 1;
    finishMatchingMessage.current?.();
    finishMatchingMessage.current = null;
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
        instruction
      });
      if (!alive.current || ticket !== attempt.current || result.status === "cancelled") return;
      if (result.status === "failed") {
        if (isQuotaError(result.error)) {
          const outcome = await runFallback({
            rows: catalog || [],
            size: selectedCount || Math.max(8, trackIds.length),
            text: base,
            instruction,
            constraints,
            current: trackIds,
            pinned: pinnedIds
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
        const outcome = await runFallback({
          rows: catalog || [],
          size: selectedCount || Math.max(8, trackIds.length),
          text: base,
          instruction,
          constraints,
          current: trackIds,
          pinned: pinnedIds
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
          seed: seed || prompt || name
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
        ...(coverFile ? {} : { flow_colors: colors })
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
  setPinnedIds((previous) => previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id]);
  const addTrack = (id) => setTrackIds((previous) => previous.includes(id) ? previous : [...previous, id]);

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
        if (details) closeDetails();else
        if (stage === "matching") cancelMatching();else
        if (filtersOpen) closeFilters();else
        if (!busy) onClose();
      }}
      className="playlist-studio-overlay">
      
      <div
        className="playlist-studio-scrim"
        onClick={() => {
          if (!details && !busy) onClose();
        }} />
      
      <section
        className={"playlist-studio-panel" + (details ? "" : " md:!w-[min(100%,720px)] md:h-[min(86dvh,780px)]")}
        data-stage={stage}
        data-details={details}
        aria-busy={!!busy && stage !== "matching"}>
        
        {songPickerOpen ?
        <QueueLibraryPicker open catalog={catalog} chosenIds={trackIds} onAddTrack={(track) => addTrack(track.id)} onClose={() => setSongPickerOpen(false)} /> :
        null}
        {stage === "matching" ?
        <StudioMatching key={attempt.current} prompt={submitted} colors={colors} onRead={finishMatchingMessage.current} onCancel={cancelMatching} /> :

        <>
        <div className="studio-glow" aria-hidden="true" />
        <StudioHead
            details={details}
            saving={saving}
            busy={!!busy}
            signedIn={!!user?.id}
            onClose={requestClose}
            onSave={save}
            onRetry={stage === "result" && draftTracks.length ? () => buildMix() : undefined}
            retryDisabled={!!busy || !prompt.trim() && !hasFilters}
            onDetails={openDetails}
            detailsRef={detailsTrigger}
            onBack={closeDetails}
            onDone={closeDetails} />
          

        <div className="studio-body" ref={bodyRef}>
          {details ?
            <>
              {error ?
              <div role="alert" className="studio-error">
                  <p>{error}</p>
                </div> :
              null}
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
                disabled={saving} />
              
            </> :

            <>
              <div className="grid min-h-full min-w-0 grid-rows-[auto_minmax(min-content,1fr)] gap-3">
                <div className="min-w-0">
                  {stage === "draft" && !draftTracks.length ? (
                    <div className="mx-auto grid w-full max-w-xl gap-5 px-3 pb-5 pt-[clamp(18px,5dvh,56px)] md:px-6">
                      <input ref={titleRef} className="studio-title-input !text-left !text-[clamp(2rem,7vw,3.25rem)] !leading-tight focus:!outline-none focus:!ring-0 focus:!shadow-none focus:!border-transparent focus:!bg-white/5"
                        value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="Playlist title" aria-label="Playlist name" disabled={saving} />
                      <button type="button" onClick={() => setSongPickerOpen(true)} disabled={!!busy}
                        className="flex min-h-14 w-fit items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3 text-sm font-semibold hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gray-400">
                        <span className="grid size-10 place-items-center rounded-xl bg-white/10"><Music2 size={18} aria-hidden="true" /></span>
                        Add Songs
                      </button>
                    </div>
                  ) : <StudioHero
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
                    canPlay={!!draftTracks.length && !busy} />}
                  
                </div>
                <div className={"min-w-0" + (!draftTracks.length && stage === "draft" ? " flex flex-col justify-end" : "")}>
                    <>
                      {draftTracks.length ?
                    <>
                          <StudioTracklist
                        tracks={draftTracks}
                        pinnedIds={pinnedIds}
                        onMove={moveTrack}
                        onRemove={removeTrack}
                        onTogglePin={togglePin}
                        disabled={!!busy} />
                      
                        </> :

                    null
                    }
                    </>
                </div>
              </div>
            </>
            }
        </div>

        {details ? null :
          <footer className={"studio-foot" + (stage === "draft" && !draftTracks.length ? " !mx-0 !gap-3 !rounded-t-[30px] !border-t-white/15 !bg-transparent !bg-gradient-to-b !from-[#28282c] !to-[#111113] !px-4 !pt-4 md:!px-6 [&_.studio-mix-row]:mx-auto [&_.studio-mix-row]:w-full [&_.studio-mix-row]:max-w-2xl" : "")}>
            {error ?
            <div role="alert" className="studio-error">
                <p>{error}</p>
              </div> :
            null}
            {filtersOpen ?
            <div className="mx-auto grid w-full max-w-md items-center gap-2.5 md:max-w-none md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] [&_.studio-filters]:!m-0 [&_.studio-filters]:!grid [&_.studio-filters]:!grid-cols-[minmax(0,1fr)_minmax(0,1fr)] [&_.studio-filters]:!gap-2 [&_.studio-filters]:!p-0 [&_.studio-filter]:min-w-0 [&_.studio-filter_select]:!h-11 [&_.studio-filter_select]:!w-full [&_.studio-filter_select]:!max-w-none">
                <button type="button" className="studio-add-row !flex !min-h-11 !items-center !gap-2 !rounded-full !px-3"
              disabled={!!busy} onClick={() => setSongPickerOpen(true)}>
                  <Plus size={16} className="shrink-0 hidden" aria-hidden="true" />
                  <strong className="min-w-0 flex-1 truncate text-left text-xs">Add songs</strong>
                  <ChevronRight size={14} className="shrink-0 opacity-60" aria-hidden="true" />
                </button>
                <StudioMixFilters
                genres={genreOptions}
                filters={filters}
                onChange={setFilters}
                disabled={!!busy}
                open={filtersOpen}
                onClose={closeFilters} />
              
              </div> :
            null}
            {/* The filters control and the prompt bar are siblings in one row,
                     the round button bottom aligned beside the field as it grows. */}
            <div className="studio-mix-row">
              <StudioFiltersToggle
                open={filtersOpen}
                count={filterCount(filters)}
                onToggle={() => filtersOpen ? closeFilters() : setFiltersOpen(true)}
                disabled={!!busy}
                buttonRef={filtersToggle} />
              
              {stage === "result" ?
              <StudioComposer
                value={refine}
                onChange={setRefine}
                onSubmit={refineMix}
                busy={busy === "refine"}
                disabled={!!busy}
                placeholder="Refine this mix…"
                ariaLabel="Refine this mix"
                sendLabel="Refine this mix" /> :


              <StudioComposer
                value={prompt}
                onChange={setPrompt}
                onSubmit={buildMix}
                busy={busy === "generate"}
                disabled={!!busy}
                allowEmpty={hasFilters}
                placeholder="What do you want to hear?"
                ariaLabel="Describe your mix"
                sendLabel="Build mix" />

              }
            </div>
            {stage === "draft" && !draftTracks.length && !filtersOpen ? (
              <section className="min-h-0 mx-auto w-full max-w-2xl max-h-[min(32dvh,230px)] overflow-y-auto overscroll-contain px-1 pb-1" aria-label="Mix ideas">
                <h2 className="mb-2.5 text-sm font-semibold text-white/85">Mix ideas</h2>
                <StudioSuggestions key={user?.id} catalog={catalog} recent={recentPlays} savedIds={savedIds} prompt={prompt} onSelect={setPrompt} disabled={!!busy} paused={songPickerOpen} />
              </section>
            ) : null}
          </footer>
          }
        </>
        }
      </section>
    </div>,
    document.body
  );
}