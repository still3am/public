import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {noteReadRetryDelay} from '../src/lib/noteReadRetry.js';

test('transient public Notes reads retry at 3 and 8 seconds, then stop',()=>{
 const timeout={status:408,code:'READ_TIMEOUT'};
 assert.equal(noteReadRetryDelay(timeout,0),3000);
 assert.equal(noteReadRetryDelay(timeout,1),8000);
 assert.equal(noteReadRetryDelay(timeout,2),null);
 assert.equal(noteReadRetryDelay({status:503},0),3000);
 assert.equal(noteReadRetryDelay(new TypeError('Failed to fetch'),0),3000);
});
test('quota, auth, rate limits and non-transient read errors never get immediate retries',()=>{
 for(const status of [401,402,403,404,409,422,429])assert.equal(noteReadRetryDelay({status},0),null);
 assert.equal(noteReadRetryDelay({status:503,code:'integration_credits_limit_reached'},0),null);
 assert.equal(noteReadRetryDelay({status:503,message:'subscription inactive'},0),null);
 assert.equal(noteReadRetryDelay(Error('Note not confirmed'),0),null);
 assert.equal(noteReadRetryDelay({status:503},0,{visible:false}),null);
 assert.equal(noteReadRetryDelay({status:503},0,{online:false}),null);
});
test('Notes hook cancels scheduled reads and scopes them to the current active account and request version',()=>{
 const src=readFileSync(new URL('../src/hooks/useHomeNotes.js',import.meta.url),'utf8');
 assert.match(src,/cancelRetry\(\);\s*version\+\+/);
 assert.match(src,/cancelRetry\(\);retry.current=null/);
 assert.match(src,/active&&epoch===session&&current===version&&!document.hidden/);
 assert.match(src,/refresh\(true,attempt\+1\)/);
 assert.match(src,/setFailedFor\(identity\)/);
});
