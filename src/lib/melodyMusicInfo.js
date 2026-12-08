import { findSongInfo } from './songInfo.js';

export async function melodyRelatedArtists(track) {
  const info = await findSongInfo(track);
  if (!/^[a-f0-9-]{36}$/i.test(info?.artistId || '')) return [];
  const response = await fetch('https://api.listenbrainz.org/1/lb-radio/artist/' + info.artistId + "?mode=easy&max_similar_artists=8&max_recordings_per_artist=1&pop_begin=0&pop_end=100", {
    credentials: 'omit', signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) return [];
  const data = await response.json();
  return [...new Set(Object.values(data).flat()
    .filter(row => row?.similar_artist_mbid && row.similar_artist_mbid !== info.artistId)
    .map(row => row.similar_artist_name).filter(name => typeof name === 'string'))].slice(0, 8);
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
