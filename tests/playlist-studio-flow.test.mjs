import {generateLocalMix} from '../src/lib/localMix.js';
globalThis.__localMix=generateLocalMix;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createMixRunner} from '../src/lib/playlistStudio.js';

// --- Three studio states against a mocked model -----------------------------
const request = {prompt: 'Late-night drill', rows: [], user: {}, size: 16};

// 1. draft -> matching -> result
let runner = createMixRunner(async () => ({title: 'Night Drive', description: 'Drill', trackIds: ['a', 'b']}));
assert.deepEqual((await runner.run(request)).status, 'ready');
assert.deepEqual((await runner.run(request)).mix.trackIds, ['a', 'b']);

// 2. matching -> failed (quota) keeps the draft and reports why
runner = createMixRunner(async () => {
  throw Object.assign(new Error('limit of integrations'), {status: 402});
});
const failed = await runner.run(request);
assert.equal(failed.status, 'failed');
assert.equal(failed.error.status, 402);

// 3. cancel during matching discards the answer, even if it arrives later
let release;
runner = createMixRunner(() => new Promise((resolve) => {release = resolve;}));
const pendingRun = runner.run(request);
runner.cancel();
release({title: 'Too late', trackIds: ['z']});
assert.equal((await pendingRun).status, 'cancelled', 'a cancelled build never reaches the draft');

// 4. a newer build wins over an older one still in flight
let firstRelease, secondRelease;
let call = 0;
runner = createMixRunner(() => new Promise((resolve) => {(call++ === 0 ? (firstRelease = resolve) : (secondRelease = resolve));}));
const older = runner.run(request);
const newer = runner.run({...request, prompt: 'Something else'});
secondRelease({title: 'Newer', trackIds: ['n']});
firstRelease({title: 'Older', trackIds: ['o']});
assert.equal((await older).status, 'cancelled');
assert.equal((await newer).mix.title, 'Newer');

// --- Quota wording keeps the user's context ---------------------------------
const source = fs.readFileSync(new URL('../src/lib/aiPlaylist.js', import.meta.url), 'utf8')
  .replace("import {generateLocalMix} from './localMix.js';",'const generateLocalMix=globalThis.__localMix;')
  .replace('import { base44 } from "@/api/base44Client";', 'const base44 = {};');
const {aiErrorMessage} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
assert.match(aiErrorMessage({status: 402}), /credits are exhausted/i);
assert.match(
  aiErrorMessage({response: {status: 402, data: {error: 'You have reached the limit of integrations for this month'}}}),
  /Your prompt is saved here/
);
assert.match(aiErrorMessage({code: 'empty'}), /No songs matched/);
assert.match(aiErrorMessage({status: 500}), /couldn’t be generated/);

// --- The screen itself: one composer, no mode tabs, 44px targets ------------
const studio = fs.readFileSync(new URL('../src/components/playlist/PlaylistStudio.jsx', import.meta.url), 'utf8');
assert.equal(studio.includes('role="tablist"'), false, 'no mode chooser in the unified studio');
assert.match(studio, /stage === "matching"/);
assert.match(studio, /stage === "result"/);
assert.match(studio, /data-stage=\{stage\}/);
const head = fs.readFileSync(new URL('../src/components/playlist/studio/StudioHead.jsx', import.meta.url), 'utf8');
const hero = fs.readFileSync(new URL('../src/components/playlist/studio/StudioHero.jsx', import.meta.url), 'utf8');
assert.match(head, /aria-label="Close playlist studio"/);
assert.match(head, /Saving playlist/);
assert.match(hero, /aria-label="Edit playlist details"/);
assert.match(hero, /aria-label="Playlist name"/);
assert.equal((studio.match(/<StudioComposer/g) || []).length, 2, 'one composer per state, never two at once');

// One alert carries whatever the mix needs to say, on either path.
assert.match(
  studio,
  /<div role="alert" className="studio-error">\s*<p>\{error\}<\/p>/,
  'the existing alert shows the message as it is'
);
assert.doesNotMatch(studio, /quota \?/, 'no separate quota copy competes with the message');
assert.doesNotMatch(studio, /Everything you typed is still here/, 'the second paragraph is gone');
assert.doesNotMatch(studio, /studio-error-hint/, 'no extra paragraph is rendered');
assert.equal((studio.match(/role="alert"/g) || []).length, 2, 'the draft and details alerts both stay');

const composer = fs.readFileSync(new URL('../src/components/playlist/studio/StudioComposer.jsx', import.meta.url), 'utf8');
assert.equal((composer.match(/type="submit"/g) || []).length, 1, 'exactly one send button');
assert.match(composer, /aria-label=\{sendLabel\}/);

const css =
  fs.readFileSync(new URL('../src/components/playlist/studio/playlist-studio.css', import.meta.url), 'utf8') +
  fs.readFileSync(new URL('../src/components/playlist/studio/studio-composer.css', import.meta.url), 'utf8');
for (const rule of ['.studio-send', '.studio-icon', '.studio-add', '.studio-row-tools button', '.studio-row-actions button', '.studio-primary']) {
  const block = css.slice(css.indexOf(rule + ' {'));
  assert.match(block.slice(0, 400), /(width|min-height): ?4[0-9]px/, rule + ' is a 44px tap target');
}
// Add songs search: no inner rectangle, one rounded wrapper ring, no iOS zoom.
assert.match(
  css,
  /\.studio-search:focus-within\s*\{[^}]*box-shadow: 0 0 0 2px/,
  'the rounded wrapper carries the only focus indicator'
);
assert.match(
  css,
  /\.studio-search input:focus-visible\s*\{[^}]*outline: none/,
  'the inner input never paints its own outline'
);
assert.match(css, /\.studio-search input:focus-visible\s*\{[^}]*-webkit-appearance: none/, 'iOS native input chrome is suppressed');
assert.match(css, /\.studio-search input:focus-visible\s*\{[^}]*font-size: 16px/, 'a 16px input keeps iOS from zooming');
assert.match(css, /--studio-keyboard-inset/, 'the composer clears the phone keyboard');
assert.match(css, /env\(safe-area-inset-bottom\)/, 'the composer clears the home indicator');

console.log('PASS draft/matching/result with a mocked model, cancel and supersede, quota wording, one composer, 44px targets');