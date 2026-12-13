import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createPlaylist, saveErrorMessage } from '../src/lib/playlistStudio.js';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const studio = read('../src/components/playlist/PlaylistStudio.jsx');
const gateway = read('../base44/functions/securityGateway/entry.ts');
const playlistSchema = JSON.parse(read('../base44/entities/Playlist.jsonc'));

// --- A non-admin listener saves a draft of published catalog songs -----------
// The save path is the app's gateway: it validates, moderates and stamps the
// owner, so the entity's admin-only create rule is never in the way.
const calls = [];
const signedIn = {
  functions: {
    invoke: async (name, body) => {
      calls.push({ name, body });
      return { data: { result: { id: 'pl_1', name: body.args[0].name, creator_id: 'listener_1', is_public: body.args[0].is_public, track_ids: body.args[0].track_ids } } };
    },
  },
};
const draft = {
  name: 'Late-night drill',
  description: 'Rainy drive',
  // Real published catalog ids, in the order the draft holds them.
  track_ids: ['track_pub_a', 'track_pub_b', 'track_pub_c'],
  is_public: true,
  cover_art_url: '',
};
const saved = await createPlaylist(signedIn, draft);
assert.equal(calls.length, 1);
assert.equal(calls[0].name, 'securityGateway');
assert.equal(calls[0].body.entity, 'Playlist');
assert.equal(calls[0].body.action, 'create');
assert.equal(calls[0].body.args.length, 1);
assert.deepEqual(calls[0].body.args[0].track_ids, draft.track_ids, 'order is preserved, not re-sorted');
assert.equal(calls[0].body.args[0].is_public, true, 'the chosen privacy survives');
assert.equal(calls[0].body.args[0].creator_id, undefined, 'the client never names the owner');
assert.equal(saved.id, 'pl_1');
assert.equal(saved.creator_id, 'listener_1');

// A private draft stays private through the same call.
await createPlaylist(signedIn, { ...draft, is_public: false });
assert.equal(calls[1].body.args[0].is_public, false);

// Generated mixes save the same way: manual and generated drafts share one path.
await createPlaylist(signedIn, { name: 'Made for you', description: 'Drill', track_ids: ['track_pub_a'], is_public: false, cover_art_url: '' });
assert.deepEqual(calls[2].body.args[0].track_ids, ['track_pub_a']);

// --- Refusals keep a useful reason and never confirm the save ---------------
const unavailable = Object.assign(new Error('Track unavailable'), {
  status: 404,
  response: { status: 404, data: { error: 'Track unavailable' } },
});
await assert.rejects(createPlaylist({ functions: { invoke: async () => { throw unavailable; } } }, draft), /Track unavailable/);

const unauthorised = Object.assign(new Error('Playlist access denied'), {
  status: 403,
  response: { status: 403, data: { error: 'Playlist access denied' } },
});
await assert.rejects(createPlaylist({ functions: { invoke: async () => { throw unauthorised; } } }, draft), /Playlist access denied/);

// A call that returns no record is a failed save, not a silent success.
await assert.rejects(
  createPlaylist({ functions: { invoke: async () => ({ data: { result: null } }) } }, draft),
  /not confirmed/
);

// --- The reason shown to the person saving ---------------------------------
assert.equal(saveErrorMessage(unavailable, 'fallback'), 'Track unavailable');
assert.equal(saveErrorMessage(unauthorised, 'fallback'), 'Playlist access denied');
assert.equal(saveErrorMessage({ status: 429, response: { data: {} } }, 'fallback'), 'Too many requests. Wait a moment and try again.');
assert.equal(saveErrorMessage(new Error('offline'), 'Couldn’t save this playlist.'), 'Couldn’t save this playlist.');

// --- The studio uses that path, and a failure keeps the draft ---------------
assert.doesNotMatch(studio, /base44\.entities\.Playlist\.create/, 'the studio no longer creates records directly');
assert.match(studio, /const playlist = await createPlaylist\(base44, \{[\s\S]*?track_ids: trackIds,[\s\S]*?is_public: isPublic,/);
const saveBlock = studio.slice(studio.indexOf('async function save()'), studio.indexOf('const moveTrack'));
const catchBlock = saveBlock.slice(saveBlock.indexOf('} catch (failure) {'));
assert.match(catchBlock, /setError\(saveErrorMessage\(/, 'the refusal is explained');
assert.doesNotMatch(catchBlock, /onClose\(\)|onCreated\?\./, 'nothing closes or reports success after a failed save');
assert.match(saveBlock, /if \(alive\.current\) \{\s*onCreated\?\.\(playlist\);\s*onClose\(\);\s*\}/, 'success is only reached once a record comes back');

// An optional generated cover can never block the save: its failure is caught
// and the playlist is created without artwork.
assert.match(studio, /try \{[\s\S]*?resolveCoverArt\([\s\S]*?\} catch \{/, 'the generated cover is best effort');

// --- The save path keeps its validation and moderation ----------------------
assert.match(gateway, /data=pick\(data,\['name','description','cover_art_url','is_public','track_ids','flow_colors'\]\)/);
assert.match(gateway, /for\(const tid of data\.track_ids\|\|\[\]\)await requireTrack\(tid,false\)/, 'every song is checked without signing a URL');
assert.match(gateway, /await moderate\(svc,\[data\.name,data\.description\]/, 'the safety review still runs');
assert.match(gateway, /if\(kind==='create'\)data\.creator_id=user\.id;/, 'the owner is stamped by the server');
assert.match(gateway, /if\(!isAdmin && t\.uploader_id!==user\.id && !\(t\.is_published && t\.approval_status==='approved'\)\) fail\('Track unavailable',404\)/);
const playlistBranch = gateway.slice(gateway.indexOf("} else if(entity==='Playlist') {"));
const validateAt = playlistBranch.indexOf('requireTrack(tid,false)');
const moderateAt = playlistBranch.indexOf('await moderate(');
assert.ok(validateAt > -1 && moderateAt > validateAt, 'songs are checked before the safety review');

// --- No rule was loosened to make this work --------------------------------
assert.deepEqual(playlistSchema.rls.create, { user_condition: { role: 'admin' } }, 'create stays admin-only at the entity');
assert.deepEqual(playlistSchema.rls.delete, { user_condition: { role: 'admin' } }, 'delete stays admin-only');
assert.deepEqual(
  playlistSchema.rls.read,
  { $or: [{ 'data.is_public': true }, { 'data.creator_id': '{{user.id}}' }, { user_condition: { role: 'admin' } }] },
  'playlists stay public, owner or admin to read'
);
// A song is only reachable publicly once it is published and approved, so a
// draft can never carry an unpublished or inaccessible song into a playlist.
const trackSchema = JSON.parse(read('../base44/entities/Track.jsonc'));
assert.ok(
  trackSchema.rls.read.$or.some(
    (rule) => rule.$and && rule.$and[0]['data.is_published'] === true && rule.$and[1]['data.approval_status'] === 'approved'
  ),
  'published and approved is still the only public song read'
);
assert.deepEqual(
  playlistSchema.properties.track_ids.rls.write.$and[0].$or[0],
  { 'data.creator_id': '{{user.id}}' },
  'songs stay owner-editable only'
);

console.log('PASS non-admin save via the moderated path, ordered ids, privacy, refusals, draft kept and rules unchanged');