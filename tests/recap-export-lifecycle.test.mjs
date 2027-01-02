import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const original=await readFile(new URL('../src/lib/recordRecapFlow.js',import.meta.url),'utf8');
let cleanup, recorder, frames, timers, next, doc, startOptions;
globalThis.__recapTestRenderer=()=>({draw(){},dispose(){cleanup.disposed++;}});
const source=original.replace("import {createFlowRenderer, flowChannels, paletteOf} from './flowRenderer.js';","const createFlowRenderer=globalThis.__recapTestRenderer, flowChannels=x=>x, paletteOf=x=>x;");
const {recordRecapFlow}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const saved={document:globalThis.document,MediaRecorder:globalThis.MediaRecorder,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
function setup(){
 cleanup={disposed:0,stopped:0}; frames=new Map();timers=new Map();next=0;doc=new EventTarget();doc.hidden=false;
 doc.createElement=()=>({getContext:()=>({drawImage(){}}),captureStream:()=>({getTracks:()=>[{stop(){cleanup.stopped++;}}]})});
 globalThis.document=doc;
 globalThis.MediaRecorder=class{
  static isTypeSupported(){return true;}
  constructor(stream,opts){recorder=this;startOptions=opts;this.state='inactive';this.mimeType='video/mp4';}
  start(){this.state='recording';}
  stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['video'],{type:'video/mp4'})});this.onstop?.();}
 };
 globalThis.requestAnimationFrame=fn=>{frames.set(++next,fn);return next;};globalThis.cancelAnimationFrame=id=>frames.delete(id);
 globalThis.setTimeout=(fn,ms)=>{timers.set(++next,{fn,ms});return next;};globalThis.clearTimeout=id=>timers.delete(id);
}
function restore(){Object.assign(globalThis,saved);}
const overlay={width:1080,height:1920};
function expectReleased(streams=1){assert.equal(cleanup.disposed,1);assert.equal(cleanup.stopped,streams);assert.equal(frames.size,0);assert.equal(timers.size,0);}
test('five second frame sequence exports and releases everything',async()=>{setup();try{const p=recordRecapFlow(overlay,['#fff'],new AbortController().signal);assert.equal(recorder.state,'recording');const [id,frame]=frames.entries().next().value;frames.delete(id);frame(performance.now()+5100);assert.equal((await p).type,'video/mp4');expectReleased();}finally{restore();}});
test('closing the sheet cancels and ignores recorded chunks',async()=>{setup();try{const c=new AbortController();const p=recordRecapFlow(overlay,['#fff'],c.signal);c.abort();await assert.rejects(p,{name:'AbortError'});expectReleased();}finally{restore();}});
test('backgrounding during recording cancels immediately',async()=>{setup();try{const p=recordRecapFlow(overlay,['#fff']);doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));await assert.rejects(p,/Keep PUBLIC open/);expectReleased();}finally{restore();}});
test('stalled animation hits bounded deadline',async()=>{setup();try{const p=recordRecapFlow(overlay,['#fff']);const [timer]=timers.values();assert.equal(timer.ms,12000);timer.fn();await assert.rejects(p,/too long/);expectReleased();}finally{restore();}});
test('hidden startup does not create a capture stream',async()=>{setup();try{doc.hidden=true;await assert.rejects(recordRecapFlow(overlay,['#fff']),/Keep PUBLIC open/);expectReleased(0);}finally{restore();}});
test('recorder error releases stream, frame and renderer',async()=>{setup();try{const p=recordRecapFlow(overlay,['#fff']);recorder.onerror();await assert.rejects(p,/Could not record/);expectReleased();}finally{restore();}});
test('share dialog cancels, discards cancelled result, releases preview and never auto-renders on failure',async()=>{const share=await readFile(new URL('../src/components/home/ShareRecap.jsx',import.meta.url),'utf8');assert.match(share,/!live.current\|\|!visible.current\|\|controller.signal.aborted/);assert.match(share,/if\(!next\)\{recording.current\?\.abort\(\);releasePreview\(\);setImage\(null\)/);assert.doesNotMatch(share,/AutoRecover/);assert.match(share,/Create again/);const render=await readFile(new URL('../src/lib/shareRecap.js',import.meta.url),'utf8');assert.ok(render.match(/signal\?\.throwIfAborted/g).length>=4);});
