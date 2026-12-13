import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCatalogMix } from '../src/lib/catalogMix.js';
import {
  EMPTY_FILTERS,
  composeMixPrompt,
  filterEras,
  filterGenres,
  filterPhrase,
  filtersActive,
} from '../src/lib/mixFilters.js';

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
  approval_status: 'approved',
});

const rows = [
  track('r1', 'Velvet Hours', 'Mira', 'R&B', 1994, 210, false, 400),
  track('r2', 'Slow Gold', 'TLCX', 'R&B', 1996, 200, false, 300),
  track('r3', 'Afterglow', 'Mira', 'R&B', 2005, 190, false, 250),
  track('e1', 'Raw Cut', 'Kaze', 'R&B', 1995, 200, true, 350),
  track('p1', 'Sunny Side', 'Alpha', 'Pop', 1992, 180, false, 500),
  track('d1', 'Twin Flame', 'Alpha', 'Drill', 1999, 160, false, 700),
];

// --- One request text for both paths ---------------------------------------
assert.equal(composeMixPrompt('  late night  ', EMPTY_FILTERS), 'late night', 'no filters leaves the prompt alone');
assert.equal(filtersActive(EMPTY_FILTERS), false);

const full = { genre: 'R&B', count: '5', clean: true };
assert.equal(filterPhrase(full), 'R&B, 5 songs, clean');
assert.equal(composeMixPrompt('rainy drive', full), 'rainy drive, R&B, 5 songs, clean');
assert.equal(composeMixPrompt('', full), 'R&B, 5 songs, clean', 'filters alone can build a mix');
assert.equal(filtersActive(full), true);
assert.equal(composeMixPrompt('rainy drive', EMPTY_FILTERS), 'rainy drive', 'clearing filters drops every clause');

// --- Filters reach the catalog path exactly as the AI path reads them ------
const filtered = buildCatalogMix({ prompt: composeMixPrompt('1990s', full), rows, user: {}, size: Number(full.count) });
assert.equal(filtered.status, 'ready');
assert.ok(filtered.mix.trackIds.length > 0);
assert.ok(
  filtered.mix.trackIds.every((id) => ['r1', 'r2'].includes(id)),
  'genre, era and clean all hold together'
);
assert.ok(!/catalog mix/i.test(`${filtered.mix.title} ${filtered.mix.description}`), 'no separate label leaks out');

const genreOnly = buildCatalogMix({ prompt: composeMixPrompt('', { ...EMPTY_FILTERS, genre: 'Drill' }), rows, user: {}, size: 16 });
assert.equal(genreOnly.status, 'ready');
assert.deepEqual(genreOnly.mix.trackIds, ['d1']);

const cleanOnly = buildCatalogMix({ prompt: composeMixPrompt('', { ...EMPTY_FILTERS, clean: true }), rows, user: { show_explicit: true }, size: 16 });
assert.ok(cleanOnly.mix.trackIds.every((id) => id !== 'e1'), 'clean filter removes explicit songs');

// A filter the catalog cannot meet explains itself without mentioning AI.
const impossible = buildCatalogMix({ prompt: composeMixPrompt('1970s', { ...EMPTY_FILTERS, genre: 'R&B' }), rows, user: {}, size: 16 });
assert.equal(impossible.status, 'picks');
assert.match(impossible.message, /catalog/i);
assert.ok(!/\bAI\b|model|credits/i.test(impossible.message));

// --- Options come only from the catalog ------------------------------------
assert.deepEqual(filterGenres(rows), ['R&B', 'Drill', 'Pop']);
assert.deepEqual(filterEras(rows), [1990, 2000]);

// --- The studio offers one flow, with the filters inside it ----------------
const studio = fs.readFileSync(new URL('../src/components/playlist/PlaylistStudio.jsx', import.meta.url), 'utf8');
assert.match(studio, /import StudioMixFilters from "@\/components\/playlist\/studio\/StudioMixFilters"/);
assert.match(studio, /composeMixPrompt\(override \?\? prompt, filters\)/, 'building a mix reads the filters');
assert.match(studio, /composeMixPrompt\(prompt\.trim\(\) \|\| title, filters\)/, 'refining reads the same filters');
assert.match(studio, /onChange=\{setFilters\}/);
assert.ok((studio.match(/size: selectedCount \|\|/g)||[]).length>=4);
assert.equal((studio.match(/<StudioComposer/g) || []).length, 2, 'one composer for building, the same one for refining');
assert.equal((studio.match(/<StudioMixFilters/g) || []).length, 1, 'filters live with the one composer');
assert.ok(!/studio-mix-badge|Catalog mix/.test(studio), 'no separate catalog label or mode');

const filtersUi = fs.readFileSync(
  new URL('../src/components/playlist/studio/StudioMixFilters.jsx', import.meta.url),
  'utf8'
);
assert.match(filtersUi, /aria-label="Genre filter"/);
assert.match(filtersUi, /aria-label="How many songs"/);
assert.doesNotMatch(filtersUi, /Era filter|Runtime filter/);
assert.doesNotMatch(filtersUi, /studio-filter-clean/, 'the clean button is gone');
assert.equal((filtersUi.match(/<option value=""/g)||[]).length,2,'both filters can reset independently');

console.log('PASS unified mix filters: one prompt, filters on both paths, no separate catalog mode');