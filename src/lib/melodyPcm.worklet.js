/* global AudioWorkletProcessor, sampleRate, registerProcessor */
class MelodyVoiceCapture extends AudioWorkletProcessor {
  block = new Float32Array(Math.round(sampleRate * 0.035));
  offset = 0;

  process(inputs) {
    const channels = inputs[0];
    if (!channels?.length) return true;
    for (let index = 0; index < channels[0].length; index++) {
      let sample = 0;
      for (const channel of channels) sample += channel[index] / channels.length;
      this.block[this.offset++] = sample;
      if (this.offset === this.block.length) {
        this.port.postMessage(this.block, [this.block.buffer]);
        this.block = new Float32Array(Math.round(sampleRate * 0.035));
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor("public-melody-voice", MelodyVoiceCapture);