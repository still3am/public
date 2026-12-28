import assert from 'node:assert/strict';
import {messageDate,messageTimestamp} from '../src/lib/messageTime.js';
assert.equal(messageDate('2026-12-28T21:58:29.591000').toISOString(),'2026-12-28T21:58:29.591Z');
assert.equal(messageTimestamp('2026-12-28T21:58:29.591000'),messageTimestamp('2026-12-28T21:58:29.591Z'));
assert.equal(messageTimestamp('2026-12-28T16:58:29.591-05:00'),messageTimestamp('2026-12-28T21:58:29.591Z'));
assert.equal(messageTimestamp('invalid'),0);
console.log('Message timestamp formatting preserves actual UTC instants across timezones.');
