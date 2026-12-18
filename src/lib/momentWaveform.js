import {base44} from '@/api/base44Client';

const LIMIT = 32 * 1024 * 1024;
const BAR_COUNT = 84;

function peaksOf(buffer, count = BAR_COUNT) {
 const samples = buffer.getChannelData(0);
 const width = Math.max(1, Math.floor(samples.length / count));
 return Array.from({ length: count }, (_, index) => {
  let peak = 0;
  for (let i = index * width; i < Math.min(samples.length, (index + 1) * width); i += Math.max(1, Math.floor(width / 160))) {
   peak = Math.max(peak, Math.abs(samples[i]));
  }
  return peak;
 });
}

export async function loadMomentWaveform(track, signal) {
 const AudioContextClass = window.AudioContext || window.webkitAudioContext;
 if (!AudioContextClass || !track?.id) throw Error('Waveform unavailable');
 const song = track.audio_url ? track : await base44.entities.Track.get(track.id);
 if (signal?.aborted) return null;
 if (!song?.audio_url) throw Error('Waveform unavailable');
 const response = await fetch(song.audio_url, { signal });
 if (!response.ok || Number(response.headers.get('content-length')) > LIMIT || !response.body) throw Error('Waveform unavailable');
 const reader = response.body.getReader();
 const chunks = [];
 let size = 0;
 try {
  for (;;) {
   const { done, value } = await reader.read();
   if (done) break;
   size += value.length;
   if (size > LIMIT) { await reader.cancel(); throw Error('Waveform unavailable'); }
   chunks.push(value);
  }
 } finally { reader.releaseLock(); }
 const bytes = new Uint8Array(size);
 let offset = 0;
 for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
 if (signal?.aborted) return null;
 const audio = new AudioContextClass();
 try {
  const buffer = await audio.decodeAudioData(bytes.buffer);
  return { duration: buffer.duration, peaks: peaksOf(buffer) };
 } finally {
  if (audio.state !== 'closed') audio.close().catch(() => {});
 }
}