import meterUrl from './soundMeter.worklet.js?url&no-inline';
const modules = new WeakMap();

// Failure only disconnects this silent branch; the music path stays untouched.
export function startSoundAnalysis(ctx, source, onFeatures) {
  let stopped = false, node, worker, sink, lastMessage = 0, busy = false;
  const handle = { get ready() { return !stopped && lastMessage > 0 && Date.now() - lastMessage < 1500; }, stop };
  function stop() {
    stopped = true;
    if (node) { try { source.disconnect(node); } catch {} node.disconnect(); node.port.close(); }
    sink?.disconnect();
    worker?.terminate();
  }
  if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined' || typeof Worker === 'undefined') return handle;
  let module = modules.get(ctx);
  if (!module) {
    module = ctx.audioWorklet.addModule(meterUrl).catch(error => { modules.delete(ctx); throw error; });
    modules.set(ctx, module);
  }
  void module.then(() => {
    if (stopped || ctx.state === 'closed') return;
    worker = new Worker(new URL('./soundAnalysis.worker.js', import.meta.url), { type: 'module' });
    node = new AudioWorkletNode(ctx, 'public-sound-meter', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    sink = ctx.createGain(); sink.gain.value = 0;
    node.onprocessorerror = stop;
    worker.onerror = stop;
    worker.onmessage = ({ data }) => {
      if (stopped) return;
      if(ctx.state==='closed'){stop();return;}
      busy=false;
      if (data.error) { stop(); return; }
      if (Number.isFinite(data.features?.level) && data.features.level>=0 && Number.isFinite(data.features?.peak) && data.features.peak>=0) { try{onFeatures(data.features);lastMessage = Date.now();}catch{stop();} }
    };
    node.port.onmessage = ({ data }) => {
      if (!stopped && !busy) {busy=true;worker.postMessage(data, [data.samples.buffer]);}
    };
    source.connect(node); node.connect(sink); sink.connect(ctx.destination);
  }).catch(stop);
  // The caller uses its existing analyzer until actual worker results arrive.
  return handle;
}
