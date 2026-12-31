import { findSongInfo } from './songInfo.js';
import { publicCatalogInfoAllowed } from './trackFacts.js';

const mbid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
export async function melodyRelatedArtists(track, { lookup = findSongInfo, fetcher = (...args) => fetch(...args), deadlineMs = 3500 } = {}) {
  // Personal uploads, pending submissions and compact unverified records must
  // not send their titles or artist names outside PUBLIC. Local picks still work.
  if (!publicCatalogInfoAllowed(track) || track.is_private === true || track.visibility === 'private') return [];
  let info;
  try { info = await lookup(track); } catch { return []; }
  if (!mbid(info?.artistId)) return [];
  const seed = info.artistId.toLowerCase();
  const controller = new AbortController();
  let timer;
  try {
    // AbortSignal.timeout is missing in older iPad/Safari installations.
    // Bound the response body as well as headers; optional enrichment never
    // needs to hold up local recommendations.
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new Error('Related artists timed out')); }, deadlineMs);
    });
    const request = (async () => {
      const response = await fetcher('https://api.listenbrainz.org/1/lb-radio/artist/' + seed + '?mode=easy&max_similar_artists=8&max_recordings_per_artist=1&pop_begin=0&pop_end=100', {
        credentials: 'omit', signal: controller.signal,
      });
      if (!response.ok) return [];
      const data = await response.json();
      if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
      const seen = new Set(), names = [];
      for (const rows of Object.values(data)) {
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
          if (!mbid(row?.similar_artist_mbid) || row.similar_artist_mbid.toLowerCase() === seed) continue;
          const name = typeof row.similar_artist_name === 'string' ? row.similar_artist_name.trim() : '';
          if (!name || name.length > 200) continue;
          const key = name.normalize('NFKC').toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key); names.push(name);
          if (names.length === 8) return names;
        }
      }
      return names;
    })();
    return await Promise.race([request, deadline]);
  } catch { return []; }
  finally { clearTimeout(timer); }
}

export async function analyzeMelodyAudio(track) {
  const context = new OfflineAudioContext(1, 1, 44100);
  const url = new URL(track.audio_url, window.location.origin);
  if (!['https:', 'http:', 'blob:'].includes(url.protocol)) throw new Error('Audio unavailable');
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  const reader = response.body?.getReader();
  if (!response.ok || !reader) throw new Error('Audio unavailable');
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 24 * 1024 * 1024) throw new Error('Audio is too large to analyze');
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => {}); }
  const audio = await context.decodeAudioData(await new Blob(chunks).arrayBuffer());
  const start = Math.min(audio.length / 4, audio.sampleRate * 15) | 0;
  const length = Math.min(audio.length - start, audio.sampleRate * 24);
  const mono = new Float32Array(length);
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const samples = audio.getChannelData(channel);
    for (let i = 0; i < length; i++) mono[i] += samples[start + i] / audio.numberOfChannels;
  }
  const worker = new Worker(new URL('./melodyAudio.worker.js', import.meta.url), { type: 'module' });
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Analysis timed out')), 10000);
      worker.onmessage = ({ data }) => {
        clearTimeout(timer);
        if (data.error) reject(new Error(data.error));
        else resolve(data);
      };
      worker.onerror = () => { clearTimeout(timer); reject(new Error('Analysis unavailable')); };
      worker.postMessage(mono, [mono.buffer]);
    });
  } finally { worker.terminate(); }
}
