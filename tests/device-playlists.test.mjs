import assert from 'node:assert/strict';
import {validateDeviceDetails,applyDeviceTrackChange,isDevicePlaylistId,resolveDevicePlaylistTracks} from '../src/lib/devicePlaylists.js';
assert.deepEqual(validateDeviceDetails({name:'  Late night  ',description:'  private  ',flow_colors:['#112233','#112233']}),{name:'Late night',description:'private',flow_colors:['#112233']});
assert.throws(()=>validateDeviceDetails({name:'x',is_public:true}),/cannot be public/);
assert.throws(()=>validateDeviceDetails({name:' ',description:'x'}),/1–160/);
assert.throws(()=>validateDeviceDetails({name:'x',description:'a'.repeat(2001)}),/2000/);
assert.throws(()=>validateDeviceDetails({name:'x',flow_colors:['url(http://not-an-image)']}),/Invalid playlist colors/);
assert.deepEqual(applyDeviceTrackChange(['a','b'],'playlistAdd',['b','c']),['a','b','c']);
assert.deepEqual(applyDeviceTrackChange(['a','b','c'],'playlistRemove',['b']),['a','c']);
assert.deepEqual(applyDeviceTrackChange(['a','b','c'],'playlistReorder',['c','a','b'],['a','b','c']),['c','a','b']);
assert.throws(()=>applyDeviceTrackChange(['a','b'],'playlistReorder',['b','a'],['a']),/changed/);
assert.throws(()=>applyDeviceTrackChange(['a','b'],'playlistReorder',['a','bad'],['a','b']),/retain every song/);
assert.throws(()=>applyDeviceTrackChange(['a'],'playlistAdd',['../secret']),/valid songs/);
assert.equal(isDevicePlaylistId('device-0123456789abcdef0123456789abcdef'),true);
assert.equal(isDevicePlaylistId('device-../../other'),false);
assert.equal(isDevicePlaylistId('6a5676aa61ea8a51237aa4ee'),false);
console.log('PASS device playlist visibility, metadata, IDs, limits, atomic update reducers and reorder conflicts');

const downloads=async()=>[{id:'a',uploader_id:'owner',_blob:new Blob(['fixture']),title:'download'},{id:'blocked',uploader_id:'blocked-owner',_blob:new Blob(['fixture'])},{id:'unrelated',_blob:new Blob(['fixture'])}];
let r=await resolveDevicePlaylistTracks({uid:'owner',ids:['a','b','blocked'],readTracks:async()=>{throw Error('offline')},readDownloads:downloads,blocked:new Set(['blocked-owner'])});
assert.deepEqual(r.tracks.map(t=>t.id),['a']);assert.equal(r.tracks[0]._offline,true);assert.ok(!('_blob' in r.tracks[0]));assert.equal(r.partial,true);
r=await resolveDevicePlaylistTracks({uid:'owner',ids:['a','b','c'],readTracks:async()=>[{id:'b',uploader_id:'somebody',is_published:true,approval_status:'approved'},{id:'c',uploader_id:'other',is_published:false},{id:'unrelated',uploader_id:'owner'}],readDownloads:downloads});
assert.deepEqual(r.tracks.map(t=>t.id),['b']);assert.equal(r.partial,false,'an online authoritative response must not restore a removed song from cache');
console.log('PASS device-only playback resolution: authorized catalog and downloaded files, blocked/foreign exclusion and no stale restoration');

assert.throws(()=>applyDeviceTrackChange(['a','b'],'playlistReorder',['b','b','a'],['a','b']),/retain every song/);
