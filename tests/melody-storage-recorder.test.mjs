import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readMelodyMemory,updateMelodyMemory} from '../src/lib/melodyMemory.js';

const values=new Map([['public:melody:memory:a','{broken']]);
const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
assert.deepEqual(updateMelodyMemory('a',{preference:'More soul'},storage).preferences,['More soul']);
assert.deepEqual(readMelodyMemory('b',storage).preferences,[]);
const unavailable={getItem(){throw Error('blocked')},setItem(){assert.fail('must not overwrite unreadable preferences')}};
assert.throws(()=>updateMelodyMemory('a',{preference:'Jazz'},unavailable),/blocked/);
assert.deepEqual(readMelodyMemory('a',unavailable).liked,[]);

const source=fs.readFileSync('src/lib/melodyRecorder.js','utf8').replace(/^import .*$/gm,'');
let device,stops=0;
class Recorder {
 constructor(){device=this}
 start(){this.state='recording'}
 stop(){this.state='inactive';this.onstop()}
}
const stream={getTracks:()=>[{stop:()=>stops++}]};
const record=new Function('MediaRecorder','window','navigator',source.replaceAll('export ','')+';return recordClip;')(Recorder,{}, {mediaDevices:{getUserMedia:async()=>stream}});
const capture=await record({ms:1000});
device.ondataavailable({data:new Blob(['abc'])});
device.stop();
capture.stop();
assert.equal((await capture.done).size,3);
assert.equal(stops,1);
const second=await record({ms:1000});
second.stop();second.stop();
await second.done;
assert.equal(stops,2);
console.log('PASS Melody preference recovery, account separation and single microphone cleanup');
