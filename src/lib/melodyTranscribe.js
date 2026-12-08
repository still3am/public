import { hasSustainedVoiceInput } from "./melodyVoiceInput.js";

export async function transcribeMelodyClip(clip, signal) {
  if (!clip.size || signal.aborted) return "";
  const context = new OfflineAudioContext(1, 1, 16000);
  const buffer = await context.decodeAudioData(await clip.arrayBuffer());
  const samples = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) samples[i] += channelData[i] / buffer.numberOfChannels;
  }
  if (signal.aborted || !hasSustainedVoiceInput(samples, buffer.sampleRate)) return "";
  const worker = new Worker(new URL("./melodyTranscribe.worker.js", import.meta.url), { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => { cleanup(); reject(new Error("On-device transcription unavailable")); };
      const cancel = () => { cleanup(); resolve(""); };
      const timer = setTimeout(fail, 90000);
      const cleanup = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", cancel);
      };
      signal.addEventListener("abort", cancel, { once: true });
      worker.onerror = () => { cleanup(); fail(); };
      worker.onmessage = ({ data }) => {
        cleanup();
        if (data.error) fail();
        else resolve(data.text);
      };
      worker.postMessage(samples, [samples.buffer]);
    });
  } finally {
    worker.terminate();
  }
}
