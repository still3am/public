import assert from 'node:assert/strict';
import {renderTake,creditsAt,suggest} from '../src/lib/publicStudio.js';
const tick=43200000;
assert.equal(creditsAt(0,[],0).free,true);
assert.equal(creditsAt(0,[0],0).credits,0);
assert.equal(creditsAt(0,[0],tick-1).credits,0);
assert.equal(creditsAt(0,[0],tick).credits,10);
assert.equal(creditsAt(0,[0,tick],tick).credits,0);
assert.equal(creditsAt(0,[0],tick*4).credits,20);
assert.equal(suggest('summer pop').style,'Solar');
assert.equal(suggest('club house').style,'Pulse');
for(const bpm of [60,160]){
 const take={style:'Pulse',bpm,prompt:'test',variation:3,bars:bpm===60?16:8};
 const a=renderTake(take),b=renderTake(take);
 assert.deepEqual(a,b);
 assert.notDeepEqual(a,renderTake({...take,variation:9}));
 assert.equal(Buffer.from(a,0,4).toString(),'RIFF');
 assert.equal(new DataView(a).getUint32(40,true),a.byteLength-44);
 assert.equal((a.byteLength-44)/48000,240*take.bars/bpm);
 const samples=new Int16Array(a,44);
 assert.ok(samples.some(n=>Math.abs(n)>5000));
 assert.ok(samples.every(n=>Math.abs(n)<32000));
 assert.throws(()=>renderTake({...take,bpm:0}));
}
console.log('PASS studio WAV, timing, variation, amplitude and refill');
const {melodyDestination}=await import('../src/lib/melodyActivity.js');
assert.deepEqual(melodyDestination('open public studio'),{path:'/studio',requiresAuth:true});
