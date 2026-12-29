import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

// Playlist screens are black, white and neutral gray only. This checks the
// palette itself, the studio and saved-playlist stylesheets, and that generated
// artwork is drawn in gray while real covers and thumbnails keep their colours.

const read = (file) => fs.readFileSync(file, 'utf8');

// Any colour whose channels drift apart is not neutral.
function saturated(text) {
  const hexes = [
    ...[...text.matchAll(/#([0-9a-f]{6})\b/gi)].map((m) => m[1]),
    ...[...text.matchAll(/#([0-9a-f]{3})\b/gi)].map((m) => m[1].split('').map((c) => c + c).join('')),
  ];
  const rgb = [...text.matchAll(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/g)].map((m) =>
    [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')
  );
  return [...hexes, ...rgb].filter((hex) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return Math.max(r, g, b) - Math.min(r, g, b) > 12;
  });
}

// 1. The generated artwork palette is gray, for every seed.
const artwork = read('src/lib/flowArtwork.js');
const {flowColors} = await import(pathToFileURL(path.join(process.cwd(), 'src/lib/flowArtwork.js')).href);
const palette = new Set();
for (let i = 0; i < 60; i++) flowColors('seed-' + i).forEach((color) => palette.add(color));
assert.ok(palette.size >= 5, 'the generated artwork still varies with its seed');
for (const color of palette) {
  assert.deepEqual(saturated(color), [], `generated artwork colour ${color} is neutral gray`);
}
assert.deepEqual(saturated(artwork), [], 'the artwork helper holds no saturated colour');
assert.match(artwork, /const FLOW_SETS = \[/, 'one shared palette drives the artwork');
assert.match(artwork, /"flow-cover\.png"/, 'the generated file keeps its name');

// 2. Studio stylesheet: charcoal surface, gray glow, neutral states.
const studio =
  read('src/components/playlist/studio/playlist-studio.css') +
  read('src/components/playlist/studio/studio-composer.css');
assert.deepEqual(saturated(studio), [], 'the studio stylesheet uses only black, white and gray');
const block = (selector) => {
  const start = studio.indexOf('\n' + selector + ' {');
  assert.ok(start > -1, `${selector} is styled`);
  return studio.slice(start, studio.indexOf('}', start));
};

// The ambient glow is back, bottom-anchored and achromatic: silver pockets just
// below the lower edge, faded to black up the screen, behind every control.
const glow = block('.studio-glow');
assert.match(glow, /position: absolute/);
assert.match(glow, /inset: 0/, 'the glow covers the panel at the original geometry');
assert.match(glow, /z-index: 0/, 'the glow sits behind the content');
assert.match(glow, /pointer-events: none/, 'the glow never blocks a tap');
assert.match(glow, /radial-gradient\(88% 72% at 50% 112%/, 'one broad silver haze spans the lower edge');
assert.match(glow, /radial-gradient\(74% 62% at 16% 110%/, 'the left haze overlaps it rather than sitting apart');
assert.match(glow, /radial-gradient\(72% 60% at 86% 108%/, 'the right haze overlaps it rather than sitting apart');
const alphas = [...glow.matchAll(/rgb\(255 255 255 \/ (0\.\d+)\)/g)].map((m) => Number(m[1]));
assert.equal(alphas.length, 3, 'three soft layers blend into one haze');
assert.deepEqual(alphas, [0.16, 0.12, 0.11], 'the haze is low contrast, with no white hotspot');
assert.ok(Math.max(...alphas) <= 0.2, 'no layer is bright enough to read as a blob');
assert.ok(Math.max(...alphas) - Math.min(...alphas) <= 0.06, 'the layers sit close together so they blend smoothly');
const mask = (glow.match(/mask-image: linear-gradient\(to top, ([^;]+?)\);/) || [])[1];
assert.ok(mask, 'the haze is faded rather than cut off');
assert.match(mask, /^#000 0%, #000 16%/, 'it is strongest close to the bottom');
assert.match(mask, /transparent 88%$/, 'it tapers imperceptibly into the charcoal higher up');
assert.ok((mask.match(/%/g) || []).length >= 5, 'several stops taper it gradually, so no banding shows');
assert.doesNotMatch(glow, /animation|transition/, 'the haze never moves');
assert.doesNotMatch(studio, /radial-gradient\([^)]*rgb\(255 90 60/, 'no coloured glow survives');
assert.doesNotMatch(studio, /\.studio-glow[^{]*\{[^}]*display: none/, 'the glow is never hidden');
for (const selector of ['.studio-head', '.studio-body', '.studio-foot']) {
  assert.match(block(selector), /z-index: 1/, `${selector} paints above the glow`);
  assert.match(block(selector), /position: relative/);
}
assert.match(block('.studio-foot'), /rgb\(8 8 10 \/ 0\.36\)/, 'the composer band is translucent enough to show the glow');
assert.match(block('.playlist-studio-panel'), /linear-gradient\(180deg, #17171c/, 'the panel itself keeps its charcoal base');
const checkedTrack = studio.slice(studio.indexOf('.studio-switch[aria-checked="true"] .studio-switch-track'));
assert.doesNotMatch(checkedTrack.slice(0, 200), /linear-gradient/, 'the on state is a solid neutral track');
assert.match(block('.studio-error'), /color: #fff/, 'errors are read as text, not colour');
assert.match(block('.studio-error'), /background: rgb\(255 255 255 \/ 0\.12\)/, 'the error surface stays neutral');
assert.match(block('.studio-matching-bar span'), /background: linear-gradient\(90deg, rgb\(255 255 255 \/ 0\.25\), #fff/, 'matching progress is white');

// 3. Saved playlist page: neutral fallback artwork and the shared track page background.
const detailCss = read('src/components/playlist/playlist-detail.css');
assert.deepEqual(saturated(detailCss), [], 'the saved playlist stylesheet uses only black, white and gray');
const trackCss = read('src/pages/track-editorial.css');
assert.match(trackCss, /\.track-hero-shade\{[^}]*hsl\(var\(--background\)\)/, 'the track and playlist hero art blend into the active page theme');
assert.match(detailCss, /\.pl-art-flow\{[^}]*radial-gradient\([^)]*#2c2c31/, 'the generated cover fallback is neutral');
assert.doesNotMatch(detailCss, /--release-color/, 'no artwork colour is fed into the page');

const detail = read('src/pages/PlaylistDetail.jsx');
assert.doesNotMatch(detail, /ReleaseAtmosphere/, 'the colourful atmosphere is gone');
assert.doesNotMatch(detail, /useReleaseTheme|flowTheme/, 'no artwork palette is derived for the backdrop');
assert.match(detail, /<PlaylistArtwork name=\{playlist\.name\}/, 'the artwork itself still renders');
assert.match(detail, /const cover\s*=\s*localCover\s*\|\|\s*resolvedCover/,'only the current local device cover overrides resolved artwork');
assert.match(detail, /const resolvedCover = useCoverUrl\(playlist\?\.cover_art_url\s*\|\|/, 'a real cover is still shown as it was uploaded');

// 3b. The glow layer is rendered once, inside the panel and ahead of its content.
const studioMarkup = read('src/components/playlist/PlaylistStudio.jsx');
assert.match(studioMarkup, /<div className="studio-glow" aria-hidden="true" \/>/, 'the glow is decorative');
assert.ok(
  studioMarkup.indexOf('className="studio-glow"') < studioMarkup.indexOf('<StudioHead'),
  'the glow is painted before the header and body'
);
assert.equal((studioMarkup.match(/studio-glow/g) || []).length, 1, 'there is exactly one glow layer');

// 4. Artwork rendering: only the generated fallback is neutral, covers are not recoloured.
const artworkComponent = read('src/components/playlist/PlaylistArtwork.jsx');
assert.doesNotMatch(artworkComponent, /MotionGradient|flowColors/, 'no colour gradient is drawn behind the artwork');
assert.match(artworkComponent, /className="pl-art-img"/, 'an uploaded cover renders as its own image');
assert.doesNotMatch(artworkComponent, /grayscale/, 'no cover is forced to gray, so uploads keep their colours');
assert.match(artworkComponent, /pl-art-tile/, 'song thumbnails in a collage keep their own artwork');

// 5. The studio screens themselves hold no colour literals.
for (const file of [
  'src/components/playlist/studio/FlowArtwork.jsx',
  'src/components/playlist/studio/StudioHero.jsx',
  'src/components/playlist/studio/StudioMatching.jsx',
  'src/components/playlist/studio/StudioDetails.jsx',
  'src/components/playlist/PlaylistStudio.jsx',
]) {
  assert.deepEqual(saturated(read(file)), [], `${file} holds no colour literal`);
}

console.log('PASS neutral playlist palette: generated artwork, studio states, saved playlist backdrop');
const matching = read('src/components/playlist/studio/StudioMatching.jsx');
const selectPalette = new Function('colors','request','flowColors',
  matching.slice(matching.indexOf('  const palette ='),matching.indexOf('  return (',matching.indexOf('  const palette ='))) + 'return palette;');
const fallback = () => ['#333333'];
for (const colors of [['#000000','#666666'],['#aabbcc','#ee4455']]){
  assert.deepEqual(selectPalette(colors,'test',fallback),colors);
}
assert.deepEqual(selectPalette([],'test',fallback),fallback());
