import assert from 'node:assert/strict';
import {createNotePreview} from '../src/lib/notePreview.js';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function fixture(){
 const queue=['original','next'],original={position:73,playing:true},audios=[],states=[];let lease,acquisitions=0,restores=0,disposed=0;
 const controller=createNotePreview({
  acquire(cancel){acquisitions++;const wasPlaying=original.playing;original.playing=false;lease={cancel,valid:true,wasPlaying};const current=lease;return {isCurrent:()=>current.valid,resolve:async track=>({url:track.id,dispose:()=>disposed++}),release(){if(current.valid){current.valid=false;original.playing=wasPlaying;restores++;}}};},
  createAudio(){const audio={paused:true,play:async function(){this.paused=false;},pause(){this.paused=true;},removeAttribute(){this.src='';},load(){}};audios.push(audio);return audio;},
  onChange:value=>states.push(value)
 });
 return {controller,queue,original,audios,states,get lease(){return lease;},get acquisitions(){return acquisitions;},get restores(){return restores;},get disposed(){return disposed;}};
}
{
 const f=fixture();await f.controller.play({id:'note'});
 assert.equal(f.original.playing,false);assert.equal(f.audios[0].paused,false);
 f.controller.stop();assert.equal(f.original.playing,true);assert.equal(f.original.position,73);assert.deepEqual(f.queue,['original','next']);assert.equal(f.disposed,1);
}
{
 const f=fixture();f.original.playing=false;await f.controller.play({id:'note'});f.controller.stop();assert.equal(f.original.playing,false);
}
{
 const f=fixture();await f.controller.play({id:'one'});await f.controller.play({id:'two'});assert.equal(f.acquisitions,1);assert.equal(f.restores,0);assert.equal(f.audios[0].paused,true);f.controller.stop();assert.equal(f.restores,1);
}
{
 const f=fixture(),pending=deferred();const play=f.controller.play({id:'note'});f.audios[0].play=()=>pending.promise;
 await Promise.resolve();f.controller.stop();pending.resolve();await play;assert.equal(f.audios[0].paused,true);assert.equal(f.original.playing,true);
}
{
 const f=fixture();await f.controller.play({id:'note'});f.lease.valid=false;f.lease.cancel();f.controller.stop();assert.equal(f.restores,0);assert.equal(f.audios[0].paused,true);
}
{
 const f=fixture();await f.controller.play({id:'note'});await f.controller.play({id:'note'});assert.equal(f.audios[0].paused,true);await f.controller.play({id:'note'});assert.equal(f.audios[0].paused,false);f.controller.stop();
}
console.log('PASS isolated note audio, queue preservation, paused-session restoration, switching previews, late startup cancellation and main-player takeover');
{
 let restored=0,audio;
 const controller=createNotePreview({resumeOnEnd:true,acquire:()=>({isCurrent:()=>true,resolve:async()=>({url:'note',dispose(){}}),release(){restored++;}}),createAudio:()=>audio={paused:true,play:async function(){this.paused=false;},pause(){this.paused=true;},removeAttribute(){},load(){}}});
 await controller.play({id:'song'});audio.onended();assert.equal(restored,1);controller.stop();assert.equal(restored,1,'ending and closing cannot resume twice');
 console.log('PASS featured-song previews restore the original session automatically at the end');
}
{
 const f=fixture(),selection={playback_mode:'clip',clip_start:45,clip_length:15};
 await f.controller.play({id:'clip'},false,selection);
 const audio=f.audios[0];assert.equal(audio.currentTime,45,'clip begins at the selected offset');
 audio.duration=200;audio.onloadedmetadata();assert.equal(audio.currentTime,45,'metadata preserves the start');
 audio.currentTime=59;audio.ontimeupdate();assert.equal(audio.paused,false);
 audio.currentTime=60;audio.ontimeupdate();assert.equal(audio.paused,true,'clip stops at the selected end');
 await f.controller.play({id:'clip'},false,selection);assert.equal(audio.currentTime,45,'replaying a finished clip starts at its selection');
 await f.controller.play({id:'clip'},false,{playback_mode:'clip',clip_start:80,clip_length:30});
 assert.equal(f.audios[1].currentTime,80,'changing the range of the same song restarts the correct selection');
 f.controller.stop();assert.equal(f.restores,1,'closing restores the original music exactly once');
 assert.equal(audio.onloadedmetadata,null);assert.equal(audio.ontimeupdate,null);
}
console.log('PASS clip seeking, bounded playback, replay, range changes and audio cleanup');
{
 const f=fixture();await f.controller.play({id:'song'});f.controller.pause();
 assert.equal(f.audios[0].paused,true);assert.equal(f.restores,0,'editing timing keeps the main player paused');
 await f.controller.play({id:'song'},false,{playback_mode:'clip',clip_start:20,clip_length:15});
 assert.equal(f.acquisitions,1,'editing and previewing share the same lease');
 f.audios[1].onerror();assert.match(f.states.at(-1).error,/Couldn’t play/,'media errors reach the UI');
 assert.equal(f.restores,1);assert.equal(f.audios[1].ontimeupdate,null);
}
console.log('PASS timing edits preserve the main audio session and media load failures reach the UI');
{
 const f=fixture(),pending=f.controller.play({id:'loading'});f.controller.pause();await pending;
 assert.equal(f.audios[0].paused,true,'pausing during source loading prevents late playback');
 assert.equal(f.states.at(-1).loading,false);assert.equal(f.restores,0);
 await f.controller.play({id:'loading'});assert.equal(f.audios[0].paused,false,'paused startup can be resumed');
 f.audios[0].currentTime=45;await f.controller.play({id:'loading'},true,{restart:true});
 assert.equal(f.audios[0].currentTime,0,'restart returns to the beginning without a new source');
 assert.equal(f.audios.length,1);f.controller.stop();
}
console.log('PASS pause during startup and restart without redundant audio loading');
{
 const f=fixture(),block=Object.assign(Error('Needs a tap'),{name:'NotAllowedError'});
 const autoplay=f.controller.play({id:'song'},true,{playback_mode:'full',keepBlocked:true});
 f.audios[0].play=async()=>{throw block;};
 await assert.rejects(autoplay,error=>error===block);
 assert.equal(f.original.playing,true,'blocked autoplay releases the main audio lease');
 assert.equal(f.audios[0].src,'song','the source stays ready for a real tap');
 assert.equal(f.states.at(-1).loading,false);
 let pressed=false;
 f.audios[0].play=async function(){assert.equal(pressed,true,'play starts inside the next tap, before any fetch');this.paused=false;};
 pressed=true;const tap=f.controller.play({id:'song'},true,{playback_mode:'full',keepBlocked:true});pressed=false;await tap;
 assert.equal(f.audios.length,1);
 assert.equal(f.audios[0].paused,false);
 f.controller.stop();
 assert.equal(f.disposed,1);
}
console.log('PASS audible-autoplay fallback keeps the source ready for a user gesture');
