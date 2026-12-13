import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import * as esbuild from 'esbuild';

// The studio's Playlist Details screen: rendered controls plus the stylesheet
// rules that keep them proportional at narrow widths.
const entry = `
import { renderToStaticMarkup } from "react-dom/server";
import StudioDetails from "@/components/playlist/studio/StudioDetails";
import StudioHead from "@/components/playlist/studio/StudioHead";
const noop = () => {};
const details = (props) => renderToStaticMarkup(
  <StudioDetails name="Night Drive" onName={noop} description="" onDescription={noop} isPublic onPublic={noop} coverPreview="" onCover={noop} onRemoveCover={noop} {...props} />
);
export const html = {
  publicList: details({}),
  privateList: details({isPublic: false}),
  withArt: details({coverPreview: "blob:cover"}),
  coverError: details({coverError: "That image is over 10 MB. Choose a smaller file."}),
  headDetails: renderToStaticMarkup(<StudioHead details onBack={noop} onDone={noop} />),
  headDraft: renderToStaticMarkup(<StudioHead busy={false} signedIn onClose={noop} onSave={noop} />),
};
`;

const cache = path.join(process.cwd(), 'node_modules', '.cache');
fs.mkdirSync(cache, {recursive: true});
const outfile = path.join(cache, `studio-details-${process.pid}.mjs`);
await esbuild.build({
  stdin: { contents: entry, resolveDir: process.cwd(), sourcefile: 'studio-details.jsx', loader: 'jsx' },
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
globalThis.window = {matchMedia: () => ({matches: false, addEventListener() {}, removeEventListener() {}})};
globalThis.document = {documentElement: {style: {setProperty() {}, removeProperty() {}}}, body: {appendChild() {}}};
const {html: h} = await import(pathToFileURL(outfile).href);
process.on('exit', () => fs.rmSync(outfile, {force: true}));

// 1. Privacy is one switch with a real state, a name and a description.
assert.match(h.publicList, /role="switch"/, 'privacy is a switch control');
assert.match(h.publicList, /aria-checked="true"/);
assert.match(h.privateList, /aria-checked="false"/, 'a private playlist reports the off state');
assert.match(h.publicList, /aria-label="Make playlist public"/, 'the switch has its own accessible name');
const describedBy = h.publicList.match(/aria-describedby="([^"]+)"/);
assert.ok(describedBy, 'the switch points at its helper copy');
assert.equal(
  (h.publicList.match(/aria-describedby="([^"]+)"/g) || []).length,
  1,
  'the switch has exactly one description'
);
assert.match(
  h.publicList,
  new RegExp(`id="${describedBy[1]}">Anyone can find and listen<`),
  'the described element is the helper copy itself'
);
assert.equal((h.publicList.match(/role="switch"/g) || []).length, 1, 'one switch, not a duplicated control');

// 1b. Both privacy states read as what they do.
assert.match(h.publicList, /<strong>Public<\/strong>/);
assert.match(h.privateList, /<strong>Private<\/strong>/);
assert.match(h.privateList, /Only you can find and listen/);
assert.doesNotMatch(h.privateList, /Anyone can find and listen/, 'a private playlist never claims to be findable');
assert.doesNotMatch(h.publicList, /Only you can find and listen/);
assert.match(h.privateList, /aria-label="Make playlist public"/, 'the accessible name stays the same in both states');

// 2. Cover: one button opens the picker, the tile itself carries no caption.
assert.match(h.publicList, /<button type="button" class="studio-cover" aria-label="Add playlist cover"/);
assert.doesNotMatch(h.publicList, /studio-cover-label/, 'no caption sits in the tile');
assert.match(h.withArt, /aria-label="Change playlist cover"/);
assert.doesNotMatch(h.withArt, />Change cover</, 'the visible caption is gone while the accessible name stays');
assert.match(h.withArt, /class="studio-cover has-art"/);
assert.match(h.withArt, /class="studio-cover-art" src="blob:cover"/, 'the preview is a cropped artwork layer');
assert.match(h.publicList, /type="file"[^>]*class="studio-file"/, 'the picker input is the clipped, real input');
assert.match(h.publicList, /tabindex="-1"/, 'the hidden input stays out of the tab order');
assert.doesNotMatch(h.publicList, /class="sr-only"/, 'the file input is no longer the unstyleable sr-only one');
assert.doesNotMatch(h.publicList, /studio-cover-hint/, 'no hint copy sits under the cover');

// 2b. A chosen cover can be taken back off, and only then is the action shown.
assert.doesNotMatch(h.publicList, /studio-cover-remove/, 'no remove action before artwork is chosen');
assert.match(h.withArt, /class="studio-cover-remove"/);
assert.match(h.withArt, /aria-label="Remove playlist cover"/);
assert.match(h.withArt, />Remove cover</, 'the action carries a visible label');
assert.match(h.withArt, /type="file"[^>]*class="studio-file"/, 'the picker stays available to choose another cover');
assert.doesNotMatch(h.coverError, /studio-cover-remove/, 'an error without artwork offers nothing to remove');

// 3. A rejected file explains itself next to the cover.
assert.match(h.coverError, /role="alert"/);
assert.match(h.coverError, /over 10 MB/);

// 4. Header: back centred in its target, Done balanced, unique names.
assert.match(h.headDetails, /aria-label="Back to playlist"/);
assert.match(h.headDetails, /aria-label="Done editing playlist details"/);
assert.match(h.headDetails, />Done</);
assert.match(h.headDetails, /autofocus/);
assert.match(h.headDraft, /aria-label="Close playlist studio"/);
assert.match(h.headDraft, /aria-label="Save playlist"/);
assert.notEqual(
  /aria-label="Back to playlist"/.test(h.headDraft),
  true,
  'the draft keeps only its close action'
);
const names = [...h.headDetails.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]);
assert.equal(new Set(names).size, names.length, 'header controls have distinct accessible names');

// 5. Stylesheet keeps the geometry fixed, including on coarse pointers.
const css = fs.readFileSync('src/components/playlist/studio/playlist-studio.css', 'utf8');
const rule = (selector) => {
  const start = css.indexOf('\n' + selector + ' {');
  assert.ok(start > -1, `${selector} is styled`);
  return css.slice(start, css.indexOf('}', start));
};
const switchRule = rule('.studio-switch');
assert.match(switchRule, /width: 56px/, 'the hit area is a fixed 56px wide');
assert.match(switchRule, /height: 44px/);
assert.match(switchRule, /min-height: 44px/, 'the 44px hit area survives a coarse-pointer minimum height');
const trackRule = rule('.studio-switch-track');
assert.match(trackRule, /width: 46px/);
assert.match(trackRule, /height: 26px/, 'the visible track keeps a horizontal proportion');
const thumbRule = rule('.studio-switch-thumb');
assert.match(thumbRule, /width: 20px/);
assert.match(thumbRule, /top: 50%/);
assert.match(thumbRule, /margin-top: -10px/, 'the thumb is centred vertically, not stretched');
assert.match(rule('.studio-switch[aria-checked="true"] .studio-switch-thumb'), /translateX\(20px\)/);
assert.match(rule('.studio-switch:focus-visible'), /outline/, 'the switch shows a keyboard focus ring');
assert.match(rule('.studio-head'), /grid-template-columns: 1fr auto 1fr/, 'the header centres its title between equal columns');
assert.match(rule('.studio-icon'), /min-height: 44px/, 'the back target stays 44px');
assert.match(rule('.studio-cover-art'), /object-fit: cover/, 'the preview crops instead of squashing');
assert.match(rule('.studio-cover'), /grid-template-rows: 1fr auto/, 'icon and caption share one centred tile');
const phoneCss = fs.readFileSync('src/components/playlist/studio/studio-phone.css', 'utf8');
assert.match(phoneCss, /\.studio-cover \{\s*width: 96px/, 'phone widths use the smaller tile');
assert.match(phoneCss, /@media \(max-width: 359px\)[\s\S]*\.studio-primary \{\s*padding: 0 14px/, 'very narrow headers stay unclipped');
assert.doesNotMatch(css, /\.studio-cover-hint \{\s*position: absolute/, 'the caption is no longer pinned off-centre');
assert.match(css, /\[data-details="true"\] \.studio-body \{[\s\S]*--studio-keyboard-inset/, 'the form scrolls clear of an open keyboard');

// 6. Back and Done return to the draft and put focus back on the trigger.
const studio = fs.readFileSync('src/components/playlist/PlaylistStudio.jsx', 'utf8');
assert.match(studio, /function closeDetails\(\) \{\s*restoreFocus\.current = true;\s*setDetails\(false\);/, 'back and Done share one exit');
assert.match(studio, /if \(details \|\| !restoreFocus\.current\) return;[\s\S]*detailsTrigger\.current\?\.focus\(\);/, 'focus returns to the details trigger');
assert.doesNotMatch(studio, /requestAnimationFrame\(\(\) => detailsTrigger/, 'focus restoration no longer races the render');
assert.match(studio, /onBack=\{closeDetails\}/);
assert.match(studio, /onDone=\{closeDetails\}/);
assert.match(studio, /coverError=\{coverError\}/);
assert.match(studio, /if \(!file\?\.type\.startsWith\("image\/"\)\) \{[\s\S]*setCoverError/, 'a non-image file is refused by name');
assert.match(studio, /file\.size > 10 \* 1024 \* 1024[\s\S]*setCoverError/, 'an oversized file is refused by size');
assert.match(studio, /setCoverFile\(file\);\s*setCoverPreview\(URL\.createObjectURL\(file\)\);/, 'a valid pick still previews the chosen file');
assert.match(studio, /setCoverFile\(null\)|resolveCoverArt\(\{[\s\S]*coverFile/, 'the pending upload still comes from the chosen file');
assert.match(
  studio,
  /function clearCover\(\) \{\s*setCoverFile\(null\);\s*setCoverPreview\(""\);\s*setCoverError\(""\);/,
  'removing the cover drops the chosen file, its preview and the artwork error'
);
assert.match(studio, /onRemoveCover=\{clearCover\}/, 'the form is wired to that reset');
assert.match(studio, /if \(coverPreview\) URL\.revokeObjectURL\(coverPreview\)/, 'the preview URL is still released by its own cleanup');

// 7. With no chosen cover the save falls back to the generated FLOW artwork.
const {resolveCoverArt} = await import(pathToFileURL(path.join(process.cwd(), 'src/lib/playlistStudio.js')).href);
let generated = 0;
const fallback = await resolveCoverArt({
  coverFile: null,
  upload: async () => ({file_url: 'https://files/flow.png'}),
  makeFlowCover: async () => {
    generated += 1;
    return new Blob();
  },
  seed: 'night drive',
});
assert.equal(generated, 1, 'a removed cover regenerates the default artwork');
assert.equal(fallback, 'https://files/flow.png');
const chosen = await resolveCoverArt({
  coverFile: new Blob(),
  upload: async () => ({file_url: 'https://files/mine.png'}),
  makeFlowCover: async () => {
    throw new Error('not needed');
  },
  seed: 'night drive',
});
assert.equal(chosen, 'https://files/mine.png', 'a chosen cover still wins over the generated one');

console.log('PASS details switch, cover picker, header actions, focus return and narrow-width styles');
const heroSource = fs.readFileSync('src/components/playlist/studio/StudioHero.jsx','utf8');
assert.match(studio, /<StudioHero\s[\s\S]*?onDetails=\{openDetails\}\s+detailsRef=\{detailsTrigger\}/);
assert.match(heroSource, /<button [^>]*ref=\{detailsRef\}[^>]*onClick=\{onDetails\}[^>]*aria-label="Edit playlist details"/);
