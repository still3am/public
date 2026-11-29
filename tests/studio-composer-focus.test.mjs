import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync('src/components/playlist/studio/studio-composer.css', 'utf8');
const studio = fs.readFileSync('src/components/playlist/PlaylistStudio.jsx', 'utf8');

const rule = (selector) => {
  const start = css.indexOf(selector + ' {');
  assert.notEqual(start, -1, `${selector} exists`);
  return css.slice(start, css.indexOf('}', start));
};

// --- The inner input never paints its own focus chrome ---------------------
const inputFocus = rule('.studio-composer-input,\n.studio-composer-input:focus,\n.studio-composer-input:focus-visible');
assert.match(inputFocus, /outline: none/, 'no inner rectangle');
assert.match(inputFocus, /-webkit-appearance: none/, 'iOS native input chrome is suppressed');
assert.match(inputFocus, /font-size: 16px/, 'a 16px input keeps iOS from zooming');
assert.match(inputFocus, /border: 0/, 'the input is not a second box');
assert.match(inputFocus, /box-shadow: none/, 'no second ring inside the bar');
assert.match(inputFocus, /height: 44px/, 'prompt and arrow share one height');

// --- One dark surface, and a gray cue instead of a white outer edge --------
const field = rule('.studio-composer-field');
assert.match(field, /background: rgb\(0 0 0 \/ 0\.34\)/, 'the bar is one dark surface');
assert.match(field, /border: 1px solid rgb\(255 255 255 \/ 0\.14\)/, 'the resting edge is restrained');
assert.doesNotMatch(field, /box-shadow: 0 0 0/, 'no ring at rest');

const focused = css.slice(css.indexOf('.studio-composer-field:focus-within {\n  border-color'));
const focusedBlock = focused.slice(0, focused.indexOf('}'));
assert.match(focusedBlock, /background: rgb\(0 0 0 \/ 0\.46\)/, 'focus darkens the same surface');
assert.doesNotMatch(focusedBlock, /outline: 2px solid #fff/, 'never a white outline');
assert.doesNotMatch(focusedBlock, /box-shadow: 0 0 0/, 'no bright outer ring');

const fieldFocus = rule('.studio-composer-field:focus,\n.studio-composer-field:focus-visible,\n.studio-composer-field:focus-within');
assert.match(fieldFocus, /outline: none/, 'the wrapper drops the shared focus outline');

// --- Send control: touch sized, clear states, gray keyboard cue -----------
const send = rule('.studio-send');
assert.match(send, /width: 44px/, 'send is a touch target');
assert.match(send, /height: 44px/, 'send is a touch target');
assert.match(rule('.studio-send:disabled'), /opacity/, 'disabled send is visibly dimmed');
assert.match(rule('.studio-send:focus-visible'), /outline: 2px solid rgb\(178 178 178 \/ 0\.9\)/, 'keyboard cue is neutral gray');
assert.doesNotMatch(css, /outline: 2px solid #fff/, 'no white outlines anywhere in the composer');

// --- Filters are never clipped in a narrow split window -------------------
const filters = rule('.studio-filters');
assert.match(filters, /overflow-x: auto/);
assert.match(css, /@media \(max-width: 1023px\) \{[\s\S]*?\.studio-filters \{[\s\S]*?flex-wrap: wrap/, 'narrow widths wrap instead of clipping');

// --- The studio keeps one composer, both flows, keyboard submission ------
assert.equal((studio.match(/<StudioComposer/g) || []).length, 2, 'build and refine share one composer');
assert.match(studio, /placeholder="Describe a mix…"/, 'the placeholder stays short');
assert.match(studio, /placeholder="Refine this mix…"/);
assert.match(studio, /import "\.\/studio\/studio-composer\.css"/, 'the composer styles are loaded');
assert.match(studio, /composeMixPrompt\(override \?\? prompt, filters\)/, 'AI and fallback still share one request');
assert.match(studio, /isQuotaError/, 'the local path still answers quota automatically');

console.log('PASS composer focus: one dark bar, no inner or white outline, gray cue, 16px, 44px send, unclipped filters');