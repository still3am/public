import assert from 'node:assert/strict';
import {createNotePreview} from '../src/lib/notePreview.js';
class AudioFixture extends EventTarget{
 constructor(){super();this.paused=true;this.playbackRate=.65;this.defaultPlaybackRate=1.4;this.preservesPitch=false;this.webkitPreservesPitch=false;this.currentTime=0;}
 async play(){assert.equal(this.playbackRate,1);this.paused=false;this.dispatchEvent(new Event('play'));}
 pause(){this.paused=true;}
 removeAttribute(){this.src='';}
 load(){}
}
const audio=new AudioFixture();
let restored=0;
const p=createNotePreview({createAudio:()=>audio,acquire:()=>({isCurrent:()=>true,resolve:async()=>({url:'fixture',dispose(){}}),release:()=>restored++})});
await p.play({id:'fixture'},true,{playback_mode:'clip',clip_start:25,clip_length:15});
assert.equal(audio.currentTime,25);
assert.equal(audio.playbackRate,1);assert.equal(audio.defaultPlaybackRate,1);assert.equal(audio.preservesPitch,true);
audio.playbackRate=.6;audio.defaultPlaybackRate=1.5;audio.webkitPreservesPitch=false;audio.dispatchEvent(new Event('ratechange'));
assert.equal(audio.playbackRate,1);assert.equal(audio.defaultPlaybackRate,1);assert.equal(audio.webkitPreservesPitch,true);assert.equal(audio.currentTime,25);assert.equal(audio.paused,false);
audio.playbackRate=1.3;audio.dispatchEvent(new Event('loadedmetadata'));assert.equal(audio.playbackRate,1);
p.stop();assert.equal(restored,1);
audio.playbackRate=.6;audio.dispatchEvent(new Event('ratechange'));assert.equal(audio.playbackRate,.6);
console.log('PASS Note and Moment preview pitch protection, clip position, lease cleanup');
