import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import * as esbuild from 'esbuild';

// Renders the studio's real components (no browser needed) so the three states
// and the controls the redesign had to fix are checked, not just described.
const entry = `
import { renderToStaticMarkup } from "react-dom/server";
import StudioComposer from "@/components/playlist/studio/StudioComposer";
import StudioTracklist from "@/components/playlist/studio/StudioTracklist";
import StudioAddSongs from "@/components/playlist/studio/StudioAddSongs";
import StudioMatching from "@/components/playlist/studio/StudioMatching";
import StudioDetails from "@/components/playlist/studio/StudioDetails";
import StudioHead from "@/components/playlist/studio/StudioHead";
import StudioHero from "@/components/playlist/studio/StudioHero";
const tracks = [
  { id: "a", title: "Night Drive", artist: "Kaia", duration_seconds: 184, cover_art_url: "" },
  { id: "b", title: "Second Wind", artist: "Rell", duration_seconds: 201, cover_art_url: "" },
];
const noop = () => {};
export const html = {
  composer: renderToStaticMarkup(<StudioComposer value="drill at night" onChange={noop} onSubmit={noop} placeholder="Describe a mix" ariaLabel="Describe your mix" sendLabel="Generate mix" hint="Every song is real." />),
  composerBusy: renderToStaticMarkup(<StudioComposer value="drill at night" onChange={noop} onSubmit={noop} busy placeholder="x" ariaLabel="Describe your mix" sendLabel="Generate mix" />),
  composerEmpty: renderToStaticMarkup(<StudioComposer value="" onChange={noop} onSubmit={noop} placeholder="x" ariaLabel="Describe your mix" sendLabel="Generate mix" />),
  matching: renderToStaticMarkup(<StudioMatching prompt="Late-night drill for a rainy drive" onCancel={noop} />),
  tracklist: renderToStaticMarkup(<StudioTracklist tracks={tracks} pinnedIds={["b"]} onMove={noop} onRemove={noop} onTogglePin={noop} />),
  addSongs: renderToStaticMarkup(<StudioAddSongs catalog={tracks} chosenIds={[]} onAdd={noop} loading={false} />),
  details: renderToStaticMarkup(<StudioDetails name="Night Drive" onName={noop} description="" onDescription={noop} isPublic onPublic={noop} coverPreview="" onCover={noop} />),
  head: renderToStaticMarkup(<StudioHead busy={false} signedIn onClose={noop} onSave={noop} onRetry={noop} />),
  headSaving: renderToStaticMarkup(<StudioHead saving busy signedIn onClose={noop} onSave={noop} onRetry={noop} />),
  headDetails: renderToStaticMarkup(<StudioHead details onBack={noop} onDone={noop} />),
  hero: renderToStaticMarkup(<StudioHero title="" onTitle={noop} count={0} isPublic colors={["#9a9aa2"]} seed="public" coverPreview="" onDetails={noop} onPlay={noop} canPlay={false} />),
};
`;

// Inside the app so the bundle resolves node_modules, removed on the way out.
const cache = path.join(process.cwd(), 'node_modules', '.cache');
fs.mkdirSync(cache, {recursive: true});
const outfile = path.join(cache, `studio-render-${process.pid}.mjs`);
await esbuild.build({
  stdin: { contents: entry, resolveDir: process.cwd(), sourcefile: 'studio-render.jsx', loader: 'jsx' },
  bundle: true,
  outfile,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  alias: {'@': './src'},
  external: ['react', 'react-dom', 'react-dom/server', 'react/jsx-runtime'],
  loader: {'.css': 'empty'},
  logLevel: 'silent',
});

// Minimal DOM surface for the components' module-level reads.
const node = () => ({style: {}, getContext: () => null, appendChild() {}, addEventListener() {}, removeEventListener() {}});
globalThis.window = {
  self: 1, top: 1, innerWidth: 1200, innerHeight: 900, devicePixelRatio: 1,
  matchMedia: () => ({matches: false, addEventListener() {}, removeEventListener() {}}),
  addEventListener() {}, removeEventListener() {}, getComputedStyle: () => ({}),
};
globalThis.document = {
  documentElement: {style: {setProperty() {}, removeProperty() {}}},
  body: {appendChild() {}},
  createElement: node,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {},
};

const {html: h} = await import(pathToFileURL(outfile).href);
process.on('exit', () => fs.rmSync(outfile, {force: true}));

// 1. Blank draft: one send button, correct states, name and Add songs available.
assert.equal((h.composer.match(/type="submit"/g) || []).length, 1, 'exactly one send button');
assert.ok(h.composer.includes('aria-label="Generate mix"'));
assert.equal(/aria-label="Generate mix" disabled/.test(h.composer), false, 'send is live with text');
assert.ok(/aria-label="Generate mix" disabled/.test(h.composerEmpty), 'send is disabled when empty');
assert.ok(h.composerBusy.includes('studio-spin'), 'send shows progress while building');
assert.ok(h.hero.includes('placeholder="New playlist"'), 'the name is editable up top');
assert.ok(h.hero.includes('aria-label="Edit playlist details"'));
assert.ok(h.addSongs.includes('aria-expanded="false"'), 'Add songs starts collapsed');

// 2. Matching: the submitted prompt stays on screen with a way back.
assert.ok(h.matching.includes('Late-night drill for a rainy drive'));
assert.ok(h.matching.includes('Cancel and keep my draft'));
assert.equal((h.matching.match(/role="status"/g) || []).length, 1, 'one status conveys the matching message');
assert.doesNotMatch(h.matching, /Finding song matches/, 'no heading repeats the typed message');

// 3. Result: compact rows with cover/title/artist, actions per row.
assert.equal((h.tracklist.match(/studio-row-main/g) || []).length, 2);
assert.ok(h.tracklist.includes('Kaia') && h.tracklist.includes('is-pinned'));
assert.ok(h.tracklist.includes('aria-expanded="false"'));

// Details, save and close.
assert.ok(h.details.includes('aria-label="Playlist name"'));
assert.ok(h.details.includes('aria-label="Make playlist public"'));
assert.ok(h.head.includes('aria-label="Save playlist"') && h.head.indexOf('aria-label="Try again"') >= 0 && h.head.indexOf('aria-label="Try again"') < h.head.indexOf('aria-label="Save playlist"') && h.head.includes('aria-label="Close playlist studio"'));
assert.ok(h.headSaving.includes('Saving playlist') && h.headSaving.includes('aria-label="Close playlist studio" disabled'));
assert.ok(h.headDetails.includes('>Done<'));

console.log('PASS rendered draft, matching and result states: one send button, prompt kept, compact rows, details, save and close');