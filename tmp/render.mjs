import * as esbuild from "esbuild";
import { pathToFileURL } from "node:url";

await esbuild.build({
  entryPoints: ["tmp/render-entry.jsx"],
  bundle: true,
  outfile: "tmp/render-bundle.mjs",
  format: "esm",
  platform: "node",
  jsx: "automatic",
  alias: { "@": "./src" },
  external: ["react", "react-dom", "react-dom/server", "react/jsx-runtime"],
  loader: { ".css": "empty" },
  logLevel: "silent",
});

const node = () => ({ style: {}, getContext: () => null, appendChild() {}, addEventListener() {}, removeEventListener() {} });
globalThis.window = {
  self: 1,
  top: 1,
  innerWidth: 1200,
  innerHeight: 900,
  devicePixelRatio: 1,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  addEventListener() {},
  removeEventListener() {},
  getComputedStyle: () => ({}),
};
globalThis.document = {
  documentElement: { style: { setProperty() {}, removeProperty() {} } },
  body: { appendChild() {} },
  createElement: node,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  removeEventListener() {},
};
const { html: h } = await import(pathToFileURL(process.cwd() + "/tmp/render-bundle.mjs").href);

const checks = {
  "composer has one send button": (h.composer.match(/type="submit"/g) || []).length === 1,
  "send button named Generate mix": h.composer.includes('aria-label="Generate mix"'),
  "send enabled with text": !/aria-label="Generate mix" disabled/.test(h.composer),
  "send disabled when empty": /aria-label="Generate mix" disabled/.test(h.composerEmpty),
  "busy shows a spinner": h.composerBusy.includes("studio-spin"),
  "matching quotes the prompt": h.matching.includes("Late-night drill for a rainy drive"),
  "matching offers cancel": h.matching.includes("Cancel and keep my draft"),
  "tracklist renders rows": (h.tracklist.match(/studio-row-main/g) || []).length === 2,
  "tracklist shows artist": h.tracklist.includes("Kaia"),
  "pinned row marked": h.tracklist.includes("is-pinned"),
  "actions closed by default": h.tracklist.includes('aria-expanded="false"'),
  "add songs row present": h.addSongs.includes("Add songs"),
  "add songs collapsed": h.addSongs.includes('aria-expanded="false"'),
  "details has name field": h.details.includes('aria-label="Playlist name"'),
  "details has privacy": h.details.includes('aria-label="Make playlist public"'),
  "head save action": h.head.includes(">Save</span>") && h.head.includes('aria-label="Close playlist studio"'),
  "head details done": h.headDetails.includes(">Done<"),
  "hero name placeholder": h.hero.includes('placeholder="New playlist"'),
  "hero details labelled": h.hero.includes('aria-label="Playlist details"'),
  "hero play disabled with no songs": h.hero.includes("disabled"),
};
let bad = 0;
for (const [name, ok] of Object.entries(checks)) {
  if (!ok) bad++;
  console.log((ok ? "PASS " : "FAIL ") + name);
}
process.exitCode = bad ? 1 : 0;