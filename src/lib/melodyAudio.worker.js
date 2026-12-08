import { EssentiaWASM } from 'essentia.js/dist/essentia-wasm.es.js';
import Essentia from 'essentia.js/dist/essentia.js-core.es.js';

self.onmessage = async ({ data }) => {
  try {
    const engine = new Essentia(await EssentiaWASM);
    const signal = engine.arrayToVector(data);
    try {
      const rhythm = engine.RhythmExtractor2013(signal);
      const tonality = engine.KeyExtractor(signal);
      self.postMessage({ bpm: rhythm.confidence >= 1 && rhythm.bpm > 0 ? Math.round(rhythm.bpm) : null,
        key: tonality.strength >= 0.4 ? [tonality.key, tonality.scale].join(' ') : null });
    } finally { signal.delete(); }
  } catch {
    self.postMessage({ error: 'Audio analysis unavailable' });
  }
};
