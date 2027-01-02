import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const source = fs.readFileSync('src/components/PlaybackSeekSlider.jsx', 'utf8');
const body = source.slice(source.indexOf('export function seekKeyValue'), source.indexOf('  return <div className="public-playback-seek"'))
  .replace('export function seekKeyValue', 'function seekKeyValue').replace('export default function PlaybackSeekSlider', 'function PlaybackSeekSlider')
  + '  return { begin, move, change, finish, cancel, key, value, gesture };\n}';
function harness(browser={}) {
  let refs = [], state = [], idx = 0, sid = 0, actions = [];
  const useRef = value => refs[idx++] ?? (refs[idx - 1] = { current: value });
  const useState = value => { const i=sid++; if (!(i in state)) state[i]=value; return [state[i], next=>{state[i]=next;}]; };
  const useEffect = fn => fn();
  const { PlaybackSeekSlider, seekKeyValue } = new Function('useRef','useState','useEffect','window','document',body+'\nreturn { PlaybackSeekSlider, seekKeyValue };')(useRef,useState,useEffect,browser.window,browser.document);
  const render = (duration=120,position=30,onSeek=v=>actions.push(v),onHold) => { idx=0;sid=0;return PlaybackSeekSlider({duration,position,onSeek,onHold}); };
  return { render, actions, state, seekKeyValue };
}
const ev=(more={})=>({ pointerId:1,button:0,isPrimary:true,pointerType:'mouse',stopPropagation(){},preventDefault(){},clientX:100,clientY:30,currentTarget:{setPointerCapture(){},getBoundingClientRect(){return {left:0,right:200,width:200,top:10,height:40};}},...more });
test('finger/mouse movement updates preview only; one matching release commits',()=>{
  let h=harness(), s=h.render();s.begin(ev());s.change({target:{value:91}});s.change({target:{value:95}});
  assert.deepEqual(h.actions,[]);assert.equal(h.render().value,95);
  s.finish(ev({pointerId:2}));assert.deepEqual(h.actions,[]);
  s.finish(ev());s.finish(ev());s.cancel(ev());assert.deepEqual(h.actions,[95]);assert.equal(h.render().value,30);
});
test('pointer cancellation and loss never commit, and unrelated pointer cannot cancel',()=>{
  let h=harness(),s=h.render();s.begin(ev());s.change({target:{value:80}});s.cancel(ev({pointerId:2}));assert.equal(h.render().value,80);
  s.cancel(ev());s.finish(ev());assert.deepEqual(h.actions,[]);assert.equal(h.render().value,30);
});
test('lost duration clears active drag, release on disabled slider is ignored',()=>{
  let h=harness(),s=h.render();s.begin(ev());s.change({target:{value:70}});s=h.render(0);s.finish(ev());s.change({target:{value:70}});
  assert.equal(h.render(0).value,0);assert.deepEqual(h.actions,[]);assert.equal(h.render().value,30);
});
test('pointer capture failure does not prevent ordinary release, and nonprimary rejected',()=>{
  let h=harness(), s=h.render();s.begin(ev({isPrimary:false}));assert.equal(s.gesture.current,null);
  s.begin(ev({currentTarget:{setPointerCapture(){throw Error('capture');}}}));s.change({target:{value:125}});s.finish(ev());
  assert.deepEqual(h.actions,[120]);assert.equal(h.render().value,30);
});
test('keyboard seeks bounded steps, fine arrows, home/end and page keys',()=>{
  const h=harness(),s=h.render(),f=h.seekKeyValue;
  assert.equal(f('Home',30,120),0);assert.equal(f('End',30,120),120);assert.equal(f('ArrowRight',30,120),35);
  assert.equal(f('ArrowLeft',2,120),0);assert.equal(f('ArrowDown',30,120,true),29);assert.equal(f('PageUp',30,120),42);
  assert.equal(f('PageDown',4,120),0);assert.equal(f('ArrowUp',30,0),null);assert.equal(f('Enter',30,120),null);
  s.key(ev({key:'End'}));s.key(ev({key:'ArrowLeft',ctrlKey:true}));assert.deepEqual(h.actions,[120]);
});
test('preview clears before a seek callback throws and next gesture can recover',()=>{
  const h=harness(),s=h.render(120,30,()=>{throw Error('failed seek');});s.begin(ev());s.change({target:{value:80}});
  assert.throws(()=>s.finish(ev()),/failed seek/);assert.equal(h.render().value,30);assert.equal(s.gesture.current,null);
});
test('native range retains touch and keyboard accessibility without pointer focus outline',()=>{
  const css=fs.readFileSync('src/components/playback-seek-slider.css','utf8');
  assert.match(source,/type="range" aria-label="Seek playback"/);assert.match(source,/onPointerCancel=\{cancel\}/);
  assert.match(css,/:has\(input:focus-visible\)/);assert.doesNotMatch(css,/:focus-within/);assert.match(css,/@media\(pointer:coarse\).*44px/);
});

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('long hold anchors at the exact line location, never seeks on release',async()=>{
 const h=harness(),holds=[],s=h.render(120,30,undefined,(at,point)=>holds.push({at,point}));s.begin(ev({clientX:56}));s.change({target:{value:30}});
 await delay(470);assert.equal(holds.length,1);assert.equal(holds[0].at,30);assert.deepEqual(holds[0].point,{x:56,y:30});s.finish(ev());s.change({target:{value:80}});assert.deepEqual(h.actions,[]);
});
test('fast tap with hold enabled still seeks once',()=>{
 const h=harness(),holds=[],s=h.render(120,30,undefined,at=>holds.push(at));s.begin(ev({clientX:100}));s.finish(ev());assert.deepEqual(h.actions,[60]);assert.deepEqual(holds,[]);
});
test('drag movement cancels hold but preserves normal drag seeking',async()=>{
 const h=harness(),holds=[],s=h.render(120,30,undefined,at=>holds.push(at));s.begin(ev({clientX:56}));s.move(ev({clientX:78}));s.change({target:{value:80}});await delay(470);s.finish(ev());assert.deepEqual(holds,[]);assert.deepEqual(h.actions,[80]);
});
test('cancelled long hold does not open or seek',async()=>{
 const h=harness(),holds=[],s=h.render(120,30,undefined,at=>holds.push(at));s.begin(ev());s.cancel(ev());await delay(470);s.finish(ev());assert.deepEqual(holds,[]);assert.deepEqual(h.actions,[]);
});
test('keyboard Shift+Enter opens at current time, does not seek',()=>{
 const h=harness(),holds=[],s=h.render(120,45,undefined,at=>holds.push(at));s.key(ev({key:'Enter',shiftKey:true}));assert.deepEqual(holds,[45]);assert.deepEqual(h.actions,[]);s.key(ev({key:'ArrowRight'}));assert.deepEqual(h.actions,[50]);
});

test('late native range changes after a completed or canceled pointer do not double-seek',()=>{
 const h=harness(),s=h.render();s.begin(ev());s.change({target:{value:50}});s.finish(ev());s.change({target:{value:51}});assert.deepEqual(h.actions,[50]);
 s.begin(ev());s.change({target:{value:90}});s.cancel(ev());s.change({target:{value:91}});assert.deepEqual(h.actions,[50]);s.key(ev({key:'Home'}));assert.deepEqual(h.actions,[50,0]);
});
test('positive duration correction invalidates an unfinished drag',()=>{
 const h=harness(),s=h.render();s.begin(ev());s.change({target:{value:80}});const latest=h.render(110);latest.finish(ev());latest.change({target:{value:90}});assert.deepEqual(h.actions,[]);assert.equal(h.render(110).value,30);
});
test('revocation of long-press availability cancels pending hold and seek',async()=>{
 const h=harness(),holds=[],s=h.render(120,30,undefined,at=>holds.push(at));s.begin(ev());const latest=h.render();await delay(470);latest.finish(ev());assert.deepEqual(holds,[]);assert.deepEqual(h.actions,[]);
});
test('disabled slider never opens keyboard reaction picker',()=>{
 const h=harness(),holds=[],s=h.render(0,30,undefined,at=>holds.push(at));s.key(ev({key:'Enter',shiftKey:true}));assert.deepEqual(holds,[]);assert.deepEqual(h.actions,[]);
});

test('actual visibility and viewport listeners cancel the pointer transaction',()=>{
 const events=new Map(),docEvents=new Map(),viewportEvents=new Map();const bind=m=>({addEventListener:(name,fn)=>m.set(name,fn),removeEventListener:name=>m.delete(name)});
 const document={hidden:false,...bind(docEvents)},window={...bind(events),visualViewport:bind(viewportEvents)};
 const h=harness({window,document}),s=h.render();s.begin(ev());s.change({target:{value:76}});document.hidden=true;docEvents.get('visibilitychange')();document.hidden=false;s.finish(ev());s.change({target:{value:77}});assert.deepEqual(h.actions,[]);assert.equal(h.render().value,30);
 s.begin(ev());s.change({target:{value:88}});viewportEvents.get('resize')();s.finish(ev());assert.deepEqual(h.actions,[]);assert.equal(h.render().value,30);
});
