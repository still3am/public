import assert from 'node:assert/strict';
import { melodyRelatedArtists } from '../src/lib/melodyMusicInfo.js';
const seed='00000000-0000-4000-8000-000000000001';
const peer='00000000-0000-4000-8000-000000000002';
const track={id:'synthetic',title:'Original QA exercise',artist:'QA artist',is_published:true,approval_status:'approved'};
let called=0;
const lookup=async t=>{called++;assert.equal(t.id,'synthetic');return {artistId:seed};};
const noFetch=()=>{throw Error('Not permitted')};
for(const invalid of [{...track,is_published:false},{...track,approval_status:'pending'},{...track,is_private:true},{...track,visibility:'private'},{title:'private',artist:'person'}]){
 const count=called;assert.deepEqual(await melodyRelatedArtists(invalid,{lookup,fetcher:noFetch}),[]);assert.equal(called,count);
}
const fake=async(url,options)=>{assert.match(url,new RegExp(seed));assert.equal(options.credentials,'omit');assert.equal(options.signal.aborted,false);return {ok:true,json:async()=>({[seed]:[{similar_artist_mbid:seed,similar_artist_name:'Seed'}], [peer]:[{similar_artist_mbid:peer,similar_artist_name:' Peer '},{similar_artist_mbid:peer,similar_artist_name:'PEER'},{similar_artist_mbid:'bad',similar_artist_name:'Malformed'}]})};};
const native=AbortSignal.timeout;
try {AbortSignal.timeout=undefined;assert.deepEqual(await melodyRelatedArtists(track,{lookup,fetcher:fake}),['Peer']);} finally {AbortSignal.timeout=native;}
assert.deepEqual(await melodyRelatedArtists(track,{lookup:async()=>({artistId:'------------000000000000000000000000'}),fetcher:noFetch}),[]);
for(const data of [null,[],{bad:123},{bad:[null,{}]}])assert.deepEqual(await melodyRelatedArtists(track,{lookup,fetcher:async()=>({ok:true,json:async()=>data})}),[]);
assert.deepEqual(await melodyRelatedArtists(track,{lookup,fetcher:async()=>({ok:false})}),[]);
assert.deepEqual(await melodyRelatedArtists(track,{lookup:async()=>{throw Error('network')},fetcher:noFetch}),[]);
let signal;
assert.deepEqual(await melodyRelatedArtists(track,{lookup,deadlineMs:10,fetcher:async(u,o)=>{signal=o.signal;return new Promise(()=>{});}}),[]);
assert.equal(signal.aborted,true);
assert.deepEqual(await melodyRelatedArtists(track,{lookup,deadlineMs:10,fetcher:async(u,o)=>{signal=o.signal;return {ok:true,json:()=>new Promise(()=>{})};}}),[]);
assert.equal(signal.aborted,true);
console.log('MELODY related artist policy, parsing, old Safari and timeout tests passed');
