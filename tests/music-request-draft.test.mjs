import assert from 'node:assert/strict';
import {readRequestDraft,saveRequestDraft,clearRequestDraft} from '../src/lib/musicRequestDraft.js';
const storage=new Map();globalThis.localStorage={getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
assert.equal(saveRequestDraft('alpha',{title:'Song idea',artist:'Artist',source:'https://music.apple.com/song/1'}),true);
assert.equal(readRequestDraft('alpha').title,'Song idea');assert.equal(readRequestDraft('beta').title,'');
saveRequestDraft('beta',{title:'Private draft'});clearRequestDraft('alpha');
assert.equal(readRequestDraft('alpha').title,'');assert.equal(readRequestDraft('beta').title,'Private draft');
assert.equal(saveRequestDraft('bad@id',{title:'x'}),false);
console.log('PASS account-scoped request draft persistence and explicit discard');
