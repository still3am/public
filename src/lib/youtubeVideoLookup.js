import { getMusicBrainz, selectRecording } from '@/lib/songInfo';
import { musicVideoRecordingIds, youtubeIdFromRelations } from '@/lib/youtubeVideo';

const quote = value => '"' + String(value).replace(/[\\"]/g, ' ').slice(0, 180) + '"';

/**
 * Finds a YouTube music video for a recording through MusicBrainz, in at most
 * four bounded client-side requests: one recording search, one relation lookup
 * and up to two lookups on the linked video recordings.
 */
export async function findTrackYoutubeVideo(track) {
  const title = String(track?.title || '').trim();
  const artist = String(track?.artist || '').trim();
  if (!title || !artist) return null;

  const query = 'recording:' + quote(title) + ' AND artist:' + quote(artist.split(/,| feat\.? | ft\.? /i)[0]);
  const found = await getMusicBrainz('recording/?' + new URLSearchParams({ query, fmt: 'json', limit: '20' }));
  const match = selectRecording({ ...track, title, artist }, found?.recordings || []);
  if (!match) return null;

  const record = await getMusicBrainz('recording/' + match.id + '?fmt=json&inc=url-rels+recording-rels');
  // A link on the audio recording only counts when MusicBrainz labels it as video.
  const direct = youtubeIdFromRelations(record?.relations, { requireVideoAttribute: true });
  if (direct) return { id: direct, title: record?.title || title, source: 'MusicBrainz' };

  for (const recordingId of musicVideoRecordingIds(record?.relations)) {
    const video = await getMusicBrainz('recording/' + recordingId + '?fmt=json&inc=url-rels').catch(() => null);
    const id = youtubeIdFromRelations(video?.relations);
    if (id) return { id, title: video?.title || title, source: 'MusicBrainz music video' };
  }
  return null;
}