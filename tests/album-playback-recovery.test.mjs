import assert from 'node:assert/strict';
import {test} from 'node:test';
import {isAlbumQueueActive} from '../src/lib/albumPlayback.js';
import {saveAlbumToLibrary} from '../src/lib/saveAlbumToLibrary.js';
const tracks=['a','b','c'].map(id=>({id}));
test('shuffled album continues to pause or resume without replacing the queue',()=>{
 assert.equal(isAlbumQueueActive(tracks,[tracks[2],tracks[0],tracks[1]],tracks[1]),true);
 assert.equal(isAlbumQueueActive(tracks,tracks,tracks[0]),true);
 assert.equal(isAlbumQueueActive(tracks,[tracks[0],tracks[0],tracks[1]],tracks[0]),false);
 assert.equal(isAlbumQueueActive(tracks,[...tracks,{id:'d'}],tracks[0]),false);
 assert.equal(isAlbumQueueActive(tracks,tracks,{id:'d'}),false);
 assert.equal(isAlbumQueueActive([],[],null),false);
});
test('lost response is reconciled without a duplicate write',async()=>{
 const rows=[];let creates=0;
 const result=await saveAlbumToLibrary({
 filter:async query=>rows.filter(row=>row.user_id===query.user_id&&row.track_id===query.track_id),
 create:async row=>{creates++;rows.push({...row,id:'save-'+row.track_id});throw Error('offline after commit');}
 },'owner',tracks);
 assert.equal(result.added,3);assert.equal(creates,3);assert.equal(rows.length,3);
});
test('unconfirmed creation stops with the original error',async()=>{
 let creates=0;
 await assert.rejects(saveAlbumToLibrary({filter:async()=>[],create:async()=>{creates++;throw Error('offline');}},'owner',tracks),/offline/);
 assert.equal(creates,1);
});
test('account changed during lost write response stops without further reads or writes',async()=>{
 let current=true,reads=0,creates=0;
 const result=await saveAlbumToLibrary({filter:async()=>{reads++;return [];},create:async()=>{creates++;current=false;throw Error('offline');}},'owner',tracks,()=>current);
 assert.equal(result.cancelled,true);assert.equal(reads,1);assert.equal(creates,1);
});
