import assert from 'node:assert/strict';
import {normalizeSound,createSoundGraph,EQ_BANDS,soundActive} from '../src/lib/playerSound.js';
assert.deepEqual(normalizeSound({bands:[99,-99,NaN],louder:true}),{bands:[6,-6,0,0,0,0,0,0,0,0],louder:true,reduceVocals:false});
const nodes=[];
const parameter=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(value){this.value=value;}});
const node=kind=>{
 const value={kind,connections:[],connect(...args){this.connections.push(args);}};
 for(const name of ['gain','frequency','Q','threshold','knee','ratio','attack','release'])value[name]=parameter();
 nodes.push(value);return value;
};
const graph=createSoundGraph({
 currentTime:0,createGain:()=>node('gain'),createBiquadFilter:()=>node('filter'),
 createDynamicsCompressor:()=>node('compressor'),createChannelSplitter:()=>node('splitter'),createChannelMerger:()=>node('merger'),
});
const filters=nodes.filter(n=>n.kind==='filter'&&n.type!=='lowpass');
assert.deepEqual(filters.map(n=>n.frequency.value),EQ_BANDS);
assert.ok(filters.every(n=>n.gain.value===0));
graph.apply({bands:[6,2,0,-2,-4,0,0,0,0,0],louder:true,reduceVocals:true});
assert.deepEqual(filters.map(n=>n.gain.value),[6,2,0,-2,-4,0,0,0,0,0]);
assert.equal(graph.output.threshold.value,-1);
assert.equal(graph.output.ratio.value,20);
const split=nodes.find(n=>n.kind==='splitter');
assert.equal(split.connections.length,2,'vocal reduction uses both stereo channels');
graph.apply(null);
assert.ok(filters.every(n=>n.gain.value===0));
assert.equal(graph.output.ratio.value,1,'reset restores bypass');
assert.equal(soundActive(normalizeSound(null)),false);
graph.setTransitionActive(true);assert.equal(graph.output.ratio.value,20,'overlapping fades get peak control even with flat EQ');
graph.setTransitionActive(false);assert.equal(graph.output.ratio.value,1,'fade completion restores the neutral path');
assert.equal(normalizeSound({bands:[2,2,2,2,2]}).bands.length,10);
assert.ok(normalizeSound({bands:[2,2,2,2,2]}).bands.every(gain=>gain===2),'legacy equalizer curve survives migration');
console.log('PASS bounded ten-band EQ, stereo vocal reduction routing, peak limiter and neutral reset');
