import assert from 'node:assert/strict';
import { findPublicMatch, fold, MATCH_THRESHOLD } from '../src/lib/melodyMatch.js';

const track = (id, title, artist, extra = {}) => ({
  id,
  title,
  artist,
  is_published: true,
  approval_status: 'approved',
  ...extra,
});

const catalog = [
  track('t1', 'After the Last Train', 'Mira Vale'),
  track('t2', 'Golden Hour', 'Lennox Rae'),
  track('t3', 'Golden Hour (Deluxe Remaster)', 'Lennox Rae'),
  track('t4', 'Paper Planes', 'M.I.A.'),
  track('t5', 'Night Drive', 'The Sable'),
];

// Folding drops the print noise that differs between a release and the catalog.
assert.equal(fold('  Golden  Hour (feat. Someone) '), 'golden hour');
assert.equal(fold('Beyoncé — Halo'), 'beyonce halo');
assert.equal(fold('Rock & Roll'), 'rock and roll');

// An exact title and artist finds the song.
assert.equal(findPublicMatch(catalog, { title: 'Golden Hour', artist: 'Lennox Rae' })?.id, 't2');

// The catalog copy of a release still matches when it carries extra words.
assert.equal(
  findPublicMatch(catalog, { title: 'Golden Hour', artist: 'Lennox Rae (feat. Someone)' })?.id,
  't2'
);

// Accents and punctuation in the recognised title are ignored.
assert.equal(findPublicMatch(catalog, { title: 'after the last train!', artist: 'Mira Vale' })?.id, 't1');

// A title that only shares one word with a catalog song is not claimed.
assert.equal(findPublicMatch(catalog, { title: 'Midnight Train', artist: 'Someone Else' }), null);

// Without a title there is nothing to match.
assert.equal(findPublicMatch(catalog, { artist: 'Mira Vale' }), null);
assert.equal(findPublicMatch(catalog, null), null);

// An artist stored on the uploader is still recognised.
assert.equal(findPublicMatch([track('t6', 'Blue Room', '', { uploader_name: 'Nova' })], { title: 'Blue Room', artist: 'Nova' })?.id, 't6');

// A close-but-different title alone stays below the threshold.
const weak = findPublicMatch([track('t7', 'Ocean Eyes', 'Different Person')], { title: 'Ocean Blue', artist: 'Someone' });
assert.equal(weak, null);
assert.ok(MATCH_THRESHOLD > 0 && MATCH_THRESHOLD < 1);

const tagged = track('tagged', 'Golden Hour', 'Lennox Rae', {
  catalog_metadata: { isrc: 'USABC2400001' }, duration_seconds: 180,
});
assert.equal(findPublicMatch([catalog[1], tagged], {
  title: 'Golden Hour', artist: 'Lennox Rae', isrc: 'US-ABC-24-00001', duration_seconds: 180,
})?.id, 'tagged');
assert.equal(findPublicMatch([tagged], { title: 'Golden Hour', artist: 'Someone Else' }), null);
assert.equal(findPublicMatch([tagged], { title: 'Golden Hour', artist: 'Lennox Rae', duration_seconds: 210 }), null);
assert.equal(findPublicMatch([tagged], { title: 'Golden Hour', artist: 'Lennox Rae', isrc: 'USABC2400002' }), null);
console.log('melody-match: ok');