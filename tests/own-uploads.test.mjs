import test from 'node:test';
import assert from 'node:assert/strict';
import {readOwnUploads,ownedUploadRow} from '../src/lib/ownUploads.js';
import {publicSubmitBlockers} from '../src/lib/publicSubmit.js';
const track=(extra={})=>({id:'x',uploader_id:'owner',title:'Private file',artist:'Someone',genre:'Pop',audio_file_uri:'private://one',cover_file_uri:'private://art',music_video_file_uri:'private://video',audio_url:'old-token',music_video_url:'old-video-token',description:'Editable metadata',...extra});
test('native owned upload metadata preserves presence, never returns private file URIs',async()=>{
 let requests=[],seen=[];
 const client={auth:{me:async()=>({id:'owner',role:'admin'})},entities:{Track:{filter:async(q,opts)=>{requests.push({q,opts});return opts.cursor?{items:[track({id:'y'})],has_more:false}:{items:[track()],has_more:true,next_cursor:'next'}}}}};
 const rows=await readOwnUploads(client,'owner',{progress:n=>seen.push(n)});
 assert.deepEqual(rows.map(x=>x.id),['x','y']);assert.deepEqual(seen,[1]);assert.equal(requests.length,2);
 for(const req of requests){assert.deepEqual(req.q,{uploader_id:'owner'});assert.equal(req.opts.limit,200);assert.equal(req.opts.sort,'-created_date');}
 assert.equal(rows[0].audio_url,'');assert.equal(rows[0].music_video_url,'');assert(rows[0]._private_audio&&rows[0]._has_private_cover&&rows[0]._has_music_video);assert.equal(rows[0].description,'Editable metadata');assert(!JSON.stringify(rows).includes('private://'));assert.deepEqual(publicSubmitBlockers(rows[0]),[]);
});
test('public legacy direct link remains usable, and unrelated uploads cannot join the page',()=>{
 const publicTrack=ownedUploadRow(track({audio_file_uri:'',cover_file_uri:'',music_video_file_uri:'',is_published:true,audio_url:'https://example.test/song'}),'owner');
 assert.equal(publicTrack.audio_url,'https://example.test/song');assert(!publicTrack._private_audio);assert.equal(ownedUploadRow(track({uploader_id:'someone-else'}),'owner'),null);
});
test('account invalidation and foreign rows fail closed',async()=>{
 let uid='other',reads=0;
 const client={auth:{me:async()=>({id:uid,role:'admin'})},entities:{Track:{filter:async()=>{reads++;return [track({uploader_id:'other'})]}}}};
 await assert.rejects(readOwnUploads(client,'owner'),/account changed/);assert.equal(reads,0);
 uid='owner';await assert.rejects(readOwnUploads(client,'owner'),/not be verified/);assert.equal(reads,1);
 await assert.rejects(readOwnUploads(client,'owner',{current:()=>false}),/account changed/);assert.equal(reads,1);
});
