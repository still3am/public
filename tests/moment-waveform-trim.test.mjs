import assert from 'node:assert/strict';
import {waveformClipStart} from '../src/lib/momentClipTiming.js';
assert.equal(waveformClipStart({fraction:.5,total:100,duration:20,anchor:10}),40);
assert.equal(waveformClipStart({fraction:.5,total:100,duration:20,anchor:2}),48);
assert.equal(waveformClipStart({fraction:1,total:100,duration:20,anchor:0}),80);
assert.equal(waveformClipStart({fraction:-.5,total:100,duration:20,anchor:5}),0);
assert.equal(waveformClipStart({fraction:.565,total:100,duration:20,anchor:5}),51.5);
assert.equal(waveformClipStart({fraction:.6,total:10,duration:15,anchor:0}),0);
console.log('Waveform trim: preserved grab position, correct clip bounds and tenth-second precision.');
