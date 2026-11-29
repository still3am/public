import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

// Renders the real disclosure, so the round trigger's markup is checked rather
// than described: an icon-only button with an accessible name, a "+" while the
// filters are folded, and the active count riding the corner.
const entry = `
import { renderToStaticMarkup } from "react-dom/server";
import StudioMixFilters from "@/components/playlist/studio/StudioMixFilters";
const noop = () => {};
export const html = {
  plain: renderToStaticMarkup(<StudioMixFilters filters={{ genre: "", era: "", runtime: "", clean: false }} onChange={noop} onClear={noop} />),
  withCount: renderToStaticMarkup(<StudioMixFilters filters={{ genre: "Drill", era: "", runtime: "", clean: false }} onChange={noop} onClear={noop} active />),
  disabled: renderToStaticMarkup(<StudioMixFilters filters={{ genre: "", era: "", runtime: "", clean: false }} onChange={noop} onClear={noop} disabled />),
};
`;

const cache = path.join(process.cwd(), 'node_modules', '.cache');
fs.mkdirSync(cache, { recursive: true });
const outfile = path.join(cache, `studio-filters-${process.pid}.mjs`);
await esbuild.build({
  stdin: { contents: entry, resolveDir: process.cwd(), sourcefile: 'studio-filters.jsx', loader: 'jsx' },
  bundle: true,
  outfile,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  alias: { '@': './src' },
  external: ['react', 'react-dom', 'react-dom/server', 'react/jsx-runtime'],
  logLevel: 'silent',
});
const { html } = await import(`file://${outfile}`);
fs.rmSync(outfile, { force: true });

// --- One icon-only button with a real accessible name ----------------------
const trigger = (markup) => markup.slice(markup.indexOf('<button'), markup.indexOf('</button>') + 9);

const plain = trigger(html.plain);
assert.match(plain, /class="studio-filters-toggle"/);
assert.match(plain, /aria-label="Filters"/, 'the round button is named for screen readers');
assert.match(plain, /aria-expanded="false"/);
assert.match(plain, /aria-controls="studio-mix-filters"/);
assert.doesNotMatch(plain, />Filters</, 'no text label sits beside the icon');
assert.doesNotMatch(plain, /studio-filters-count/, 'no count until a filter is set');

// --- Folded with a filter: the "+" and the count ---------------------------
const counted = trigger(html.withCount);
assert.match(counted, /aria-label="Filters, 1 active"/);
assert.match(counted, /class="studio-filters-count">1</, 'the folded count is visible');
assert.match(counted, /<svg/, 'the + glyph is drawn');

// --- The panel itself stays a labelled group, folded until opened ----------
assert.match(html.plain, /id="studio-mix-filters"[^>]*role="group"[^>]*aria-label="Optional mix filters"[^>]*data-collapsed="true"/);
assert.match(html.plain, /<select[^>]*aria-label="Genre filter"/);
assert.match(html.plain, /<select[^>]*aria-label="Era filter"/);
assert.match(html.plain, /<select[^>]*aria-label="Runtime filter"/);
assert.doesNotMatch(html.plain, /studio-filter-clear/, 'nothing to clear when no filter is set');
assert.match(html.withCount, /class="studio-filter-clear"/, 'a set filter can be cleared from the panel');

// --- Busy states cannot open the disclosure ------------------------------
assert.match(trigger(html.disabled), /disabled=""/);

console.log('PASS filters trigger is one named icon button, count while folded, panel stays labelled');