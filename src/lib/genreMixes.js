import {listenerAffinity,variedSongs,recordingKey} from './recommendationTaste.js';
import {genreTracksFor,isGenrePlayable,newestGenreDate as addedAt,genrePlayCount as plays} from './genreCatalogue.js';
import {listeningAffinities} from './recommendationSignals.js';
import {appearsInReleaseFeeds} from './releaseFeedVisibility.js';
const formats = [
  ['essentials', 'Essentials', 'The most played songs in this genre.', ['#db1764', '#711fbd', '#251751']],
  ['fresh', 'Fresh Finds', 'Recently added music from this genre.', ['#034C45', '#00F5A0', '#A9FF29']],
  ['discovery', 'Under the Radar', 'Discover songs with fewer plays.', ['#4522AC', '#8E32FF', '#27E6FF']],
  ['rotation', 'In Rotation', 'A rotating mix of songs from this genre.', ['#871638', '#FF285C', '#FF9726']],
  ['deep-cuts', 'Deep Cuts', 'Dig further into the PUBLIC catalog.', ['#092C58', '#007BFF', '#00FFCE']],
  ['rewind', 'Rewind', 'Revisit songs added earlier to PUBLIC.', ['#1249F5', '#F319A7', '#6818DC']],
  ['after-hours', 'After Hours', 'Another side of the genre, mixed by PUBLIC.', ['#250C58', '#8C22F2', '#FF3CF7']],
  ['selects', 'PUBLIC Selects', 'A cross-section of the genre on PUBLIC.', ['#694300', '#FFCE18', '#DEFF38']],
];

const hash = value => Array.from(value).reduce((total, char) =>
  Math.imul(total ^ char.codePointAt(0), 16777619) >>> 0, 2166136261);

export function buildGenreMixes(genre, tracks, {uid='',recent:history=[],savedIds=new Set(),favoriteTrackIds=[],favoriteArtists=[],dislikedTrackIds=[],recentSkipIds=[],sessions=[],day=Math.floor(Date.now()/86400000)}={}) {
  const all = genreTracksFor(tracks,genre).filter(isGenrePlayable);
  const excluded=new Set([...dislikedTrackIds,...recentSkipIds]);
  const excludedRecordings=new Set(all.filter(t=>excluded.has(t.id)).map(recordingKey));
  const usable=all.filter(t=>!excluded.has(t.id)&&!excludedRecordings.has(recordingKey(t)));
  const recent = [...usable].sort((a, b) => addedAt(b) - addedAt(a)||String(a.id).localeCompare(String(b.id)));
  const top = [...recent].sort((a, b) => plays(b) - plays(a));
  const rotationDay = day;
  const affinity=listenerAffinity({recent:history.filter(t=>!excluded.has(t.id)),savedIds,favoriteTrackIds,favoriteArtists});
  const weights=listeningAffinities(sessions,usable,day);
  const scores=new Map(usable.map(t=>[t.id,affinity(t)+Math.min(6,weights.get(t.id)||0)]));
  const sources = {
    essentials: top,
    fresh: recent.filter(appearsInReleaseFeeds),
    discovery: [...recent].filter(appearsInReleaseFeeds).sort((a, b) => plays(a) - plays(b)),
    'deep-cuts': top.slice(Math.floor(top.length / 2)),
    rewind: [...recent].filter(appearsInReleaseFeeds).reverse(),
  };
  const maxMixes = Math.min(formats.length, usable.length);
  const size = Math.min(24, Math.max(1, Math.ceil(usable.length / 2)));
  const seen=new Set();
  return formats.slice(0, maxMixes).flatMap(([id, name, subtitle, palette]) => {
    const queue = sources[id] || [...usable].sort((a, b) =>
      scores.get(b.id)-scores.get(a.id)||hash(uid+id + rotationDay + a.id) - hash(uid+id + rotationDay + b.id));
    const selection = variedSongs(queue,size,3);
    const signature=JSON.stringify(selection.map(recordingKey).sort());
    if(!selection.length||seen.has(signature))return [];
    seen.add(signature);
    return [{
      id, title: genre + ' ' + name, artTitle: name, subtitle, palette,
      kind: 'genre', tracks: selection,
      artists: [...new Set(selection.map(track => track.artist).filter(Boolean))].slice(0, 4).join(', '),
    }];
  });
}
