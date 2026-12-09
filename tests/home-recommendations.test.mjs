import assert from 'node:assert/strict';
import { appearsInReleaseFeeds } from '../src/lib/releaseFeedVisibility.js';
import { buildHomeRecommendations } from '../src/lib/homeRecommendations.js';

const song = (id, genre, artist, extra = {}) => ({ id, genre, artist, is_published: true, ...extra });
const catalog = [
  song('rap-1', 'Hip-Hop', 'Rapper', { play_count: 9000 }),
  song('rap-2', 'Hip-Hop', 'Rap Duo', { play_count: 5000 }),
  song('jazz-1', 'Jazz', 'Quartet'),
  song('jazz-2', 'Jazz', 'Sax player'),
  song('jazz-3', 'Jazz', 'Pianist'),
  song('rock-1', 'Rock', 'Rock Band'),
  song('rock-2', 'Rock', 'Singer'),
  song('soul-1', 'Soul', 'Singer'),
  song('dance-1', 'Dance', 'DJ', { uploader_id: 'following' }),
];
const ids = (songs) => songs.map(({ id }) => id);
const a = buildHomeRecommendations(catalog, { uid: 'a', taste: { genres: ['Jazz'] }, day: 10 });
const b = buildHomeRecommendations(catalog, { uid: 'b', taste: { genres: ['Hip Hop'] }, day: 10 });
assert.deepEqual(a.genreList, ['Jazz']);
assert.deepEqual(b.genreList, ['Hip-Hop']);
for (const shelf of ['spotlight', 'trending', 'releases', 'discover']) {
  assert.equal(a[shelf].length, 3);
  assert.ok(a[shelf].every(({ genre }) => genre === 'Jazz'));
  assert.ok(b[shelf].every(({ genre }) => genre === 'Hip-Hop'));
}

const follow = buildHomeRecommendations(catalog, { uid: 'c', followedIds: new Set(['following']) });
assert.deepEqual(follow.genreList, ['Dance']);
assert.deepEqual(ids(follow.fromFollowing), ['dance-1']);

const backendListen = { session_key: 'session', track_id: 'rock-1', started_at: '2026-12-08T15:00:00Z', listened_seconds: 60 };
const live = buildHomeRecommendations(catalog, {
  uid: 'a', sessions: [backendListen, backendListen],
  recent: [catalog[4]], dismissedIds: new Set(['rock-2']),
  blockedIds: new Set(['following']), day: 10,
});
assert.deepEqual(ids(live.recent), ['jazz-3', 'rock-1']);
assert.ok(live.genreList.includes('Rock'));
assert.ok(live.discover.every(({ id }) => !['rock-1', 'rock-2', 'jazz-3'].includes(id)));
assert.ok(live.recommendationCatalog.every(({ id }) => id !== 'dance-1' && id !== 'rock-2'));

const saved = buildHomeRecommendations(catalog, { uid: 'a', savedIds: new Set(['jazz-2']) });
assert.deepEqual(saved.genreList, ['Jazz']);
assert.ok(!ids(saved.discover).includes('jazz-2'));
const favorite = buildHomeRecommendations(catalog, { uid: 'b', taste: { favorite_artists: ['Singer'] } });
assert.deepEqual(new Set(favorite.genreList), new Set(['Rock', 'Soul']));

const starter = Array.from({ length: 50 }, (_, i) => song('song-' + i, i % 2 ? 'Jazz' : 'Rock', 'Artist ' + i));
const freshA = buildHomeRecommendations(starter, { uid: 'a', day: 10 });
const freshAAgain = buildHomeRecommendations(starter, { uid: 'a', day: 10 });
const freshB = buildHomeRecommendations(starter, { uid: 'b', day: 10 });
const freshTomorrow = buildHomeRecommendations(starter, { uid: 'a', day: 11 });
assert.deepEqual(ids(freshA.spotlight), ids(freshAAgain.spotlight));
assert.notDeepEqual(ids(freshA.spotlight), ids(freshB.spotlight));
assert.notDeepEqual(ids(freshA.spotlight), ids(freshTomorrow.spotlight));
assert.ok(freshA.discover.every(({ id }) => !ids(freshA.spotlight).includes(id)));

const guest = buildHomeRecommendations(catalog);
assert.equal(guest.trending[0].id, 'rap-1');
assert.deepEqual(guest.recent, []);
console.log('PASS distinct account feeds, changing taste, listening history, favorites, saved music, follows, dismissals and daily discovery');


const catalogOnly = song('catalog-only', 'Jazz', 'Quartet', {
  hide_from_release_feeds: true, uploader_id: 'following', play_count: 99999,
});
const unlistedFeed = buildHomeRecommendations([catalogOnly, ...catalog], {
  uid: 'a', taste: { genres: ['Jazz'] }, recent: [catalogOnly], followedIds: new Set(['following']), day: 10,
});
assert.equal(unlistedFeed.catalog[0].id, catalogOnly.id, 'keep the public record for direct catalog lookups');
for (const shelf of ['spotlight','trending','releases','discover','recommendationCatalog','recent','fromFollowing']) {
  assert.ok(!ids(unlistedFeed[shelf]).includes(catalogOnly.id), shelf);
}
assert.ok(unlistedFeed.byGenre.every(({tracks})=>!ids(tracks).includes(catalogOnly.id)));
assert.ok([catalogOnly,...catalog].filter(appearsInReleaseFeeds).every(track=>track.id!==catalogOnly.id));
assert.ok(catalog.every(appearsInReleaseFeeds), 'legacy tracks stay eligible');
console.log('PASS catalog-only tracks stay public and stay out of Home and release feeds');
