import assert from 'node:assert/strict';
import {loadMyPlaylistList} from '../src/lib/myPlaylistList.js';
let fail=false,legacyFail=false,reads=[];
const client={entities:{Playlist:{filter:async query=>{assert.equal(query.creator_id,'listener');return [{id:'owned',creator_id:'listener'}];}},PlaylistCollaboration:{filter:async()=>{if(legacyFail)throw Error('Unavailable');return [{playlist_id:'missing'},{playlist_id:'revoked'},{playlist_id:'shared'}];}}},functions:{invoke:async(name,body)=>{assert.equal(body.action,'collaborationList');assert.deepEqual(body.args,[]);if(fail)throw Error('Service unavailable');return {data:{result:[{id:'new-invitation',creator_id:'owner'}]}};}}};
const read=async id=>{reads.push(id);if(id==='missing')throw Object.assign(Error('Deleted'),{status:404});return {id,creator_id:'owner',collaborator_ids:id==='revoked'?[]:['listener']};};
let result=await loadMyPlaylistList(client,'listener',read);assert.deepEqual(result.rows.map(p=>p.id),['owned','new-invitation']);assert.equal(result.partial,false);assert.deepEqual(reads,[]);
fail=true;result=await loadMyPlaylistList(client,'listener',read);assert.deepEqual(result.rows.map(p=>p.id),['owned','shared']);assert.equal(result.partial,true);
legacyFail=true;result=await loadMyPlaylistList(client,'listener',read);assert.deepEqual(result.rows.map(p=>p.id),['owned']);assert.equal(result.partial,true);
console.log('PASS canonical shared playlists, isolated obsolete invites and partial failures preserve owned playlists');

// Reproduce the metered-call stall: owned results must arrive before shared
// membership completes. A timeout must never fabricate a shared list.
let received=[];
const stalled={entities:{Playlist:{filter:async()=>[{id:'mine',creator_id:'listener'},{id:'wrong-account',creator_id:'other'}]},PlaylistCollaboration:{filter:async()=>[]}},functions:{invoke:()=>new Promise(()=>{})}};
let pending=loadMyPlaylistList(stalled,'listener',read,{onOwned:rows=>received.push(...rows),gatewayTimeout:100,sharedTimeout:25});
await new Promise(resolve=>setTimeout(resolve,5));
assert.deepEqual(received.map(p=>p.id),['mine']);
let partial=await pending;assert.deepEqual(partial.rows.map(p=>p.id),['mine']);assert.equal(partial.partial,true);
const denied={...stalled,entities:{...stalled.entities,Playlist:{filter:async()=>{throw Object.assign(Error('denied'),{status:403})}}},functions:{invoke:async()=>({data:{result:[]}})}};
partial=await loadMyPlaylistList(denied,'listener',read);assert.equal(partial.ownedDenied,true);assert.equal(partial.rows.length,0);
console.log('PASS own playlist appears before metered membership timeout; denied rows stay hidden');