import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPersonalMixes} from '../src/lib/personalMixes.js';

test('personal shelves calculate dislike affinity once per candidate across overlapping mixes',()=>{
 let negativeReads=0;
 const disliked={id:'negative',title:'Negative',genre:'Rock',artist:'Other',is_published:true,audio_url:'synthetic',
  get catalog_metadata(){negativeReads++;return {}; }};
 const catalog=[disliked,...Array.from({length:300},(_,i)=>({id:'song-'+i,title:'Song '+i,
  artist:'Artist '+i%20,genre:['Hip-Hop','R&B','Dance','Rock'][i%4],is_published:true,audio_url:'synthetic'}))];
 const options={uid:'listener',day:100,dislikedTrackIds:['negative'],recentSkipIds:['song-0'],savedIds:new Set(['song-1']),favoriteTrackIds:['song-2']};
 const first=buildPersonalMixes(catalog,options);
 assert.ok(negativeReads>0&&negativeReads<=299,`Dislike affinity queried ${negativeReads} times`);
 for(const mix of first)assert.ok(mix.tracks.every(t=>t.id!=='negative'&&t.id!=='song-0'));
 assert.deepEqual(first.find(m=>m.id==='essentials').tracks.map(t=>t.id),['song-1']);
 assert.deepEqual(first.map(m=>[m.id,m.tracks.map(t=>t.id)]),buildPersonalMixes(catalog,options).map(m=>[m.id,m.tracks.map(t=>t.id)]));
});
