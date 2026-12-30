import {test} from 'node:test';import assert from 'node:assert/strict';
import {loadTrackPage} from '../src/lib/trackPageLoad.js';
import {playerPlaybackIdentity,pauseForVideo,validPlaybackVideoURL,videoPlaybackFailure} from '../src/lib/videoPlaybackState.js';
import {readFileSync} from 'node:fs';
const err=status=>Object.assign(Error("fixture"),{status});
const client=(get,filter)=>({entities:{Track:{get,filter}}});
test("track details are exact-ID and never fall back on access, quota, timeout or rate denial through the same route",async()=>{
 let reads=0;const fallback=async()=>{reads++;return [{id:'wanted'}];};
 for(const status of [401,403,404])assert.equal(await loadTrackPage(client(async()=>{throw err(status)},fallback),'wanted'),null);
 for(const status of [402,408,429])await assert.rejects(loadTrackPage(client(async()=>{throw err(status)},fallback),'wanted'));
 assert.equal(reads,0);
 assert.equal(await loadTrackPage(client(async()=>({id:'different'}),fallback),'wanted'),null);
 assert.equal(reads,0);
});
test("quota-blocked stream can still show independently authorized public metadata, never retry signing",async()=>{
 let reads=0;const c=client(async()=>{throw err(402)},async()=>{throw Error("no repeated media route")});
 const result=await loadTrackPage(c,'wanted',()=>true,async (query,options)=>{reads++;assert.deepEqual(query,{id:'wanted',is_published:true,approval_status:'approved'});assert.equal(options.limit,1);return [{id:'wanted',is_published:true,approval_status:'approved',_private_audio:true,audio_url:''}];});
 assert.equal(result._private_audio,true);assert.equal(result.audio_url,'');assert.equal(reads,1);
 assert.equal(await loadTrackPage(c,'wanted',()=>true,async()=>[{id:'wanted',is_published:false,approval_status:'approved'}]),null);
});
test("transient read can recover an exact record, but obsolete scope cannot begin fallback",async()=>{
 let current=true,reads=0;
 const result=await loadTrackPage(client(async()=>{throw err(500);},async query=>{reads++;assert.deepEqual(query,{id:'wanted'});return {items:[{id:'different'},{id:'wanted'}]}}),'wanted',()=>current);
 assert.equal(result.id,'wanted');assert.equal(reads,1);
 assert.equal(await loadTrackPage(client(async()=>{current=false;throw err(500)},async()=>{throw Error("Unexpected read")}),"wanted",()=>current),null);
});
test("video pause is idempotent, and listening changes invalidate pending video intent",()=>{
 let pauses=0,toggles=0;const p={currentTrack:{id:'a'},currentIndex:0,isPlaying:true,pausePlayback(){pauses++},togglePlay(){toggles++}};
 pauseForVideo(p);pauseForVideo({...p,isPlaying:false});assert.equal(pauses,1);assert.equal(toggles,0);
 assert.notEqual(playerPlaybackIdentity(p),playerPlaybackIdentity({...p,currentTrack:{id:'b'}}));
 assert.notEqual(playerPlaybackIdentity(p),playerPlaybackIdentity({...p,isPlaying:false}));
 assert.notEqual(playerPlaybackIdentity(p),playerPlaybackIdentity({...p,currentIndex:1}));
});
test("signed video source and error messages are bounded and safe",()=>{
 assert.equal(validPlaybackVideoURL('https://example.test/file?sig=synthetic'),'https://example.test/file?sig=synthetic');
 for(const v of ['http://example.test/file','javascript:alert(1)','https://u:p@example.test/file',''])assert.equal(validPlaybackVideoURL(v),'');
 assert.match(videoPlaybackFailure(err(402)),/temporarily unavailable/);assert.match(videoPlaybackFailure(err(408)),/too long/);
});
test("real video component scrolls deep links without auto signing, checks intent and exposes cancellation",()=>{
 const component=readFileSync(new URL('../src/components/TrackMusicVideo.jsx',import.meta.url),'utf8'),detail=readFileSync(new URL('../src/pages/TrackDetail.jsx',import.meta.url),'utf8');
 assert.match(component,/hash!=="#music-video"\|\|!hasVideo/);assert(!component.includes("void watch()"));
 assert.match(component,/intent.revision!==playerRevision.current.revision/);
 assert.match(component,/request.current===token/);
 assert.match(component,/loading\?"Cancel":"Close video"/);
 assert(!component.includes("togglePlay"));
 assert.match(detail,/loadTrackPage\(base44,id,isCurrent,readTrackMetadata\)/);
});
