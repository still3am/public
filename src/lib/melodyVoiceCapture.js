import pcmWorkletUrl from "./melodyPcm.worklet.js?url&no-inline";
import { recordClip } from "./melodyRecorder";
import { decodeMelodyClip } from "./melodyTranscribe";
import { hasSustainedVoiceInput } from "./melodyVoiceInput";

export function createMelodyVoiceCapture() {
  let audio;
  let moduleReady;

  async function record({ ms, signal, onLevel }) {
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio && navigator.mediaDevices?.getUserMedia) {
      try {
        audio ??= new Audio();
        if (audio.audioWorklet) {
          const context = audio;
          // Start Web Audio on the same tap that opens the microphone.
          const resume = context.state === "running" ? Promise.resolve() : context.resume();
          moduleReady ??= context.audioWorklet.addModule(pcmWorkletUrl);
          let timer;
          try {
            await Promise.race([Promise.all([resume, moduleReady]), new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error("Audio startup timed out")), 3000);
            })]);
          } finally { clearTimeout(timer); }
          if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
          return await capturePcm(context, { ms, signal, onLevel });
        }
      } catch (error) {
        if (signal.aborted || ["NotAllowedError", "NotFoundError", "NotReadableError", "SecurityError"].includes(error?.name)) throw error;
        // The device's recorder remains available if the audio worklet is blocked.
      }
    }
    if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    const fallback = await recordClip({ ms, speech: true, onLevel });
    if (signal.aborted) fallback.stop();
    return { stop: fallback.stop, done: fallback.done.then(clip => decodeMelodyClip(clip, signal)) };
  }

  return {
    record,
    dispose() {
      void audio?.close().catch(() => {});
      audio = null;
      moduleReady = null;
    },
  };
}

async function capturePcm(context, { ms, signal, onLevel }) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const release = () => stream.getTracks().forEach(track => track.stop());
  if (signal.aborted) {
    release();
    throw new DOMException("Cancelled", "AbortError");
  }
  let node;
  let source;
  try {
    node = new AudioWorkletNode(context, "public-melody-voice");
    source = context.createMediaStreamSource(stream);
    source.connect(node).connect(context.destination); // The processor outputs silence.
  } catch (error) {
    source?.disconnect();
    node?.disconnect();
    release();
    throw error;
  }

  const chunks = [];
  let size = 0;
  let resolve;
  let stopped = false;
  const done = new Promise(settle => { resolve = settle; });

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    node.port.onmessage = null;
    source.disconnect();
    node.disconnect();
    node.port.close();
    release();
    const samples = new Float32Array(size);
    let index = 0;
    for (const chunk of chunks) {
      samples.set(chunk, index);
      index += chunk.length;
    }
    if (signal.aborted || !hasSustainedVoiceInput(samples, context.sampleRate)) return resolve(null);
    void resampleVoice(samples, context.sampleRate).then(resolve, () => resolve(null));
  }

  const timer = setTimeout(stop, ms);
  signal.addEventListener("abort", stop, { once: true });
  node.onprocessorerror = stop;
  node.port.onmessage = ({ data }) => {
    chunks.push(data);
    size += data.length;
    let energy = 0;
    for (const sample of data) energy += sample * sample;
    onLevel?.(Math.min(1, Math.sqrt(energy / data.length) * 4.5));
  };
  return { stop, done };
}

async function resampleVoice(samples, inputRate) {
  if (inputRate === 16000) return samples;
  const audio = new OfflineAudioContext(1, Math.max(1, Math.round(samples.length * 16000 / inputRate)), 16000);
  const source = audio.createBufferSource();
  source.buffer = audio.createBuffer(1, samples.length, inputRate);
  source.buffer.copyToChannel(samples, 0);
  source.connect(audio.destination);
  source.start();
  return (await audio.startRendering()).getChannelData(0);
}
