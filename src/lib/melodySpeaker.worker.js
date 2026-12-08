import { AutoModel, AutoProcessor, env } from "@huggingface/transformers";

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
const modelId = "Xenova/wavlm-base-plus-sv";
const pipeline = Promise.all([
  AutoProcessor.from_pretrained(modelId),
  AutoModel.from_pretrained(modelId, { dtype: "q8", device: "wasm" }),
]);
self.onmessage = async ({ data: samples }) => {
  try {
    const [processor, model] = await pipeline;
    const { embeddings } = await model(await processor(samples));
    self.postMessage({ vector: Array.from(embeddings.data) });
  } catch {
    self.postMessage({ error: true });
  }
};
