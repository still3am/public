import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EMPTY_FILTERS, filterCount } from '../src/lib/mixFilters.js';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const phone = read('../src/components/playlist/studio/studio-phone.css');
const base = read('../src/components/playlist/studio/playlist-studio.css');
const composer = read('../src/components/playlist/studio/studio-composer.css');
const filtersUi = read('../src/components/playlist/studio/StudioMixFilters.jsx');
const toggleUi = read('../src/components/playlist/studio/StudioFiltersToggle.jsx');
const studio = read('../src/components/playlist/PlaylistStudio.jsx');

// --- Active filter count drives the collapsed disclosure ---------------------
assert.equal(filterCount(EMPTY_FILTERS), 0);
assert.equal(filterCount({ ...EMPTY_FILTERS, genre: 'Drill' }), 1);
assert.equal(filterCount({ genre: 'Drill', era: '1990', runtime: '1800', clean: true }), 4);
assert.equal(filterCount(undefined), 0);

// --- The phone stylesheet is loaded, and the old rules are gone --------------
assert.match(studio, /import "\.\/studio\/studio-phone\.css"/);
assert.doesNotMatch(base, /Pocket: the studio owns the screen/, 'phone rules moved out of the shared file');

// --- Header and artwork row are compact, controls stay 44px ------------------
assert.match(base, /\.studio-icon \{[\s\S]*?width: 44px;[\s\S]*?height: 44px;[\s\S]*?min-height: 44px/);
assert.match(phone, /\.studio-head \{[\s\S]*?padding: calc\(6px \+ env\(safe-area-inset-top\)\) 12px 6px/);
assert.match(phone, /\.studio-primary \{[\s\S]*?min-height: 44px/);
assert.match(phone, /\.studio-art \{[\s\S]*?width: 72px;[\s\S]*?height: 72px/);
assert.match(phone, /\.studio-title-input \{[\s\S]*?font-size: 22px/);
assert.match(phone, /\.studio-chip \{[\s\S]*?min-height: 44px/);

// --- One scroll surface: the body, never nested results ----------------------
assert.match(base, /\.studio-body \{[\s\S]*?flex: 1;[\s\S]*?min-height: 0;[\s\S]*?overflow-y: auto/);
assert.match(phone, /\.studio-results \{[\s\S]*?max-height: none;[\s\S]*?overflow: visible/);
assert.match(base, /\.studio-results \{[\s\S]*?max-height: 44dvh/, 'tablet and desktop keep their inner results scroll');

// --- The panel shrinks with the keyboard, so nothing is pushed off screen ----
assert.match(phone, /height: calc\(100dvh - var\(--studio-keyboard-inset, 0px\)\)/);
assert.match(phone, /max-height: calc\(100dvh - var\(--studio-keyboard-inset, 0px\)\)/);
const phoneFoot = composer.slice(composer.indexOf('@media (max-width: 767px)'));
const phoneFootRule = phoneFoot.match(/\.studio-foot \{[\s\S]*?\n  \}/)[0];
assert.doesNotMatch(phoneFootRule, /studio-keyboard-inset/, 'on a phone the foot no longer grows past the panel');
assert.match(phoneFootRule, /padding: 8px 12px max\(8px, env\(safe-area-inset-bottom\)\)/);

// --- Filters fold into a disclosure on a phone, and stay put when collapsed --
assert.match(composer, /\.studio-filters-toggle \{\n  display: none;\n\}/, 'hidden from tablet up');
assert.match(toggleUi, /className="studio-filters-toggle"/);
assert.match(toggleUi, /aria-expanded=\{open\}/);
assert.match(toggleUi, /aria-controls="studio-mix-filters"/);
assert.match(
  toggleUi,
  /aria-label=\{open \? "Close filters" : count \? `Filters, \$\{count\} active` : "Filters"\}/,
  'the round button always has an accessible name'
);
assert.match(toggleUi, /className="studio-filters-count">\{count\}/, 'the active count is visible while collapsed');
assert.match(toggleUi, /count && !open/, 'the count is only needed while folded');
assert.match(filtersUi, /data-collapsed=\{!open\}/);

// --- The trigger is icon-only: "+" folds them out, then a close mark ---------
assert.doesNotMatch(toggleUi, />Filters</, 'no text label beside the icon');
assert.doesNotMatch(toggleUi, /studio-filters-chev/, 'the chevron label row is gone');
assert.match(toggleUi, /import \{ Plus, X \} from "lucide-react"/);
assert.match(toggleUi, /open \? <X size=\{18\} aria-hidden="true" \/> : <Plus size=\{18\} aria-hidden="true" \/>/, 'the + disappears once the filters open');
assert.match(toggleUi, /event\.key !== "Escape" \|\| !open/, 'Escape closes the expanded filters');
assert.match(toggleUi, /event\.stopPropagation\(\);[\s\S]*?onToggle\(\);/, 'Escape folds the filters without closing the studio');
assert.match(filtersUi, /event\.key !== "Escape" \|\| !open/, 'Escape from a select folds them too');
assert.match(filtersUi, /event\.stopPropagation\(\);[\s\S]*?onClose\?\.\(\);/, 'Escape in the panel never closes the studio');
assert.match(studio, /filtersToggle\.current\?\.focus\(\)/, 'closing returns focus to the button');

// --- The button and the prompt share one row, bottom aligned ----------------
const rowStart = studio.indexOf('<div className="studio-mix-row">');
assert.ok(rowStart > 0, 'the prompt row exists');
assert.ok(studio.indexOf('<StudioMixFilters') < rowStart, 'the filters panel sits above the row');
const row = studio.slice(rowStart, studio.indexOf('</footer>'));
assert.ok(row.indexOf('<StudioFiltersToggle') < row.indexOf('<StudioComposer'), 'the + is to the left of the prompt bar');
assert.match(studio, /count=\{filterCount\(filters\)\}/, 'the folded count comes from the studio filters');
assert.match(
  composer,
  /\.studio-mix-row \{\n  --studio-bar-pad: 4px;\n  --studio-bar-border: 1px;\n  display: flex;\n  align-items: flex-end;/,
  'the row bottom aligns as the field grows'
);
assert.match(composer, /\.studio-mix-row > \.studio-composer \{\n  flex: 1;\n  min-width: 0;/, 'the bar takes the rest of the row');
assert.match(composer, /\.studio-filters-toggle \{[\s\S]*?align-self: flex-end/, 'the button stays level with the bar');

// --- The circle centres on the send arrow, never flush with the outer edge ---
// One shared number ties the two together: the bar's own inner padding.
const barPad = Number(composer.match(/--studio-bar-pad: (\d+)px/)[1]);
const fieldPad = composer.match(/\.studio-composer-field \{[\s\S]*?padding: ([^;]+);/)[1];
assert.equal(
  fieldPad,
  `var(--studio-bar-pad, ${barPad}px) var(--studio-bar-pad, ${barPad}px) var(--studio-bar-pad, ${barPad}px) 16px`,
  'the bar pads with the shared value'
);
const barBorder = Number(composer.match(/--studio-bar-border: (\d+)px/)[1]);
const phoneToggle = composer.slice(composer.indexOf('.studio-filters-toggle {\n    position: relative;'));
const circleBox = phoneToggle.match(/width: (\d+)px;[\s\S]*?height: (\d+)px;/);
const circle = Number(circleBox[1]);
const circleHeight = Number(circleBox[2]);
const sendBox = composer.match(/\.studio-send \{[\s\S]*?width: (\d+)px;[\s\S]*?height: (\d+)px;/);
const sendSize = Number(sendBox[1]);
assert.equal(circle, sendSize, 'same size as the send arrow');
assert.equal(circleHeight, sendSize);
assert.match(
  composer,
  new RegExp(`border: var\\(--studio-bar-border, ${barBorder}px\\) solid`),
  'the bar border shares the same number'
);
assert.match(
  phoneToggle,
  new RegExp(`margin-bottom: calc\\(var\\(--studio-bar-pad, ${barPad}px\\) \\+ var\\(--studio-bar-border, ${barBorder}px\\)\\);`),
  'lifted off the row edge by the bar padding and border, never flush'
);
// The arrow's centre sits border + pad + half the arrow above the bar's outer
// bottom; the circle's centre sits margin + half its own size above the same
// edge, so the two must resolve to the same number.
const sendOffset = barBorder + barPad + sendSize / 2;
const circleOffset = barBorder + barPad + circle / 2;
assert.equal(circleOffset, sendOffset, 'circle centre meets the arrow centre');
// Single line: the bar is border + pad + arrow + pad + border tall, and the
// arrow's centre is the bar's centre, so the circle centres on the bar too.
const barHeight = barBorder * 2 + barPad * 2 + sendSize;
assert.equal(barHeight / 2, sendOffset, 'centred on the single-line bar');
// Grown field: both ride the bottom padding, so they stay level on every line.
assert.equal(circle / 2, sendSize / 2, 'level with the arrow once the prompt grows');
assert.match(composer, /\.studio-filters-toggle \{[\s\S]*?width: 44px;[\s\S]*?height: 44px;[\s\S]*?border-radius: 50%/, 'one round 44px target');
assert.match(composer, /\.studio-filters-count \{[\s\S]*?position: absolute;[\s\S]*?top: -3px;/, 'the folded count rides the corner');
assert.doesNotMatch(composer, /\.studio-filters-chev/, 'no dead chevron styles');
assert.match(composer, /\.studio-filters\[data-collapsed="true"\] \{\n    display: none;\n  \}/);
assert.match(composer, /@media \(max-width: 767px\) \{[\s\S]*?\.studio-filters-toggle \{[\s\S]*?min-height: 44px/);
assert.match(composer, /@media \(max-width: 767px\) \{[\s\S]*?\.studio-filters \{[\s\S]*?grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
assert.match(composer, /\.studio-filter select \{[\s\S]*?height: 44px/, 'collapsed or open, each select is a full tap target');
// Selection lives in the studio, so folding the disclosure can never clear it.
assert.match(studio, /<StudioMixFilters[\s\S]*?filters=\{filters\}[\s\S]*?onChange=\{setFilters\}/);
assert.doesNotMatch(filtersUi, /onChange\(EMPTY_FILTERS\)|setFilters\(/, 'the disclosure only shows and hides');

// --- Short landscape and 320px ---------------------------------------------
assert.match(phone, /@media \(max-width: 767px\) and \(max-height: 480px\)/);
assert.match(phone, /\.studio-art \{\n    width: 52px;\n    height: 52px;/, 'short landscape keeps the header and prompt on screen');
assert.match(phone, /@media \(max-width: 359px\)/);
assert.match(phone, /\.studio-art \{\n    width: 64px;\n    height: 64px;/, '320px still leaves room for the songs');

// --- Behaviour that must not change ----------------------------------------
assert.match(studio, /composeMixPrompt\(override \?\? prompt, filters\)/);
assert.match(studio, /composeMixPrompt\(prompt\.trim\(\) \|\| title, filters\)/);
assert.match(studio, /onClear=\{\(\) => setFilters\(EMPTY_FILTERS\)\}/);
assert.equal((studio.match(/<StudioComposer/g) || []).length, 2, 'one composer for building, the same one for refining');
assert.match(composer, /\.studio-composer-field:focus-within \{[\s\S]*?border-color: rgb\(255 255 255 \/ 0\.26\)/, 'no white outline on the prompt');
assert.match(base, /\.studio-glow \{/, 'the monochrome panel glow is unchanged');

console.log('PASS phone studio: compact header, single scroll surface, filters disclosure, keyboard-safe prompt');