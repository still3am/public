import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync('src/lib/catalogCache.js','utf8');
const factory=source.slice(source.indexOf('const TTL ='),source.indexOf('// Share partial catalog'));
let resets=[],now=1000000;const original=Date.now;Date.now=()=>now;
const makeCache=new Function('resets',factory+';return makeCache;')(resets);
let calls=0,fail=true;const cached=makeCache(async()=>{calls++;if(fail)throw Object.assign(Error('rate limit'),{status:429});return ['ok'];});
await assert.rejects(cached());await assert.rejects(cached(true));await assert.rejects(cached());assert.equal(calls,1);now+=30001;fail=false;assert.deepEqual(await cached(),['ok']);assert.equal(calls,2);fail=true;await cached(true);assert.equal(calls,3);assert.deepEqual(await cached(true),['ok']);assert.equal(calls,3);resets[0]();fail=false;await cached();assert.equal(calls,4);Date.now=original;console.log('PASS cold catalog cooldown and stale data preservation');