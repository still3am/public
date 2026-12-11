import Meyda from 'meyda';

// Separate instance avoids modifying another feature's Meyda configuration.
export function extractSoundFeatures(samples, sampleRate, peak, stereoLevel) {
  if (!(samples instanceof Float32Array) || samples.length !== 2048 || !Number.isFinite(sampleRate) || sampleRate < 8000) return null;
  if (!samples.every(Number.isFinite)) return null;
  const engine = Object.assign(Object.create(Meyda), { bufferSize: samples.length, sampleRate, windowingFunction: 'rect' });
  const features = engine.extract(['rms', 'spectralCentroid', 'spectralFlatness'], samples);
  if (!features || !Number.isFinite(features.rms)) return null;
  return {
    level: Number.isFinite(stereoLevel) && stereoLevel >= 0 ? stereoLevel : features.rms,
    peak: Number.isFinite(peak) ? Math.max(0, peak) : 0,
    brightnessHz: Number.isFinite(features.spectralCentroid) ? features.spectralCentroid * sampleRate / samples.length : 0,
    flatness: Number.isFinite(features.spectralFlatness) ? Math.max(0, Math.min(1, features.spectralFlatness)) : 0,
  };
}
