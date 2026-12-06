import { base44 } from "@/api/base44Client";
import { withMelodyTimeout } from "@/lib/melodyConversation";

// MELODY records a short clip from the microphone and hands it to the
// recognition function. The clip is stored privately; the function receives the
// file uri, never a public link.

const CANDIDATE_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

function preferredType() {
  if (typeof MediaRecorder === "undefined") return "";
  return CANDIDATE_TYPES.find((type) => MediaRecorder.isTypeSupported?.(type)) || "";
}

function createMeter(stream, onLevel) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass || typeof onLevel !== "function") return { stop() {} };
  let context = null;
  let frame = 0;
  try {
    context = new AudioContextClass();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const tick = () => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (let index = 0; index < samples.length; index += 1) {
        const value = (samples[index] - 128) / 128;
        sum += value * value;
      }
      onLevel(Math.min(1, Math.sqrt(sum / samples.length) * 4.5));
      frame = requestAnimationFrame(tick);
    };
    tick();
  } catch {
    return { stop() { context?.close?.().catch(() => {}); } };
  }
  return {
    stop() {
      cancelAnimationFrame(frame);
      context?.close?.().catch(() => {});
    },
  };
}

// Resolves once the microphone is live. `done` settles with the recorded clip
// when the window closes or `stop()` is called.
export async function recordClip({ ms = 8000, onLevel } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can’t listen for music.");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });

  const mimeType = preferredType();
  let recorder;
  try {
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    throw new Error("This browser can’t record audio.");
  }

  const chunks = [];
  const meter = createMeter(stream, onLevel);
  let release;
  const done = new Promise((resolve) => { release = resolve; });
  let finished = false;

  const releaseMic = () => stream.getTracks().forEach((track) => track.stop());
  recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
  recorder.onstop = () => {
    meter.stop();
    releaseMic();
    release(new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }));
  };

  const stop = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    try {
      if (recorder.state !== "inactive") recorder.stop();
      else recorder.onstop();
    } catch {
      meter.stop();
      releaseMic();
      release(new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }));
    }
  };

  const timer = setTimeout(stop, ms);
  recorder.onerror = stop;
  try {
    recorder.start();
  } catch {
    clearTimeout(timer);
    meter.stop();
    releaseMic();
    throw new Error("The microphone was available, but recording couldn’t start.");
  }
  return { stop, done };
}

export async function identifyClip(blob) {
  const type = blob?.type || "audio/webm";
  const extension = /mp4|m4a/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
  const file = new File([blob], `melody.${extension}`, { type });
  const upload = await withMelodyTimeout(base44.integrations.Core.UploadPrivateFile({ file }), 15000);
  const fileUri = upload?.file_uri;
  if (!fileUri) throw new Error("The recording couldn’t be uploaded.");
  const response = await withMelodyTimeout(base44.functions.invoke("melodyListen", { file_uri: fileUri }), 26000);
  return response?.data || {};
}