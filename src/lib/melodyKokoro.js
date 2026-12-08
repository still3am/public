export function createMelodyKokoro() {
  let worker;
  let context;
  let ready = false;
  let loadingTimer;
  let pending;
  let nextId = 0;

  function releaseWorker() {
    clearTimeout(loadingTimer);
    worker?.terminate();
    worker = null;
    ready = false;
    pending?.finish(null);
  }

  function prepare(locale) {
    if (!/^en(?:-|$)/i.test(locale)) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      context ??= new Audio();
      if (context.state !== "running") void context.resume().catch(() => {});
      if (worker) return;
      worker = new Worker(new URL("./melodyKokoro.worker.js", import.meta.url), { type: "module" });
      loadingTimer = setTimeout(releaseWorker, 90000);
      worker.onerror = releaseWorker;
      worker.onmessage = ({ data }) => {
        if (data.unavailable) releaseWorker();
        else if (data.ready) {
          clearTimeout(loadingTimer);
          ready = true;
        } else if (pending?.id === data.id) pending.finish(data.wav || null);
      };
    } catch { releaseWorker(); }
  }

  async function play(text, signal) {
    if (!ready || !worker || context?.state !== "running" || signal.aborted || pending) return false;
    const audioContext = context;
    const wav = await new Promise(resolve => {
      const id = ++nextId;
      const timer = setTimeout(releaseWorker, 6000);
      const abort = () => { if (pending?.id === id) releaseWorker(); };
      pending = { id, finish(value) {
        pending = null;
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        resolve(value);
      } };
      signal.addEventListener("abort", abort, { once: true });
      try { worker.postMessage({ id, text }); }
      catch { pending.finish(null); }
    });
    if (!wav || signal.aborted || audioContext.state !== "running") return false;
    const buffer = await audioContext.decodeAudioData(wav);
    if (signal.aborted || audioContext.state !== "running") return false;
    return new Promise((resolve, reject) => {
      const source = audioContext.createBufferSource();
      const cleanup = () => {
        signal.removeEventListener("abort", stop);
        source.disconnect();
      };
      const stop = () => {
        source.onended = null;
        try { source.stop(); } catch { /* Already stopped. */ }
        cleanup();
        resolve(false);
      };
      signal.addEventListener("abort", stop, { once: true });
      source.buffer = buffer;
      source.onended = () => { cleanup(); resolve(true); };
      try {
        source.connect(audioContext.destination);
        source.start();
      } catch (error) { cleanup(); reject(error); }
    });
  }

  return {
    prepare,
    get ready() { return ready && context?.state === "running"; },
    play,
    dispose() {
      releaseWorker();
      void context?.close().catch(() => {});
      context = null;
    },
  };
}
