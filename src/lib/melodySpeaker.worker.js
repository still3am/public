import { AutoModel, AutoProcessor, env } from "@huggingface/transformers";

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
const modelId = "Xenova/wavlm-base-plus-sv";
let pipeline;
self.onmessage = async ({ data: samples }) => {
  if (!pipeline) {
    const progress_callback = event => {
      if (event.status === "progress" && event.file?.endsWith(".onnx") && Number.isFinite(event.progress)) {
        self.postMessage({ progress: Math.round(event.progress) });
      }
    };
    pipeline = Promise.all([
      AutoProcessor.from_pretrained(modelId),
      AutoModel.from_pretrained(modelId, { dtype: "q8", device: "wasm", progress_callback }),
    ]);
    try { await pipeline; }
    catch { self.postMessage({ error: "load" }); return; }
  }
  try {
    const [processor, model] = await pipeline;
    const { embeddings } = await model(await processor(samples));
    self.postMessage({ vector: Array.from(embeddings.data) });
  } catch {
    self.postMessage({ error: "match" });
  }
};
