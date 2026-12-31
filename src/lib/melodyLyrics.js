import { findLyricsCatalog } from './lyricsCatalog.js';

export function wantsMelodyLyrics(message, conversation = []) {
  const text = message.toLowerCase();
  if (/^(?:play|pause|skip|queue|save|send|add|put on|recommend|suggest)\b/.test(text)) return false;
  // Translation follow-ups retain the lyric context without treating every language request as lyrics.
  if (/\b(?:translate|translation)\b/.test(text) && /\b(?:this|that|it|song|track|lyrics?|verse|chorus|line)\b/.test(text)) return true;
  if (/^(?:(?:and|now|also|say it|do it)\s+)?(?:in|into)\s+.{2,40}[?.!]*$/.test(text.trim())
    && wantsMelodyLyrics(conversation.at(-1)?.user || '', conversation.slice(0, -1))) return true;
  // Navigation questions still use the local Public guide.
  if (/^(?:how|where).*\b(?:open|view|find|enable|turn on|button|control|show)\b.*\blyrics?\b/.test(text)) return false;
  if (/\b(?:lyrics?|verse|chorus|bridge)\b|\b(?:this|that) line\b|\b(?:meaning of|explain|interpret|what.{0,15}about|what.{0,15}mean).*\b(?:song|track)\b|\b(?:song|track)\b.*\b(?:about|mean|meaning)\b/.test(text)) return true;
  const songReference = /\b(?:this|that|current|playing) (?:song|track|music)\b|\b(?:song|track) (?:i.m|we.re|that.s) (?:hearing|playing|listening)\b|\bwhat (?:i.m|we.re) listening to\b/.test(text);
  if (songReference && /\b(?:tell|think|feel|mood|vibe|theme|story|message|emotion|sad|happy|love|heartbreak|understand|describe|discuss|about)\b/.test(text)) return true;
  return /^(?:why|what does|what about|tell me more|explain|and |is it|does it)/.test(text)
    && wantsMelodyLyrics(conversation.at(-1)?.user || '', conversation.slice(0, -1));
}

export function melodyLyricsContext(track, result, positionSeconds) {
  const base = { trackId: track.id, title: track.title, artist: track.artist, source: result?.source || 'LRCLIB' };
  // An upload's own saved words stay on the device; do not add them to a remote assistant context.
  if (result?.source === 'PUBLIC saved lyrics') return { ...base, status: 'unavailable' };
  if (result?.instrumental) return { ...base, status: 'instrumental' };
  if (!result?.available || !result.text) return { ...base, status: 'unavailable' };
  const position = Number.isFinite(positionSeconds) ? Math.max(0, positionSeconds) : null;
  const line = position === null ? null : result.record?.lines?.find(row =>
    row.start_time_ms <= position * 1000 && row.end_time_ms > position * 1000);
  return { ...base, status: 'available', text: result.text.slice(0, 8000),
    truncated: result.text.length > 8000, timing: result.record?.lines?.length ? 'synced' : 'plain', positionSeconds: position,
    currentLine: line?.text && line.text !== '♪' ? line.text.slice(0, 500) : null };
}

export async function loadMelodyLyrics(track, position, duration) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const result = await findLyricsCatalog({ ...track, duration_seconds: duration || track.duration_seconds }, { signal: controller.signal });
    return melodyLyricsContext(track, result, position);
  } catch {
    return { trackId: track.id, title: track.title, artist: track.artist, status: 'unavailable' };
  } finally { clearTimeout(timer); }
}
