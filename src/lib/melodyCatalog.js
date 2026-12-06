export function melodyName(value) {
  return String(value || "").normalize("NFKD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function exactMelodyTracks(catalog, request) {
  const query = melodyName(request);
  if (!query) return [];
  const separator = query.lastIndexOf(" by ");
  const title = separator < 0 ? query : query.slice(0, separator);
  const artist = separator < 0 ? "" : query.slice(separator + 4);
  return catalog.filter((track) => {
    const name = melodyName(track.title);
    if (name === query) return true;
    if (!artist || name !== title) return false;
    return [track.artist, track.uploader_name, track.album_artist]
      .map(melodyName).includes(artist);
  });
}

export function melodyPlaylist(rows, name) {
  const normalized = melodyName(name);
  return normalized ? rows.filter((row) => melodyName(row.name) === normalized) : [];
}
