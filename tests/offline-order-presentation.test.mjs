import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {offlineOrderRows,sameOfflineOrder,validOfflineReorder,offlineDropOrder,offlineView,offlineStorageSummary,knownOfflineDuration} from '../src/lib/offlinePresentation.js';
import {playlistQueueMatches} from '../src/lib/playlistPresentation.js';
const track=(id,saved)=>({id,_savedAt:saved,title:id});
test('new downloads retain default newest-first and explicit order, stale or cancelled drags cannot move the wrong track',()=>{
 const rows=[track('a',1),track('b',2),track('c',3)];
 assert.deepEqual(offlineOrderRows(rows,null).map(x=>x.id),['c','b','a']);
 assert.deepEqual(offlineOrderRows(rows,['a','b','b','deleted']).map(x=>x.id),['c','a','b']);
 const result={draggableId:'b',source:{index:1,droppableId:'offline-songs'},destination:{index:0,droppableId:'offline-songs'}};
 assert.deepEqual(offlineDropOrder(['a','b'],['a','b'],result),['b','a']);
 assert.equal(offlineDropOrder(['a','b'],['c','a','b'],result),null);
 assert.equal(offlineDropOrder(['a','b'],['b','a'],result),null);
 assert.equal(offlineDropOrder(['a','b'],['a','b'],{...result,draggableId:'a'}),null);
 assert.equal(offlineDropOrder(['a','b'],['a','b'],{...result,destination:null}),null);
 assert.equal(offlineDropOrder(['a','b'],['a','b'],{...result,destination:{index:2,droppableId:'offline-songs'}}),null);
 assert.equal(validOfflineReorder(['a','b'],['a','a']),false);
 assert.equal(validOfflineReorder(['a','b'],['a','c']),false);
 assert.equal(sameOfflineOrder(['a','b'],['b','a']),false);
});
test('offline search matches accents and metadata; partial durations and actual bytes are honest',()=>{
 const rows=[{id:'1',title:'Élan',artist:'Zulu',duration_seconds:83,_size:1200},{id:'2',title:'Song',artist:'alpha',duration_seconds:0,_blob:{size:800}},{id:'3',title:'Another',artist:'beta',duration_seconds:'60',_size:-1}];
 assert.deepEqual(offlineView(rows,'  elan ','saved').map(x=>x.id),['1']);
 assert.deepEqual(offlineView(rows,'','artist').map(x=>x.id),['2','3','1']);
 assert.deepEqual(offlineStorageSummary(rows),{duration:'1 min known',bytes:2000});
 assert.equal(offlineStorageSummary([{duration_seconds:0}]).duration,'Duration unavailable');
 assert.equal(offlineStorageSummary([{duration_seconds:35}]).duration,'35 sec');
 assert(!knownOfflineDuration(NaN));assert(!knownOfflineDuration(-1));assert(!knownOfflineDuration('120'));
});
test('a shuffled set is the same playback session but extra copies or another set never match',()=>{
 const a=[track('a',1),track('b',2)];
 assert(playlistQueueMatches(a,[a[1],a[0]]));
 assert(!playlistQueueMatches(a,[a[0],a[0]]));assert(!playlistQueueMatches(a,[...a,track('c',3)]));
});
test('storage writes compare complete order in one transaction and the page locks action by account and snapshot',async()=>{
 const storage=await readFile(new URL('../src/lib/offlineCache.js',import.meta.url),'utf8');
 const hook=await readFile(new URL('../src/hooks/useOfflineCache.js',import.meta.url),'utf8');
 const page=await readFile(new URL('../src/pages/Downloads.jsx',import.meta.url),'utf8');
 assert.match(storage,/transaction\(\[STORE,META_STORE\],"readwrite"\)/);
 assert.match(storage,/if\(!sameOfflineOrder\(expected,actual\)\)return/);
 assert.match(storage,/activeAccount!==userId\|\|!canWrite\(\)/);
 assert.match(hook,/commitOfflineReorder\(expected,ids,uid,valid\)/);
 assert.match(hook,/patchOfflineOrder\(id,'prepend',uid,valid\)/);
 assert.match(page,/key=\{user\?\.id\|\|"guest"\}/);
 assert.match(page,/onDragStart=\{beginReorder\}/);assert.match(page,/cache.reorder\(next,snapshot.ids\)/);
 assert.doesNotMatch(page,/animate-spin|syncFromCloud\(\{retry:true\}\)/);
});
