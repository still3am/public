import assert from 'node:assert/strict';
import {protectPlaybackRate} from '../src/lib/audioHandoff.js';
import {buildHomeRecommendations} from '../src/lib/homeRecommendations.js';
globalThis.window=new EventTarget();
globalThis.CustomEvent=class extends Event{};
let value='bad json',quota=false;
globalThis.localStorage={getItem(){return value},setItem(k,v){if(quota)throw Error();value=v},removeItem(){value=null}};
const {makeRecentTracker,getRecentPlays}=await import('../src/lib/recentPlays.js');
const track=makeRecentTracker(),a={id:'a',is_published:true},b={id:'b',is_published:true};
const ids=()=>getRecentPlays().map(t=>t.id);
track(a,0,false);track(a,0,true);track(a,0,true);track(a,60,true);
assert.deepEqual(ids(),[]);
track(a,60.2,true);assert.deepEqual(ids(),['a']);
track(b,0,true);track(b,.4,true);assert.deepEqual(ids(),['b','a']);
quota=true;track(a,0,true);track(a,.4,true);assert.deepEqual(ids(),['a','b']);
const feed=buildHomeRecommendations([a,b],{uid:'me',recent:[{...a,played_at:100}],sessions:[{track_id:'b',started_at:new Date(5000).toISOString(),listened_seconds:10}]});
assert.equal(feed.recent[0].id,'b');
for(const bad of [.5,1.8,3]){
 const media={playbackRate:bad,defaultPlaybackRate:bad,preservesPitch:false,webkitPreservesPitch:false};
 protectPlaybackRate(media,1);
 assert.deepEqual(media,{playbackRate:1,defaultPlaybackRate:1,preservesPitch:true,webkitPreservesPitch:true});
 protectPlaybackRate(media,1.25);assert.equal(media.playbackRate,1.25);
 protectPlaybackRate(media,NaN);assert.equal(media.playbackRate,1);
}
console.log('PASS pitch protection, short plays, seeks, replays, quota and device history ordering');

const upgraded=buildHomeRecommendations([a,b],{uid:'me',recent:[{...b,played_at:1000},a]});
assert.deepEqual(upgraded.recent.map(t=>t.id),['b','a']);
