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
{
 let requests=0,leases=0,plays=0,pressed=false;
 const audios=[],states=[];
 const controller=createNotePreview({
  acquire:()=>({isCurrent:()=>true,release(){leases++;},resolveImmediately:(_track,options)=>options.forceFresh?null:{url:'https://example.test/direct.mp3',dispose(){}},resolve:async()=>{requests++;return {url:'https://example.test/fresh.mp3',dispose(){}};}}),
  createAudio(){const index=audios.length;const a={paused:true,play(){plays++;if(index===0)assert.equal(pressed,true,'direct play starts in the gesture');this.paused=false;return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){},load(){}};audios.push(a);return a;},
  onChange:value=>states.push(value)
 });
 pressed=true;const first=controller.play({id:'direct'},true,{reelSource:true});pressed=false;
 await first;
 assert.equal(requests,0,'a delivered public Note bypasses redundant source lookup');
 assert.equal(states.at(-1).playing,true);
 audios[0].onerror();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,1,'broken direct URL refreshes once');
 assert.equal(audios[1].src,'https://example.test/fresh.mp3');
 assert.equal(plays,2);
 audios[1].onerror();
 assert.equal(requests,1,'failing refreshed URL does not loop');
 assert.equal(states.at(-1).loading,false);
 assert.equal(leases,1);
}
{
 let valid=true,released=0,latest;
 const lookup=deferred();
 const controller=createNotePreview({
  acquire:()=>({isCurrent:()=>valid,release(){released++;},resolve:()=>lookup.promise}),
  createAudio:()=>({paused:true,play(){throw Error('An old request must not play.');},pause(){},removeAttribute(){},load(){}}),
  onChange:value=>{latest=value;}
 });
 const play=controller.play({id:'stale'},true,{reelSource:true});
 assert.equal(latest.loading,true);
 valid=false;lookup.resolve({url:'https://example.test/late.mp3',dispose(){}});
 await play;
 assert.equal(latest.loading,false,'an invalidated lease clears the stuck loading state');
 assert.equal(released,1);
}
{
 let state,timeout,valid=true,released=0;
 const original=globalThis.setTimeout;
 const lookup=deferred();
 globalThis.setTimeout=(callback,delay)=>{if(delay===6000){timeout=callback;return 0;}return original(callback,delay);};
 try{
  const controller=createNotePreview({
   acquire:()=>({isCurrent:()=>valid,release(){released++;},resolve:()=>lookup.promise}),
   createAudio:()=>({paused:true,pause(){},removeAttribute(){},load(){}}),
   onChange:value=>{state=value;}
  });
  const play=controller.play({id:'hung'},true,{reelSource:true});
  valid=false;timeout();
  assert.equal(state.loading,false,'deadline clears a hung request even if its lease is no longer valid');
  assert.equal(released,1);
  lookup.resolve({url:'https://example.test/late.mp3',dispose(){}});
  await play;
 }finally{globalThis.setTimeout=original;}
}
console.log('PASS immediate Note playback, one fresh-source retry, and stale or hung lease recovery');

{
 const f=fixture();await f.controller.play({id:'route'});const audio=f.audios[0];
 audio.sinkId='';const calls=[];let finish;
 audio.setSinkId=id=>{calls.push(id);if(id==='desk')return new Promise(resolve=>{finish=()=>{audio.sinkId=id;resolve();};});audio.sinkId=id;return Promise.resolve();};
 f.controller.setOutput(.6,false,'desk');
 f.controller.setOutput(.4,true,'');
 assert.deepEqual(calls,['desk'],'default request waits for in-flight device routing');
 assert.equal(audio.volume,.4);assert.equal(audio.muted,true);
 finish();await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,['desk','']);assert.equal(audio.sinkId,'','system default is a real destination');
 assert.equal(audio.playbackRate,1);
 f.controller.setOutput(.7,false,'');assert.equal(calls.length,2,'same sink is not routed again');
 f.controller.stop();
}
{
 const f=fixture();await f.controller.play({id:'old'});const audio=f.audios[0];
 audio.sinkId='';let finish,calls=[];audio.setSinkId=id=>{calls.push(id);return new Promise(resolve=>{finish=()=>{audio.sinkId=id;resolve();};});};
 f.controller.setOutput(.5,false,'desk');f.controller.setOutput(.5,false,'');
 await f.controller.play({id:'new'});
 finish();await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,['desk'],'completed stale route cannot modify a replacement preview');
 assert.equal(audio.paused,true);
 f.controller.stop();
}
console.log('PASS preview speaker selection, serialized system-default restoration and stale-session isolation');
