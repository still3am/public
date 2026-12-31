import assert from 'node:assert/strict';
import fs from 'node:fs';
const {selectRecording,findSongInfo,lookupItunesCover,selectReleaseCover}=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('src/lib/songInfo.js','utf8')).toString('base64'));
const id='fc64447c-0e19-4d2f-aa70-6397380fc163';
const record={id,title:'Yellow',length:269000,score:100,'artist-credit':[{name:'Coldplay'}]};
const track={title:'Yellow',artist:'Coldplay',duration_seconds:269};
assert.equal(selectRecording(track,[record]).id,id);
assert.equal(selectRecording({...track,artist:'Other'},[record]),null);
assert.equal(selectRecording({...track,title:'Yellow (Live)'},[record]),null);
assert.equal(selectRecording({...track,duration_seconds:180},[record]),null);
assert.equal(selectRecording({...track,duration_seconds:0},[record,{...record,id:'ac64447c-0e19-4d2f-aa70-6397380fc163',length:300000}]),null);
let calls=0;globalThis.fetch=async()=>({ok:true,json:async()=>++calls===1?{recordings:[record]}:{...record,releases:[{status:'Official',title:'Parachutes',date:'2000-07-10'}],relations:[{type:'producer',artist:{name:'Ken Nelson'}}]}});
const info=await findSongInfo(track);assert.equal(info.album,'Parachutes');assert.equal(info.producer,'Ken Nelson');await findSongInfo(track);assert.equal(calls,2);
console.log('PASS song matching rejects wrong artists, versions, duration and ambiguity; metadata cache');
const originalFetch=globalThis.fetch;
try{
 globalThis.fetch=async()=>new Response(JSON.stringify({results:[{trackName:'Options (feat. Lil Baby)',artistName:'Jordan Adetunji',collectionName:'Wrong Single',trackTimeMillis:180000,artworkUrl100:'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/wrong.jpg/100x100bb.jpg'},{trackName:'Options (feat. Lil Baby)',artistName:'Jordan Adetunji',collectionName:'Options (feat. Lil Baby) - Single',trackTimeMillis:220000,artworkUrl100:'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/cover.jpg/100x100bb.jpg'}]}),{headers:{'content-type':'application/json'}});
 const high=await lookupItunesCover({title:'Options (feat. Lil Baby)',artist:'Jordan Adetunji, Lil Baby',album_name:'Options (feat. Lil Baby) - Single',duration_seconds:220});
 assert.ok(high.url.endsWith('/4096x4096bb.jpg'));
 assert.ok(high.url.includes('mzstatic.com'));
}finally{globalThis.fetch=originalFetch;}
assert.equal(selectReleaseCover([{front:true,approved:true,image:'https://archive.org/full-resolution.jpg',thumbnails:{1200:'https://archive.org/1200.jpg'}}]),'https://archive.org/full-resolution.jpg');
console.log('PASS high-resolution iTunes cover lookup and original Cover Art Archive image preference');

// Synthetic provider responses: no real music or network requests.
const fakeId='bb64447c-0e19-4d2f-aa70-6397380fc163';
const fakeTrack={title:'Synthetic Track',artist:'Synthetic Artist',duration_seconds:123,album_name:'Synthetic Album'};
const fakeRecord={id:fakeId,title:fakeTrack.title,length:123000,score:100,'artist-credit':[{name:fakeTrack.artist}]};
let n=0;
globalThis.fetch=async()=>{n++;return n===1?{ok:false,status:503}:{ok:true,json:async()=>n===2?{recordings:[fakeRecord]}:{...fakeRecord,releases:[{status:'Official',title:fakeTrack.album_name}]}};};
await assert.rejects(findSongInfo(fakeTrack),/temporarily unavailable/);
const a=findSongInfo(fakeTrack),b=findSongInfo(fakeTrack);assert.equal(a,b,'same request must coalesce');
assert.equal((await a).album,fakeTrack.album_name);assert.equal((await b).album,fakeTrack.album_name);assert.equal(n,3);await findSongInfo(fakeTrack);assert.equal(n,3,'complete success cached');
let partialCalls=0;const fake2={...fakeTrack,title:'Synthetic Track Two'};const r2={...fakeRecord,title:fake2.title};
globalThis.fetch=async()=>{partialCalls++;if(partialCalls===2)return {ok:false,status:429};return {ok:true,json:async()=>partialCalls===1||partialCalls===3?{recordings:[r2]}:{...r2,releases:[{status:'Official',title:'Recovered'}]}};};
await assert.rejects(findSongInfo(fake2),/temporarily unavailable/);assert.equal((await findSongInfo(fake2)).album,'Recovered');assert.equal(partialCalls,4);
let misses=0;const fake3={...fakeTrack,title:'Synthetic No Match'};globalThis.fetch=async()=>({ok:true,json:async()=>{misses++;return {recordings:[]};}});assert.equal(await findSongInfo(fake3),null);assert.equal(await findSongInfo(fake3),null);assert.equal(misses,1,'authoritative miss cached');
let malformed=0;const fake4={...fakeTrack,title:'Malformed'};globalThis.fetch=async()=>({ok:true,json:async()=>{malformed++;return malformed===1?{}:{recordings:[]};}});await assert.rejects(findSongInfo(fake4),/temporarily unavailable/);assert.equal(await findSongInfo(fake4),null);assert.equal(malformed,2);
console.log('PASS coalesced requests, provider outage recovery, detail outage recovery, authoritative miss, malformed response');
