const formats = [
  ['essentials', 'Essentials', 'The most played songs in this genre.', ['#db1764', '#711fbd', '#251751']],
  ['fresh', 'Fresh Finds', 'Recently added music from this genre.', ['#1646bf', '#00856c', '#18245f']],
  ['discovery', 'Under the Radar', 'Discover songs with fewer plays.', ['#81337d', '#273bc4', '#112145']],
  ['rotation', 'In Rotation', 'A rotating mix of songs from this genre.', ['#ad341a', '#743279', '#442254']],
  ['deep-cuts', 'Deep Cuts', 'Dig further into the PUBLIC catalog.', ['#156071', '#29207e', '#142b36']],
  ['rewind', 'Rewind', 'Revisit songs added earlier to PUBLIC.', ['#a94613', '#ac1260', '#3e155b']],
  ['after-hours', 'After Hours', 'Another side of the genre, mixed by PUBLIC.', ['#422d8a', '#702051', '#201c43']],
  ['selects', 'PUBLIC Selects', 'A cross-section of the genre on PUBLIC.', ['#126b48', '#25459f', '#233340']],
];

const addedAt = track => Date.parse(track.published_at || track.created_date || '') || 0;
const plays = track => Number(track.play_count) || 0;
const hash = value => Array.from(value).reduce((total, char) =>
  Math.imul(total ^ char.codePointAt(0), 16777619) >>> 0, 2166136261);

export function buildGenreMixes(genre, tracks) {
  const usable = [...new Map(tracks.filter(track => track.id && track.is_published &&
    (track.audio_url || track._private_audio)).map(track => [track.id, track])).values()];
  const recent = [...usable].sort((a, b) => addedAt(b) - addedAt(a));
  const top = [...recent].sort((a, b) => plays(b) - plays(a));
  const rotationDay = Math.floor(Date.now() / 86400000);
  const sources = {
    essentials: top,
    fresh: recent,
    discovery: [...recent].sort((a, b) => plays(a) - plays(b)),
    'deep-cuts': top.slice(Math.floor(top.length / 2)),
    rewind: [...recent].reverse(),
  };
  const maxMixes = Math.min(formats.length, usable.length);
  const size = Math.min(24, Math.max(1, Math.ceil(usable.length / 2)));
  return formats.slice(0, maxMixes).map(([id, name, subtitle, palette]) => {
    const queue = sources[id] || [...usable].sort((a, b) =>
      hash(id + rotationDay + a.id) - hash(id + rotationDay + b.id));
    const selection = queue.slice(0, size);
    return {
      id, title: genre + ' ' + name, artTitle: name, subtitle, palette,
      kind: 'genre', tracks: selection,
      artists: [...new Set(selection.map(track => track.artist).filter(Boolean))].slice(0, 4).join(', '),
    };
  });
}
