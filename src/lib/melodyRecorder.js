import { base44 } from "@/api/base44Client";
import { withMelodyTimeout } from "@/lib/melodyConversation";

// Record a short clip and submit it directly to Public's recognition function.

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
/** @param {{ms?:number, onLevel?:(level:number)=>void, speech?:boolean}} options */
export async function recordClip({ ms = 8000, onLevel, speech = false } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can’t listen for music.");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: speech, noiseSuppression: speech, autoGainControl: speech },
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
  let finished=false,discard=false,stopWatchdog=null;

  const releaseMic = () => stream.getTracks().forEach((track) => track.stop());
  recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    finished = true;
    clearTimeout(timer);clearTimeout(stopWatchdog);
    meter.stop();
    releaseMic();
    release(new Blob(discard?[]:chunks,{type:recorder.mimeType||mimeType||"audio/webm"}));
  };

  recorder.onstop = finish;
  const stop=(failed=false)=>{
    if(failed)discard=true;
    if(finished){if(failed)finish();return;}
    finished=true;clearTimeout(timer);
    try{
      if(recorder.state!=="inactive"){
        // Some engines lose the stop event after a microphone interruption.
        // Always release the mic and audio lease, even in that failure mode.
        stopWatchdog=setTimeout(finish,1000);
        recorder.stop();
      }else finish();
    }catch{discard=true;finish();}
  };
  const timer=setTimeout(()=>stop(false),ms);
  recorder.onerror=()=>stop(true);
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
  const response = await withMelodyTimeout(base44.functions.invoke("melodyListen", { file }), 26000);
  return response?.data || {};
}