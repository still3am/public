import { useEffect, useRef, useState } from "react";
import { AudioLines, Check } from "lucide-react";
import { usePlayer } from "@/context/PlayerContext";
import { createMelodyVoiceCapture } from "@/lib/melodyVoiceCapture";
import { createMelodyVoiceEndpoint, hasSustainedVoiceInput } from "@/lib/melodyVoiceInput";
import { buildMelodySpeakerProfile, createMelodySpeaker, matchesMelodySpeaker, readLegacyMelodySpeaker } from "@/lib/melodySpeaker";
import { removeMelodyVoiceProfile, saveMelodyVoiceProfile } from "@/lib/melodyVoiceProfile";

const phrases = [
"Hey Melody, play something I’d like.",
"Hey Melody, what have I been listening to?",
"Hey Melody, what song is playing?"];


export default function MelodyVoiceSetup({ owner, accountVoice }) {
  const enrolled = Boolean(accountVoice.profile);
  const legacy = readLegacyMelodySpeaker(owner);
  const [retraining, setRetraining] = useState(false);
  const [step, setStep] = useState(0);
  const player = usePlayer();
  const [status, setStatus] = useState("");
  const [phase, setPhase] = useState("ready");
  const busy = phase !== "ready";
  const meter = useRef(null);
  const speaker = useRef(null);
  const voiceCapture = useRef(null);
  const job = useRef(null);
  const samplesSoFar = useRef([]);

  useEffect(() => () => {
    job.current?.controller.abort();
    job.current?.capture?.stop();
    job.current?.releaseAudio?.();
    if (job.current) job.current.releaseAudio = null;
    speaker.current?.dispose();
    voiceCapture.current?.dispose();
  }, []);

  async function captureVoice() {
    if (job.current) return;
    const attempt = { controller: new AbortController(), capture: null, releaseAudio: player.duckForVoice() };
    const { signal } = attempt.controller;
    job.current = attempt;
    setPhase("opening");
    setStatus("Opening microphone…");
    try {
      const finishPhrase = createMelodyVoiceEndpoint(() => attempt.capture?.stop(), { minSpeechMs: 850 });
      voiceCapture.current ??= createMelodyVoiceCapture();
      attempt.capture = await voiceCapture.current.record({ ms: 10000, signal, onLevel: (level) => {
          if (signal.aborted) return;
          finishPhrase(level);
          meter.current?.style.setProperty("--voice-level", String(Math.min(1, level * 3)));
        } });
      if (signal.aborted) {attempt.capture.stop();return;}
      setPhase("listening");
      setStatus("Listening. Say the phrase now.");
      const samples = await attempt.capture.done;
      attempt.releaseAudio?.();
      attempt.releaseAudio = null;
      if (signal.aborted) return;
      setPhase("checking");
      setStatus(step === 0 ? "Checking your voice. First setup may take a minute." : "Checking the voice match…");
      if (!samples || !hasSustainedVoiceInput(samples, 16000, 40)) throw new Error("I didn’t hear enough speech. Try that phrase again.");
      speaker.current ??= createMelodySpeaker();
      const vector = await speaker.current.embed(samples, signal, percent => {
        if (!signal.aborted) setStatus(percent >= 100 ? "Preparing the voice model…" : "Downloading the voice model… " + percent + "%");
      });
      if (signal.aborted) return;
      if (!vector) throw new Error("The voice sample couldn’t be read.");
      const prior = samplesSoFar.current;
      if (prior.length < 2) {
        if (prior.length && !matchesMelodySpeaker(prior[0], vector)) {
          throw new Error("That sounded different from the first sample. Try the second phrase again.");
        }
        samplesSoFar.current = [...prior, vector];
        setStep(prior.length + 1);
        setStatus(prior.length ? "One more phrase to check the match." : "First phrase captured.");
      } else {
        const profile = buildMelodySpeakerProfile(prior[0], prior[1], vector);
        setPhase("saving");
        setStatus("Saving your voice profile to Public…");
        await saveMelodyVoiceProfile(owner, profile);
        if (signal.aborted) return;
        samplesSoFar.current = [];
        setStep(0);
        setRetraining(false);
        setStatus("Your voice is ready. You can now open MELODY.");
        speaker.current.dispose();
      }
    } catch (error) {
      if (signal.aborted) return;
      setStatus(error.name === "NotAllowedError" ?
      (window.self !== window.top ? "This preview may block microphone access. Open Public directly and allow microphone access." : "Allow microphone access to set up MELODY.") :
      error.name === "QuotaExceededError" ? "Your browser couldn’t save the voice profile." :
      error.message || "Voice setup couldn’t finish. Try again.");
    } finally {
      attempt.releaseAudio?.();
      if (job.current === attempt) job.current = null;
      if (!signal.aborted) setPhase("ready");
    }
  }

  async function removeVoice() {
    setPhase("saving");
    try {
      await removeMelodyVoiceProfile(owner);
      samplesSoFar.current = [];
      setStep(0);
      setRetraining(false);
      setStatus("Voice profile removed.");
    } catch { setStatus("I couldn’t remove your voice profile from Public. Try again."); }
    finally { setPhase("ready"); }
  }

  async function saveExistingVoice() {
    if (!legacy || busy) return;
    setPhase("saving");
    setStatus("Saving your voice profile to Public…");
    try {
      await saveMelodyVoiceProfile(owner, legacy);
      setStatus("Your voice profile is saved to your Public account.");
    } catch { setStatus("I couldn’t save your voice profile. Try again."); }
    finally { setPhase("ready"); }
  }

  function resetSetup() {
    const attempt = job.current;
    attempt?.controller.abort();
    attempt?.capture?.stop();
    attempt?.releaseAudio?.();
    if (attempt) attempt.releaseAudio = null;
    job.current = null;
    setPhase("ready");
    setStep(0);
    setStatus("");
    samplesSoFar.current = [];
  }

  return <section className="space-y-4 p-4" aria-label="MELODY voice setup">
    <p className="text-sm leading-relaxed">Read three short phrases to teach MELODY your voice and check the match. Public saves a voice match profile privately to your account so you can use MELODY on other devices. Your recordings are processed here and aren’t uploaded.</p>
    {accountVoice.loading ? <p className="text-sm text-muted-foreground" role="status">Checking your account…</p>
    : accountVoice.error ? <button type="button" className="min-h-11 rounded-xl border px-3 text-sm" onClick={accountVoice.retry}>Retry loading your voice profile</button>
    : enrolled && !retraining ? <>
      <p className="flex items-center gap-2 text-sm font-medium"><Check size={16} aria-hidden="true" /> Your voice is ready</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className="min-h-11 rounded-xl border px-3 text-sm" onClick={() => {
          resetSetup();
          setRetraining(true);
        }}>Set up again</button>
        <button type="button" disabled={busy} className="min-h-11 rounded-xl px-3 text-sm" onClick={removeVoice}>Remove voice profile</button>
      </div>
    </> : <>
      {legacy && !enrolled && <button type="button" disabled={busy} className="min-h-11 rounded-xl border px-3 text-sm" onClick={saveExistingVoice}>
        Save this device’s voice profile to my account
      </button>}
      <div className="flex items-center gap-2" aria-label={"Phrase " + (step + 1) + " of " + phrases.length}>
        {phrases.map((phrase, index) => <span key={phrase} aria-hidden="true"
        className={"h-1.5 flex-1 rounded-full " + (index <= step ? "bg-foreground" : "bg-foreground/15")} />)}
      </div>
      <div className="rounded-2xl bg-foreground/[.06] p-4">
        <p className="text-xs text-muted-foreground">{step === 2 ? "Check your voice" : "Learn your voice"} · {step + 1} of {phrases.length}</p>
        <p className="mt-2 text-base font-semibold">“{phrases[step]}”</p>
        {phase === "listening" && <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/10">
          <div ref={meter} className="h-full w-full origin-left rounded-full bg-foreground/75 motion-safe:transition-transform"
          style={{ transform: "scaleX(var(--voice-level, 0))" }} />
        </div>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-foreground px-4 text-sm font-semibold text-background disabled:opacity-60"
        disabled={busy} onClick={captureVoice}><AudioLines size={16} aria-hidden="true" className="hidden" />{phase === "opening" ? "Opening mic…" : phase === "listening" ? "Listening…" : phase === "checking" ? "Checking voice…" : phase === "saving" ? "Saving…" : "Say the phrase"}</button>
        {phase !== "saving" && (busy || step > 0 || retraining) && <button type="button" className="min-h-11 px-3 text-sm" onClick={() => {
          resetSetup();
          if (retraining) setRetraining(false);
        }}>{busy || retraining ? "Cancel" : "Start over"}</button>}
      </div>
    </>}
    {status && <p role="status" className="text-xs leading-relaxed text-muted-foreground">{status}</p>}
  </section>;
}