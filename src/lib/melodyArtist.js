import { rememberArtistSongs } from "@/lib/melodyArtistAnswers";
import { base44 } from "@/api/base44Client";
import { getArtists, peekPublishedTracks } from "@/lib/catalogCache";
import { findArtistInfo } from "@/lib/artistInfo";
import { fetchArtistTracks } from "@/lib/artistTracks";
import { artistTrackRole } from "@/lib/artistTrackRole";
import { playableTracks } from "@/lib/aiPlaylist";
import { withMelodyTimeout } from "@/lib/melodyConversation";

const normalize = value => String(value || "").trim().replace(/\s+/g, " ").toLowerCase();

export function artistCatalogContext(artist, tracks, info = null, complete = false) {
  const songs = tracks.filter(song => artistTrackRole(song, artist.name));
  const ordered = [...songs].sort((a,b) => (Number(b.play_count) || 0) - (Number(a.play_count) || 0));
  const context = {
    name: artist.name, id: artist.id || null,
    biography: String(artist.bio || info?.biography?.text || "").slice(0, 4500),
    history: String(artist.history_text || "").slice(0, 2500),
    location: artist.location || info?.origin || info?.area || null,
    artistType: info?.type || null,
    bornOrFormed: info?.begin || null,
    activeSince: artist.formed_year || null,
    members: artist.members || null,
    genres: info?.genres || [...new Set(songs.map(song => song.genre).filter(Boolean))].slice(0, 8).join(" · "),
    sources: [
      artist.bio || artist.history_text ? { label: "Public artist profile" } : null,
      info?.id ? { label: "MusicBrainz", url: "https://musicbrainz.org/artist/" + info.id } : null,
      info?.biography?.url ? { label: "Wikipedia", url: info.biography.url } : null,
    ].filter(Boolean),
    catalogComplete: complete,
    availableTrackCount: songs.length,
    songs: ordered.slice(0, 18).map(song => ({
      title: song.title, artist: song.artist, album: song.album_name,
      year: song.release_year, genre: song.genre, publicPlays: song.play_count,
      role: artistTrackRole(song, artist.name),
    })),
    albums: [...new Set(songs.map(song => song.album_name).filter(Boolean))].slice(0, 15),
  };
  return rememberArtistSongs(context, ordered.map(track => ({ track, role: artistTrackRole(track, artist.name) })));
}

async function resolveMelodyArtist(page, allowExplicit = false) {
  if (page?.name !== "Artist page") return null;
  const artists = await withMelodyTimeout(getArtists(), 2000).catch(() => []);
  let artist = page.artistId ? artists.find(row => row.id === page.artistId)
    : artists.find(row => normalize(row.name) === normalize(page.artistName));
  if (!artist && page.artistId) {
    artist = await withMelodyTimeout(base44.entities.Artist.get(page.artistId), 1800).catch(() => null);
  }
  if (!artist && page.artistName) artist = { name: page.artistName };
  if (!artist?.name) return null;
  const [details, catalog] = await Promise.allSettled([
    withMelodyTimeout(findArtistInfo(artist), 3500),
    withMelodyTimeout(fetchArtistTracks(artist.name), 3000),
  ]);
  const tracks = playableTracks(catalog.status === "fulfilled" ? catalog.value : peekPublishedTracks(),
    { allowExplicit, allowPrivateAudio: false });
  return artistCatalogContext(artist, tracks, details.status === "fulfilled" ? details.value : null, catalog.status === "fulfilled");
}


// Collapse a question arriving while the artist-page context is still loading.
const pending = new Map();
export function loadMelodyArtist(page, allowExplicit = false) {
  if (page?.name !== "Artist page") return Promise.resolve(null);
  const key = JSON.stringify([page.artistId, page.artistName, allowExplicit]);
  if (pending.has(key)) return pending.get(key);
  const request = resolveMelodyArtist(page, allowExplicit).finally(() => {
    if (pending.get(key) === request) pending.delete(key);
  });
  pending.set(key, request);
  return request;
}
window.addEventListener("account:cleared", () => pending.clear());
window.addEventListener("catalog:invalidate", () => pending.clear());
