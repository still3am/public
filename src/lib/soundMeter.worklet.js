// Analysis branch only: silence at the output, never modifies audible playback.
class PublicSoundMeter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Float32Array(2048);
    this.offset = 0;
    this.elapsed = 0;
    this.peak = 0;
  }
  process(inputs) {
    const channels = inputs[0];
    if (!channels?.length) return true;
    for (let i = 0; i < channels[0].length; i++) {
      let mono = 0;
      for (const channel of channels) {
        const value = Number.isFinite(channel[i]) ? channel[i] : 0;
        mono += value / channels.length;
        this.peak = Math.max(this.peak, Math.abs(value));
      }
      this.frame[this.offset++] = mono;
      this.elapsed++;
      if (this.offset === this.frame.length) {
        if (this.elapsed >= sampleRate / 4) {
          this.port.postMessage({ samples: this.frame, peak: this.peak, sampleRate }, [this.frame.buffer]);
          this.frame = new Float32Array(2048);
          this.elapsed = 0;
          this.peak = 0;
        }
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('public-sound-meter', PublicSoundMeter);
