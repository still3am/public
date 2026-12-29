import assert from 'node:assert/strict';
import {wrappedTabTarget} from '../src/lib/menuFocus.js';
assert.equal(wrappedTabTarget(4,-1),0);assert.equal(wrappedTabTarget(4,-1,true),3);
assert.equal(wrappedTabTarget(4,3),0);assert.equal(wrappedTabTarget(4,0,true),3);
assert.equal(wrappedTabTarget(4,1),null);assert.equal(wrappedTabTarget(4,2,true),null);
assert.equal(wrappedTabTarget(1,0),0);assert.equal(wrappedTabTarget(0,-1),null);
console.log('Modal menu focus: natural order, both wrap directions, dialog entry and empty safety passed.');
