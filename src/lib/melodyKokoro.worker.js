import { env } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;

const model = KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
  dtype: "q8",
  device: "wasm",
});
const options = { voice: "af_heart", speed: 0.96 };
model.then(tts => tts.generate("Hi.", options)).then(
  () => self.postMessage({ ready: true }),
  () => self.postMessage({ unavailable: true }),
);

self.onmessage = async ({ data: { id, text } }) => {
  try {
    const audio = await (await model).generate(text, options);
    const wav = audio.toWav();
    self.postMessage({ id, wav }, [wav.buffer]);
  } catch {
    self.postMessage({ id, error: true });
  }
};
