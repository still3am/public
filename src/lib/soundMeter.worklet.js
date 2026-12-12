/* global AudioWorkletProcessor, sampleRate, registerProcessor */
// Silent analysis branch. Keep channel energy when stereo phases cancel.
class PublicSoundMeter extends AudioWorkletProcessor {
  constructor(){super();this.frames=[new Float32Array(2048),new Float32Array(2048)];this.energy=[0,0];this.offset=0;this.elapsed=0;this.peak=0;}
  process(inputs){
    const channels=inputs[0];if(!channels?.length)return true;
    for(let i=0;i<channels[0].length;i++){
      for(let c=0;c<2;c++){
        const channel=channels[c]||channels[0],value=Number.isFinite(channel[i])?channel[i]:0;
        this.frames[c][this.offset]=value;this.energy[c]+=value*value;this.peak=Math.max(this.peak,Math.abs(value));
      }
      this.offset++;this.elapsed++;
      if(this.offset===2048){
        if(this.elapsed>=sampleRate/4){
          const selected=this.energy[1]>this.energy[0]?1:0,samples=this.frames[selected];
          const level=Math.sqrt((this.energy[0]+this.energy[1])/4096);
          this.port.postMessage({samples,level,peak:this.peak,sampleRate},[samples.buffer]);
          this.frames[selected]=new Float32Array(2048);this.elapsed=0;this.peak=0;
        }
        this.offset=0;this.energy[0]=0;this.energy[1]=0;
      }
    }
    return true;
  }
}
registerProcessor('public-sound-meter',PublicSoundMeter);