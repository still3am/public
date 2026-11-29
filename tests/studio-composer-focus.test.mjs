import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync('src/components/playlist/studio/studio-composer.css', 'utf8');
const studio = fs.readFileSync('src/components/playlist/PlaylistStudio.jsx', 'utf8');
const composer = fs.readFileSync('src/components/playlist/studio/StudioComposer.jsx', 'utf8');

const rule = (selector) => {
  const start = css.indexOf(selector + ' {');
  assert.notEqual(start, -1, `${selector} exists`);
  return css.slice(start, css.indexOf('}', start));
};

// --- A compact multiline prompt ------------------------------------------
assert.match(composer, /<textarea/, 'the prompt is a textarea, so long prompts wrap');
assert.doesNotMatch(composer, /<input/, 'no single-line input remains');
assert.match(composer, /rows=\{1\}/, 'it starts as one line');
assert.match(composer, /const MAX_LINES = 3;/, 'three lines is the cap');
assert.match(composer, /Math\.min\(el\.scrollHeight, cap\)/, 'height grows to the content, then stops at the cap');
assert.match(composer, /overflowY = el\.scrollHeight > next \+ 1 \? "auto" : "hidden"/, 'beyond the cap it scrolls internally');
assert.match(composer, /parseFloat\(styles\.lineHeight\)/, 'the cap is measured from the real line height');
assert.match(composer, /useEffect\(\(\) => \{\n    measure\(\);\n    fit\(\);/, 'it refits on every value change, including a reset');

const input = rule('.studio-composer-input,\n.studio-composer-input:focus,\n.studio-composer-input:focus-visible');
assert.match(input, /resize: none/, 'no manual resize handle');
assert.match(input, /min-height: 44px/, 'one line keeps a touch-sized field');
assert.match(input, /max-height: 88px/, 'three lines at 16px/1.375 plus padding');
assert.match(input, /overflow-y: hidden/, 'no scrollbar until the cap');
assert.match(input, /font-size: 16px/, 'never below 16px');
assert.match(input, /line-height: 1\.375/, 'predictable line box');
assert.match(input, /outline: none/, 'the textarea never paints its own focus rectangle');
assert.match(input, /border: 0/, 'no second box inside the bar');
assert.match(input, /box-shadow: none/, 'no inner ring');

// --- Send arrow on the last line -----------------------------------------
const field = rule('.studio-composer-field');
assert.match(field, /align-items: flex-end/, 'the arrow aligns to the last line');
assert.match(field, /background: rgb\(0 0 0 \/ 0\.34\)/, 'still one dark surface');
const focused = css.slice(css.indexOf('.studio-composer-field:focus-within {\n  border-color'));
assert.match(focused.slice(0, focused.indexOf('}')), /background: rgb\(0 0 0 \/ 0\.46\)/, 'focus darkens the same bar');
assert.doesNotMatch(css, /outline: 2px solid #fff/, 'never a white outline');
assert.doesNotMatch(css, /outline: 2px solid rgb\(255 255 255/, 'never a white outline');
assert.match(rule('.studio-send:focus-visible'), /outline: 2px solid rgb\(178 178 178 \/ 0\.9\)/, 'gray keyboard cue');
assert.match(rule('.studio-send'), /width: 44px/, 'send stays a touch target');

// --- Submitting -----------------------------------------------------------
assert.match(composer, /onKeyDown=\{\(event\) => \{/, 'Enter is handled');
assert.match(composer, /if \(event\.key !== "Enter" \|\| event\.shiftKey\) return;/, 'Shift+Enter keeps the line break');
assert.match(composer, /event\.nativeEvent\?\.isComposing \|\| composing\.current/, 'IME composition is honored');
assert.match(composer, /onCompositionStart=/, 'composition start is tracked');
assert.match(composer, /onCompositionEnd=/, 'composition end is tracked');
assert.match(composer, /event\.preventDefault\(\);\n            if \(canSend\) onSubmit\(\);/, 'Enter submits only when sendable');
assert.match(composer, /maxLength=\{MAX_LENGTH\}/, 'the max length still applies');
assert.match(composer, /const MAX_LENGTH = 600;/, 'max length is 600');
assert.match(composer, /type="submit"/, 'tapping the arrow sends');
assert.match(composer, /const canSend = !blocked && \(allowEmpty \|\| !!value\.trim\(\)\);/, 'busy, disabled and filter-only submit are honored');
assert.match(composer, /disabled=\{!canSend\}/, 'the arrow reflects the same rule');
assert.match(composer, /disabled=\{blocked\}/, 'the field is blocked while working');

// --- Filters stay reachable ----------------------------------------------
assert.match(rule('.studio-filter select:focus-visible'), /outline: 2px solid rgb\(178 178 178 \/ 0\.9\)/, 'filters keep a gray focus cue');
assert.match(css, /@media \(max-width: 1023px\) \{[\s\S]*?\.studio-filters \{[\s\S]*?flex-wrap: wrap/, 'filters wrap in a narrow window instead of hiding');
assert.match(studio, /--studio-keyboard-inset/, 'the composer still sits above the keyboard');

// --- One composer, both paths --------------------------------------------
assert.equal((studio.match(/<StudioComposer/g) || []).length, 2, 'build and refine share one composer');
assert.match(studio, /allowEmpty=\{hasFilters\}/, 'filter-only submit still works');

console.log('PASS composer multiline: auto-growing to three lines, arrow on the last line, Enter sends, Shift+Enter breaks, IME safe');