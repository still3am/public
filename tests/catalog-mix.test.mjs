import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildCatalogMix,
  catalogGenres,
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
  track('d1', 'Night One', 'Alpha', 'Drill', 2022, 170, false, 900),
  track('d2', 'Night Two', 'Alpha', 'Drill', 2023, 165, false, 800),
  track('d3', 'Night Three', 'Alpha', 'Drill', 2021, 190, false, 700),
  track('d4', 'Cold Street', 'Bravo', 'Drill', 2022, 175, false, 600),
  track('d5', 'Cold Block', 'Charlie', 'Drill', 2023, 160, false, 500),
  track('d6', 'Cold Winter', 'Bravo', 'Drill', 2020, 210, true, 400),
  track('p1', 'Sunny Day', 'Delta', 'Pop', 2020, 205, false, 1200),
  track('p2', 'Bright Eyes', 'Echo', 'Pop', 2019, 195, false, 1100),
  track('s1', 'Velvet Room', 'Foxtrot', 'Soul', 1994, 170, false, 300),
  track('s2', 'Long Goodbye', 'Foxtrot', 'Soul', 1996, 320, false, 250),
  track('s3', 'Velvet Night', 'Golf', 'Soul', 1992, 200, true, 220),
  track('f1', 'Pocket Change', 'Hotel', 'Funk', 1993, 165, false, 280),
  track('f2', 'Pocket Groove', 'Hotel', 'Funk', 2004, 190, false, 260),
];

// --- AI stays the first choice, unchanged ----------------------------------
const calls = [];
globalThis.__base44 = {
  integrations: {
    Core: {
      InvokeLLM: async (payload) => {
        calls.push(payload);
        return { title: 'AI Mix', description: 'From the model.', track_ids: ['d1', 'd2', 'p1'] };
      },
    },
  },
};
const aiSource = fs
  .readFileSync(new URL('../src/lib/aiPlaylist.js', import.meta.url), 'utf8')
  .replace('import { base44 } from "@/api/base44Client";', 'const base44 = globalThis.__base44;');
const ai = await import('data:text/javascript;base64,' + Buffer.from(aiSource).toString('base64'));
const aiMix = await ai.generateMix({ prompt: 'late-night drill', rows, user: {}, size: 4 });
assert.equal(calls.length, 1, 'the model is called once');
assert.equal(aiMix.title, 'AI Mix');
assert.deepEqual(aiMix.trackIds, ['d1', 'd2', 'p1'], 'AI ids pass through untouched');

// --- The fallback engine never calls an integration ------------------------
const localSource = fs.readFileSync(new URL('../src/lib/catalogMix.js', import.meta.url), 'utf8');
assert.doesNotMatch(localSource, /InvokeLLM|base44Client|base44\./, 'the catalog engine is fully local');
assert.equal((localSource.match(/^import /gm) || []).length, 0, 'the engine imports nothing that could call out');

// --- Quota recognition is narrow -------------------------------------------
assert.equal(isQuotaError({ status: 402 }), true);
assert.equal(isQuotaError({ response: { status: 402, data: { error: 'limit of integrations' } } }), true);
assert.equal(isQuotaError({ status: 500 }), false);
assert.equal(isQuotaError({ code: 'empty' }), false);
assert.equal(isQuotaError(null), false);

// --- Initial generation: a genre prompt becomes a targeted catalog mix -----
const drill = buildCatalogMix({ prompt: 'Late-night drill for a rainy drive', rows, user: {}, size: 16 });
assert.equal(drill.status, 'ready');
assert.equal(drill.label, 'Catalog mix');
assert.equal(drill.coverage, 'full');
assert.match(drill.mix.title, /Drill/);
assert.equal(drill.mix.trackIds.length, 5, 'every playable drill song, nothing else');
assert.ok(!drill.mix.trackIds.includes('d6'), 'an explicit song stays out until the listener enables explicit');
assert.ok(
  drill.mix.trackIds.every((id) => rows.find((r) => r.id === id).genre === 'Drill'),
  'no unrelated genre leaks in'
);
assert.equal(new Set(drill.mix.trackIds).size, drill.mix.trackIds.length, 'no duplicates');
const artists = drill.mix.trackIds.map((id) => rows.find((r) => r.id === id).artist);
assert.ok(
  drill.mix.trackIds.slice(0, 4).filter((id) => rows.find((r) => r.id === id).artist === 'Alpha').length <= 2,
  'artist variety comes before the third song by the same artist'
);

// The studio's existing quick prompts map to real presets.
const soulFunk = buildCatalogMix({ prompt: 'Sunlit soul and funk, nothing sad', rows, user: {}, size: 16 });
assert.ok(soulFunk.mix.trackIds.every((id) => ['Soul', 'Funk'].includes(rows.find((r) => r.id === id).genre)));
const afro = buildCatalogMix({ prompt: 'Afrobeats for a backyard party', rows, user: {}, size: 16 });
assert.equal(afro.status, 'picks', 'a genre the catalog lacks is offered as picks, never faked');

// --- Clean, era and length are enforced ------------------------------------
const ninetiesClean = buildCatalogMix({ prompt: '90s clean short songs', rows, user: {}, size: 16 });
assert.equal(ninetiesClean.status, 'ready');
assert.equal(ninetiesClean.coverage, 'full');
assert.deepEqual(
  ninetiesClean.mix.trackIds.slice().sort(),
  ['f1', 's1'],
  'only 90s, clean, under three minutes'
);

const decades = parseMixRequest('90s', rows);
assert.deepEqual({ start: decades.era.start, end: decades.era.end, label: decades.era.label }, { start: 1990, end: 1999, label: '90s' });
assert.equal(parseMixRequest('2020s', rows).era.start, 2020);
assert.equal(parseMixRequest('2010s', rows).era.start, 2010);
assert.equal(parseMixRequest('long songs', rows).length.min, 300);
assert.equal(parseMixRequest('under 3 minutes', rows).length.max, 180);
assert.equal(parseMixRequest('no explicit please', rows).clean, true);

// --- Honest partial matches ------------------------------------------------
const ninetiesDrill = buildCatalogMix({ prompt: '90s drill', rows, user: {}, size: 16 });
assert.equal(ninetiesDrill.status, 'ready');
assert.equal(ninetiesDrill.coverage, 'partial', 'the decade is reported as missing, not invented');
assert.ok(ninetiesDrill.missing.includes('90s'));
assert.ok(ninetiesDrill.mix.trackIds.every((id) => rows.find((r) => r.id === id).genre === 'Drill'));

// --- Sparse or unsupported requests return quick picks ---------------------
const vague = buildCatalogMix({ prompt: 'something for a rainy drive', rows, user: {}, size: 16 });
assert.equal(vague.status, 'picks');
assert.ok(vague.suggestions.length >= 3 && vague.suggestions.length <= 6);
for (const pick of vague.suggestions) {
  const parsed = parseMixRequest(pick, rows);
  assert.ok(parsed.genres.length || parsed.era || parsed.length, `"${pick}" is a pick the engine can use`);
}

const unsupported = buildCatalogMix({ prompt: 'polka and yodelling', rows, user: {}, size: 16 });
assert.equal(unsupported.status, 'picks', 'an unsupported genre never becomes an arbitrary playlist');

const empty = buildCatalogMix({ prompt: 'drill', rows: [], user: {}, size: 16 });
assert.equal(empty.status, 'picks');
assert.deepEqual(empty.suggestions, []);

// Explicit requests are enforced against the listener's own setting.
const explicitOff = buildCatalogMix({ prompt: 'drill', rows, user: { show_explicit: false }, size: 16 });
assert.ok(!explicitOff.mix.trackIds.includes('d6'), 'explicit songs stay out when the listener hides them');

// --- Refinements keep pins, the current mix and earlier constraints --------
const refined = buildCatalogMix({
  prompt: 'soul',
  instruction: 'funk too',
  constraints: [],
  pinned: ['p1'],
  current: ['s1', 's2'],
  rows,
  user: {},
  size: 8,
});
assert.equal(refined.status, 'ready');
assert.equal(refined.mix.trackIds[0], 'p1', 'a pinned song leads the mix');
assert.deepEqual(refined.mix.trackIds.slice(1, 3), ['s1', 's2'], 'the current order survives');
assert.ok(refined.mix.trackIds.some((id) => ['f1', 'f2'].includes(id)), 'the refinement adds funk');

const withConstraints = buildCatalogMix({
  prompt: 'soul',
  instruction: 'shorter',
  constraints: ['funk'],
  rows,
  user: {},
  size: 8,
});
assert.ok(withConstraints.mix.trackIds.some((id) => ['f1', 'f2'].includes(id)), 'earlier constraints still apply');

const vagueRefinement = buildCatalogMix({
  prompt: 'soul',
  instruction: 'more energy',
  current: ['s1'],
  rows,
  user: {},
  size: 8,
});
assert.equal(vagueRefinement.status, 'picks', 'a mood the catalog cannot filter is offered as picks');
assert.match(vagueRefinement.message, /unchanged/);

// --- Catalog helpers read only real metadata -------------------------------
assert.deepEqual(catalogGenres(rows).slice(0, 2).map((g) => g.name), ['Drill', 'Soul']);
assert.ok(quickPicks(rows).every((pick) => typeof pick === 'string' && pick.length > 0));

// --- The studio wires the fallback to quota failures only ------------------
const studio = fs.readFileSync(new URL('../src/components/playlist/PlaylistStudio.jsx', import.meta.url), 'utf8');
assert.match(studio, /import \{ buildCatalogMix, isQuotaError \} from "@\/lib\/catalogMix"/);
assert.equal(
  (studio.match(/isQuotaError\(result\.error\)\s*&&\s*runFallback/g) || []).length,
  2,
  'both generation and refinement fall back'
);
assert.match(studio, /<span className="studio-mix-badge">Catalog mix<\/span>/, 'a fallback mix is labelled briefly');
assert.match(studio, /className="studio-picks" role="group" aria-label="Quick picks"/);
assert.match(studio, /onSubmit=\{buildMix\}/, 'AI generation stays the first choice');

console.log('PASS AI first, local quota fallback, genre/era/length/clean, partial matches, picks, pins and refinements');