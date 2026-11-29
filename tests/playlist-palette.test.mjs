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
const studio = read('src/components/playlist/studio/playlist-studio.css');
assert.deepEqual(saturated(studio), [], 'the studio stylesheet uses only black, white and gray');
assert.match(studio, /\.playlist-studio-panel \{[\s\S]*?radial-gradient\([^)]*rgb\(255 255 255 \/ 0\.13\)/, 'the lower glow is gray');
assert.doesNotMatch(studio, /radial-gradient\([^)]*rgb\(255 90 60/, 'no coloured glow survives');
const block = (selector) => {
  const start = studio.indexOf('\n' + selector + ' {');
  assert.ok(start > -1, `${selector} is styled`);
  return studio.slice(start, studio.indexOf('}', start));
};
const checkedTrack = studio.slice(studio.indexOf('.studio-switch[aria-checked="true"] .studio-switch-track'));
assert.doesNotMatch(checkedTrack.slice(0, 200), /linear-gradient/, 'the on state is a solid neutral track');
assert.match(block('.studio-error'), /color: #fff/, 'errors are read as text, not colour');
assert.match(block('.studio-error'), /background: rgb\(255 255 255 \/ 0\.12\)/, 'the error surface stays neutral');
assert.match(block('.studio-matching-bar span'), /background: linear-gradient\(90deg, rgb\(255 255 255 \/ 0\.25\), #fff/, 'matching progress is white');

// 3. Saved playlist page: charcoal backdrop, no artwork-derived colours.
const detailCss = read('src/components/playlist/playlist-detail.css');
assert.deepEqual(saturated(detailCss), [], 'the saved playlist stylesheet uses only black, white and gray');
assert.match(detailCss, /\.pl-page::before\{[^}]*background:#0b0b0d\}/, 'a solid charcoal sits behind the page');
assert.match(detailCss, /\.pl-art-flow\{[^}]*radial-gradient\([^)]*#2c2c31/, 'the generated cover fallback is neutral');
assert.doesNotMatch(detailCss, /--release-color/, 'no artwork colour is fed into the page');

const detail = read('src/pages/PlaylistDetail.jsx');
assert.doesNotMatch(detail, /ReleaseAtmosphere/, 'the colourful atmosphere is gone');
assert.doesNotMatch(detail, /useReleaseTheme|flowTheme/, 'no artwork palette is derived for the backdrop');
assert.match(detail, /<PlaylistArtwork name=\{playlist\.name\}/, 'the artwork itself still renders');
assert.match(detail, /const cover = useCoverUrl\(/, 'a real cover is still shown as it was uploaded');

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