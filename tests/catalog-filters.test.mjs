import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCatalogMix, parseMixRequest } from '../src/lib/catalogMix.js';
import { catalogFilterGroups, composeFilterPrompt, filtersFromCriteria } from '../src/lib/catalogFilters.js';

// --- A fixed catalog with real metadata only -------------------------------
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
  track('r1', 'Velvet Hour', 'Mira', 'R&B', 1994, 300, false, 9),
  track('r2', 'Slow Gold', 'Mira', 'R&B', 1996, 290, false, 7),
  track('r3', 'After Dark', 'Kite', 'R&B', 1998, 310, true, 5),
  track('p1', 'Sunlit', 'Nova', 'Pop', 2004, 280, false, 12),
  track('p2', 'Bright Side', 'Nova', 'Pop', 2008, 270, false, 4),
  track('p3', 'Neon Mile', 'Echo', 'Pop', 2006, 250, false, 3),
  track('d1', 'Cold Blocks', 'Ghost', 'Drill', 2021, 260, true, 20),
];

const openUser = { show_explicit: true };

// --- The chips only offer what the catalog really holds --------------------
const groups = catalogFilterGroups(rows);
assert.deepEqual(groups.map((group) => group.key), ['genre', 'era', 'runtime', 'clean']);
assert.deepEqual(groups[0].options.map((o) => o.value).slice(0, 3), ['Pop', 'R&B', 'Drill']);
assert.deepEqual(groups[1].options.map((o) => o.value), ['2020s', '2000s', '90s']);
assert.deepEqual(groups[2].options, [{ value: 1800, label: '30 min' }], 'a runtime is offered only when the catalog holds it');
assert.deepEqual(groups[3].options, [{ value: true, label: 'Clean only' }]);

// Nothing to offer means nothing is shown: no durations, no clean split.
const thin = catalogFilterGroups([track('x1', 'Only One', 'Solo', 'Folk', 0, 0, false)]);
assert.deepEqual(thin.map((group) => group.key), ['genre']);
const allClean = catalogFilterGroups([track('x1', 'Only One', 'Solo', 'Folk', 1999, 200, false)]);
assert.ok(!allClean.some((group) => group.key === 'clean'), 'no explicit songs means no clean filter');

// --- Genre, era, runtime and clean combine into one request ----------------
const combined = { genre: 'R&B', era: '90s', runtime: 1800, clean: true };
const text = composeFilterPrompt(combined);
const parsed = parseMixRequest(text, rows);
assert.deepEqual(parsed.genres, ['R&B']);
assert.equal(parsed.era.label, '90s');
assert.equal(parsed.runtime.seconds, 1800);
assert.equal(parsed.clean, true);

const built = buildCatalogMix({ prompt: text, rows, user: openUser, size: 16 });
assert.equal(built.status, 'ready');
const picked = built.mix.trackIds.map((id) => rows.find((row) => row.id === id));
assert.ok(picked.length >= 2);
assert.ok(
  picked.every((t) => t.genre === 'R&B' && !t.explicit && t.release_year >= 1990 && t.release_year <= 1999),
  'every song honours all four filters'
);
// The catalog cannot fill the runtime, so the shortfall is stated, not padded.
assert.match(built.note, /short of 30 min/);
assert.equal(built.coverage, 'partial');

// --- Clearing one filter drops only that dimension -------------------------
const withoutEra = { ...combined };
delete withoutEra.era;
assert.doesNotMatch(composeFilterPrompt(withoutEra), /90s/);
assert.equal(parseMixRequest(composeFilterPrompt(withoutEra), rows).era, null);
assert.equal(parseMixRequest(composeFilterPrompt(withoutEra), rows).runtime.seconds, 1800);

const withoutClean = { genre: 'R&B', era: '90s' };
assert.equal(parseMixRequest(composeFilterPrompt(withoutClean), rows).clean, false);
const unclean = buildCatalogMix({ prompt: composeFilterPrompt(withoutClean), rows, user: openUser, size: 16 });
assert.ok(unclean.mix.trackIds.includes('r3'), 'clearing clean brings explicit songs back into range');
assert.ok(!built.mix.trackIds.includes('r3'));

const cleared = catalogFilterGroups(rows, { genre: 'Soul', runtime: 2700 });
assert.equal(cleared[0].options[0].value, 'Soul', 'a carried-over value stays visible so it can be cleared');
assert.deepEqual(cleared[2].options[0], { value: 2700, label: '45 min' });
assert.equal(composeFilterPrompt({}), '');

// --- No match leaves the draft exactly as it is ---------------------------
const none = buildCatalogMix({
  prompt: composeFilterPrompt({ genre: 'Drill', era: '90s' }),
  rows,
  user: openUser,
  current: ['d1'],
  pinned: ['d1'],
});
assert.equal(none.status, 'picks');
assert.equal(none.mix, undefined, 'nothing replaces the draft');
assert.match(none.message, /no 90s Drill/);

// --- Pins survive, and a pin the filters rule out is explained ------------
const pinnedKept = buildCatalogMix({
  prompt: composeFilterPrompt({ genre: 'R&B', era: '90s' }),
  rows,
  user: openUser,
  pinned: ['r2'],
  current: ['p1', 'r2'],
});
assert.equal(pinnedKept.status, 'ready');
assert.ok(pinnedKept.mix.trackIds.includes('r2'), 'a matching pinned song stays');
assert.ok(!pinnedKept.mix.trackIds.includes('p1'), 'a song outside the filters leaves');
assert.match(pinnedKept.note, /left out/);

const conflict = buildCatalogMix({
  prompt: composeFilterPrompt({ genre: 'R&B', era: '90s', clean: true }),
  rows,
  user: openUser,
  pinned: ['d1'],
});
assert.equal(conflict.status, 'conflict');
assert.equal(conflict.mix, undefined);
assert.match(conflict.message, /Unpin it/);

// --- A built mix hands its own filters back to the chips ------------------
assert.deepEqual(filtersFromCriteria(built.criteria), { genre: 'R&B', era: '90s', runtime: 1800, clean: true });
assert.deepEqual(filtersFromCriteria({ genres: [], era: null, runtime: null, clean: true }), { clean: true });
assert.deepEqual(filtersFromCriteria(null), {});

// --- The studio composes filters through the same engine -------------------
const studio = fs.readFileSync(new URL('../src/components/playlist/PlaylistStudio.jsx', import.meta.url), 'utf8');
assert.match(studio, /import \{ catalogFilterGroups, composeFilterPrompt, filtersFromCriteria \} from "@\/lib\/catalogFilters"/);
assert.match(studio, /composeFilterPrompt\(filters\)/, 'the chips become one request');
assert.match(studio, /current: trackIds,\s*pinned: pinnedIds,/, 'the draft and pins go into the fallback');
assert.match(studio, /if \(outcome === "ready"\) setStage\("result"\)/);
assert.match(studio, /if \(outcome\.status !== "ready"\) \{[\s\S]*?return outcome\.status;[\s\S]*?\}\s*setFallback\(true\)/, 'tracks change only after ready');

console.log('PASS combined catalog filters, clearing one filter, draft and pins retained, shortfall and no-match');