// Pure YouTube video helpers. No imports so the parsers can be tested directly.
export const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export function isYoutubeVideoId(id) {
  return typeof id === 'string' && YOUTUBE_ID_PATTERN.test(id);
}

const VIDEO_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);

/** Returns an 11-character video ID, or '' for anything that is not a single YouTube video. */
export function parseYoutubeVideoUrl(raw) {
  let url;
  try { url = new URL(String(raw || '').trim()); } catch { return ''; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
  const host = url.hostname.toLowerCase();
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const [id] = url.pathname.split('/').filter(Boolean);
    return isYoutubeVideoId(id) ? id : '';
  }
  if (!VIDEO_HOSTS.has(host)) return '';
  if (url.pathname === '/watch') {
    const id = url.searchParams.get('v');
    return isYoutubeVideoId(id) ? id : '';
  }
  const parts = url.pathname.split('/').filter(Boolean);
  // /embed/, /shorts/, /live/ and /v/ all address one video; channels and playlists never do.
  if (parts.length === 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) return isYoutubeVideoId(parts[1]) ? parts[1] : '';
  return '';
}

/** Every music video link on a track, in order, without duplicates or bad ids. */
export function trackYoutubeIds(track) {
  const list = Array.isArray(track?.music_video_youtube_ids) ? track.music_video_youtube_ids : [];
  const ids = [...list, track?.music_video_youtube_id].filter(isYoutubeVideoId);
  return [...new Set(ids)];
}

export function youtubeEmbedUrl(id) {
  return isYoutubeVideoId(id) ? 'https://www.youtube-nocookie.com/embed/' + id + '?rel=0&modestbranding=1&playsinline=1' : '';
}

export function youtubeWatchUrl(id) {
  return isYoutubeVideoId(id) ? 'https://www.youtube.com/watch?v=' + id : '';
}

export function youtubeThumbnail(id) {
  return isYoutubeVideoId(id) ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : '';
}

/**
 * A YouTube link that is safe to present as a music video.
 * `requireVideoAttribute` is used for relations attached to the audio recording
 * itself, where a plain streaming link is usually audio only.
 */
export function youtubeIdFromRelations(relations, { requireVideoAttribute = false } = {}) {
  for (const relation of relations || []) {
    const resource = relation?.url?.resource;
    if (!resource) continue;
    if (requireVideoAttribute) {
      const attributes = (relation.attributes || []).map(attribute => String(attribute).toLowerCase());
      if (!attributes.includes('video')) continue;
    }
    const id = parseYoutubeVideoUrl(resource);
    if (id) return id;
  }
  return '';
}

/** Recording ids MusicBrainz links to this recording as its music video. */
export function musicVideoRecordingIds(relations, limit = 2) {
  return (relations || [])
    .filter(relation => relation?.type === 'music video' && relation?.recording?.id && /^[a-f0-9-]{36}$/.test(relation.recording.id))
    .slice(0, limit)
    .map(relation => relation.recording.id);
}