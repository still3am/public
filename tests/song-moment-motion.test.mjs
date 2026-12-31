import assert from 'node:assert/strict';
import {crossedSongMomentReactions,SONG_MOMENT_FLOAT_MS,layoutSongMomentPopover} from '../src/lib/songMomentMotion.js';
const rows=[{kind:'reaction',emoji:'🔥',timestamp_ms:10000,bucket_ms:10000},{kind:'reaction',emoji:'🔥',timestamp_ms:10020,bucket_ms:10000},{kind:'reaction',emoji:'❤️',timestamp_ms:10040,bucket_ms:10000},{kind:'comment',timestamp_ms:10060,bucket_ms:10000},{kind:'reaction',emoji:'🥹',timestamp_ms:12000,bucket_ms:10000}];
const p=(position,playing=true,key='song')=>({position,playing,key});
const run=(a,b)=>crossedSongMomentReactions(rows,a,b,180);
assert.deepEqual(run(p(9.9),p(10.1)).map(r=>r.emoji),['🔥','❤️']);
assert.deepEqual(run(p(10.1),p(10.3)),[]);
assert.deepEqual(run(p(1),p(10.1)),[]);
assert.deepEqual(run(p(10.1),p(9.9)),[]);
assert.deepEqual(run(p(9.9,false),p(10.1)),[]);
assert.deepEqual(run(p(9.9),p(10.1,false)),[]);
assert.deepEqual(run(p(9.9,true,'a'),p(10.1,true,'b')),[]);
assert.deepEqual(crossedSongMomentReactions([{kind:'reaction',emoji:'❤️',timestamp_ms:0,bucket_ms:0}],p(0),p(.1),180),[{timestamp_ms:0,emoji:'❤️'}]);
assert.equal(SONG_MOMENT_FLOAT_MS,2050);
console.log('PASS transient emoji playback crossing without seek-triggered animation');

const layout=(x,y,width,height,left=0,top=0,layoutHeight=height)=>layoutSongMomentPopover({point:{x,y},viewport:{width,height,left,top,layoutHeight}});
for(const [x,y,w,h] of [[0,630,390,844],[389,630,390,844],[10,20,320,480],[950,570,960,640],[1,80,280,160],[110,50,280,100]]){
 const r=layout(x,y,w,h); const {left,width,maxHeight,top,bottom}=r.style;
 assert.ok(left-width/2>=0&&left+width/2<=w);
 assert.ok(maxHeight>0&&maxHeight<=440);
 if(top!=null)assert.ok(top+maxHeight<=h);
 if(bottom!=null)assert.ok(bottom+maxHeight<=h);
}
let small=layout(80,20,320,480);assert.equal(small.placement,'below');
let stage=layout(220,510,320,440,100,80,900);assert.equal(stage.placement,'above');assert.ok(stage.style.left-stage.style.width/2>=100);assert.ok(900-stage.style.bottom-stage.style.maxHeight>=80);
assert.equal(layout(100,55,280,100).placement,'center');
assert.ok(readFinite(layout(NaN,NaN,390,840).style));
function readFinite(style){return Object.entries(style).filter(([k])=>!k.startsWith('--')).every(([,v])=>Number.isFinite(v));}
console.log('PASS compact palette geometry at phone, desktop, split-view, keyboard and tiny viewport bounds.');
