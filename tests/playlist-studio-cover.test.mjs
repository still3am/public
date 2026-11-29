import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolveCoverArt} from '../src/lib/playlistStudio.js';

// --- A cover the user chose must land ---------------------------------------
const chosen = {name: 'cover.png', type: 'image/png', size: 2048};
const never = () => assert.fail('a chosen cover never falls back to the generated one');

// 1. success: the chosen file is what gets uploaded and saved
let uploaded = null;
assert.equal(
  await resolveCoverArt({
    coverFile: chosen,
    upload: async (file) => {uploaded = file; return {file_url: 'https://cdn/cover.png'};},
    makeFlowCover: never,
  }),
  'https://cdn/cover.png'
);
assert.equal(uploaded, chosen, 'the chosen file is the one uploaded');

// 2. rejected explicit upload: no URL, so the caller must keep the draft
await assert.rejects(
  () => resolveCoverArt({
    coverFile: chosen,
    upload: async () => {throw Object.assign(new Error('limit of integrations'), {status: 402});},
    makeFlowCover: never,
  }),
  'a rejected chosen cover throws instead of saving without artwork'
);

// 3. missing file_url on an accepted explicit upload: still a failure
await assert.rejects(
  () => resolveCoverArt({coverFile: chosen, upload: async () => ({}), makeFlowCover: never}),
  'an upload with no file_url counts as a failed cover'
);
await assert.rejects(
  () => resolveCoverArt({coverFile: chosen, upload: async () => ({file_url: ''}), makeFlowCover: never}),
  'an empty file_url counts as a failed cover'
);

// --- The optional generated FLOW cover stays best effort ---------------------
assert.equal(
  await resolveCoverArt({coverFile: null, upload: async () => ({file_url: 'https://cdn/flow.png'}), makeFlowCover: async () => ({})}),
  'https://cdn/flow.png'
);
assert.equal(
  await resolveCoverArt({coverFile: null, upload: async () => {throw new Error('upload failed');}, makeFlowCover: async () => ({})}),
  '',
  'a failed generated upload still saves the playlist without a cover'
);
assert.equal(
  await resolveCoverArt({coverFile: null, upload: async () => ({}), makeFlowCover: async () => ({})}),
  '',
  'a generated cover with no URL still saves'
);
assert.equal(
  await resolveCoverArt({coverFile: null, upload: async () => ({}), makeFlowCover: async () => {throw new Error('no canvas');}}),
  '',
  'a cover that cannot be drawn still saves'
);

// --- The studio itself stops before creating the playlist -------------------
const studio = fs.readFileSync(new URL('../src/components/playlist/PlaylistStudio.jsx', import.meta.url), 'utf8');
assert.match(studio, /import \{ createMixRunner, createPlaylist, resolveCoverArt, saveErrorMessage \} from "@\/lib\/playlistStudio"/);
const failure = studio.indexOf('Your cover couldn’t upload');
const create = studio.indexOf('createPlaylist(base44, {');
assert.ok(failure > 0, 'the cover failure has a clear inline message');
assert.ok(failure < create, 'a failed chosen cover returns before the playlist is created');
const failurePath = studio.slice(failure, create);
assert.ok(!/setCoverFile\(null\)|setCoverPreview\(""\)/.test(failurePath), 'the draft keeps its chosen cover');
assert.ok(!/setTrackIds\(\[\]\)|setTitle\(""\)|setDescription\(""\)/.test(failurePath), 'the draft keeps its songs and text');

console.log('PASS cover success, rejected and URL-less chosen covers block the save, generated cover failure still saves');