import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

// Renders the real disclosure, so its markup is checked rather than described:
// one icon-only round button beside the prompt bar with an accessible name, a
// "+" while the filters are folded, a close mark once they open, and the
// labelled panel that unfolds above the row.
const entry = `
import { renderToStaticMarkup } from "react-dom/server";
import StudioFiltersToggle from "@/components/playlist/studio/StudioFiltersToggle";
import StudioMixFilters from "@/components/playlist/studio/StudioMixFilters";
const noop = () => {};
const empty = { genre: "", count: "", clean: false };
export const html = {
  plain: renderToStaticMarkup(<StudioFiltersToggle onToggle={noop} />),
  withCount: renderToStaticMarkup(<StudioFiltersToggle count={1} onToggle={noop} />),
  open: renderToStaticMarkup(<StudioFiltersToggle open count={1} onToggle={noop} />),
  disabled: renderToStaticMarkup(<StudioFiltersToggle onToggle={noop} disabled />),
  folded: renderToStaticMarkup(<StudioMixFilters filters={empty} onChange={noop} open={false} />),
  unfolded: renderToStaticMarkup(<StudioMixFilters filters={{ ...empty, genre: "Drill" }} onChange={noop} open active />),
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

const glyph = (markup) => markup.match(/<svg[\s\S]*?<\/svg>/)[0];

// --- One icon-only button with a real accessible name ----------------------
assert.match(html.plain, /class="studio-filters-toggle"/);
assert.match(html.plain, /aria-label="Filters"/, 'the round button is named for screen readers');
assert.match(html.plain, /aria-expanded="false"/);
assert.match(html.plain, /aria-controls="studio-mix-filters"/);
assert.doesNotMatch(html.plain, />Filters</, 'no text label sits beside the icon');
assert.doesNotMatch(html.plain, /studio-filters-count/, 'no count until a filter is set');

// --- Folded with a filter: the "+" and the count ---------------------------
assert.match(html.withCount, /aria-label="Filters, 1 active"/);
assert.match(html.withCount, /class="studio-filters-count">1</, 'the folded count is visible');

// --- Opened: the same spot shows a close mark, never a second control ------
assert.match(html.open, /aria-label="Close filters"/);
assert.match(html.open, /aria-expanded="true"/);
assert.doesNotMatch(html.open, /studio-filters-count/, 'the count is only needed while folded');
assert.notEqual(glyph(html.open), glyph(html.plain), 'the + is replaced by the close mark');

// --- Busy states cannot open the disclosure ------------------------------
assert.match(html.disabled, /disabled=""/);

// --- The panel stays a labelled group, folded until opened ----------------
assert.match(html.folded, /id="studio-mix-filters"[^>]*role="group"[^>]*aria-label="Optional mix filters"[^>]*data-collapsed="true"/);
assert.match(html.unfolded, /data-collapsed="false"/);
assert.match(html.folded, /<select[^>]*aria-label="Genre filter"/);
assert.match(html.folded, /<select[^>]*aria-label="How many songs"/);
assert.doesNotMatch(html.folded, /Era filter|Runtime filter/);
assert.doesNotMatch(html.folded, /studio-filter-clear/, 'nothing to clear when no filter is set');
assert.match(html.unfolded, /<option value="">Genre<\/option>/);
assert.match(html.unfolded, /<option value="" selected="">How many songs<\/option>/);

console.log('PASS filters trigger is one named icon button beside the prompt, count while folded, panel stays labelled');