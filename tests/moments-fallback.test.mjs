import assert from 'node:assert/strict';
import fs from 'node:fs';

const unavailable=Object.assign(new Error('Service unavailable'),{status:402});
const by=(id,user_id,patch={})=>({
 id,user_id,track_id:'song',created_date:new Date().toISOString(),status:'published',lifetime:'keep',media:[],...patch
});
const anchor=by('anchor','following',{moment_style:'lyrics',flow_enabled:false,lyric_style:'classic',lyric_excerpt:'Synthetic line'});
const posts=[by('own','viewer'),by('other','stranger'),...Array.from({length:13},(_,n)=>by('following-'+n,'following')),anchor,by('temporary','following',{lifetime:'24h',expires_at:new Date(Date.now()+60000).toISOString(),media:[{file_uri:'private/synthetic'}]})];
const match=(item,q)=>Object.entries(q).every(([key,condition])=>{
 if(key==='$or')return condition.some(part=>match(item,part));
 const value=item[key];
 if(condition&&typeof condition==='object')return Object.entries(condition).every(([op,bound])=>op==='$in'?bound.includes(value):op==='$nin'?!bound.includes(value):op==='$ne'?value!==bound:op==='$gt'?value>bound:false);
 return value===condition;
});
let user={id:'viewer',role:'admin'};
const mock={
 functions:{invoke:async()=>{throw unavailable;}},
 auth:{me:async()=>user},
 entities:{
  Block:{filter:async()=>[]},
  Follow:{filter:async()=>[{following_id:'following'}]},
  Moment:{filter:async(q,_sort,limit,offset=0)=>posts.filter(row=>match(row,q)).slice(offset,offset+limit)},
  Track:{filter:async()=>[{id:'song',uploader_id:'public-catalog-v1',title:'Song',is_published:true,approval_status:'approved'}]},
  PublicProfile:{filter:async()=>['viewer','following','stranger'].map(user_id=>({user_id,display_name:user_id}))}
 }
};
globalThis.__fallbackFixture=mock;
const src=fs.readFileSync('src/lib/momentsApi.js','utf8').replace(/^import[^;]+;/gm,'');
const shim='const base44=globalThis.__fallbackFixture;const withMomentClock=value=>value;';
const {momentsApi}=await import('data:text/javascript;base64,'+Buffer.from(shim+src).toString('base64'));

const feed=await momentsApi('feed',{scope:'following',start_id:'anchor'});
assert.equal(feed.items[0].id,'anchor','the authorized Home anchor comes first even beyond the first page');
assert.equal(feed.next_offset,12);
assert.equal(feed.has_more,true);
assert.ok(feed.items.every(row=>row.user_id==='following'));
assert.equal(feed.items[0].flow_enabled,false);
assert.equal(feed.items[0].lyric_style,'classic');
assert.equal((await momentsApi('get',{id:'own',feed_scope:'mine'})).post.id,'own');
await assert.rejects(momentsApi('get',{id:'other',feed_scope:'following'}),/unavailable/);
await assert.rejects(momentsApi('get',{id:'anchor',feed_scope:'mine'}),/unavailable/);
await assert.rejects(momentsApi('get',{id:'temporary',feed_scope:'following'}),e=>e===unavailable);
user={id:'viewer',role:'user'};
await assert.rejects(momentsApi('feed',{scope:'following'}),e=>e===unavailable);
delete globalThis.__fallbackFixture;
console.log('PASS scoped editor fallback, Home anchor, protected media, and visual preferences');
