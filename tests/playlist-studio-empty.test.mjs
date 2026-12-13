import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(
  new URL('../src/components/playlist/studio/playlist-studio.css', import.meta.url),
  'utf8'
);
const composerCss = fs.readFileSync(
  new URL('../src/components/playlist/studio/studio-composer.css', import.meta.url),
  'utf8'
);
const studio = fs.readFileSync(new URL('../src/components/playlist/PlaylistStudio.jsx', import.meta.url), 'utf8');

const rule = (selector, source = css) => {
  const start = source.indexOf(selector + ' {');
  assert.notEqual(start, -1, `${selector} exists`);
  return source.slice(start, source.indexOf('}', start));
};

// --- Compact empty state, no tall dashed card ----------------------------
const lastRule = (selector) => {
  const start = css.lastIndexOf(selector + ' {');
  assert.notEqual(start, -1, `${selector} exists`);
  return css.slice(start, css.indexOf('}', start));
};
const empty = lastRule('.studio-empty');
assert.doesNotMatch(empty, /dashed/, 'the dashed card is gone');
assert.match(empty, /padding: 2px 2px 4px/, 'the block is compact');
assert.doesNotMatch(empty, /border:/, 'no card outline around it');
assert.match(rule('.studio-empty-examples'), /flex-wrap: wrap/, 'examples are chips in one wrapping row');
assert.match(rule('.studio-empty-examples'), /justify-content: center/);
assert.doesNotMatch(rule('.studio-empty-examples'), /flex-direction: column/, 'never a stack of full-width cards');
assert.match(rule('.studio-empty-copy'), /font-size: 11\.5px/, 'one quiet supporting line');

// --- Small tappable chips with pressed and focus states ------------------
const chip = rule('.studio-example');
assert.match(chip, /border-radius: 999px/, 'a pill, not a full-width card');
assert.match(chip, /min-height: 36px/, 'compact, and coarse pointers still raise it to 44px');
assert.match(chip, /display: inline-flex/);
assert.match(rule('.studio-example[aria-pressed="true"]'), /background: rgb\(255 255 255 \/ 0\.16\)/, 'the chosen example reads as pressed');
assert.match(rule('.studio-example:focus-visible'), /outline: 2px solid rgb\(178 178 178 \/ 0\.9\)/, 'gray focus cue, no white ring');
assert.match(rule('.studio-example:disabled'), /opacity/, 'a busy studio dims the chips');
assert.doesNotMatch(chip, /outline: 2px solid #fff/, 'no white outline');

// --- Tapping still fills the prompt --------------------------------------
const suggestions=fs.readFileSync("src/components/playlist/studio/StudioSuggestions.jsx","utf8");
assert.match(studio, /<StudioSuggestions[^>]*onSelect=\{setPrompt\}/);
assert.match(suggestions, /aria-pressed=\{prompt === example\}/, 'pressed state mirrors the prompt');
assert.match(suggestions, /aria-label=\{"Use this example mix: " \+ example\}/, 'each chip has a readable label');
assert.match(suggestions, /onClick=\{\(\) => onSelect\(example\)\}/, 'the existing tap behavior is unchanged');
assert.match(suggestions, /role="group" aria-label="Example mix ideas"/, 'the chips are a labelled group');
assert.match(studio, /disabled=\{!!busy\}/);

// --- Vertical space and no overlap --------------------------------------
const body = rule('.studio-body');
assert.match(body, /overflow-y: auto/, 'the body is the one scroll region');
assert.match(body, /min-height: 0/, 'it shrinks so the composer is never pushed off screen');
assert.match(body, /scroll-padding-block: 10px calc\(14px \+ var\(--studio-keyboard-inset, 0px\)\)/, 'the last result clears the composer with the keyboard up');
assert.match(css, /\.studio-list > li:last-child \{\s*scroll-margin-bottom: 8px;/, 'the last track scrolls fully into view');
assert.match(css, /\.studio-results > li:first-child,[\s\S]{0,80}scroll-margin-top: 6px/, 'the first result clears the header');
assert.match(rule('.studio-foot', composerCss), /flex: none/, 'the composer is its own fixed row, not an overlay');
assert.match(composerCss, /env\(safe-area-inset-bottom\)/, 'the composer clears the home indicator');

// --- Narrow iPad split view stays comfortable ---------------------------
assert.match(css, /@media \(min-width: 768px\) and \(max-width: 1023px\)/, 'narrow iPad gets its own tightening');
assert.match(css, /@media \(min-width: 768px\) and \(max-width: 1023px\) \{[\s\S]*?\.studio-body \{[\s\S]*?padding: 14px 14px 16px/, 'less padding leaves room for the list');
assert.match(css, /@media \(min-width: 768px\) and \(max-width: 1023px\) \{[\s\S]*?\.studio-add-row \{[\s\S]*?min-height: 54px/, 'Add songs stays compact but tappable');
assert.match(
  composerCss,
  /@media \(max-width: 1023px\) \{[\s\S]*?\.studio-filters \{[\s\S]*?flex-wrap: wrap/,
  'filters wrap rather than overlap'
);

// --- Everything else is untouched ---------------------------------------
assert.equal((studio.match(/<StudioComposer/g) || []).length, 2, 'one composer for building and refining');
assert.match(studio, /setSongPickerOpen\(true\)/);assert.match(studio, /<QueueLibraryPicker open [^>]*onAddTrack=/,"Add songs opens the shared picker");
assert.match(studio, /<StudioTracklist/, 'the tracklist is still there');
assert.match(studio, /composeMixPrompt\(override \?\? prompt, filters\)/, 'the mix flow is unchanged');

console.log('PASS studio empty state: compact line, small example chips, scroll clearance, no overlap');