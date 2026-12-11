import { extractSoundFeatures } from './soundFeatures';
self.onmessage = ({ data }) => {
  try { self.postMessage({ features: extractSoundFeatures(data.samples, data.sampleRate, data.peak, data.level) }); }
  catch { self.postMessage({ error: true }); }
};
