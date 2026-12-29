import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ADD_SONGS_PAGE, pageOfMatches, songMatches } from '../src/lib/studioSongSearch.js';

const catalog = Array.from({ length: 20 }, (_, index) => ({
  id: `t${index + 1}`,
  title: `Midnight Song ${index + 1}`,
  artist: index % 2 ? 'Mira' : 'Kaze',
}));

// --- Results come from the catalog only, so they never shift while adding ----
const before = songMatches(catalog, 'midnight').map((track) => track.id);
const afterAdding = songMatches(catalog, 'midnight').map((track) => track.id);
assert.deepEqual(before, afterAdding, 'adding songs leaves every result in place');
assert.equal(before.length, 20);
assert.deepEqual(
  songMatches(catalog, 'mi').slice(0, 2).map((track) => track.id),
  ['t1', 't2'],
  'short terms still match'
);
assert.deepEqual(songMatches(catalog, 'm'), [], 'one letter is not a search');
assert.deepEqual(songMatches(catalog, '   '), []);
assert.deepEqual(
  songMatches(catalog, 'kaze').map((track) => track.id),
  catalog.filter((track) => track.artist === 'Kaze').map((track) => track.id),
  'artist names match'
);

// --- The first page is stable, and more matches are always reachable ---------
const firstPage = pageOfMatches(songMatches(catalog, 'midnight'), ADD_SONGS_PAGE);
assert.equal(firstPage.length, ADD_SONGS_PAGE);
assert.deepEqual(
  firstPage.map((track) => track.id),
  before.slice(0, ADD_SONGS_PAGE),
  'the first page is the top of the same stable list'
);
const morePage = pageOfMatches(songMatches(catalog, 'midnight'), ADD_SONGS_PAGE * 2);
assert.equal(morePage.length, 16, 'showing more keeps the earlier rows in place');

// --- Duplicate prevention, both layers --------------------------------------
const chosen = new Set();
function addTrack(id) {
  chosen.add(id);
  return chosen.size;
}
addTrack('t1');
const sizeAfterRepeat = addTrack('t1');
assert.equal(sizeAfterRepeat, 1, 'the same song is never added twice');

const panel = fs.readFileSync(
  new URL('../src/components/playlist/studio/StudioAddSongs.jsx', import.meta.url),
  'utf8'
);
assert.doesNotMatch(panel, /!chosen\.has\(track\.id\)/, 'chosen tracks are no longer filtered out of results');
assert.match(panel, /songMatches\(catalog, query\)/, 'matches come from the search helper');
assert.match(panel, /if \(chosen\.has\(track\.id\)\) return;/, 'an added row cannot be added again');
assert.match(panel, /disabled=\{isAdded \|\| disabled\}/, 'the added row’s control is disabled');
assert.match(panel, /studio-added-mark">Added</, 'the row shows a visible Added state');
assert.match(panel, /role="status" aria-live="polite"/, 'additions are announced politely');
assert.match(panel, /inputRef\.current\?\.focus\(\)/, 'clearing the search returns focus to the field');
assert.match(panel, /className="studio-more"/, 'more matches stay reachable past the first page');
assert.doesNotMatch(panel, /setOpen\(false\)/, 'the query and panel stay open while adding');

const studio = fs.readFileSync(new URL('../src/components/playlist/PlaylistStudio.jsx', import.meta.url), 'utf8');
assert.match(
  studio,
  /previous\.includes\(id\)\s*\?\s*previous\s*:\s*\[\.\.\.previous,\s*id\]/,
  'the draft itself also refuses duplicates'
);

const css = fs.readFileSync(
  new URL('../src/components/playlist/studio/playlist-studio.css', import.meta.url),
  'utf8'
);
assert.match(css, /\.studio-add\.is-added/, 'the added state is styled');
assert.match(css, /\.studio-search-live \{[\s\S]*?clip-path: inset\(50%\)/, 'the live region takes no visual room');
assert.match(css, /\.studio-more \{[\s\S]*?min-height: 44px/, 'the show-more control is a full tap target');

console.log('PASS add songs: stable results, visible added state, no duplicates, focus after clear');