import assert from 'node:assert/strict';
import {momentLyricSelection} from '../src/lib/momentLyricSelection.js';
assert.deepEqual(momentLyricSelection([' first ',' second '],42000,50500,120),{excerpt:'first\nsecond',start:42,duration:10});
assert.deepEqual(momentLyricSelection(['plain'],null,null,100),{excerpt:'plain'});
assert.deepEqual(momentLyricSelection(['last'],59800,60000,60),{excerpt:'last',start:57,duration:3});
assert.equal(momentLyricSelection(['a','b','c','d','e'],0,6000,100),null);
assert.equal(momentLyricSelection(['a'.repeat(181)],0,6000,100),null);
console.log('PASS lyric line limits and audio clipping for timed and untimed selections');
