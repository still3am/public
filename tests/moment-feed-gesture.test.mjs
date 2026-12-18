import assert from 'node:assert/strict';
import {isMomentDiscoverSwipe} from '../src/lib/momentFeedGesture.js';
assert.equal(isMomentDiscoverSwipe(-98,5),true);
assert.equal(isMomentDiscoverSwipe(98,5),false);
assert.equal(isMomentDiscoverSwipe(-35,0),false);
assert.equal(isMomentDiscoverSwipe(-98,90),false);
assert.equal(isMomentDiscoverSwipe(Number.NaN,10),false);
console.log('PASS a deliberate left swipe opens Discover, not taps, right or vertical motion');
