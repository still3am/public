const prefix = "public:melody:voice:v1:";
export const VOICE_SETUP_EVENT = "melody:voice-setup";
const MIN_SIMILARITY = 0.86;

function normalize(vector) {
  if (!Array.isArray(vector) || vector.length !== 512 || !vector.every(Number.isFinite)) return null;
  const length = Math.hypot(...vector);
  return length > 0 ? vector.map(value => value / length) : null;
}

export function matchesMelodySpeaker(reference, sample) {
  const first = normalize(reference);
  const second = normalize(sample);
  return !!(first && second && first.reduce((sum, value, index) => sum + value * second[index], 0) >= MIN_SIMILARITY);
}

export function readMelodySpeaker(owner) {
  if (!owner) return null;
  try { return normalize(JSON.parse(localStorage.getItem(prefix + owner))); }
  catch { return null; }
}

export function saveMelodySpeaker(owner, first, second, check) {
  if (!owner || !matchesMelodySpeaker(first, second)) throw new Error("The two samples didn’t match. Try speaking clearly in a quiet room.");
  const a = normalize(first);
  const b = normalize(second);
  const profile = normalize(a.map((value, index) => value + b[index]));
  if (!matchesMelodySpeaker(profile, check)) throw new Error("That last sample didn’t match. Try the final phrase again.");
  localStorage.setItem(prefix + owner, JSON.stringify(profile));
  window.dispatchEvent(new Event(VOICE_SETUP_EVENT));
}

export function clearMelodySpeaker(owner) {
  if (!owner) return;
  localStorage.removeItem(prefix + owner);
  window.dispatchEvent(new Event(VOICE_SETUP_EVENT));
}

export function createMelodySpeaker() {
  let worker;
  let pending;
  function dispose() {
    worker?.terminate();
    worker = null;
    pending?.(null);
  }
  return {
    dispose,
    embed(samples, signal, onProgress) {
      if (signal.aborted) return Promise.resolve(null);
      if (pending) return Promise.reject(new Error("A voice check is already running."));
      try { worker ??= new Worker(new URL("./melodySpeaker.worker.js", import.meta.url), { type: "module" }); }
      catch { return Promise.reject(new Error("This browser can’t check voices.")); }
      return new Promise((resolve, reject) => {
        const abort = () => dispose();
        const timer = setTimeout(() => { fail(); dispose(); }, 90000);
        function finish(value) {
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          pending = null;
          resolve(value);
        }
        function fail(message = "The voice model couldn’t load or run. Try again on a stable connection.") {
          clearTimeout(timer);
          signal.removeEventListener("abort", abort);
          pending = null;
          reject(new Error(message));
        }
        pending = finish;
        signal.addEventListener("abort", abort, { once: true });
        worker.onerror = () => { fail(); dispose(); };
        worker.onmessage = ({ data }) => {
          if (Number.isFinite(data.progress)) { onProgress?.(data.progress); return; }
          if (data.error === "load") {
            fail("I couldn’t download the voice model. Try again on Wi-Fi or open Public directly.");
            dispose();
            return;
          }
          if (data.error === "match") {
            fail("This device couldn’t run the voice check.");
            dispose();
            return;
          }
          const vector = normalize(data.vector);
          if (vector) finish(vector);
          else { fail(); dispose(); }
        };
        try {
          // Keep the original PCM available for transcription after a match.
          worker.postMessage(samples);
        } catch { fail(); dispose(); }
      });
    },
  };
}
