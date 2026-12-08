export function hasMelodyWakePhrase(text) {
  return /^(?:(?:hey|hi|okay|ok)[ ,]+)?melody(?=$|[\s,.!?:;–—-])/i.test(text.trim());
}

// Reject isolated audio spikes before sending a fallback clip to transcription.
export function hasSustainedVoiceInput(samples, sampleRate = 16000, minActiveFrames = 8) {
  const frameLength = Math.round(sampleRate * 0.02);
  let activeFrames = 0;
  for (let offset = 0; offset + frameLength <= samples.length; offset += frameLength) {
    let energy = 0;
    for (let index = offset; index < offset + frameLength; index++) {
      energy += samples[index] * samples[index];
    }
    if (energy / frameLength >= 0.0035 ** 2 && ++activeFrames >= minActiveFrames) return true;
  }
  return false;
}

// End a recording after sustained sound followed by a natural pause.
export function createMelodyVoiceEndpoint(onEnd, {
  minSpeechMs = 340,
  silenceMs = 780,
  threshold = 0.06,
} = {}) {
  let previous;
  let lastLoud;
  let speechMs = 0;
  let ended = false;
  return (level, now = performance.now()) => {
    if (ended) return;
    const elapsed = previous === undefined ? 0 : Math.min(45, Math.max(0, now - previous));
    previous = now;
    if (level >= threshold) {
      speechMs += elapsed;
      lastLoud = now;
    } else if (speechMs >= minSpeechMs && now - lastLoud >= silenceMs) {
      ended = true;
      onEnd();
    }
  };
}
