import { useEffect, useRef, useState } from "react";
import { recordClip } from "@/lib/melodyRecorder";
import { decodeMelodyClip } from "@/lib/melodyTranscribe";
import { hasSustainedVoiceInput } from "@/lib/melodyVoiceInput";
import { clearMelodySpeaker, createMelodySpeaker, readMelodySpeaker, saveMelodySpeaker } from "@/lib/melodySpeaker";

const phrases = ["Hey Melody, play something I’d like.", "Hey Melody, what have I been listening to?"];

export default function MelodyVoiceSetup({ owner }) {
  const [enrolled, setEnrolled] = useState(() => !!readMelodySpeaker(owner));
  const [step, setStep] = useState(0);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const speaker = useRef(null);
  const job = useRef(null);
  const first = useRef(null);

  useEffect(() => () => {
    job.current?.controller.abort();
    job.current?.capture?.stop();
    speaker.current?.dispose();
  }, []);

  async function captureVoice() {
    if (job.current) return;
    const attempt = { controller: new AbortController(), capture: null };
    const { signal } = attempt.controller;
    job.current = attempt;
    setBusy(true);
    setStatus("Opening microphone…");
    try {
      attempt.capture = await recordClip({ ms: 5000, speech: true });
      if (signal.aborted) { attempt.capture.stop(); return; }
      setStatus("Listening. Say the phrase now.");
      const clip = await attempt.capture.done;
      if (signal.aborted) return;
      setStatus("Checking your voice. First setup may take a minute.");
      const samples = await decodeMelodyClip(clip, signal);
      if (signal.aborted) return;
      if (!samples || !hasSustainedVoiceInput(samples, 16000, 40)) throw new Error("I didn’t hear enough speech. Try that phrase again.");
      speaker.current ??= createMelodySpeaker();
      const vector = await speaker.current.embed(samples, signal);
      if (signal.aborted) return;
      if (!vector) throw new Error("The voice sample couldn’t be read.");
      if (!first.current) {
        first.current = vector;
        setStep(1);
        setStatus("First sample captured. Record the second phrase.");
      } else {
        saveMelodySpeaker(owner, first.current, vector);
        first.current = null;
        setStep(0);
        setEnrolled(true);
        setStatus("Voice setup complete. You can now open MELODY.");
        speaker.current.dispose();
      }
    } catch (error) {
      if (signal.aborted) return;
      setStatus(error.name === "NotAllowedError"
        ? "Allow microphone access to set up MELODY."
        : error.name === "QuotaExceededError" ? "Your browser couldn’t save the voice profile."
        : error.message || "Voice setup couldn’t finish. Try again.");
    } finally {
      if (job.current === attempt) job.current = null;
      if (!signal.aborted) setBusy(false);
    }
  }

  function removeVoice() {
    try {
      clearMelodySpeaker(owner);
      first.current = null;
      setStep(0);
      setEnrolled(false);
      setStatus("Voice profile removed.");
    } catch { setStatus("This browser couldn’t remove the voice profile."); }
  }

  return <section className="space-y-3 p-4" aria-label="MELODY voice setup">
    <p className="text-sm leading-relaxed">MELODY uses two voice samples to recognize who’s talking. Your voice profile stays in this browser and the recordings aren’t saved.</p>
    {enrolled ? <>
      <p className="text-sm font-medium">Voice setup is complete on this device.</p>
      <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={removeVoice}>Remove voice profile</button>
    </> : <>
      <p className="text-xs text-muted-foreground">Sample {step + 1} of 2</p>
      <p className="rounded-xl bg-foreground/[.06] p-3 text-sm font-medium">“{phrases[step]}”</p>
      <button type="button" className="rounded-xl bg-foreground px-4 py-2 text-sm font-semibold text-background disabled:opacity-60"
        disabled={busy} onClick={captureVoice}>{busy ? "Working…" : "Record sample"}</button>
      {step > 0 && !busy && <button type="button" className="ml-2 px-2 py-2 text-sm" onClick={() => {
        first.current = null;
        setStep(0);
        setStatus("");
      }}>Start over</button>}
    </>}
    {status && <p role="status" className="text-xs leading-relaxed text-muted-foreground">{status}</p>}
  </section>;
}
