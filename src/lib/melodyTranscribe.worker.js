import { env, pipeline } from "@huggingface/transformers";

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;

self.onmessage = async ({ data }) => {
  try {
    const transcribe = await pipeline("automatic-speech-recognition", "onnx-community/whisper-tiny", {
      device: "wasm",
      dtype: "q8",
    });
    const result = await transcribe(data, { task: "transcribe", return_timestamps: false });
    self.postMessage({ text: result.text.trim() });
  } catch {
    self.postMessage({ error: true });
  }
};
