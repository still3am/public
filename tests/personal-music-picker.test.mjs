import assert from 'node:assert/strict';
import {personalPickerRows,mergeManualTracks,containsManualOnlyTracks} from '../src/lib/personalMusicPicker.js';
const uid='me',publicRow={id:'a',uploader_id:'other',is_published:true,approval_status:'approved'},own={id:'b',uploader_id:uid,is_published:false},foreign={id:'c',uploader_id:'other',is_published:false},blocked={id:'d',uploader_id:'blocked',is_published:true,approval_status:'approved'},explicit={id:'e',uploader_id:'other',is_published:true,approval_status:'approved',explicit:true};
const rows=personalPickerRows({uid,native:[publicRow,own,foreign,blocked,explicit],downloads:[{...publicRow,_blob:new Blob(['x'])},{id:'f',uploader_id:'other',_blob:new Blob(['x']),_coverBlob:new Blob(['y'])},{...blocked,_blob:new Blob(['x'])}],blocked:new Set(['blocked']),allowExplicit:false});
assert.deepEqual(rows.map(r=>r.id),['a','f','b']);assert.equal(rows[0]._offline,true);
assert.equal('_blob' in rows[1],false);assert.equal('_coverBlob' in rows[1],false);assert.equal(rows[2]._offline,undefined);
const manual=mergeManualTracks([publicRow],rows);assert.deepEqual(manual.map(r=>r.id),['a','f','b']);
assert.equal(containsManualOnlyTracks(['a'],[publicRow]),false);assert.equal(containsManualOnlyTracks(['a','b'],[publicRow]),true);
console.log('PASS manual picker scope, blocked and explicit filtering, download metadata, separate public mix boundary');
