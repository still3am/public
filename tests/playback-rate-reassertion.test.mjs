import assert from 'node:assert/strict';
import {installPlaybackRateGuard,protectPlaybackRate} from '../src/lib/audioHandoff.js';
class FakeAudio extends EventTarget {
 constructor(){super();this._rate=1;this.defaultPlaybackRate=1;this.preservesPitch=true;this.webkitPreservesPitch=true;this.paused=false;this.currentTime=12;this.writes=0;}
 get playbackRate(){return this._rate;}
 set playbackRate(v){this.writes++;this._rate=v;this.dispatchEvent(new Event('ratechange'));}
}
let expected=1;
const audio=new FakeAudio(),next=new FakeAudio();
const dispose=installPlaybackRateGuard(audio,()=>expected),disposeNext=installPlaybackRateGuard(next,()=>expected);
audio.playbackRate=1.6;assert.equal(audio.playbackRate,1);audio.playbackRate=1.6;assert.equal(audio.playbackRate,1,'a repeated external rate drift is corrected');
next.defaultPlaybackRate=.7;next._rate=.7;next.preservesPitch=false;next.webkitPreservesPitch=false;next.dispatchEvent(new Event('loadedmetadata'));
assert.equal(next.playbackRate,1);assert.equal(next.defaultPlaybackRate,1);assert.equal(next.preservesPitch,true);assert.equal(next.webkitPreservesPitch,true);
expected=1.25;audio.dispatchEvent(new Event('play'));assert.equal(audio.playbackRate,1.25);assert.equal(audio.defaultPlaybackRate,1.25);
audio.preservesPitch=false;audio.dispatchEvent(new Event('canplay'));assert.equal(audio.preservesPitch,true);
assert.equal(audio.currentTime,12);assert.equal(audio.paused,false);assert.ok(audio.writes<10,'no recursion or polling');
dispose();audio.playbackRate=.75;assert.equal(audio.playbackRate,.75,'removed guard cannot change media from a previous player');
disposeNext();assert.equal(protectPlaybackRate(audio,Infinity),1);
console.log('PASS event-driven pitch and rate protection, both elements, explicit speed, preserved position, bounded events and teardown');

// Two guardians can observe the same event synchronously while an output
// change temporarily refuses a pitch property assignment. No recursive writes.
let pitchWrites=0,acceptPitch=false,pitch=false;
const refusing=new FakeAudio();
Object.defineProperty(refusing,'preservesPitch',{get(){return pitch;},set(v){pitchWrites++;if(acceptPitch)pitch=v;this.dispatchEvent(new Event('ratechange'));}});
const otherGuard=()=>protectPlaybackRate(refusing,1);refusing.addEventListener('ratechange',otherGuard);
const stop=installPlaybackRateGuard(refusing,()=>1);
for(let i=0;i<20;i++)refusing.dispatchEvent(new Event('canplay'));
assert.equal(pitchWrites,1,'failed pitch writes are shared and bounded');
assert.equal(pitch,false);
acceptPitch=true;await new Promise(resolve=>setTimeout(resolve,260));
refusing.dispatchEvent(new Event('canplay'));assert.equal(pitch,true);assert.equal(pitchWrites,2,'later lifecycle event retries refused property');
pitch=false;refusing.dispatchEvent(new Event('canplay'));assert.equal(pitch,true);assert.equal(pitchWrites,3,'successful writes do not throttle new drift');
stop();refusing.removeEventListener('ratechange',otherGuard);
console.log('PASS shared failed-write backoff prevents cascaded pitch events and recovers on lifecycle');
