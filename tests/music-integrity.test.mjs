import assert from 'node:assert/strict';
import {createMusicGuard} from '../src/lib/musicIntegrity.js';
globalThis.window=new EventTarget();
globalThis.document=Object.assign(new EventTarget(),{visibilityState:'visible'});
const audio=()=>Object.assign(new EventTarget(),{paused:true,playbackRate:1,defaultPlaybackRate:1,
  preservesPitch:true,webkitPreservesPitch:true,currentTime:18,pause(){this.paused=true}});
const a=audio(),b=audio();
let active=a,remote=false,preview=false,overlap=false;
const guard=createMusicGuard({elements:()=>[a,b],active:()=>active,remote:()=>remote,
 preview:()=>preview,overlap:()=>overlap,context:()=>({state:'running',sampleRate:48000})});
const cleanup=guard.install();
a.paused=false;
for(const event of ['waiting','playing','seeked','timeupdate','ratechange','loadedmetadata','stalled','canplay']){
 Object.assign(a,{playbackRate:1.7,defaultPlaybackRate:.6,preservesPitch:false,webkitPreservesPitch:false});
 a.dispatchEvent(new Event(event));
 assert.deepEqual([a.playbackRate,a.defaultPlaybackRate,a.preservesPitch,a.webkitPreservesPitch,a.currentTime,a.paused],[1,1,true,true,18,false]);
}
for(const [target,event] of [[document,'visibilitychange'],[window,'pageshow'],[window,'focus']]){
 b.playbackRate=.7;a.defaultPlaybackRate=2;target.dispatchEvent(new Event(event));
 assert.equal(b.playbackRate,1);assert.equal(a.defaultPlaybackRate,1);
}
b.paused=false;b.dispatchEvent(new Event('play'));assert(b.paused);
overlap=true;b.paused=false;b.dispatchEvent(new Event('playing'));assert(!b.paused&&!a.paused);
active=b;overlap=false;a.dispatchEvent(new Event('timeupdate'));assert(a.paused);
remote=true;b.dispatchEvent(new Event('playing'));assert(b.paused);
remote=false;preview=true;b.paused=false;b.dispatchEvent(new Event('play'));assert(b.paused);
assert(guard.read().some(e=>e.reason==='unexpected-source'));
for(let i=0;i<60;i++)window.dispatchEvent(new Event('pageshow'));
assert.equal(guard.read().length,48);
window.dispatchEvent(new Event('account:cleared'));assert.equal(guard.read().length,0);
cleanup();a.playbackRate=1.5;a.dispatchEvent(new Event('ratechange'));assert.equal(a.playbackRate,1.5);
console.log('PASS media rate, pitch, source ownership, lifecycle, diagnostics and cleanup');
