import {generateLocalMix} from '../src/lib/localMix.js';
globalThis.__localMix=generateLocalMix;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildCatalogMix,
  catalogGenres,
  foldMixRequest,
  isQuotaError,
  parseMixRequest,
  quickPicks,
} from '../src/lib/catalogMix.js';

// --- A small, fixed catalog: real metadata only -----------------------------
const track = (id, title, artist, genre, year, seconds, explicit = false, plays = 0) => ({
  id,
  title,
  artist,
  genre,
  release_year: year,
  duration_seconds: seconds,
  explicit,
  play_count: plays,
  is_published: true,
});

const rows = [
  // Drill: one artist carries three songs, plus a duplicate title/artist pair.
  track('d1', 'Night One', 'Alpha', 'Drill', 2022, 170, false, 900),
  track('d2', 'Night Two', 'Alpha', 'Drill', 2023, 165, false, 800),
  track('d3', 'Night Three', 'Alpha', 'Drill', 2021, 190, false, 700),
  track('d4', 'Cold Street', 'Bravo', 'Drill', 2022, 175, false, 600),
  track('d5', 'Cold Block', 'Charlie', 'Drill', 2023, 160, false, 500),
  track('d6', 'Cold Winter', 'Bravo', 'Drill', 2020, 210, true, 400),
  track('dd1', 'Twin Flame', 'Duo', 'Drill', 2022, 180, false, 100),
  track('dd2', 'Twin Flame', 'Duo', 'Drill', 2022, 180, false, 90),
  // 90s R&B — 20 minutes in total, three songs by one artist.
  track('r1', 'Slow Motion', 'Mira', 'R&B', 1994, 210, false, 900),
  track('r2', 'Honey', 'Nia', 'R&B', 1997, 230, false, 800),
  track('r3', 'Creep', 'TLCX', 'R&B', 1992, 260, false, 700),
  track('r4', 'Waterfalls', 'TLCX', 'R&B', 1995, 270, false, 600),
  track('r5', 'No Scrubs', 'TLCX', 'R&B', 1999, 230, false, 500),
  // 80s funk.
  track('g1', 'Jungle Love', 'Morris', 'Funk', 1984, 200, false, 700),
  track('g2', 'Let It Whip', 'Dazz', 'Funk', 1982, 240, false, 650),
  track('g3', 'Fantastic Voyage', 'Lakeside', 'Funk', 1980, 300, false, 600),
  // Soul, for clean and per-track length — plus an artist one letter away from Mira.
  track('s1', 'Velvet Room', 'Foxtrot', 'Soul', 1994, 170, false, 300),
  track('s2', 'Long Goodbye', 'Foxtrot', 'Soul', 1996, 320, false, 250),
  track('s3', 'Velvet Night', 'Golf', 'Soul', 1992, 200, true, 220),
  track('m1', 'Heat Haze', 'Mirage', 'Soul', 1998, 215, false, 400),
  // Pop, for exclusion clauses.
  track('p1', 'Sunny Day', 'Delta', 'Pop', 2020, 205, false, 1200),
  track('p2', 'Bright Eyes', 'Echo', 'Pop', 2019, 195, false, 1100),
];

const byId = new Map(rows.map((row) => [row.id, row]));
const secondsOf = (ids) => ids.reduce((sum, id) => sum + (byId.get(id)?.duration_seconds || 0), 0);

// --- Explicit cloud generation remains available ----------------------------------
const calls = [];
globalThis.__base44 = {
  integrations: {
    Core: {
      InvokeLLM: async (payload) => {
        calls.push(payload);
        return { title: 'AI Mix', description: 'From the model.', track_ids: ['d1', 'd2', 'r1'] };
      },
    },
  },
};
const aiSource = fs
  .readFileSync(new URL('../src/lib/aiPlaylist.js', import.meta.url), 'utf8')
  .replace("import {generateLocalMix} from './localMix.js';",'const generateLocalMix=globalThis.__localMix;')
  .replace('import { base44 } from "@/api/base44Client";', 'const base44 = globalThis.__base44;');
const ai = await import('data:text/javascript;base64,' + Buffer.from(aiSource).toString('base64'));
const aiMix = await ai.generateCloudMix({ prompt: 'late-night drill', rows, user: {}, size: 4 });
assert.equal(calls.length, 1, 'the model is called once');
assert.equal(aiMix.title, 'AI Mix');
assert.deepEqual(aiMix.trackIds, ['d1', 'd2', 'r1'], 'AI ids pass through untouched');

// --- The fallback engine never calls an integration ------------------------
const localSource = fs.readFileSync(new URL('../src/lib/catalogMix.js', import.meta.url), 'utf8');
assert.doesNotMatch(localSource, /InvokeLLM|base44Client|base44\./, 'the catalog engine is fully local');
assert.equal((localSource.match(/^import /gm) || []).length, 0, 'the engine imports nothing that could call out');
assert.doesNotMatch(localSource, /Math\.random/, 'results are deterministic');

// --- Quota recognition is narrow -------------------------------------------
assert.equal(isQuotaError({ status: 402 }), true);
assert.equal(isQuotaError({ response: { status: 402, data: { error: 'limit of integrations' } } }), true);
assert.equal(isQuotaError({ status: 500 }), false);
assert.equal(isQuotaError({ code: 'empty' }), false);
assert.equal(isQuotaError(null), false);

// --- Total runtime is never confused with per-track length -----------------
const fortyFive = parseMixRequest('45 minutes of 90s R&B', rows);
assert.equal(fortyFive.runtime.seconds, 2700, '45 minutes is the whole mix');
assert.equal(fortyFive.runtime.label, '45 min');
assert.equal(fortyFive.length, null, 'a mix runtime is not a song-length filter');
assert.equal(fortyFive.era.start, 1990);
assert.deepEqual(fortyFive.genres, ['R&B']);

assert.equal(parseMixRequest('1 hour', rows).runtime.seconds, 3600);
assert.equal(parseMixRequest('1-hour mix', rows).runtime.seconds, 3600);
assert.equal(parseMixRequest('30-minute mix', rows).runtime.seconds, 1800);
assert.equal(parseMixRequest('make it 20 minutes', rows).runtime.seconds, 1200);
assert.equal(parseMixRequest('half an hour', rows).runtime.seconds, 1800);

const perTrack = parseMixRequest('songs under 3 minutes', rows);
assert.equal(perTrack.length.max, 180, 'under 3 minutes filters each song');
assert.equal(perTrack.runtime, null, 'a per-track cap never becomes a mix runtime');

const shortSongs = parseMixRequest('short songs', rows);
assert.equal(shortSongs.length.max, 180);
assert.equal(shortSongs.runtime, null);
assert.equal(parseMixRequest('long songs', rows).length.min, 300);

const both = parseMixRequest('45 minutes of short songs', rows);
assert.equal(both.runtime.seconds, 2700, 'the runtime still reads through a per-track phrase');
assert.equal(both.length.max, 180);

assert.equal(parseMixRequest('no explicit please', rows).clean, true);

// --- Genre aliases, and free text that is not a filter ---------------------
assert.deepEqual(parseMixRequest('rnb', rows).genres, ['R&B']);
assert.deepEqual(parseMixRequest('r and b', rows).genres, ['R&B']);
assert.deepEqual(parseMixRequest('90s r&b', rows).genres, ['R&B']);

const generic = buildCatalogMix({ prompt: 'something smooth and warm for the evening', rows, user: {}, size: 16 });
assert.equal(generic.status, 'picks', 'unsupported words never become a precise match');

// --- Initial generation: a genre prompt becomes a targeted catalog mix -----
const drill = buildCatalogMix({ prompt: 'Late-night drill for a rainy drive', rows, user: {}, size: 16 });
assert.equal(drill.status, 'ready');
assert.ok(!/catalog mix/i.test(`${drill.mix.title} ${drill.mix.description}`), 'a catalog build is never labelled separately');
assert.ok(!drill.mix.trackIds.includes('d6'), 'an explicit song stays out until the listener enables explicit');
assert.ok(
  drill.mix.trackIds.every((id) => byId.get(id).genre === 'Drill'),
  'no unrelated genre leaks in'
);
assert.equal(new Set(drill.mix.trackIds).size, drill.mix.trackIds.length, 'no duplicate ids');
const twin = drill.mix.trackIds.filter((id) => byId.get(id).title === 'Twin Flame');
assert.equal(twin.length, 1, 'the same title by the same artist is only picked once');

const variety = buildCatalogMix({ prompt: 'drill', rows, user: {}, size: 4 });
const alphas = variety.mix.trackIds.filter((id) => byId.get(id).artist === 'Alpha').length;
assert.ok(alphas <= 2, 'artist variety comes before a third song by the same artist');

// --- Target runtime: land near it, keep artists varied, never pad ----------
const quarterHour = buildCatalogMix({ prompt: '90s R&B', instruction: 'make it 15 minutes', rows, user: {}, size: 16 });
assert.equal(quarterHour.status, 'ready');
assert.equal(quarterHour.targetSeconds, 900);
assert.ok(quarterHour.runtimeSeconds >= 810 && quarterHour.runtimeSeconds <= 990, 'the mix lands near 15 minutes');
assert.ok(quarterHour.mix.trackIds.length < 5, 'it stops at the runtime instead of taking every song');
assert.ok(
  quarterHour.mix.trackIds.every((id) => byId.get(id).genre === 'R&B'),
  'runtime is filled from the requested genre only'
);
assert.match(quarterHour.mix.description, /of 15 min/);

const sparseRuntime = buildCatalogMix({ prompt: '45 minutes of 90s R&B', rows, user: {}, size: 16 });
assert.equal(sparseRuntime.status, 'ready');
assert.equal(sparseRuntime.runtimeSeconds, 1200, 'the catalog only holds 20 minutes of 90s R&B');
assert.equal(sparseRuntime.coverage, 'partial');
assert.match(sparseRuntime.note, /short of 45 min/, 'the shortfall is stated, not padded');
assert.ok(
  sparseRuntime.mix.trackIds.every((id) => byId.get(id).genre === 'R&B' && byId.get(id).release_year < 2000),
  'nothing outside the request fills the runtime'
);

// --- Hard filters: a requested era is never silently dropped --------------
const ninetiesDrill = buildCatalogMix({ prompt: '90s drill', rows, user: {}, size: 16 });
assert.equal(ninetiesDrill.status, 'picks', 'an impossible era is explained, not ignored');
assert.match(ninetiesDrill.message, /no 90s Drill tracks/);

const ninetiesClean = buildCatalogMix({ prompt: '90s clean short songs', rows, user: {}, size: 16 });
assert.equal(ninetiesClean.status, 'ready');
assert.deepEqual(ninetiesClean.mix.trackIds.slice().sort(), ['s1'], 'only 90s, clean, under three minutes');

const afro = buildCatalogMix({ prompt: 'Afrobeats for a backyard party', rows, user: {}, size: 16 });
assert.equal(afro.status, 'picks', 'a genre the catalog lacks is offered as picks, never faked');

// --- Clean handling, including a pinned conflict --------------------------
const cleanDrill = buildCatalogMix({ prompt: 'clean drill', rows, user: { show_explicit: true }, size: 16 });
assert.equal(cleanDrill.status, 'ready');
assert.ok(cleanDrill.mix.trackIds.every((id) => !byId.get(id).explicit), 'clean never carries an explicit song');

const conflict = buildCatalogMix({ prompt: 'clean drill', pinned: ['d6'], rows, user: { show_explicit: true }, size: 16 });
assert.equal(conflict.status, 'conflict', 'a pinned explicit song blocks a clean mix');
assert.equal(conflict.mix, undefined, 'the draft is left untouched');
assert.match(conflict.message, /Unpin it/, 'the way out is explained');

// --- Pins stay, and a conflict with the request is disclosed --------------
const pinnedOutside = buildCatalogMix({ prompt: '90s R&B', pinned: ['g1'], rows, user: {}, size: 16 });
assert.equal(pinnedOutside.status, 'ready');
assert.equal(pinnedOutside.mix.trackIds[0], 'g1', 'a pinned song leads the mix');
assert.ok(pinnedOutside.mix.trackIds.includes('r1'));
assert.match(pinnedOutside.note, /pinned/);
assert.match(pinnedOutside.note, /outside the request/);

// --- Refinements override the same dimension and keep the rest ------------
const overrideEraAndGenre = buildCatalogMix({ prompt: '90s R&B', instruction: 'make it 80s funk', rows, user: {}, size: 16 });
assert.equal(overrideEraAndGenre.status, 'ready');
assert.ok(
  overrideEraAndGenre.mix.trackIds.every((id) => byId.get(id).genre === 'Funk' && byId.get(id).release_year < 1990),
  'the newer era and genre replace the older ones'
);
assert.ok(!overrideEraAndGenre.mix.trackIds.some((id) => byId.get(id).genre === 'R&B'));

const runtimeOverride = buildCatalogMix({
  prompt: '90s R&B',
  constraints: ['make it 30 minutes'],
  instruction: 'make it 15 minutes',
  rows,
  user: {},
  size: 16,
});
assert.equal(runtimeOverride.targetSeconds, 900, 'the newest runtime wins');
assert.ok(runtimeOverride.mix.trackIds.every((id) => byId.get(id).genre === 'R&B'), 'the genre still applies');

const keptCurrent = buildCatalogMix({
  prompt: '90s R&B',
  instruction: 'make it 15 minutes',
  current: ['r1', 'r5'],
  rows,
  user: {},
  size: 16,
});
assert.deepEqual(keptCurrent.mix.trackIds.slice(0, 2), ['r1', 'r5'], 'compatible current songs keep their place');
assert.ok(keptCurrent.runtimeSeconds <= 990, 'the current songs fit inside the new runtime');
assert.deepEqual(keptCurrent.keptCurrent, ['r1', 'r5']);

const droppedCurrent = buildCatalogMix({
  prompt: 'funk',
  instruction: 'make it 80s',
  current: ['r1', 'g1'],
  rows,
  user: {},
  size: 16,
});
assert.ok(droppedCurrent.mix.trackIds.includes('g1'), 'a compatible current song stays');
assert.ok(!droppedCurrent.mix.trackIds.includes('r1'), 'an incompatible one leaves');
assert.match(droppedCurrent.note, /didn’t match the new request/);

const vagueRefinement = buildCatalogMix({
  prompt: 'soul',
  instruction: 'more energy',
  current: ['s1'],
  rows,
  user: {},
  size: 16,
});
assert.equal(vagueRefinement.status, 'picks', 'a mood the catalog cannot filter is offered as picks');
assert.match(vagueRefinement.message, /unchanged/);

// --- Sparse or unsupported requests return quick picks ---------------------
const vague = buildCatalogMix({ prompt: 'something for a rainy drive', rows, user: {}, size: 16 });
assert.equal(vague.status, 'picks');
assert.ok(vague.suggestions.length >= 3 && vague.suggestions.length <= 6);
for (const pick of vague.suggestions) {
  const parsed = parseMixRequest(pick, rows);
  assert.ok(
    parsed.genres.length || parsed.era || parsed.length || parsed.runtime,
    `"${pick}" is a pick the engine can use`
  );
}
assert.ok(
  vague.suggestions.some((pick) => /minute mix|hour mix/.test(pick)),
  'runtime picks appear when the catalog has usable durations'
);

const empty = buildCatalogMix({ prompt: 'drill', rows: [], user: {}, size: 16 });
assert.equal(empty.status, 'picks');
assert.deepEqual(empty.suggestions, []);

// --- Artists: exact catalog names only, never a partial guess -------------
assert.deepEqual(parseMixRequest('songs by Mira', rows).artists, ['Mira']);
assert.deepEqual(parseMixRequest('more Mira', rows).artists, ['Mira']);
assert.deepEqual(parseMixRequest('songs by Mirage', rows).artists, ['Mirage'], 'Mirage is its own artist');
assert.deepEqual(parseMixRequest('songs by Mir', rows).artists, [], 'a partial name never resolves to Mira');
assert.deepEqual(parseMixRequest('songs by Mir', rows).unknownArtists, ['Mir']);
assert.deepEqual(parseMixRequest('late-night drill', rows).artists, [], 'free text never becomes an artist target');

const byArtist = buildCatalogMix({ prompt: 'songs by Mira', rows, user: {}, size: 16 });
assert.equal(byArtist.status, 'ready');
assert.ok(byArtist.mix.trackIds.every((id) => byId.get(id).artist === 'Mira'), 'only the named artist');
assert.match(byArtist.mix.title, /Mira/);

const moreArtist = buildCatalogMix({ prompt: 'songs by Mira', instruction: 'more Mirage', rows, user: {}, size: 16 });
assert.ok(moreArtist.mix.trackIds.every((id) => byId.get(id).artist === 'Mirage'), 'the newer artist replaces the older one');

const unknownArtist = buildCatalogMix({ prompt: 'songs by Nobody', rows, user: {}, size: 16 });
assert.equal(unknownArtist.status, 'picks', 'an unknown artist is never disguised as a match');
assert.match(unknownArtist.message, /no artist called “Nobody”/);
assert.ok(unknownArtist.suggestions.length > 0, 'useful picks come with the message');

const partialArtist = buildCatalogMix({ prompt: 'songs by Mir', rows, user: {}, size: 16 });
assert.equal(partialArtist.status, 'picks');
assert.match(partialArtist.message, /no artist called “Mir”/);

const mixedArtist = buildCatalogMix({ prompt: 'songs by Mira and Nobody', rows, user: {}, size: 16 });
assert.equal(mixedArtist.status, 'ready', 'the known artist still builds');
assert.match(mixedArtist.note, /no artist called “Nobody”/);

// --- Exclusions are strict, and never become a request for that thing -----
const noPop = parseMixRequest('R&B, no pop', rows);
assert.deepEqual(noPop.genres, ['R&B'], 'the excluded genre is never read as a positive match');
assert.deepEqual(noPop.excludeGenres, ['Pop']);

const withoutPop = buildCatalogMix({ prompt: 'pop and R&B', instruction: 'no pop', rows, user: {}, size: 16 });
assert.equal(withoutPop.status, 'ready');
assert.ok(withoutPop.mix.trackIds.every((id) => byId.get(id).genre === 'R&B'), 'the exclusion overrides the genre');

const notPop = buildCatalogMix({ prompt: 'no pop', rows, user: {}, size: 16 });
assert.equal(notPop.status, 'ready');
assert.ok(notPop.mix.trackIds.every((id) => byId.get(id).genre !== 'Pop'), 'exclusions apply to every candidate');

const noMira = buildCatalogMix({ prompt: 'R&B, without Mira', rows, user: {}, size: 16 });
assert.equal(noMira.status, 'ready');
assert.ok(noMira.mix.trackIds.every((id) => byId.get(id).artist !== 'Mira'), 'an excluded artist is never picked');

// --- A pinned song that a rule excludes is surfaced, never dropped --------
const popPin = buildCatalogMix({ prompt: 'R&B, no pop', pinned: ['p1'], rows, user: {}, size: 16 });
assert.equal(popPin.status, 'conflict');
assert.equal(popPin.mix, undefined, 'the draft is left alone');
assert.match(popPin.message, /leaves out/);
assert.match(popPin.message, /Unpin it/);

const artistPin = buildCatalogMix({ prompt: 'R&B, no Mira', pinned: ['r1'], rows, user: {}, size: 16 });
assert.equal(artistPin.status, 'conflict');
assert.match(artistPin.message, /by Mira/);

const allowedPin = buildCatalogMix({ prompt: 'R&B, no pop', pinned: ['s1'], rows, user: {}, size: 16 });
assert.equal(allowedPin.status, 'ready', 'a pin the rules allow still stays');
assert.equal(allowedPin.mix.trackIds[0], 's1');
assert.match(allowedPin.note, /outside the request/);

// --- Exclusions and artist targets compose with runtime and clean ---------
const artistRuntime = buildCatalogMix({ prompt: 'songs by TLCX', instruction: '10 minutes', rows, user: {}, size: 16 });
assert.equal(artistRuntime.status, 'ready');
assert.equal(artistRuntime.targetSeconds, 600);
assert.ok(artistRuntime.mix.trackIds.every((id) => byId.get(id).artist === 'TLCX'));
assert.ok(artistRuntime.runtimeSeconds <= 690, 'the named artist still respects the runtime');

const folded = foldMixRequest(['R&B, no pop', 'no Mira'], rows);
assert.deepEqual(folded.genres, ['R&B']);
assert.deepEqual(folded.excludeGenres, ['Pop'], 'a different exclusion dimension is kept');
assert.deepEqual(folded.excludeArtists, ['Mira']);

const reIncluded = foldMixRequest(['no pop', 'pop'], rows);
assert.deepEqual(reIncluded.genres, ['Pop'], 'a later request can undo an exclusion');
assert.deepEqual(reIncluded.excludeGenres, []);

// --- Deterministic: the same request builds the same mix ------------------
const first = buildCatalogMix({ prompt: '90s R&B', rows, user: {}, size: 5 });
const second = buildCatalogMix({ prompt: '90s R&B', rows, user: {}, size: 5 });
assert.deepEqual(first.mix, second.mix);

// --- Catalog helpers read only real metadata -------------------------------
assert.deepEqual(catalogGenres(rows).slice(0, 3).map((g) => g.name), ['Drill', 'R&B', 'Soul']);
assert.ok(quickPicks(rows).every((pick) => typeof pick === 'string' && pick.length > 0));

// --- The studio wires the fallback to quota failures only ------------------
const studio = fs.readFileSync(new URL('../src/components/playlist/PlaylistStudio.jsx', import.meta.url), 'utf8');
assert.match(studio, /import \{ buildCatalogMix, isQuotaError \} from "@\/lib\/catalogMix"/);
assert.equal(
  (studio.match(/isQuotaError\(result\.error\)/g) || []).length,
  2,
  'both generation and refinement fall back'
);
assert.equal((studio.match(/isQuotaError\(failure\)/g) || []).length, 2, 'a thrown quota error falls back too');
assert.ok(!/Catalog mix|studio-mix-badge|fallback\b(?!\s*\{)/.test(studio), 'no separate catalog mode or label in the studio');
assert.match(studio, /onSubmit=\{buildMix\}/, 'AI generation stays the first choice');

console.log('PASS runtime vs song length, artists, exclusions, pins, clean, overrides, sparse runtime, determinism');