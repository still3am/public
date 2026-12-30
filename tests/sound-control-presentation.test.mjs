import assert from "node:assert/strict";
import test from "node:test";
import {normalizeSound,DEFAULT_SOUND} from "../src/lib/playerSound.js";
import {soundControlState,pureControlState,stageSoundBand,sameSound,canResetSound} from "../src/lib/soundControlPresentation.js";
const device={setSound:async()=>{},setPureEnabled:async()=>{},sound:normalizeSound(null)};
test("Sound and PURE remain available locally but paused in native or connected playback",()=>{
 assert.equal(soundControlState(device).allowed,true);assert.equal(pureControlState(device).allowed,true);
 for(const state of [{nativeAudioMode:true},{pureSuspended:true}]){assert.equal(soundControlState({...device,...state}).allowed,false);assert.equal(pureControlState({...device,...state}).allowed,false);assert.equal(canResetSound({...device,...state,sound:{...DEFAULT_SOUND,louder:true}}),false);}
 assert.equal(soundControlState({}).allowed,false);assert.equal(pureControlState({}).allowed,false);
});
test("a staged range change does not mutate confirmed settings or another band",()=>{
 const actual=normalizeSound({bands:[0,1,0,0,0,0,0,0,0,0],louder:true,reduceVocals:true});
 const a=stageSoundBand(actual,0,12),b=stageSoundBand(a,9,-12);
 assert.equal(a.bands[0],6);assert.equal(b.bands[9],-6);assert.equal(b.bands[1],1);assert.equal(actual.bands[0],0);assert.equal(actual.bands[9],0);
 assert.equal(a.louder,true);assert.equal(b.reduceVocals,true);assert.equal(stageSoundBand(b,1,.72).bands[1],.5);
 assert.deepEqual(stageSoundBand(actual,99,10),actual);assert.deepEqual(stageSoundBand(actual,2,NaN),actual);
});
test("unchanged commit is a no-op; reset eligibility is based on confirmed state",()=>{
 assert.equal(sameSound(null,DEFAULT_SOUND),true);
 assert.equal(sameSound(DEFAULT_SOUND,stageSoundBand(DEFAULT_SOUND,1,.5)),false);assert.equal(canResetSound(device),false);assert.equal(canResetSound({...device,sound:{...DEFAULT_SOUND,louder:true}}),true);
});
